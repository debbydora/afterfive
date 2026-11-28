"use client";

import clsx from "clsx";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

type FieldShellProps = {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
  labelBg?: string;
};

function FieldShell({
  id,
  label,
  required,
  hint,
  error,
  children,
  className,
  labelBg = "bg-white",
}: FieldShellProps) {
  return (
    <div className={clsx("relative", className)}>
      <label
        htmlFor={id}
        className={clsx(
          "pointer-events-none absolute -top-2 outline-none left-4 z-10 px-1 text-xs leading-4 text-muted",
          labelBg,
        )}
      >
        {label}
        {required && (
          <span className="text-brand" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 px-4 text-xs text-[#b42318]"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 px-4 text-[10px] text-ink">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** The message shown under the field (error replaces the hint) */
const describedBy = (id: string, error?: unknown, hint?: unknown) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

const inputBase =
  "h-14 w-full rounded-full border border-subtle/70 bg-transparent px-4 text-sm text-ink placeholder:text-subtle outline-none transition-colors focus:border-brand focus-visible:outline-none aria-[invalid=true]:border-[#d92d20]";

type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  hint?: ReactNode;
  error?: string;
  labelBg?: string;
};

export function TextField({
  label,
  hint,
  error,
  required,
  className,
  labelBg,
  ...props
}: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      hint={hint}
      error={error}
      className={className}
      labelBg={labelBg}
    >
      <input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={inputBase}
        {...props}
      />
    </FieldShell>
  );
}

export function PasswordField({
  label,
  hint,
  error,
  required,
  className,
  ...props
}: TextFieldProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      hint={hint}
      error={error}
      className={className}
    >
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={clsx(inputBase, "pr-12")}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-fill"
        >
          {show ? (
            <EyeOff className="size-5" aria-hidden />
          ) : (
            <Eye className="size-5" aria-hidden />
          )}
        </button>
      </div>
    </FieldShell>
  );
}

type SelectFieldProps = Omit<ComponentProps<"select">, "id"> & {
  label: string;
  options: (string | { value: string; label: string })[];
  placeholder?: string;
  error?: string;
};

export function SelectField({
  label,
  options,
  placeholder = "",
  required,
  className,
  error,
  ...props
}: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell
      id={id}
      label={label}
      required={required}
      error={error}
      className={className}
    >
      <div className="relative">
        <select
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          className={clsx(inputBase, "appearance-none pr-10")}
          {...props}
        >
          <option value="">{placeholder}</option>
          {options.map((o) => {
            const v = typeof o === "string" ? { value: o, label: o } : o;
            return (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            );
          })}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted"
          aria-hidden
        />
      </div>
    </FieldShell>
  );
}

type TextAreaProps = Omit<ComponentProps<"textarea">, "id"> & {
  label: string;
  maxLength: number;
  value: string;
};

export function TextArea({
  label,
  maxLength,
  value,
  className,
  ...props
}: TextAreaProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} className={className}>
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        rows={3}
        aria-describedby={`${id}-count`}
        className="block min-h-26 w-full resize-none rounded-3xl border border-subtle/70 bg-transparent px-4 pt-4 pb-7 text-sm leading-relaxed text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
        {...props}
      />
      <span
        id={`${id}-count`}
        className="pointer-events-none absolute right-4 bottom-3 text-[10px] text-muted"
      >
        <span className="sr-only">Characters used: </span>
        {value.length}/{maxLength}
      </span>
    </FieldShell>
  );
}

/** Six-box one-time-code input with paste + keyboard navigation */
export function OtpInput({
  length = 6,
  value,
  onChange,
  label = "Verification code",
}: {
  length?: number;
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const chars = Array.from({ length }, (_, i) => value[i] ?? "");

  const setAt = (i: number, ch: string) => {
    const next = chars.slice();
    next[i] = ch;
    onChange(next.join("").slice(0, length));
  };

  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex gap-2.5">
        {chars.map((c, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            pattern="[0-9]*"
            maxLength={1}
            aria-label={`Digit ${i + 1} of ${length}`}
            value={c}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, "").slice(-1);
              setAt(i, d);
              if (d && i < length - 1) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !chars[i] && i > 0)
                refs.current[i - 1]?.focus();
              if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
              if (e.key === "ArrowRight" && i < length - 1)
                refs.current[i + 1]?.focus();
            }}
            onPaste={(e) => {
              const digits = e.clipboardData
                .getData("text")
                .replace(/\D/g, "")
                .slice(0, length);
              if (digits) {
                e.preventDefault();
                onChange(digits);
                refs.current[Math.min(digits.length, length - 1)]?.focus();
              }
            }}
            className={clsx(
              "h-15 w-full min-w-0 flex-1 rounded-3xl border bg-transparent text-center text-xl font-medium text-ink outline-none transition-colors sm:text-2xl",
              c ? "border-success" : "border-subtle/70 focus:border-ink",
            )}
          />
        ))}
      </div>
    </fieldset>
  );
}
