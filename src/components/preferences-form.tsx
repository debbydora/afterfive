"use client";

import clsx from "clsx";
import { useState, type FormEvent, type ReactNode } from "react";
import { IndustryPicker } from "@/components/ui/chips";
import { SelectField } from "@/components/ui/fields";
import type { Industry } from "@/lib/data";

export const NG_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT Abuja",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

const AGES = Array.from({ length: 48 }, (_, i) => String(i + 18));

export type Preferences = {
  interestedIn: "Men" | "Women" | "";
  min: string;
  max: string;
  state: string;
  industries: Industry[];
};

export function PreferencesFields({
  value,
  onChange,
  stateOptions = NG_STATES,
  errors = {},
}: {
  value: Preferences;
  onChange: (v: Preferences) => void;
  /** Override the state list (e.g. names from the API) */
  stateOptions?: string[];
  errors?: Partial<Record<keyof Preferences, string>>;
}) {
  const set = <K extends keyof Preferences>(k: K, v: Preferences[K]) =>
    onChange({ ...value, [k]: v });
  const minNum = Number(value.min) || 18;
  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="mb-4 text-sm text-ink">I&apos;d like to meet</legend>
        <div className="grid grid-cols-2 gap-4">
          {(["Men", "Women"] as const).map((g) => {
            const on = value.interestedIn === g;
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                onClick={() => set("interestedIn", g)}
                className={clsx(
                  "h-14 cursor-pointer hover:bg-white rounded-full border text-sm font-medium transition-colors",
                  on
                    ? "border-success bg-success-soft text-success-text"
                    : "border-subtle/70 text-ink hover:bg-fill",
                )}
              >
                {g}
              </button>
            );
          })}
        </div>
        {errors.interestedIn && (
          <p role="alert" className="mt-1.5 px-4 text-xs text-[#b42318]">
            {errors.interestedIn}
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-6 text-sm text-ink">Age Range</legend>
        <div className="grid grid-cols-2 gap-4">
          <SelectField
            label="Min"
            options={AGES}
            value={value.min}
            onChange={(e) => set("min", e.target.value)}
            error={errors.min}
          />
          <SelectField
            label="Max"
            options={AGES.filter((a) => Number(a) >= minNum)}
            value={value.max}
            onChange={(e) => set("max", e.target.value)}
            error={errors.max}
          />
        </div>
      </fieldset>
      <SelectField
        label="State"
        options={stateOptions}
        value={value.state}
        onChange={(e) => set("state", e.target.value)}
        error={errors.state}
      />
      <IndustryPicker
        value={value.industries}
        onChange={(v) => set("industries", v)}
      />
    </div>
  );
}

export function PreferencesForm({
  initial,
  onSubmit,
  submitLabel,
  header,
  stateOptions,
  validate,
  pending,
}: {
  initial?: Partial<Preferences>;
  /** Disables the submit button while saving */
  pending?: boolean;
  onSubmit: (p: Preferences) => void;
  submitLabel: string;
  header?: ReactNode;
  stateOptions?: string[];
  /** Return field errors to block submit */
  validate?: (p: Preferences) => Partial<Record<keyof Preferences, string>>;
}) {
  const [errors, setErrors] = useState<
    Partial<Record<keyof Preferences, string>>
  >({});
  const [prefs, setPrefs] = useState<Preferences>({
    interestedIn: "",
    min: "",
    max: "",
    state: "",
    industries: [],
    ...initial,
  });
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        const errs = validate?.(prefs) ?? {};
        setErrors(errs);
        if (Object.values(errs).some(Boolean)) return;
        onSubmit(prefs);
      }}
    >
      {header}
      <div className="mt-8">
        <PreferencesFields
          value={prefs}
          onChange={setPrefs}
          stateOptions={stateOptions}
          errors={errors}
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="mt-10 inline-flex h-14 w-full cursor-pointer items-center justify-center rounded-full bg-brand text-sm font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitLabel}
      </button>
    </form>
  );
}
