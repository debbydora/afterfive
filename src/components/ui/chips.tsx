"use client";

import clsx from "clsx";
import { INDUSTRIES, type Industry } from "@/lib/data";

/** Single-select industry filter row (Home, Likes) — horizontally scrollable on small screens. */
export function FilterChips({
  value,
  onChange,
  label = "Filter by industry",
  items = ["Fintech", "Tech", "Banking", "Consulting"],
  className,
}: {
  value: Industry | "All";
  onChange: (v: Industry | "All") => void;
  label?: string;
  items?: Industry[];
  className?: string;
}) {
  const all: (Industry | "All")[] = ["All", ...items];
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx(
        "no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 lg:mx-0 lg:px-0",
        className,
      )}
    >
      {all.map((name) => {
        const active = value === name;
        const emoji = INDUSTRIES.find((i) => i.name === name)?.emoji;
        return (
          <button
            key={name}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(name)}
            className={clsx(
              "cursor-pointer inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-4 text-sm transition-colors",
              active
                ? "bg-brand px-6 text-white"
                : "bg-fill text-ink hover:bg-[#e2e5ea]",
            )}
          >
            {emoji && (
              <span aria-hidden="true" className="text-xs">
                {emoji}
              </span>
            )}
            {name}
          </button>
        );
      })}
    </div>
  );
}

/** Multi-select industries (signup preferences) */
export function IndustryPicker({
  value,
  onChange,
}: {
  value: Industry[];
  onChange: (v: Industry[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-4 text-sm text-ink">Industries they work in</legend>
      <div className="flex flex-wrap gap-4">
        {INDUSTRIES.map(({ name, emoji }) => {
          const on = value.includes(name);
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange(
                  on ? value.filter((v) => v !== name) : [...value, name],
                )
              }
              className={clsx(
                "inline-flex cursor-pointer h-14 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                on
                  ? "border-success bg-success-soft text-success-text"
                  : "border-fill bg-white text-ink hover:border-line",
              )}
            >
              <span aria-hidden="true">{emoji}</span>
              {name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function InterestDots({
  items,
  className,
  tone = "dark",
}: {
  items: string[];
  className?: string;
  tone?: "dark" | "light";
}) {
  return (
    <ul
      aria-label="Interests"
      className={clsx(
        "flex flex-wrap items-center text-[10px] font-semibold",
        tone === "light" ? "text-white" : "text-ink",
        className,
      )}
    >
      {items.map((it, i) => (
        <li key={it + i} className="flex items-center">
          {i > 0 && (
            <span
              aria-hidden="true"
              className="mx-1.5 size-1 rounded-full bg-brand"
            />
          )}
          {it}
        </li>
      ))}
    </ul>
  );
}
