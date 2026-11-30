import { api } from "../client";
import { API_URL } from "../config";
import { ApiError } from "../errors";
import { profileApi } from "../profile";
import { tokens } from "../tokens";
import {
  PUSH_ENABLED,
  SW_URL,
  currentSubscription,
  registration,
  toKey,
} from "./device";

/**
 * Subscribing this device with the browser's push service and the API.
 */

const ENDPOINT_KEY = "afterfive:push-endpoint";
/**
 * userId of the account that switched push on in this browser. Kept across
 * logout (the subscription itself is dropped), so the same account gets push
 * back automatically on its next login; any other account stays off.
 */
const OWNER_KEY = "afterfive:push-owner";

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

/** VAPID key, fetched once per visit. null → the server has push off. */
let keyRequest: Promise<string | null> | null = null;
export function publicKey() {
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

/* ---------- Subscribe / unsubscribe ---------- */

/** The browser couldn't reach its push service (network / device issue) */
class PushServiceError extends Error {
  constructor() {
    super(
      "This device couldn’t connect to its notification service. Check your connection (turn off any VPN or Private DNS) and try again, or try another browser.",
    );
  }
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
  // Firefox for Android resolves with null (instead of rejecting) when it
  // can't reach its push service – same cause as Chrome's AbortError
  if (!sub) throw new PushServiceError();
  await save(sub);
}

/** Ask permission, subscribe this device and register it with the API */
export async function enable() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Allow them in your browser settings."
        : "Notifications weren’t allowed.",
    );
  try {
    await subscribeHere();
  } catch (e) {
    // "Registration failed - push service error": the browser couldn't reach
    // its own push service (Brave with Google push off, no Play Services…)
    if (e instanceof DOMException && e.name === "AbortError")
      throw new PushServiceError();
    throw e;
  }
  const me = await myUserId();
  if (me) localStorage.setItem(OWNER_KEY, me);
}

/** Stop push on this device and tell the API (the user switched it off) */
export async function disable() {
  const sub = await currentSubscription();
  localStorage.removeItem(ENDPOINT_KEY);
  localStorage.removeItem(OWNER_KEY);
  if (!sub) return;
  await pushApi.unsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * Once per visit (permission already granted):
 *  - subscribed → re-send it (upsert; browsers rotate endpoints)
 *  - not subscribed, but this account switched push on here before (then
 *    logged out) → subscribe again silently, so it's back on after login
 */
export async function restore() {
  const sub = await currentSubscription();
  if (sub) return save(sub);
  const owner = localStorage.getItem(OWNER_KEY);
  if (!owner || owner !== (await myUserId())) return;
  try {
    await subscribeHere();
  } catch {
    // e.g. a browser that wants a tap first – the toggle still works
  }
}

/* ---------- Used outside the push module ---------- */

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
