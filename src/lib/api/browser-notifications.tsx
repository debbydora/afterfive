"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import {
  notificationsApi,
  toItem,
  type ApiNotification,
} from "./notifications";
import { pushActiveHere } from "./push";
import { qk } from "./query-keys";
import { realtime } from "./realtime";

/**
 * System notifications while Afterfive is open in a background tab.
 * Opt-in per device (More → Notifications); needs browser permission.
 * (Notifications with the app fully closed need backend web push.)
 */
const KEY = "afterfive:browser-notifications";

type Status = {
  /** Browser has the Notification API */
  supported: boolean;
  permission: NotificationPermission;
  /** User turned it on here (and permission is granted) */
  enabled: boolean;
};

const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

const SERVER: Status = { supported: false, permission: "default", enabled: false };
let cached: Status = SERVER;

function read(): Status {
  const supported = typeof window !== "undefined" && "Notification" in window;
  if (!supported) return SERVER;
  let opted = false;
  try {
    opted = localStorage.getItem(KEY) === "1";
  } catch {}
  const permission = Notification.permission;
  const enabled = opted && permission === "granted";
  // Same object while nothing changed (useSyncExternalStore needs that)
  if (
    cached.supported !== supported ||
    cached.permission !== permission ||
    cached.enabled !== enabled
  )
    cached = { supported, permission, enabled };
  return cached;
}

export function useBrowserNotifications() {
  const status = useSyncExternalStore(
    (f) => {
      subs.add(f);
      // Permission can change in browser settings while the tab is open
      const onVisible = () => f();
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        subs.delete(f);
        document.removeEventListener("visibilitychange", onVisible);
      };
    },
    read,
    () => SERVER,
  );

  /** Must be called from a click (browsers only prompt on a user gesture) */
  async function setEnabled(on: boolean) {
    try {
      if (on) {
        const permission =
          Notification.permission === "default"
            ? await Notification.requestPermission()
            : Notification.permission;
        if (permission === "granted") localStorage.setItem(KEY, "1");
      } else {
        localStorage.removeItem(KEY);
      }
    } catch {}
    notify();
  }

  return { ...status, setEnabled };
}

/** Shows a system notification for realtime notifications while hidden */
export function BrowserNotifier() {
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(
    () =>
      realtime.on("notificationReceived", (n: ApiNotification) => {
        if (!read().enabled || document.visibilityState === "visible") return;
        // Push is on → the service worker shows it (avoid doubles)
        if (pushActiveHere()) return;
        const item = toItem(n);
        try {
          const shown = new Notification(item.title, {
            body: item.body,
            icon:
              (typeof n.actorPhotoUrl === "string" && n.actorPhotoUrl) ||
              "/icon.svg",
            // Same notification id → replace instead of stacking
            tag: n.id,
          });
          shown.onclick = () => {
            window.focus();
            notificationsApi
              .markRead(n.id)
              .then(() => qc.invalidateQueries({ queryKey: qk.notifications }))
              .catch(() => {});
            if (item.href) router.push(item.href);
            shown.close();
          };
        } catch {
          // e.g. Android Chrome only allows notifications via a service worker
        }
      }),
    [router, qc],
  );

  return null;
}
