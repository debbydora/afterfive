import axios, { isAxiosError } from "axios";
import { API_TIMEOUT, API_URL } from "./config";
import { tokens } from "./tokens";

export type AuthTokens = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
};

/** The refresh token was rejected – the user must sign in again */
export class SessionExpiredError extends Error {
  constructor() {
    super("Your session has expired. Please log in again.");
    this.name = "SessionExpiredError";
  }
}

let inFlight: Promise<string> | null = null;

async function callRefresh(refreshToken: string) {
  try {
    // Plain axios: skips our interceptors (no auth header, no toasts, no loops)
    const { data } = await axios.post<{ data: AuthTokens }>(
      `${API_URL}/auth/refresh`,
      { refreshToken },
      { timeout: API_TIMEOUT },
    );
    tokens.set(data.data);
    return data.data.accessToken;
  } catch (err) {
    // 400/401/403 = token invalid, expired or already used → session is over.
    // Network/5xx errors are temporary: keep the tokens and let the caller fail.
    const status = isAxiosError(err) ? err.response?.status : undefined;
    if (status && status >= 400 && status < 500 && status !== 429) {
      tokens.clear();
      throw new SessionExpiredError();
    }
    throw err;
  }
}

async function doRefresh(): Promise<string> {
  const before = tokens.refresh;
  if (!before || tokens.refreshExpired()) {
    tokens.clear();
    throw new SessionExpiredError();
  }

  const run = async () => {
    // Another tab may have refreshed while we waited for the lock. Refresh
    // tokens rotate, so re-using the old one would fail – use theirs instead.
    const current = tokens.refresh;
    if (current && current !== before && !tokens.accessExpiringSoon()) {
      return tokens.access!;
    }
    if (!current) throw new SessionExpiredError();
    return callRefresh(current);
  };

  // One refresh at a time across all open tabs
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("afterfive:token-refresh", run);
  }
  return run();
}

/**
 * Get a fresh access token. Concurrent callers in this tab share one request.
 */
export function refreshAccessToken(): Promise<string> {
  inFlight ??= doRefresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * Returns a valid access token, refreshing first if it's about to expire.
 * Returns null when signed out.
 */
export async function getValidAccessToken(): Promise<string | null> {
  if (!tokens.refresh && !tokens.access) return null;
  if (!tokens.accessExpiringSoon()) return tokens.access;
  if (!tokens.refresh) return tokens.access;
  return refreshAccessToken();
}
