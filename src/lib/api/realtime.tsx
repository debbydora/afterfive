"use client";

import {
  HttpTransportType,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { appendMessage, markMineRead, type ChatMessage } from "./chats";
import { REALTIME_URL } from "./config";
import { qk } from "./query-keys";
import { getValidAccessToken } from "./refresh";
import { tokens } from "./tokens";

/**
 * SignalR hub (/hubs/realtime). Events are hints for live UI – REST stays the
 * source of truth, so caches are refetched after a reconnect.
 */
export type RealtimeEvent =
  | "messageReceived"
  | "messagesRead"
  | "notificationReceived"
  | "callIncoming"
  | "callUpdated"
  | "callSignal";

const EVENTS: RealtimeEvent[] = [
  "messageReceived",
  "messagesRead",
  "notificationReceived",
  "callIncoming",
  "callUpdated",
  "callSignal",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (payload: any) => void;

const listeners = new Map<RealtimeEvent, Set<Listener>>();
let connection: HubConnection | null = null;

/* Connection status – lets other hooks fall back to polling while down */
let connected = false;
const statusSubs = new Set<() => void>();
function setConnected(v: boolean) {
  if (connected === v) return;
  connected = v;
  statusSubs.forEach((f) => f());
}
/** True while the hub is connected (false on the server / before connecting) */
export function useRealtimeConnected() {
  return useSyncExternalStore(
    (f) => {
      statusSubs.add(f);
      return () => statusSubs.delete(f);
    },
    () => connected,
    () => false,
  );
}

export const realtime = {
  /** Subscribe to a hub event; returns the unsubscribe function */
  on(event: RealtimeEvent, fn: Listener) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(fn);
    return () => {
      listeners.get(event)?.delete(fn);
    };
  },
  /** Call a hub method, e.g. SendCallSignal(callId, type, payload) */
  async invoke(method: string, ...args: unknown[]) {
    if (connection?.state !== HubConnectionState.Connected)
      throw new Error("Not connected to the realtime service.");
    await connection.invoke(method, ...args);
  },
};

const emit = (event: RealtimeEvent, payload: unknown) =>
  listeners.get(event)?.forEach((fn) => {
    try {
      fn(payload);
    } catch (e) {
      if (process.env.NODE_ENV !== "production")
        console.error(`[realtime] ${event} handler failed`, e);
    }
  });

const noop = () => () => {};

/**
 * Keeps the hub connected while signed in to the app area, and applies the
 * chat/notification events to the query cache. Calls subscribe on their own.
 */
export function RealtimeProvider() {
  const qc = useQueryClient();
  const signedIn = useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );

  // Cache updates for chats + notifications
  useEffect(() => {
    const offs = [
      realtime.on("messageReceived", (m: ChatMessage) => {
        appendMessage(qc, { ...m, isMine: false });
        qc.invalidateQueries({ queryKey: qk.chats.list });
        qc.invalidateQueries({ queryKey: qk.notifications });
      }),
      realtime.on(
        "messagesRead",
        (e: { matchId: string; readAt: string }) => {
          markMineRead(qc, e.matchId, e.readAt);
        },
      ),
      realtime.on("notificationReceived", () => {
        qc.invalidateQueries({ queryKey: qk.notifications });
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [qc]);

  // Connection lifecycle
  useEffect(() => {
    if (!signedIn) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const conn = new HubConnectionBuilder()
      .withUrl(REALTIME_URL, {
        transport: HttpTransportType.WebSockets,
        skipNegotiation: true,
        accessTokenFactory: async () => (await getValidAccessToken()) ?? "",
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    EVENTS.forEach((e) => conn.on(e, (payload) => emit(e, payload)));
    let connectedBefore = false;
    const refetchMissed = () => {
      qc.invalidateQueries({ queryKey: qk.chats.all });
      qc.invalidateQueries({ queryKey: qk.notifications });
    };
    conn.onreconnected(() => {
      setConnected(true);
      refetchMissed();
    });
    conn.onreconnecting(() => setConnected(false));
    // Automatic reconnect gave up – start over with our own backoff
    conn.onclose(() => {
      setConnected(false);
      if (!stopped) schedule();
    });

    function schedule() {
      // Give up after a while (e.g. onboarding incomplete → hub refuses us)
      if (attempts >= 6) return;
      const delay = Math.min(60_000, 2_000 * 2 ** attempts++);
      retry = setTimeout(start, delay);
    }

    async function start() {
      if (stopped) return;
      try {
        await conn.start();
        attempts = 0;
        connection = conn;
        setConnected(true);
        // Reconnected after a drop → refetch anything missed meanwhile.
        // (Not on the first connect: the data was only just loaded.)
        if (connectedBefore) refetchMissed();
        connectedBefore = true;
      } catch {
        if (!stopped) schedule();
      }
    }

    // Back in front / back online. Phones (iOS especially) freeze the page
    // and drop the socket in the background, and the backoff above may have
    // given up meanwhile: reconnect now instead of waiting or never.
    // Still connected after a long absence → events may have been missed
    // while frozen, so refetch.
    let hiddenAt = 0;
    const wake = () => {
      if (stopped) return;
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (conn.state === HubConnectionState.Disconnected) {
        clearTimeout(retry);
        attempts = 0;
        start();
      } else if (
        conn.state === HubConnectionState.Connected &&
        hiddenAt &&
        Date.now() - hiddenAt > 10_000
      ) {
        refetchMissed();
      }
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    // iOS Home Screen apps don't always fire visibilitychange on resume
    window.addEventListener("pageshow", wake);

    // Deferred one tick: React dev mode mounts → unmounts → remounts, and the
    // cleanup below cancels this timer before a throwaway connection starts
    // (otherwise SignalR logs "Failed to start … before stop() was called").
    retry = setTimeout(start, 0);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
      clearTimeout(retry);
      if (connection === conn) connection = null;
      setConnected(false);
      conn.stop().catch(() => {});
    };
  }, [signedIn, qc]);

  return null;
}
