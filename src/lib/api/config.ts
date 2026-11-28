export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "/api/v1";

/** Request timeout in ms */
export const API_TIMEOUT = 20_000;

/** SignalR hub (direct to the API host – WebSockets, no negotiate) */
export const REALTIME_URL =
  process.env.NEXT_PUBLIC_REALTIME_URL ?? "/hubs/realtime";
