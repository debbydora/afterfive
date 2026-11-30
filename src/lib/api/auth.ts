"use client";

import { API_URL } from "./config";
import { forgetPushDevice } from "./push";
import { useMutation } from "@tanstack/react-query";
import { api, http, withMeta, type AuthTokens, type Envelope } from "./client";
import { getQueryClient } from "./query-client";
import { getValidAccessToken } from "./refresh";
import { tokens } from "./tokens";

/* ---------- Requests ---------- */

export type Credentials = { email: string; password: string };

/** 200 → signed in, 202 → a 2FA code was emailed and must be verified */
export type LoginResult =
  | { kind: "signed-in"; tokens: AuthTokens }
  | { kind: "two-factor"; challengeId: string; message: string | null };

export const authApi = {
  register: (body: Credentials) => api.post<AuthTokens>("/auth/register", body),

  login: async (body: Credentials): Promise<LoginResult> => {
    const res = withMeta(
      await http.post<Envelope<AuthTokens & { challengeId?: string }>>(
        "/auth/login",
        body,
      ),
    );
    if (res.status === 202 || res.data?.challengeId) {
      return {
        kind: "two-factor",
        challengeId: res.data.challengeId!,
        message: res.message,
      };
    }
    return { kind: "signed-in", tokens: res.data };
  },

  verifyLogin: (body: { challengeId: string; code: string }) =>
    api.post<AuthTokens>("/auth/login/verify", body),

  forgotPassword: (body: { email: string }) =>
    api.post<null>("/auth/forgot-password", body),

  resetPassword: (body: {
    email: string;
    token: string;
    newPassword: string;
  }) => api.post<null>("/auth/reset-password", body),

  /** The form shows its own error and success states, so no toasts */
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    api.post<null>("/auth/change-password", body, { silent: true }),

  /**
   * DELETE /me/account – confirms the password, then permanently deletes the
   * account and revokes its refresh tokens. The form shows its own errors.
   */
  deleteAccount: (password: string) =>
    api.delete<null>("/me/account", { data: { password }, silent: true }),

  revoke: (refreshToken: string) =>
    api.post<null>("/auth/revoke", { refreshToken }, { silent: true }),
};

/* ---------- Session ---------- */

export const isSignedIn = () => !!tokens.access;

/**
 * Cancel the refresh token on the server, so a copied token stops working
 * after logout. Plain fetch with the token captured now (the axios client
 * would read it after it's been cleared); keepalive survives the redirect.
 */
async function revokeSession(refreshToken: string, access: string | null) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 5000);
  try {
    await fetch(`${API_URL}/auth/revoke`, {
      method: "POST",
      keepalive: true,
      signal: timeout.signal,
      headers: {
        "Content-Type": "application/json",
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Offline / slow: the local sign-out below still happens
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sign out: forget this device for push, then cancel the session on the
 * server, then clear tokens and cached data. Resolves when done (max ~7s), so the
 * caller can show a spinner and then leave the app.
 */
export async function signOut() {
  if (typeof window === "undefined") return;
  const refreshToken = tokens.refresh;
  // A fresh access token (the stored one may have expired) for the API calls
  const access = refreshToken
    ? await getValidAccessToken().catch(() => tokens.access)
    : null;
  // The guide: drop this device's push subscription BEFORE revoking
  await forgetPushDevice(access ?? tokens.access);
  const revoked = refreshToken
    ? revokeSession(refreshToken, access)
    : Promise.resolve();
  // Signed out locally straight away, even if the server is slow
  tokens.clear();
  getQueryClient().clear();
  await revoked;
}

/* ---------- Hooks ---------- */

export function useRegister() {
  return useMutation({
    mutationFn: authApi.register,
    onSuccess: (t) => tokens.set(t),
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (r) => {
      if (r.kind === "signed-in") tokens.set(r.tokens);
    },
  });
}

export function useVerifyLogin() {
  return useMutation({
    mutationFn: authApi.verifyLogin,
    onSuccess: (t) => tokens.set(t),
  });
}

export const useForgotPassword = () =>
  useMutation({ mutationFn: authApi.forgotPassword });

export const useResetPassword = () =>
  useMutation({ mutationFn: authApi.resetPassword });

export const useChangePassword = () =>
  useMutation({ mutationFn: authApi.changePassword });

/** Deletes the account, then clears the local session */
export const useDeleteAccount = () =>
  useMutation({
    mutationFn: authApi.deleteAccount,
    onSuccess: () => signOut(),
  });
