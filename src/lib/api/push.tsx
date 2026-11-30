"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "./client";
import { API_URL } from "./config";
import { ApiError } from "./errors";
import { profileApi } from "./profile";
import { tokens } from "./tokens";

/**
 * Web Push: notifications on this device even when no Afterfive tab is open
 * (and on phones, when the browser/app is closed).
 *
 * Behind a flag: set NEXT_PUBLIC_WEB_PUSH=on (Vercel → Environment Variables)
 * and redeploy to switch it on.
 *
 * Backend contract (API guide → Push notifications):
 *   GET    /push/public-key           → { publicKey } (503 push_not_configured
 *                                       when the server has push off)
 *   POST   /me/push-subscriptions     { endpoint, keys: { p256dh, auth } }
 *                                       – upsert, re-sent on every app start
 *   DELETE /me/push-subscriptions     { endpoint } – on toggle-off and
 *                                       BEFORE /auth/revoke on logout
 * Push payload + tap routing: see public/sw.js
 */
export const PUSH_ENABLED = process.env.NEXT_PUBLIC_WEB_PUSH === "on";

const ENDPOINT_KEY = "afterfive:push-endpoint";
/**
 * userId of the account that switched push on in this browser. Kept across
 * logout (the subscription itself is dropped), so the same account gets push
 * back automatically on its next login; any other account stays off.
 */
const OWNER_KEY = "afterfive:push-owner";
const SW_URL = "/sw.js";

/* ---------- Endpoints ---------- */

type PushSubscriptionBody = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

const pushApi = {
  publicKey: () =>
    api.get<string | { publicKey: string }>("/push/public-key", {
      silent: true,
    }),
  subscribe: (body: PushSubscriptionBody) =>
    api.post<unknown>("/me/push-subscriptions", body, { silent: true }),
  unsubscribe: (endpoint: string) =>
    api.delete<unknown>("/me/push-subscriptions", {
      data: { endpoint },
      silent: true,
    }),
};

/* ---------- Device capabilities ---------- */

export type PushSupport =
  | "supported"
  | "unsupported"
  /** iPhone/iPad in a browser tab – push needs "Add to Home Screen" first */
  | "ios-needs-install"
  /** The server has push switched off (503 push_not_configured) */
  | "unavailable";

function isIos() {
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS reports itself as a Mac
    (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function support(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const has =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (isIos() && !isInstalled()) return "ios-needs-install";
  return has ? "supported" : "unsupported";
}

/* ---------- Subscription ---------- */

function toKey(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** VAPID key, fetched once per visit. null → the server has push off. */
let keyRequest: Promise<string | null> | null = null;
function publicKey() {
  keyRequest ??= pushApi
    .publicKey()
    .then((res) => (typeof res === "string" ? res : res?.publicKey) || null)
    .catch((e) => {
      const off =
        e instanceof ApiError &&
        (e.code === "push_not_configured" || e.status === 503);
      if (!off) keyRequest = null; // network blip → try again next time
      if (off) return null;
      throw e;
    });
  return keyRequest;
}

async function registration() {
  return (
    (await navigator.serviceWorker.getRegistration(SW_URL)) ??
    navigator.serviceWorker.register(SW_URL, { scope: "/" })
  );
}

async function currentSubscription() {
  if (support() !== "supported") return null;
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function save(sub: PushSubscription) {
  const json = sub.toJSON();
  await pushApi.subscribe({
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
  });
  localStorage.setItem(ENDPOINT_KEY, sub.endpoint);
}

const myUserId = () =>
  profileApi
    .me()
    .then((p) => p?.userId ?? null)
    .catch(() => null);

/** Ask permission, subscribe this device and register it with the API */
async function enable() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Allow them in your browser settings."
        : "Notifications weren’t allowed.",
    );
  await subscribeHere();
  const me = await myUserId();
  if (me) localStorage.setItem(OWNER_KEY, me);
}

/** Subscribe this device (permission already granted) and save it */
async function subscribeHere() {
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const key = await publicKey();
  if (!key) throw new Error("Push notifications aren’t available right now.");
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toKey(key),
    }));
  await save(sub);
}

/** Stop push on this device and tell the API (the user switched it off) */
async function disable() {
  const sub = await currentSubscription();
  localStorage.removeItem(ENDPOINT_KEY);
  localStorage.removeItem(OWNER_KEY);
  if (!sub) return;
  await pushApi.unsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * On sign-out: forget this device so the next person on it doesn't get the
 * previous user's notifications. Must finish BEFORE /auth/revoke and before
 * the tokens are cleared, so the request carries the outgoing user's token.
 * Never rejects; gives up after `timeoutMs` so logout can't hang.
 */
export async function forgetPushDevice(
  access: string | null = tokens.access,
  timeoutMs = 2000,
) {
  if (!PUSH_ENABLED || typeof window === "undefined") return;
  const endpoint = localStorage.getItem(ENDPOINT_KEY);
  localStorage.removeItem(ENDPOINT_KEY);
  // Drop the browser subscription itself too (no sign-in needed)
  const local = currentSubscription()
    .then((s) => s?.unsubscribe())
    .catch(() => {});
  if (!endpoint || !access) return;

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    await fetch(`${API_URL}/me/push-subscriptions`, {
      method: "DELETE",
      keepalive: true,
      signal: timeout.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${access}`,
      },
      body: JSON.stringify({ endpoint }),
    });
  } catch {
    // Offline / slow: the subscription is dropped locally anyway
  } finally {
    clearTimeout(timer);
  }
  await local;
}

/**
 * Close this device's push notifications with the given tag, e.g.
 * `chat:{matchId}` once that chat has been read in the app.
 */
export async function closePushNotifications(tag: string) {
  if (!PUSH_ENABLED || typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const list = (await reg?.getNotifications({ tag })) ?? [];
  list.forEach((n) => n.close());
}

/** Push is on for this device (the service worker shows notifications) */
export function pushActiveHere() {
  return (
    PUSH_ENABLED &&
    typeof window !== "undefined" &&
    !!localStorage.getItem(ENDPOINT_KEY)
  );
}

/* ---------- Hook for the settings toggle ---------- */

type Status = {
  support: PushSupport;
  permission: NotificationPermission;
  /** This device is subscribed */
  enabled: boolean;
  busy: boolean;
  error: string | null;
};

const SERVER: Status = {
  support: "unsupported",
  permission: "default",
  enabled: false,
  busy: false,
  error: null,
};
let status: Status = SERVER;
let checked = false;
const subs = new Set<() => void>();
const patch = (p: Partial<Status>) => {
  status = { ...status, ...p };
  subs.forEach((f) => f());
};

async function refresh() {
  let s = support();
  // Hide the toggle up front when the server has push switched off
  if (s === "supported" && !(await publicKey().catch(() => "")))
    s = "unavailable";
  const sub = await currentSubscription().catch(() => null);
  patch({
    support: s,
    permission: "Notification" in window ? Notification.permission : "default",
    enabled: !!sub && Notification.permission === "granted",
  });
}

export function usePushNotifications() {
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      if (!checked && PUSH_ENABLED) {
        checked = true;
        refresh();
      }
      return () => subs.delete(f);
    },
    () => status,
    () => SERVER,
  );

  /** Call from a click – browsers only show the permission prompt then */
  async function setEnabled(on: boolean) {
    patch({ busy: true, error: null });
    try {
      await (on ? enable() : disable());
    } catch (e) {
      patch({
        error:
          e instanceof Error ? e.message : "Couldn’t change notifications.",
      });
    }
    await refresh();
    patch({ busy: false });
  }

  return { ...s, setEnabled };
}

/* ---------- App-wide: keep the subscription in sync + handle taps ---------- */

/**
 * Once per visit (permission already granted):
 *  - subscribed → re-send it (upsert; browsers rotate endpoints)
 *  - not subscribed, but this account switched push on here before (then
 *    logged out) → subscribe again silently, so it's back on after login
 */
async function restore() {
  const sub = await currentSubscription();
  if (sub) return save(sub);
  const owner = localStorage.getItem(OWNER_KEY);
  if (!owner || owner !== (await myUserId())) return;
  try {
    await subscribeHere();
  } catch {
    // e.g. a browser that wants a tap first – the toggle still works
    return;
  }
  await refresh();
}

/**
 * Mounted in the signed-in layout. Re-sends this device's subscription once
 * per visit (browsers rotate them now and then), and follows notification
 * taps that landed on an already-open tab.
 *
 * An incoming-call tap opens `/chats/{matchId}?call={callId}`: the realtime
 * `callIncoming` event fired before this tab was listening, so the call is
 * loaded here (it may no longer be ringing) and the param is dropped.
 */
export function PushSync() {
  const router = useRouter();

  useEffect(() => {
    if (!PUSH_ENABLED) return;

    const open = (url: URL, push: boolean) => {
      const callId = url.searchParams.get("call");
      if (!callId) {
        if (push) router.push(url.pathname + url.search);
        return;
      }
      url.searchParams.delete("call");
      const qs = url.searchParams.toString();
      const rest = qs ? `?${qs}` : "";
      // push → navigate; landing → just clean up the address bar
      if (push) router.push(url.pathname + rest);
      else router.replace(url.pathname + rest);
      // Loaded lazily: a static import would close the cycle
      // realtime → chats → push → calls → realtime and crash on load
      import("./calls")
        .then((m) => m.resumeIncomingCall(callId))
        .catch(() => {});
    };
    open(new URL(location.href), false);

    if (support() !== "supported") return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "afterfive:navigate") return;
      open(new URL(e.data.url, location.origin), true);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);

    if (Notification.permission === "granted") restore().catch(() => {});

    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
