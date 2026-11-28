"use client";

import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuthLogo } from "@/components/brand";
import { Collage } from "./collage";

type BackProps = { backHref?: string; onBack?: () => void };

function BackButton({
  backHref,
  onBack,
  tone,
}: BackProps & { tone: "light" | "dark" }) {
  const cls = clsx(
    "grid size-8 place-items-center rounded-full transition-colors",
    tone === "light"
      ? "bg-white text-ink hover:bg-white/85"
      : "bg-fill text-ink hover:bg-[#e2e5ea]",
  );
  const icon = <ArrowLeft className="size-4" aria-hidden />;
  if (onBack)
    return (
      <button
        type="button"
        onClick={onBack}
        aria-label="Go back"
        className={cls}
      >
        {icon}
      </button>
    );
  if (backHref)
    return (
      <Link href={backHref} aria-label="Go back" className={cls}>
        {icon}
      </Link>
    );
  return null;
}

/**
 * Onboarding shell.
 * - < lg: dark header with back + wordmark, content on a white sheet.
 * - ≥ lg: brand panel on the left, white card on the right.
 */
export function AuthShell({
  children,
  hideBack,
  hideBackDesktop,
  ...back
}: BackProps & {
  children: ReactNode;
  single?: boolean;
  hideBack?: boolean;
  /** Hide the back button on tablet/desktop only (mobile keeps it). */
  hideBackDesktop?: boolean;
}) {
  const showBack = !hideBack && (back.backHref || back.onBack);
  return (
    <div className="bg-night-gradient min-h-dvh md:grid md:grid-cols-[1fr_minmax(0,1.1fr)] md:items-start md:gap-6 md:p-8 lg:grid-cols-[1fr_minmax(0,600px)] lg:gap-10 lg:p-20 lg:pr-20 xl:gap-24">
      {/* Brand panel (tablet + desktop) */}
      <aside
        className="hidden md:flex md:flex-col md:items-start md:justify-start lg:pl-[4%] xl:pl-[6%]"
        aria-label="About Afterfive"
      >
        <Link
          href="/"
          className="self-center rounded-md"
          aria-label="Afterfive home"
        >
          <AuthLogo priority className="h-8 lg:h-11" />
        </Link>
        <div className="mt-12 w-full max-w-107.5 self-center lg:mt-20">
          <Collage />
        </div>
        <p className="mt-10 self-center text-center font-serif text-[36px] leading-[1.2] font-semibold text-white lg:mt-14 lg:text-[48px]">
          Love beyond
          <br />
          the 9-to-5
        </p>
        <p className="mt-1 max-w-93 self-center text-center text-sm leading-normal text-white lg:whitespace-nowrap">
          Meet fellow 9-to-5 professionals. Every workplace is verified.
        </p>
      </aside>

      {/* Mobile header */}
      <header className="flex h-22 items-center justify-between px-4 pt-[env(safe-area-inset-top)] md:hidden">
        {showBack ? <BackButton {...back} tone="light" /> : <span />}
        <Link href="/" aria-label="Afterfive home" className="rounded-md">
          <AuthLogo className="h-5.5" />
        </Link>
      </header>

      <main
        id="main"
        className="min-h-[calc(100dvh-88px)] rounded-t-4xl bg-canvas px-4 pt-6 pb-10 md:min-h-[calc(100dvh-4rem)] md:rounded-4xl lg:min-h-[calc(100dvh-10rem)] md:p-6 md:pb-10"
      >
        {showBack && !hideBackDesktop && (
          <div className="mb-4 hidden md:block">
            <BackButton {...back} tone="dark" />
          </div>
        )}
        <div className="mx-auto w-full max-w-138 md:max-w-none">{children}</div>
      </main>
    </div>
  );
}

export function StepProgress({
  step,
  total = 6,
}: {
  step: number;
  total?: number;
}) {
  return (
    <div
      role="progressbar"
      aria-label="Sign up progress"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={step}
      aria-valuetext={`Step ${step} of ${total}`}
      className="flex gap-2 pl-4"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={clsx(
            "h-1 rounded-full transition-all",
            i < step ? "w-9.5 bg-brand" : "w-6 bg-fill",
          )}
        />
      ))}
    </div>
  );
}

export function AuthHeading({
  title,
  subtitle,
  id,
}: {
  title: string;
  subtitle: string;
  id?: string;
}) {
  return (
    <div>
      <h1
        id={id}
        tabIndex={-1}
        className="outline-none focus:outline-none focus:border-none focus-visible:outline-none font-serif text-[32px] leading-[1.2] font-bold text-ink"
      >
        {title}
      </h1>
      <p className="mt-2 font-light  text-sm outline-none focus-visible:outline-none text-muted">
        {subtitle}
      </p>
    </div>
  );
}

export function Terms({ className }: { className?: string }) {
  return (
    <p className={clsx("text-center text-[10px] text-muted", className)}>
      By continuing, you agree to Afterfive{" "}
      <Link
        href="/terms"
        className="font-semibold text-brand underline-offset-2 hover:underline"
      >
        Terms and Conditions
      </Link>{" "}
      and{" "}
      <Link
        href="/privacy"
        className="font-semibold text-brand underline-offset-2 hover:underline"
      >
        Privacy Policy.
      </Link>
    </p>
  );
}
