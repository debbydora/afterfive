"use client";

import { EmptyState } from "@/components/app/bits";
import clsx from "clsx";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  meetableFor,
  PreferencesForm,
  type Preferences,
} from "@/components/preferences-form";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/fields";
import { FormError } from "@/components/ui/form-error";
import { useMyProfile } from "@/lib/api/profile";
import { LoadingModal, Modal, SuccessContent } from "@/components/ui/modal";
import { useChangePassword } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import { useBrowserNotifications } from "@/lib/api/browser-notifications";
import { IosInstallSteps } from "@/components/app/push-prompt";
import { PUSH_ENABLED, usePushNotifications } from "@/lib/api/push";
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
  type NotificationSettings,
} from "@/lib/api/notification-settings";
import {
  useDatingPreferences,
  useUpdateDatingPreferences,
  type DatingPreferences,
} from "@/lib/api/preferences";
import {
  usePrivacySettings,
  useUpdatePrivacySettings,
  type PrivacySettings,
} from "@/lib/api/privacy";
import { useReference, type ReferenceOption } from "@/lib/api/reference";
import { INDUSTRIES, type Industry } from "@/lib/data";
import {
  liveConfirmError,
  livePasswordError,
  PASSWORD_HINT,
  passwordError,
} from "@/lib/auth";

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl lg:bg-fill lg:p-4">
      <h2 className="mb-4 font-serif text-2xl font-semibold lg:text-xl">
        {title}
      </h2>
      <div className="rounded-[20px] bg-white p-4">{children}</div>
    </div>
  );
}

function Toggle({
  label,
  description,
  defaultOn,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  defaultOn?: boolean;
  /** Controlled mode */
  checked?: boolean;
  onChange?: (on: boolean) => void;
  disabled?: boolean;
}) {
  const [local, setLocal] = useState(!!defaultOn);
  const on = checked ?? local;
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line/70 py-4 last:border-0">
      <div>
        <p className="text-sm font-semibold" id={`t-${label}`}>
          {label}
        </p>
        <p className="mt-1 text-xs text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`t-${label}`}
        disabled={disabled}
        onClick={() => (onChange ? onChange(!on) : setLocal(!on))}
        className={clsx(
          "relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60",
          on ? "bg-success" : "bg-line",
        )}
      >
        <span
          aria-hidden="true"
          className={clsx(
            "absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform",
            on && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}

const TOGGLES: Record<
  string,
  { title: string; items: [string, string, boolean?][] }
> = {
  // "hide-from-colleagues": {
  //   title: "Hide From Colleagues",
  //   items: [
  //     [
  //       "Hide my profile from colleagues",
  //       "People verified at your company won’t see you",
  //       true,
  //     ],
  //   ],
  // },
  // "two-factor": {
  //   title: "Turn On 2FA",
  //   items: [
  //     [
  //       "Two-factor authentication",
  //       "Require a code sent to your email when you log in",
  //     ],
  //   ],
  // },
};

export function SettingsPanel({ slug }: { slug: string }) {
  if (slug === "dating-preferences") return <DatingPreferencesPanel />;

  if (slug === "change-password") return <ChangePassword />;

  if (slug === "notifications") return <NotificationSettingsPanel />;

  if (slug === "workplace-privacy") return <PrivacySettingsPanel />;

  const t = TOGGLES[slug];
  if (!t) return null;
  return (
    <Shell title={t.title}>
      {t.items.map(([l, d, on]) => (
        <Toggle key={l} label={l} description={d} defaultOn={on} />
      ))}
    </Shell>
  );
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** API industry id → the picker's industry (matched by name) */
const pickerIndustry = (options: ReferenceOption[], id: string) => {
  const name = options.find((o) => o.id === id)?.name;
  return name
    ? INDUSTRIES.find((i) => norm(i.name) === norm(name))?.name
    : undefined;
};

function toForm(
  p: DatingPreferences | null,
  states: ReferenceOption[],
  industries: ReferenceOption[],
): Partial<Preferences> {
  if (!p) return {};
  return {
    interestedIn: p.preferredGender === "man" ? "Men" : "Women",
    min: String(p.minimumAge),
    max: String(p.maximumAge),
    state: states.find((s) => s.id === p.stateId)?.name ?? "",
    industries: (p.preferredIndustryIds ?? [])
      .map((id) => pickerIndustry(industries, id))
      .filter((x): x is Industry => !!x),
  };
}

/** Mirrors the PreferencesForm layout while it loads */
function PreferencesSkeleton() {
  const bar = "rounded-full bg-fill";
  return (
    <div
      className="animate-pulse space-y-8 pt-8 motion-reduce:animate-none"
      aria-busy="true"
      aria-label="Loading dating preferences"
    >
      <div>
        <div className={clsx(bar, "mb-4 h-4 w-28")} />
        <div className="grid grid-cols-2 gap-4">
          <div className={clsx(bar, "h-14")} />
          <div className={clsx(bar, "h-14")} />
        </div>
      </div>
      <div>
        <div className={clsx(bar, "mb-6 h-4 w-20")} />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-14 rounded-2xl bg-fill" />
          <div className="h-14 rounded-2xl bg-fill" />
        </div>
      </div>
      <div className="h-14 rounded-2xl bg-fill" />
      <div>
        <div className={clsx(bar, "mb-4 h-4 w-40")} />
        <div className="flex flex-wrap gap-4">
          {[24, 20, 28, 22, 30, 26].map((w) => (
            <div
              key={w}
              className={clsx(bar, "h-14")}
              style={{ width: `${w * 4}px` }}
            />
          ))}
        </div>
      </div>
      <div className={clsx(bar, "mt-10 h-14")} />
    </div>
  );
}

function DatingPreferencesPanel() {
  const prefs = useDatingPreferences();
  // Only the opposite gender can be chosen
  const me = useMyProfile();
  const only = meetableFor(me.data?.gender);
  const update = useUpdateDatingPreferences();
  const states = useReference("states");
  const industries = useReference("industries");
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string>();

  const failed = [prefs, states, industries].find((q) => q.isError);
  const ready = prefs.isSuccess && states.data && industries.data;

  function submit(p: Preferences) {
    if (!states.data || !industries.data) return;
    setFormError(undefined);
    const saved = prefs.data;
    const opts = industries.data;
    // Keep saved industries the picker can't show, so a save doesn't drop them
    const hidden = (saved?.preferredIndustryIds ?? []).filter(
      (id) => !pickerIndustry(opts, id),
    );
    const picked = p.industries
      .map((n) => opts.find((o) => norm(o.name) === norm(n))?.id)
      .filter((x): x is string => !!x);
    update.mutate(
      {
        // PUT replaces everything – carry over the fields not edited here
        ...saved,
        preferredGender: p.interestedIn === "Men" ? "man" : "woman",
        minimumAge: Number(p.min),
        maximumAge: Number(p.max),
        stateId: states.data.find((s) => s.name === p.state)?.id ?? "",
        preferredIndustryIds: [...new Set([...hidden, ...picked])],
      },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setFormError(e.message),
      },
    );
  }

  return (
    <Shell title="Dating Preferences">
      {failed && !ready ? (
        <EmptyState tone="plain">
          We couldn’t load your dating preferences.{" "}
          <button
            type="button"
            onClick={() => {
              if (prefs.isError) prefs.refetch();
              if (states.isError) states.refetch();
              if (industries.isError) industries.refetch();
            }}
            className="cursor-pointer font-medium text-brand hover:underline"
          >
            Try again
          </button>
        </EmptyState>
      ) : !ready ? (
        <PreferencesSkeleton />
      ) : (
        <PreferencesForm
          // Re-seed the form whenever the saved preferences change
          key={prefs.dataUpdatedAt}
          submitLabel="Save Changes"
          pending={update.isPending}
          initial={toForm(prefs.data, states.data!, industries.data!)}
          only={only}
          stateOptions={states.data!.map((s) => s.name)}
          header={<FormError message={formError} />}
          validate={(p) => ({
            interestedIn: p.interestedIn
              ? undefined
              : "Choose who you’d like to meet",
            min: p.min ? undefined : "Required",
            max: !p.max
              ? "Required"
              : Number(p.max) < Number(p.min)
                ? "Must be at least the minimum age"
                : undefined,
            state: p.state ? undefined : "Select your state",
          })}
          onSubmit={submit}
        />
      )}
      <LoadingModal open={update.isPending} label="Saving changes" />
      <Modal
        open={done}
        onClose={() => setDone(false)}
        labelledBy="prefs-ok-title"
        className="max-w-100"
      >
        <div className="rounded-3xl bg-canvas">
          <SuccessContent
            titleId="prefs-ok-title"
            message="changes saved successfully"
            action="Okay"
            onAction={() => setDone(false)}
          />
        </div>
      </Modal>
    </Shell>
  );
}

const NOTIFICATION_TOGGLES: [keyof NotificationSettings, string, string][] = [
  [
    "newMessages",
    "New messages",
    "Get notified when a match sends you a message",
  ],
  ["likes", "New likes", "Know when someone likes your profile"],
  ["matches", "New matches", "Know when you and someone like each other"],
  ["profileTips", "Profile tips", "Tips to help your profile stand out"],
];

function NotificationSettingsPanel() {
  const settings = useNotificationSettings();
  const update = useUpdateNotificationSettings();
  const data = settings.data;

  return (
    <Shell title="Notifications">
      {settings.isError && !data ? (
        <EmptyState tone="plain">
          We couldn’t load your notification settings.{" "}
          <button
            type="button"
            onClick={() => settings.refetch()}
            className="cursor-pointer font-medium text-brand hover:underline"
          >
            Try again
          </button>
        </EmptyState>
      ) : (
        <div aria-busy={!data}>
          {NOTIFICATION_TOGGLES.map(([k, label, description]) => (
            <Toggle
              key={k}
              label={label}
              description={description}
              checked={data?.[k] ?? false}
              disabled={!data}
              onChange={(on) => data && update.mutate({ ...data, [k]: on })}
            />
          ))}
        </div>
      )}
      <BrowserNotificationsToggle />
    </Shell>
  );
}

/** Per-device opt-in for system notifications while the tab is in the background */
/** Web Push (when switched on), else in-tab browser notifications */
function BrowserNotificationsToggle() {
  return PUSH_ENABLED ? <PushToggle /> : <InTabNotificationsToggle />;
}

function PushToggle() {
  const push = usePushNotifications();
  if (push.support === "unsupported") return null;
  // Server has push switched off → offer in-tab notifications instead
  if (push.support === "unavailable") return <InTabNotificationsToggle />;
  const blocked = push.permission === "denied";
  return (
    <div className="border-t border-line/70">
      {push.support === "ios-needs-install" ? (
        <div className="py-4">
          <p className="text-sm font-semibold">Notifications on this device</p>
          <p className="mt-1 text-xs text-muted">
            On iPhone and iPad, notifications work once Afterfive is on your
            Home Screen:
          </p>
          <IosInstallSteps className="mt-1.5" />
        </div>
      ) : (
        <Toggle
          label="Notifications on this device"
          description={
            blocked
              ? "Blocked for this site. Allow notifications in your browser settings to turn this on."
              : "Get messages, likes, matches and calls on this device, even when Afterfive isn’t open"
          }
          checked={push.enabled}
          disabled={blocked || push.busy || !push.settled}
          onChange={push.setEnabled}
        />
      )}
      {push.error && (
        <p role="alert" className="pb-3 text-xs text-[#b42318]">
          {push.error}
        </p>
      )}
    </div>
  );
}

function InTabNotificationsToggle() {
  const browser = useBrowserNotifications();
  if (!browser.supported) return null;
  const blocked = browser.permission === "denied";
  return (
    <div className="border-t border-line/70">
      <Toggle
        label="Browser notifications"
        description={
          blocked
            ? "Blocked for this site. Allow notifications in your browser settings to turn this on."
            : "Get alerts on this device when Afterfive is open in another tab"
        }
        checked={browser.enabled}
        disabled={blocked}
        onChange={browser.setEnabled}
      />
    </div>
  );
}

const PRIVACY_TOGGLES: [keyof PrivacySettings, string, string][] = [
  ["showJobTitle", "Show job title", "Display your role on your profile"],
  [
    "incognito",
    "Incognito mode",
    "Only people you’ve liked can see your profile",
  ],
  [
    "readReceipts",
    "Read receipts",
    "Let matches see when you’ve read their messages",
  ],
];

function PrivacySettingsPanel() {
  const settings = usePrivacySettings();
  const update = useUpdatePrivacySettings();
  const data = settings.data;

  return (
    <Shell title="Workplace & Privacy">
      {settings.isError && !data ? (
        <EmptyState tone="plain">
          We couldn’t load your privacy settings.{" "}
          <button
            type="button"
            onClick={() => settings.refetch()}
            className="cursor-pointer font-medium text-brand hover:underline"
          >
            Try again
          </button>
        </EmptyState>
      ) : (
        <div aria-busy={!data}>
          {PRIVACY_TOGGLES.map(([k, label, description]) => (
            <Toggle
              key={k}
              label={label}
              description={description}
              checked={data?.[k] ?? false}
              disabled={!data}
              onChange={(on) => data && update.mutate({ ...data, [k]: on })}
            />
          ))}
          <Toggle
            label="Hidden from colleagues"
            description="People verified at your company never see you. This is always on."
            checked
            disabled
          />
        </div>
      )}
    </Shell>
  );
}

function ChangePassword() {
  const change = useChangePassword();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string>();
  const [done, setDone] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const n: Record<string, string | undefined> = {};
    if (!cur) n.cur = "Enter your current password";
    n.pw = passwordError(pw);
    if (!n.pw && pw === cur) n.pw = "Choose a password you haven’t used here";
    if (confirm !== pw || !confirm) n.confirm = "Passwords don’t match";
    setErr(n);
    if (Object.values(n).some(Boolean)) return;
    change.mutate(
      { currentPassword: cur, newPassword: pw },
      {
        onSuccess: () => {
          setCur("");
          setPw("");
          setConfirm("");
          setDone(true);
        },
        onError: (error) => {
          const f = error instanceof ApiError ? error.fields : {};
          if (f.currentPassword || f.newPassword) {
            setErr({ cur: f.currentPassword, pw: f.newPassword });
          } else setFormError(error.message);
        },
      },
    );
  }
  return (
    <Shell title="Change Password">
      {/* Full width on phones and tablets; a centred column on large screens */}
      <form
        onSubmit={submit}
        noValidate
        className="mx-auto w-full space-y-8 pt-2 lg:max-w-2xl"
      >
        <FormError message={formError} />
        <PasswordField
          label="Current Password"
          autoComplete="current-password"
          required
          value={cur}
          onChange={(e) => setCur(e.target.value)}
          error={err.cur}
        />
        <PasswordField
          label="New Password"
          autoComplete="new-password"
          required
          hint={PASSWORD_HINT}
          value={pw}
          onChange={(e) => {
            setPw(e.target.value);
            setErr((x) => ({ ...x, pw: undefined }));
          }}
          // Checked as you type; submit/API errors until the next edit
          error={livePasswordError(pw) ?? err.pw}
        />
        <PasswordField
          label="Confirm Password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setErr((x) => ({ ...x, confirm: undefined }));
          }}
          error={liveConfirmError(pw, confirm) ?? err.confirm}
        />
        <div className="flex justify-center">
          <Button type="submit" disabled={change.isPending}>
            Save Changes
          </Button>
        </div>
      </form>
      <LoadingModal open={change.isPending} label="Updating password" />
      <Modal
        open={done}
        onClose={() => setDone(false)}
        labelledBy="pw-ok-title"
        className="max-w-100"
      >
        <div className="rounded-3xl bg-canvas">
          <SuccessContent
            titleId="pw-ok-title"
            message="password changed successfully"
            action="Okay"
            onAction={() => setDone(false)}
          />
        </div>
      </Modal>
    </Shell>
  );
}
