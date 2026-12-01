"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthHeading, AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { FormError } from "@/components/ui/form-error";
import { LoadingCard } from "@/components/ui/modal";
import { useForgotPassword, useResetPassword } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";
import {
  isEmail,
  liveConfirmError,
  livePasswordError,
  PASSWORD_HINT,
  passwordError,
} from "@/lib/auth";

type Step = "email" | "reset" | "done";

export function ForgotFlow() {
  const router = useRouter();
  const forgot = useForgotPassword();
  const reset = useResetPassword();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string>();
  const [sentMessage, setSentMessage] = useState<string>();

  // Opened from the reset email: /forgot-password?email=…&token=…
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("token");
    if (t) {
      setToken(t);
      setEmail(q.get("email") ?? "");
      setStep("reset");
    }
  }, []);

  const loading = forgot.isPending || reset.isPending;

  function submitEmail(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    if (!isEmail(email))
      return setErrors({ email: "Enter a valid email address" });
    setErrors({});
    forgot.mutate(
      { email: email.trim() },
      {
        onSuccess: () => {
          setSentMessage(
            `If an account exists for ${email.trim()}, we’ve sent a reset code to it.`,
          );
          setStep("reset");
        },
        onError: (err) => {
          const f = err instanceof ApiError ? err.fields : {};
          if (f.email) setErrors({ email: f.email });
          else setFormError(err.message);
        },
      },
    );
  }

  function submitReset(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const next: Record<string, string | undefined> = {
      email: isEmail(email) ? undefined : "Enter a valid email address",
      token: token.trim() ? undefined : "Enter the code from your email",
      newPassword: passwordError(pw),
      confirm: confirm && confirm === pw ? undefined : "Passwords don’t match",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    reset.mutate(
      { email: email.trim(), token: token.trim(), newPassword: pw },
      {
        onSuccess: () => setStep("done"),
        onError: (err) => {
          const f = err instanceof ApiError ? err.fields : {};
          setErrors({ email: f.email, token: f.token, newPassword: f.newPassword });
          if (!f.email && !f.token && !f.newPassword) setFormError(err.message);
        },
      },
    );
  }

  return (
    <AuthShell
      hideBack={loading || step === "done"}
      onBack={step === "reset" ? () => setStep("email") : undefined}
      backHref={step === "email" ? "/login" : undefined}
    >
      {loading ? (
        <LoadingCard
          label="Please wait"
          className="min-h-[60dvh] lg:min-h-160"
        />
      ) : step === "email" ? (
        <form onSubmit={submitEmail} noValidate>
          <AuthHeading
            title="Forgot password"
            subtitle="Use the personal email you signed up with."
          />
          <FormError message={formError} className="mt-6" />
          <TextField
            className="mt-8"
            label="Personal email"
            type="email"
            autoComplete="email"
            placeholder="your personal mail"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
          />
          <Button type="submit" block className="mt-10">
            Send reset code
          </Button>
        </form>
      ) : step === "reset" ? (
        <form onSubmit={submitReset} noValidate>
          <AuthHeading
            title="Reset Password"
            subtitle={
              sentMessage ?? "Set a new password to get back to Afterfive."
            }
          />
          <FormError message={formError} className="mt-6" />
          <div className="mt-8 space-y-8">
            {/* Email is needed by the API; only asked when we don't have it */}
            {!isEmail(email) && (
              <TextField
                label="Personal email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />
            )}
            <TextField
              label="Reset code"
              autoComplete="one-time-code"
              placeholder="Paste the code from your email"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              error={errors.token}
            />
            <PasswordField
              label="New Password"
              autoComplete="new-password"
              required
              hint={PASSWORD_HINT}
              value={pw}
              onChange={(e) => {
                setPw(e.target.value);
                setErrors((er) => ({ ...er, newPassword: undefined }));
              }}
              // Checked as you type; submit/API errors until the next edit
              error={livePasswordError(pw) ?? errors.newPassword}
            />
            <PasswordField
              label="Confirm Password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setErrors((er) => ({ ...er, confirm: undefined }));
              }}
              error={liveConfirmError(pw, confirm) ?? errors.confirm}
            />
          </div>
          <Button type="submit" block className="mt-10">
            Submit
          </Button>
          <p className="mt-6 text-center text-sm text-muted">
            Didn&apos;t get it?{" "}
            <button
              type="button"
              className="font-medium text-brand hover:underline"
              onClick={() =>
                isEmail(email) &&
                forgot.mutate(
                  { email: email.trim() },
                  { onError: (err) => setFormError(err.message) },
                )
              }
            >
              Resend code
            </button>
          </p>
        </form>
      ) : (
        <div
          role="status"
          className="flex min-h-[60dvh] flex-col items-center justify-center text-center lg:min-h-160"
        >
          <Image
            src="/success.png"
            alt=""
            width={196}
            height={196}
            className="size-40 sm:size-48"
          />
          <h1 className="mt-6 text-2xl font-semibold">Password reset</h1>
          <p className="mt-2 text-sm">
            Your new password is ready. You can log in.
          </p>
          <Button block className="mt-10" onClick={() => router.push("/login")}>
            Log in
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
