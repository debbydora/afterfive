"use client";

import clsx from "clsx";
import { BellRing, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PUSH_ENABLED, usePushNotifications } from "@/lib/api/push";

/**
 * "Soft prompt" for push notifications on the home feed.
 *
 * Browsers only show their real "Allow notifications?" prompt after a tap
 * (iOS requires it; Chrome quietly blocks sites that prompt on load), and a
 * "Block" can't be asked again – so we explain first and only fire the real
 * prompt from "Turn on".
 *
 * Hidden when push is already on, blocked, unsupported, switched off on the
 * server, or recently dismissed. On iPhone/iPad in a Safari tab it shows the
 * "Add to Home Screen" tip instead (push only works from the installed app).
 */

const DISMISS_KEY = "afterfive:push-prompt-dismissed-until";
const DAY = 24 * 60 * 60 * 1000;
const SNOOZE_DAYS = 7; // "Not now"
const IOS_TIP_DAYS = 30; // "Got it" on the Add-to-Home-Screen tip

/**
 * iPhone/iPad: push only works from the Home Screen app. The Share icon sits
 * in the address bar in Chrome, and in the toolbar (or under •••) in Safari.
 */
export function IosInstallSteps({ className }: { className?: string }) {
  const share = (
    <Share
      className="inline size-3.5 -translate-y-px text-ink"
      aria-label="Share"
    />
  );
  return (
    <ol
      className={clsx(
        "list-decimal space-y-0.5 pl-4 text-xs text-muted",
        className,
      )}
    >
      <li>
        Tap the Share icon {share}: next to the address in Chrome, or in the
        toolbar (or under •••) in Safari.
      </li>
      <li>Choose “Add to Home Screen”, then “Add”.</li>
      <li>Open Afterfive from the new icon and turn notifications on.</li>
    </ol>
  );
}

function dismissedNow() {
  const until = Number(localStorage.getItem(DISMISS_KEY));
  return Number.isFinite(until) && until > Date.now();
}

export function PushPrompt({ className }: { className?: string }) {
  const push = usePushNotifications();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => setDismissed(dismissedNow()), []);

  const snooze = (days: number) => {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + days * DAY));
    setDismissed(true);
  };

  // Only once it's certain push is off here – not while the silent
  // re-subscribe after login is still running
  if (!PUSH_ENABLED || !push.settled || dismissed) return null;
  if (push.enabled || push.permission === "denied") return null;
  if (push.support === "unsupported" || push.support === "unavailable")
    return null;

  const ios = push.support === "ios-needs-install";

  return (
    <aside
      aria-labelledby="push-prompt-title"
      className={clsx(
        "relative flex gap-3 rounded-3xl bg-brand-soft p-4 pr-10",
        className,
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand">
        <BellRing className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="push-prompt-title" className="text-sm font-semibold text-ink">
          Don’t miss a match or message
        </h2>
        {ios ? (
          <>
            <p className="mt-1 text-xs text-muted">
              On iPhone, notifications work once Afterfive is on your Home
              Screen:
            </p>
            <IosInstallSteps className="mt-1.5" />
          </>
        ) : (
          <p className="mt-1 text-xs text-muted">
            Get likes, matches, messages and calls on this device, even when
            Afterfive is closed.
          </p>
        )}
        {push.error && (
          <p role="alert" className="mt-2 text-xs text-[#b42318]">
            {push.error}
          </p>
        )}
        <div className="mt-3 flex gap-2">
          {ios ? (
            <Button size="sm" onClick={() => snooze(IOS_TIP_DAYS)}>
              Got it
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                disabled={push.busy}
                onClick={() => push.setEnabled(true)}
              >
                {push.busy ? "Turning on…" : "Turn on"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => snooze(SNOOZE_DAYS)}
              >
                Not now
              </Button>
            </>
          )}
        </div>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => snooze(ios ? IOS_TIP_DAYS : SNOOZE_DAYS)}
        className="absolute top-3 right-3 grid size-7 cursor-pointer place-items-center rounded-full text-muted hover:bg-white/70"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
