/* Afterfive service worker – Web Push notifications.
 *
 * Push payload (JSON, sent by the API; absent fields are omitted):
 *   { type, title, body, icon, tag, matchId, callId, callType,
 *     notificationId, actorUserId, sentAt }
 *   type: "message" | "like" | "match" | "callIncoming" | "callEnded"
 *   tag:  "chat:{matchId}" | "match:{matchId}" | "like" | "call:{callId}"
 *         – a newer push with the same tag replaces the older one.
 *   callEnded: close any notification with that tag, show nothing new.
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Safari stops delivering pushes to sites that receive one without showing a
// notification, so there we always show it.
const isApple =
  /Safari/.test(self.navigator.userAgent) &&
  !/Chrome|Chromium|Edg|Android/.test(self.navigator.userAgent);

/** Where a tap on this push should go (same-origin path) */
function urlFor(data) {
  switch (data.type) {
    case "message":
    case "match":
      return data.matchId ? `/chats/${data.matchId}` : "/chats";
    case "like":
      return "/likes";
    case "callIncoming":
      return data.matchId && data.callId
        ? `/chats/${data.matchId}?call=${data.callId}`
        : "/chats";
    default:
      return "/home";
  }
}

async function visibleWindows() {
  const wins = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  return wins.filter((c) => c.focused && c.visibilityState === "visible");
}

/** The open app already shows this live, so the push can be skipped */
async function shownInApp(data) {
  if (isApple) return false;
  const wins = await visibleWindows();
  if (data.type === "message" && data.matchId) {
    const path = `/chats/${data.matchId}`;
    return wins.some((c) => new URL(c.url).pathname === path);
  }
  // The call screen rings in any visible tab
  if (data.type === "callIncoming") return wins.length > 0;
  return false;
}

async function closeTagged(tag) {
  if (!tag) return;
  const list = await self.registration.getNotifications({ tag });
  list.forEach((n) => n.close());
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data && event.data.text() };
  }

  event.waitUntil(
    (async () => {
      if (data.type === "callEnded") {
        await closeTagged(data.tag || (data.callId && `call:${data.callId}`));
        return;
      }
      if (await shownInApp(data)) return;

      const call = data.type === "callIncoming";
      await self.registration.showNotification(data.title || "Afterfive", {
        body: data.body || "",
        icon: data.icon || "/icon.svg",
        badge: "/icon.svg",
        // Same tag → replaces the previous one instead of stacking
        tag: data.tag || data.type || undefined,
        renotify: !!(data.tag || data.type),
        requireInteraction: call,
        vibrate: call ? [400, 200, 400, 200, 400] : [200],
        data: {
          url: urlFor(data),
          type: data.type,
          matchId: data.matchId,
          callId: data.callId,
        },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only ever open pages on this site (a push can't send people elsewhere)
  let url = new URL(
    (event.notification.data && event.notification.data.url) || "/home",
    self.location.origin,
  );
  if (url.origin !== self.location.origin)
    url = new URL("/home", self.location.origin);
  url = url.href;

  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // Reuse an open Afterfive tab: bring it forward and let it navigate
      const win = wins.find((c) => c.url.startsWith(self.location.origin));
      if (win) {
        await win.focus();
        win.postMessage({ type: "afterfive:navigate", url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
