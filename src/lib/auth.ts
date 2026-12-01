"use client";

import { signOut as apiSignOut } from "@/lib/api/auth";

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ends the session: revokes the refresh token and clears local tokens */
export function signOut() {
  return apiSignOut();
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/**
 * Password rules: 6+ chars, upper, lower and a number. The backend must
 * accept 6 too (it used to require 12).
 */
export const PASSWORD_MIN = 6;
export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters, with upper & lowercase letters and a number`;

/** The first rule the password fails, if any */
export function passwordError(pw: string): string | undefined {
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (!/[A-Z]/.test(pw)) return "Add an uppercase letter";
  if (!/[a-z]/.test(pw)) return "Add a lowercase letter";
  if (!/\d/.test(pw)) return "Add a number";
}

/** While typing: the failing rule, but nothing for an empty field */
export const livePasswordError = (pw: string) =>
  pw ? passwordError(pw) : undefined;

/**
 * While typing the confirmation: flag it as soon as it can no longer match
 * (a correct start of the password isn't flagged; submit checks the rest).
 */
export function liveConfirmError(pw: string, confirm: string) {
  if (!confirm || confirm === pw || pw.startsWith(confirm)) return undefined;
  return "Passwords don’t match";
}
