"use client";

import { safeInternalPath } from "@/lib/safe-url";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { OtpInput, PasswordField, TextField } from "@/components/ui/fields";
import { FormError } from "@/components/ui/form-error";
import { LoadingCard } from "@/components/ui/modal";
import { useLogin, useVerifyLogin } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import { onboardingApi } from "@/lib/api/onboarding";
import { isEmail } from "@/lib/auth";

/** Where to go after signing in (?next=/chats), only same-site paths */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  // Blocks open redirects like ?next=//evil.com or ?next=/\evil.com
  return safeInternalPath(next) ?? "/home";
}

/** Unfinished onboarding → back to the sign-up flow at the API's next step */
async function afterSignIn() {
  try {
    const status = await onboardingApi.status();
    if (!status.onboardingComplete) return "/signup";
  } catch {}
  return nextPath();
}

export function LoginForm() {
  const router = useRouter();
  const login = useLogin();
  const verify = useVerifyLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  const [formError, setFormError] = useState<string>();
  // Set when the account has 2FA on and a code was emailed
  const [challenge, setChallenge] = useState<{
    id: string;
    message: string | null;
  }>();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();

  const busy =
    login.isPending ||
    verify.isPending ||
    (login.isSuccess && !challenge) ||
    verify.isSuccess;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isEmail(email)) next.email = "Enter a valid email address";
    if (!password) next.password = "Enter your password";
    setErrors(next);
    setFormError(undefined);
    if (Object.keys(next).length) return;

    login.mutate(
      { email: email.trim(), password },
      {
        onSuccess: (r) => {
          if (r.kind === "two-factor") {
            setChallenge({ id: r.challengeId, message: r.message });
            setCode("");
          } else afterSignIn().then((p) => router.replace(p));
        },
        onError: (err) => {
          const fields = err instanceof ApiError ? err.fields : {};
          setErrors({ email: fields.email, password: fields.password });
          setFormError(
            fields.email || fields.password ? undefined : err.message,
          );
        },
      },
    );
  }

  function onVerify(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    if (code.length !== 6) return setCodeError("Enter the six digit code");
    setCodeError(undefined);
    verify.mutate(
      { challengeId: challenge.id, code },
      {
        onSuccess: () => afterSignIn().then((p) => router.replace(p)),
        onError: (err) => setCodeError(err.message),
      },
    );
  }

  if (busy)
    return (
      <LoadingCard
        label="Signing you in"
        className="min-h-[60dvh] lg:min-h-160"
      />
    );

  if (challenge)
    return (
      <form onSubmit={onVerify} noValidate aria-labelledby="tfa-title">
        <AuthHeading
          id="tfa-title"
          title="Check your inbox"
          subtitle={
            challenge.message ??
            `Enter the 6-digit code we sent to ${email.trim()}.`
          }
        />
        <div className="mt-8">
          <OtpInput value={code} onChange={setCode} />
          {codeError && (
            <p role="alert" className="mt-2 text-xs text-[#b42318]">
              {codeError}
            </p>
          )}
        </div>
        <Button type="submit" block className="mt-10">
          Verify and log in
        </Button>
        <p className="mt-6 text-center text-sm text-muted">
          Didn&apos;t get it?{" "}
          <button
            type="button"
            className="font-medium text-brand hover:underline"
            onClick={() =>
              login.mutate(
                { email: email.trim(), password },
                {
                  onSuccess: (r) =>
                    r.kind === "two-factor" &&
                    setChallenge({ id: r.challengeId, message: r.message }),
                  onError: (err) => setCodeError(err.message),
                },
              )
            }
          >
            Resend code
          </button>
          {" · "}
          <button
            type="button"
            className="font-medium text-brand hover:underline"
            onClick={() => {
              setChallenge(undefined);
              login.reset();
            }}
          >
            Use another account
          </button>
        </p>
      </form>
    );

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="login-title">
      <AuthHeading
        id="login-title"
        title="Welcome back"
        subtitle="Provide your details below"
      />
      <FormError message={formError} className="mt-6" />
      <div className="mt-8 space-y-8">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="your personal mail"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <div>
          <PasswordField
            label="Password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <div className="mt-2 flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-brand hover:underline"
            >
              Forgot Password
            </Link>
          </div>
        </div>
      </div>
      <Button type="submit" block className="mt-10">
        Log in
      </Button>
      <p className="mt-10 text-center text-sm font-medium text-ink">
        New here?{" "}
        <Link href="/signup" className="ml-1 text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
