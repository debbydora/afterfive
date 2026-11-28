/* Afterfive service worker – Web Push notifications.
 *
 * Push payload (JSON, sent by the API):
 *   { type, title, body, url, tag?, icon? }
 *   type: "message" | "like" | "match" | "call" | "profileTip" | …
 *   url:  where a tap should go, e.g. "/chats/{matchId}"
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Safari stops delivering pushes to sites that receive one without showing a
// notification, so there we always show it.
const isApple =
  /Safari/.test(self.navigator.userAgent) &&
  !/Chrome|Chromium|Edg|Android/.test(self.navigator.userAgent);

async function appIsInFront() {
  const wins = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  return wins.some((c) => c.focused && c.visibilityState === "visible");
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
      // The open app already shows it live (chat, bell, call screen)
      if (!isApple && (await appIsInFront())) return;

      const call = data.type === "call";
      await self.registration.showNotification(data.title || "Afterfive", {
        body: data.body || "",
        icon: data.icon || "/icon.svg",
        badge: "/icon.svg",
        // Same tag → replaces the previous one instead of stacking
        tag: data.tag || data.type || undefined,
        renotify: !!data.tag,
        requireInteraction: call,
        vibrate: call ? [400, 200, 400, 200, 400] : [200],
        data: { url: data.url || "/home" },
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
