"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "./client";
import { API_URL } from "./config";
import { tokens } from "./tokens";

/**
 * Web Push: notifications on this device even when no Afterfive tab is open
 * (and on phones, when the browser/app is closed).
 *
 * Switched OFF until the backend endpoints exist. To switch on, set
 * NEXT_PUBLIC_WEB_PUSH=on (Vercel → Environment Variables) and redeploy.
 *
 * Backend contract:
 *   GET    /push/public-key           → "<VAPID public key>" (or { publicKey })
 *   POST   /me/push-subscriptions     { endpoint, keys: { p256dh, auth } }
 *   DELETE /me/push-subscriptions     { endpoint }
 * Push payload: see public/sw.js
 */
export const PUSH_ENABLED = process.env.NEXT_PUBLIC_WEB_PUSH === "on";

const ENDPOINT_KEY = "afterfive:push-endpoint";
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
  | "ios-needs-install";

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

/** Ask permission, subscribe this device and register it with the API */
async function enable() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Allow them in your browser settings."
        : "Notifications weren’t allowed.",
    );
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const res = await pushApi.publicKey();
  const key = typeof res === "string" ? res : res?.publicKey;
  if (!key) throw new Error("Push notifications aren’t available right now.");
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toKey(key),
    }));
  await save(sub);
}

/** Stop push on this device and tell the API */
async function disable() {
  const sub = await currentSubscription();
  localStorage.removeItem(ENDPOINT_KEY);
  if (!sub) return;
  await pushApi.unsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * On sign-out: forget this device so the next person on it doesn't get the
 * previous user's notifications. Runs before the tokens are cleared, so the
 * request carries the outgoing user's token.
 */
export function forgetPushDevice() {
  if (!PUSH_ENABLED || typeof window === "undefined") return;
  const endpoint = localStorage.getItem(ENDPOINT_KEY);
  localStorage.removeItem(ENDPOINT_KEY);
  if (endpoint && tokens.access)
    fetch(`${API_URL}/me/push-subscriptions`, {
      method: "DELETE",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokens.access}`,
      },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  // Also drop the browser subscription itself (no sign-in needed)
  currentSubscription()
    .then((s) => s?.unsubscribe())
    .catch(() => {});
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
  const s = support();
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
 * Mounted in the signed-in layout. Re-sends this device's subscription once
 * per visit (browsers rotate them now and then), and follows notification
 * taps that landed on an already-open tab.
 */
export function PushSync() {
  const router = useRouter();

  useEffect(() => {
    if (!PUSH_ENABLED || support() !== "supported") return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "afterfive:navigate") return;
      const url = new URL(e.data.url, location.origin);
      router.push(url.pathname + url.search);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);

    if (Notification.permission === "granted")
      currentSubscription()
        .then((sub) => sub && save(sub))
        .catch(() => {});

    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
