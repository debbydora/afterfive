import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "dark" | "soft" | "muted" | "outline" | "ghost";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-offset-2";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand",
  dark: "bg-ink text-white hover:bg-black/80",
  soft: "bg-brand-soft text-ink hover:bg-brand-tint/60",
  muted: "bg-fill text-ink hover:bg-[#e2e5ea]",
  outline: "border border-brand text-ink bg-white hover:bg-brand-soft",
  ghost: "text-ink hover:bg-fill",
};

const sizes = {
  lg: "h-14 px-6 text-base",
  md: "h-12 px-5 text-sm",
  sm: "h-10 px-4 text-sm",
};

type Common = { variant?: Variant; size?: keyof typeof sizes; block?: boolean };

export function Button({
  variant = "primary",
  size = "lg",
  block,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & Common) {
  return (
    <button
      type={type}
      className={clsx(
        base,
        variants[variant],
        sizes[size],
        block && "w-full",
        "cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = "primary",
  size = "lg",
  block,
  className,
  ...props
}: ComponentProps<typeof Link> & Common) {
  return (
    <Link
      className={clsx(
        base,
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
}
