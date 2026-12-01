import clsx from "clsx";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";

/** Round checkbox: grey ring, filled with the brand colour + tick when checked */
export function RoundCheckbox({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <span
      className={clsx(
        "relative inline-grid size-5 shrink-0 place-items-center",
        className,
      )}
    >
      <input
        type="checkbox"
        className="peer size-5 cursor-pointer appearance-none rounded-full border-2 border-[#d0d5dd] bg-white transition-colors checked:border-brand checked:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      <Check
        className="pointer-events-none absolute size-3 text-white opacity-0 peer-checked:opacity-100"
        strokeWidth={3}
        aria-hidden
      />
    </span>
  );
}
