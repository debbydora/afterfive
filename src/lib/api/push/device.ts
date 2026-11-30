/**
 * What this browser can do for Web Push, and its service worker / current
 * subscription. No API calls here.
 */

/** Feature flag: NEXT_PUBLIC_WEB_PUSH=on (see push/index.ts) */
export const PUSH_ENABLED = process.env.NEXT_PUBLIC_WEB_PUSH === "on";

export const SW_URL = "/sw.js";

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

/** Browser-side support only; "unavailable" is decided by the server */
export function support(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const has =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (isIos() && !isInstalled()) return "ios-needs-install";
  return has ? "supported" : "unsupported";
}

/** base64url VAPID key → bytes for `applicationServerKey` */
export function toKey(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** The service worker registration, registering it if needed */
export async function registration() {
  return (
    (await navigator.serviceWorker.getRegistration(SW_URL)) ??
    navigator.serviceWorker.register(SW_URL, { scope: "/" })
  );
}

/** This browser's push subscription, if any (never registers the worker) */
export async function currentSubscription() {
  if (support() !== "supported") return null;
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}
