"use client";

import { useMutation } from "@tanstack/react-query";
import { api, http, withMeta, type AuthTokens, type Envelope } from "./client";
import { getQueryClient } from "./query-client";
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

/** Clear tokens and cached data */
export function signOut() {
  // TODO: revoke the refresh token on the server once its purpose is confirmed:
  // const refresh = tokens.refresh;
  // if (refresh) authApi.revoke(refresh).catch(() => {});
  tokens.clear();
  getQueryClient().clear();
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
