"use client";

import clsx from "clsx";
import { BriefcaseBusiness, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, type ReactNode } from "react";

export function SearchBox({
  value,
  onChange,
  label = "Search profiles",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="search" className={clsx("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted"
        aria-hidden
      />
      <input
        id={id}
        type="search"
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-full bg-fill pr-4 pl-11 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}

export function Workplace({
  children,
  className,
  iconClass,
}: {
  children: ReactNode;
  className?: string;
  iconClass?: string;
}) {
  return (
    <p
      className={clsx(
        "flex items-center gap-2 text-sm font-semibold",
        className,
      )}
    >
      <BriefcaseBusiness
        className={clsx("size-5 shrink-0 text-success", iconClass)}
        strokeWidth={1.8}
        aria-hidden
      />
      <span>{children}</span>
    </p>
  );
}

/** Back arrow — uses history when available, falls back to href.
 * `onBack` lets the page run an exit animation first; call `go()` to navigate. */
export function BackLink({
  fallback,
  className,
  label = "Go back",
  onBack,
}: {
  fallback: string;
  className?: string;
  label?: string;
  onBack?: (go: () => void) => void;
}) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        const go = () =>
          window.history.length > 1 ? router.back() : router.push(fallback);
        if (onBack) onBack(go);
        else go();
      }}
      className={clsx(
        "inline-grid size-10 place-items-center rounded-full text-ink hover:bg-fill",
        className,
      )}
    >
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12.7603 7.90625L4.66699 15.9996L12.7603 24.0929"
          strokeWidth="1.5"
          strokeMiterlimit="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          stroke="#010202"
        />
        <path
          d="M27.3336 16H4.89355"
          strokeWidth="1.5"
          strokeMiterlimit="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          stroke="#010202"
        />
      </svg>
    </Link>
  );
}

/** Rounded light panel used for main desktop content areas */
export function Panel({
  children,
  className,
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "aside";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={clsx("lg:rounded-4xl lg:bg-panel", className)} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Empty list / error message, centred in the space it's given.
 * fit="page": at least most of the screen tall; fit="parent": fills a flex
 * column (e.g. a panel that's already full height).
 */
export function EmptyState({
  children,
  tone = "fill",
  fit = "page",
  image,
  title,
  className,
}: {
  children: ReactNode;
  tone?: "fill" | "white" | "soft" | "plain";
  fit?: "page" | "parent";
  /** Illustration above the title (hidden if the file is missing) */
  image?: string;
  title?: string;
  className?: string;
}) {
  const illustrated = !!(image || title);
  return (
    <div
      className={clsx(
        "flex flex-1 flex-col items-center justify-center rounded-2xl p-6 text-center text-sm",
        illustrated ? "text-ink" : "text-muted",
        fit === "page" && "min-h-[60dvh]",
        tone === "fill" && "bg-fill",
        tone === "white" && "bg-white",
        tone === "soft" && "bg-white/60",
        className,
      )}
    >
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          width={288}
          height={288}
          className="mb-2 h-auto w-60 lg:w-72"
          onError={(e) => (e.currentTarget.style.display = "none")}
        />
      )}
      {title && (
        <h2 className="font-serif text-2xl font-semibold lg:text-[28px]">
          {title}
        </h2>
      )}
      <p className={clsx(illustrated ? "mt-2 max-w-80 lg:max-w-none" : "max-w-80")}>
        {children}
      </p>
    </div>
  );
}

/**
 * Sets the tab title once client data (e.g. a person's name) is known, so
 * the browser tab and screen readers say whose page this is.
 */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = `${title} · Afterfive`;
    return () => {
      document.title = before;
    };
  }, [title]);
}
