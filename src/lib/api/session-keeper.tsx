"use client";

import { useEffect } from "react";
import { getQueryClient } from "./query-client";
import { refreshAccessToken, SessionExpiredError } from "./refresh";
import { TOKEN_KEYS, tokens } from "./tokens";

/** Refresh this long before the access token expires */
const LEAD_MS = 60_000;
/** Retry delay when a refresh fails for a temporary reason (offline, 5xx) */
const RETRY_MS = 30_000;

/**
 * Keeps the session alive while the app is open:
 * - refreshes the access token shortly before it expires
 * - refreshes when the tab becomes visible / comes back online
 * - follows sign-in / sign-out from other tabs
 */
export function SessionKeeper() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (delay?: number) => {
      clearTimeout(timer);
      if (!tokens.refresh) return;
      const exp = tokens.accessExpiresAt;
      const wait =
        delay ?? (exp ? Math.max(0, exp - Date.now() - LEAD_MS) : null);
      if (wait === null) return;
      // setTimeout overflows past ~24.8 days
      timer = setTimeout(tick, Math.min(wait, 2 ** 31 - 1));
    };

    const tick = async () => {
      if (!tokens.refresh) return;
      if (!tokens.accessExpiringSoon(LEAD_MS)) return schedule();
      try {
        await refreshAccessToken();
        schedule();
      } catch (err) {
        if (err instanceof SessionExpiredError) return signedOutElsewhere();
        schedule(RETRY_MS);
      }
    };

    const signedOutElsewhere = () => {
      clearTimeout(timer);
      getQueryClient().clear();
      const path = location.pathname;
      const isPublic = [
        "/",
        "/login",
        "/signup",
        "/forgot-password",
        "/privacy",
        "/terms",
      ].includes(path);
      if (!isPublic) location.assign(`/login?next=${encodeURIComponent(path)}`);
    };

    const onVisible = () => document.visibilityState === "visible" && tick();
    const onStorage = (e: StorageEvent) => {
      if (e.key && !TOKEN_KEYS.includes(e.key)) return;
      // Signed out in another tab
      if (!tokens.access && !tokens.refresh) return signedOutElsewhere();
      // Another tab refreshed or signed in – re-plan from the new expiry
      schedule();
    };

    tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", tick);
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", tick);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return null;
}
