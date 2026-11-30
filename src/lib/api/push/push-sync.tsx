"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PUSH_ENABLED, support } from "./device";
import { initOnce } from "./use-push-notifications";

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
      import("../calls")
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

    initOnce();

    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
