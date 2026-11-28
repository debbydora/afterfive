/**
 * Access/refresh token storage (localStorage, shared across tabs).
 * Expiry times come from the API (`accessTokenExpiresAt`, `refreshTokenExpiresAt`).
 */
const ACCESS = "afterfive:access-token";
const REFRESH = "afterfive:refresh-token";
const ACCESS_EXP = "afterfive:access-expires-at";
const REFRESH_EXP = "afterfive:refresh-expires-at";

export const TOKEN_KEYS = [ACCESS, REFRESH, ACCESS_EXP, REFRESH_EXP];

const isBrowser = () => typeof window !== "undefined";
const read = (k: string) => (isBrowser() ? localStorage.getItem(k) : null);
const time = (k: string) => {
  const v = read(k);
  const t = v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Expiry from the JWT `exp` claim, if the API didn't send one */
function jwtExpiry(token: string): string | undefined {
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return payload.exp ? new Date(payload.exp * 1000).toISOString() : undefined;
  } catch {
    return undefined;
  }
}

export type StoredTokens = {
  accessToken: string;
  refreshToken?: string;
  accessTokenExpiresAt?: string;
  refreshTokenExpiresAt?: string;
};

export const tokens = {
  get access() {
    return read(ACCESS);
  },
  get refresh() {
    return read(REFRESH);
  },
  /** ms timestamp, or null if unknown */
  get accessExpiresAt() {
    return time(ACCESS_EXP);
  },
  get refreshExpiresAt() {
    return time(REFRESH_EXP);
  },
  /** True if the access token is missing or expires within `skewMs` */
  accessExpiringSoon(skewMs = 60_000) {
    if (!this.access) return true;
    const exp = this.accessExpiresAt;
    return exp !== null && exp - Date.now() <= skewMs;
  },
  /** True if there's no usable refresh token */
  refreshExpired() {
    if (!this.refresh) return true;
    const exp = this.refreshExpiresAt;
    return exp !== null && exp <= Date.now();
  },
  set(t: StoredTokens) {
    if (!isBrowser()) return;
    localStorage.setItem(ACCESS, t.accessToken);
    const accessExp = t.accessTokenExpiresAt ?? jwtExpiry(t.accessToken);
    if (accessExp) localStorage.setItem(ACCESS_EXP, accessExp);
    else localStorage.removeItem(ACCESS_EXP);
    // Refresh tokens rotate – always keep the newest one
    if (t.refreshToken) localStorage.setItem(REFRESH, t.refreshToken);
    if (t.refreshTokenExpiresAt)
      localStorage.setItem(REFRESH_EXP, t.refreshTokenExpiresAt);
  },
  clear() {
    if (!isBrowser()) return;
    TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
  },
};
