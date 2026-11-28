"use client";

import { signOut as apiSignOut } from "@/lib/api/auth";

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ends the session: revokes the refresh token and clears local tokens */
export function signOut() {
  return apiSignOut();
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Matches the backend rules: 12+ chars, upper, lower and a number */
export const PASSWORD_HINT = "At least 12 characters, with upper & lowercase letters and a number";

export function passwordError(pw: string): string | undefined {
  if (pw.length < 12) return "Use at least 12 characters";
  if (!/[A-Z]/.test(pw)) return "Add an uppercase letter";
  if (!/[a-z]/.test(pw)) return "Add a lowercase letter";
  if (!/\d/.test(pw)) return "Add a number";
}
