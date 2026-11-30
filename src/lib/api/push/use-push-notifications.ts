"use client";

import { useSyncExternalStore } from "react";
import {
  PUSH_ENABLED,
  currentSubscription,
  support,
  type PushSupport,
} from "./device";
import { disable, enable, publicKey, restore } from "./subscription";

/**
 * Push state for this device (settings toggle, home-screen card), shared
 * across components through a tiny external store.
 */

type Status = {
  support: PushSupport;
  permission: NotificationPermission;
  /** This device is subscribed */
  enabled: boolean;
  busy: boolean;
  error: string | null;
  /**
   * The first check is done, including the silent re-subscribe after login.
   * Until then `enabled` may still flip to true, so don't offer to turn on.
   */
  settled: boolean;
};

const SERVER: Status = {
  support: "unsupported",
  permission: "default",
  enabled: false,
  busy: false,
  error: null,
  settled: false,
};
let status: Status = SERVER;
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

/**
 * One-off check per visit: restore this account's push if it had it on here
 * (permission already granted), then read the real state and mark it settled.
 * Shared by PushSync and the hook, whichever mounts first.
 */
let init: Promise<void> | null = null;
export function initOnce() {
  init ??= (async () => {
    if (support() === "supported" && Notification.permission === "granted")
      await restore().catch(() => {});
    await refresh().catch(() => {});
    patch({ settled: true });
  })();
  return init;
}

export function usePushNotifications() {
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      if (PUSH_ENABLED) initOnce();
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
