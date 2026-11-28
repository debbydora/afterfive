"use client";

/**
 * API errors are already shown as toasts by the API client
 * (src/lib/api/client.ts), so this renders nothing. Kept so forms can still
 * pass non-API messages without changes.
 */
export function FormError(_: { message?: string | null; className?: string }) {
  return null;
}
