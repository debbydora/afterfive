import axios, {
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import { toast } from "sonner";
import { API_TIMEOUT, API_URL } from "./config";
import { ApiError, toApiError } from "./errors";
import {
  getValidAccessToken,
  refreshAccessToken,
  SessionExpiredError,
  type AuthTokens,
} from "./refresh";
import { tokens } from "./tokens";

export type { AuthTokens };

/** Shared axios instance – use the `api` helpers below rather than this directly */
export const http = axios.create({
  baseURL: API_URL,
  timeout: API_TIMEOUT,
  headers: { Accept: "application/json" },
});

/** Auth endpoints that don't need (and must not trigger) a token refresh */
const isPublicAuthCall = (url?: string) =>
  !!url?.startsWith("/auth/") && !url.startsWith("/auth/change-password");

// Attach the access token, refreshing it first if it's about to expire
http.interceptors.request.use(async (config) => {
  if (isPublicAuthCall(config.url)) return config;
  try {
    const token = await getValidAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  } catch (err) {
    if (err instanceof SessionExpiredError) {
      onUnauthorized();
      throw new ApiError(err.message, 401, {}, "session_expired");
    }
    // Refresh failed for a temporary reason – try with what we have
    if (tokens.access) config.headers.Authorization = `Bearer ${tokens.access}`;
  }
  return config;
});

/** Every response is wrapped as { isSuccess, message, data, error } */
export type Envelope<T> = {
  isSuccess: boolean;
  message: string | null;
  data: T;
  error: unknown;
};

/** Called when the session can't be recovered: clear cache, go to /login */
let onUnauthorized: () => void = () => {
  tokens.clear();
  if (typeof window === "undefined") return;
  const path = location.pathname;
  const publicPath = [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
    "/privacy",
    "/terms",
  ];
  if (publicPath.includes(path)) return;
  location.assign(`/login?next=${encodeURIComponent(path + location.search)}`);
};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

/** Calls that check the user's password (a 401 can mean "wrong password") */
const confirmsPassword = (c: AxiosRequestConfig) =>
  c.url === "/auth/change-password" ||
  (c.url === "/me/account" && c.method?.toLowerCase() === "delete");

declare module "axios" {
  interface AxiosRequestConfig {
    /** Don't show a toast for this request's response */
    silent?: boolean;
    /**
     * Don't show the success toast (the screen confirms it itself), but
     * still show errors
     */
    quietSuccess?: boolean;
  }
}

const canToast = (config?: AxiosRequestConfig) =>
  typeof window !== "undefined" && !config?.silent;

/* ---------- One toast for an action made of several requests ---------- */

/** Success messages held back while a grouped action runs */
let held: string[] | null = null;

/**
 * Run several API calls that the user sees as ONE action (e.g. saving
 * personal details + gender) and show one success toast when all succeed.
 * If any fails, its error shows as usual, plus the successes held back so far.
 *
 * `use`: which success message to show – the first call's or the last's –
 * or a fixed `message`.
 */
export async function withOneToast<T>(
  run: () => Promise<T>,
  opts: { use?: "first" | "last"; message?: string } = {},
): Promise<T> {
  if (held) return run(); // already inside a grouped action
  const messages: string[] = [];
  held = messages;
  try {
    const result = await run();
    held = null;
    const text =
      opts.message ??
      (opts.use === "first" ? messages[0] : messages[messages.length - 1]);
    if (text) toast.success(text, { id: text });
    return result;
  } catch (err) {
    held = null;
    // Something failed: show what did succeed, alongside the error toast
    new Set(messages).forEach((m) => toast.success(m, { id: m }));
    throw err;
  }
}

http.interceptors.response.use(
  (res) => {
    // Show the API's message for every successful response
    const msg = (res.data as Partial<Envelope<unknown>>)?.message;
    // id = message, so the same message twice doesn't stack
    if (canToast(res.config) && !res.config.quietSuccess && msg) {
      // Part of a grouped action → shown once at the end (GETs don't count)
      if (held && res.config.method?.toLowerCase() !== "get") held.push(msg);
      else toast.success(msg, { id: msg });
    }
    return res;
  },
  async (error) => {
    // Already-normalised errors (e.g. session expired in the request step)
    if (error instanceof ApiError) {
      toast.error(error.message, { id: error.message });
      return Promise.reject(error);
    }
    const original = error.config as RetryConfig | undefined;

    // Access token rejected (expired early, revoked…) → refresh once and retry
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isPublicAuthCall(original.url) &&
      tokens.refresh
    ) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return http(original);
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          onUnauthorized();
          const e = new ApiError(err.message, 401, {}, "session_expired");
          if (canToast(original)) toast.error(e.message, { id: e.message });
          return Promise.reject(e);
        }
        // Temporary refresh failure – fall through and report the original 401
      }
    } else if (
      error.response?.status === 401 &&
      !isPublicAuthCall(original?.url) &&
      // Still 401 with a freshly refreshed token on a password-confirming
      // call means the password was wrong, not that the session expired
      !(original?._retry && confirmsPassword(original))
    ) {
      // 401 with no way to refresh → signed out
      onUnauthorized();
    }
    // Show every failure (after any token refresh/retry has been tried)
    const apiError = toApiError(error);
    if (canToast(original))
      toast.error(apiError.message, { id: apiError.message });
    return Promise.reject(apiError);
  },
);

/** Typed helpers that return the envelope's `data` */
const unwrap = <T>(r: { data: Envelope<T> }) => r.data.data;

/** Like `unwrap`, but also returns the HTTP status and message (e.g. 202 for 2FA) */
export const withMeta = <T>(r: { status: number; data: Envelope<T> }) => ({
  status: r.status,
  message: r.data.message,
  data: r.data.data,
});

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    http.get<Envelope<T>>(url, config).then(unwrap),
  post: <T, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig) =>
    http.post<Envelope<T>>(url, body, config).then(unwrap),
  put: <T, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig) =>
    http.put<Envelope<T>>(url, body, config).then(unwrap),
  patch: <T, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig) =>
    http.patch<Envelope<T>>(url, body, config).then(unwrap),
  delete: <T = void>(url: string, config?: AxiosRequestConfig) =>
    http.delete<Envelope<T>>(url, config).then(unwrap),
  /** multipart/form-data upload with optional progress (0–100) */
  upload: <T>(
    url: string,
    form: FormData,
    onProgress?: (pct: number) => void,
    config?: AxiosRequestConfig,
  ) =>
    http
      .post<Envelope<T>>(url, form, {
        ...config,
        onUploadProgress: (e) =>
          e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
      })
      .then(unwrap),
};
