"use client";

import { safeInternalPath, seg } from "@/lib/safe-url";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./client";
import { qk } from "./query-keys";
import { useRealtimeConnected } from "./realtime";
import { tokens } from "./tokens";

/* ---------- Types ---------- */

/** Raw item from GET /me/notifications – shape isn't documented, so keep it loose */
export type ApiNotification = {
  id: string;
  type?: string;
  title?: string;
  body?: string;
  message?: string;
  isRead?: boolean;
  readAt?: string | null;
  createdAt?: string;
  /** e.g. { conversationId, profileId } */
  data?: Record<string, unknown> | null;
  [k: string]: unknown;
};

export type NotificationPage = {
  items: ApiNotification[];
  nextCursor: string | null;
  hasMore: boolean;
};

export type UnreadCounts = { notifications: number; messages: number };

/** What the UI renders */
export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  time: string;
  createdAt?: string;
  unread: boolean;
  href?: string;
};

/* ---------- Endpoints ---------- */

export const notificationsApi = {
  /** GET /me/notifications?pageSize=&cursor= */
  list: (cursor?: string | null, pageSize = 20) =>
    api.get<NotificationPage>("/me/notifications", {
      params: { pageSize, ...(cursor ? { cursor } : {}) },
      silent: true,
    }),
  /** GET /me/notifications/unread-counts */
  unreadCounts: () =>
    api.get<UnreadCounts>("/me/notifications/unread-counts", { silent: true }),
  /** PUT /me/notifications/{id}/read */
  markRead: (id: string) =>
    api.put<unknown>(`/me/notifications/${id}/read`, {}, { silent: true }),
  /** PUT /me/notifications/read-all */
  markAllRead: () =>
    api.put<{ markedRead: number }>("/me/notifications/read-all", {}),
  /** DELETE /me/notifications/{id} – permanent */
  remove: (id: string) => api.delete<unknown>(`/me/notifications/${id}`),
  /** DELETE /me/notifications { notificationIds } – up to 100 per call */
  removeMany: (notificationIds: string[]) =>
    api.delete<{ deleted: number }>("/me/notifications", {
      data: { notificationIds },
    }),
  /** DELETE /me/notifications/all */
  removeAll: () => api.delete<{ deleted: number }>("/me/notifications/all"),
};

/** Splits ids into API-sized batches */
function chunk<T>(list: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/* ---------- Mapping ---------- */

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export function timeLabel(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay)
    return d
      .toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
      .replace(/\s/g, "") // "12:15 PM" → "12:15pm"
      .toLowerCase();
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

/**
 * Deep link: message/match notifications carry the matchId in `referenceId`
 * (API guide); likes go to the Likes tab; otherwise the actor's profile.
 */
function hrefFor(n: ApiNotification): string | undefined {
  const d = (n.data ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]) =>
    keys.map((k) => str(d[k]) ?? str(n[k])).find(Boolean);
  const type = (n.type ?? "").toLowerCase();
  const ref = pick("referenceId");
  if ((type === "message" || type === "match") && ref)
    return `/chats/${seg(ref)}`;
  const conversation = pick("matchId", "conversationId", "chatId");
  if (conversation) return `/chats/${seg(conversation)}`;
  if (type.includes("like")) return "/likes";
  const profile = pick("actorUserId", "profileId", "userId", "actorId");
  if (profile) return `/profile/${seg(profile)}`;
  // A link from the API: only ever a page on this site
  return safeInternalPath(n.link) ?? safeInternalPath(n.url) ?? undefined;
}

export function toItem(n: ApiNotification): NotificationItem {
  const createdAt = str(n.createdAt) ?? str(n.createdAtUtc);
  return {
    id: n.id,
    title: str(n.title) ?? "Notification",
    body: str(n.body) ?? str(n.message) ?? "",
    createdAt,
    time: timeLabel(createdAt),
    unread: n.isRead === undefined ? !n.readAt : !n.isRead,
    href: hrefFor(n),
  };
}

/* ---------- Hooks ---------- */

const listKey = [...qk.notifications, "list"] as const;
const countsKey = [...qk.notifications, "unread-counts"] as const;

type Pages = InfiniteData<NotificationPage, string | null>;

/**
 * Signed in? Always `false` on the server AND during hydration (so the
 * first client render matches the HTML), then reads the stored token.
 */
const noop = () => () => {};
function useSignedIn() {
  return useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
}

export function useNotificationList(pageSize = 20) {
  const enabled = useSignedIn();
  return useInfiniteQuery({
    queryKey: [...listKey, pageSize],
    queryFn: ({ pageParam }) => notificationsApi.list(pageParam, pageSize),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : undefined),
    enabled,
    // No polling: the realtime hub's notificationReceived/messageReceived
    // events refresh this (see lib/api/realtime.tsx)
  });
}

export function useUnreadCounts() {
  const enabled = useSignedIn();
  const live = useRealtimeConnected();
  return useQuery({
    queryKey: countsKey,
    queryFn: notificationsApi.unreadCounts,
    enabled,
    // Realtime connected → events keep this fresh, no background requests.
    // Hub down → fall back to a slow refresh + refresh when the tab returns.
    refetchInterval: live ? false : 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: !live,
  });
}

/** Optimistically flip items in every cached page */
function patchItems(
  qc: ReturnType<typeof useQueryClient>,
  fn: (n: ApiNotification) => ApiNotification,
) {
  qc.setQueriesData<Pages>({ queryKey: listKey }, (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({ ...p, items: p.items.map(fn) })),
        }
      : old,
  );
}

const read = (n: ApiNotification): ApiNotification => ({
  ...n,
  isRead: true,
  readAt: n.readAt ?? new Date().toISOString(),
});

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markRead,
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: qk.notifications });
      const prevLists = qc.getQueriesData<Pages>({ queryKey: listKey });
      const prevCounts = qc.getQueryData<UnreadCounts>(countsKey);
      patchItems(qc, (n) => (n.id === id ? read(n) : n));
      if (prevCounts)
        qc.setQueryData<UnreadCounts>(countsKey, {
          ...prevCounts,
          notifications: Math.max(0, prevCounts.notifications - 1),
        });
      return { prevLists, prevCounts };
    },
    onError: (_e, _id, ctx) => {
      ctx?.prevLists.forEach(([k, v]) => qc.setQueryData(k, v));
      if (ctx?.prevCounts) qc.setQueryData(countsKey, ctx.prevCounts);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: notificationsApi.markAllRead,
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: qk.notifications });
      const prevLists = qc.getQueriesData<Pages>({ queryKey: listKey });
      const prevCounts = qc.getQueryData<UnreadCounts>(countsKey);
      patchItems(qc, read);
      if (prevCounts)
        qc.setQueryData<UnreadCounts>(countsKey, {
          ...prevCounts,
          notifications: 0,
        });
      return { prevLists, prevCounts };
    },
    onError: (_e, _v, ctx) => {
      ctx?.prevLists.forEach(([k, v]) => qc.setQueryData(k, v));
      if (ctx?.prevCounts) qc.setQueryData(countsKey, ctx.prevCounts);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
}

/**
 * Delete notifications permanently: some ids, or "all". Removed from the
 * list straight away; restored if the API call fails.
 */
export function useDeleteNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (what: string[] | "all") => {
      if (what === "all") return notificationsApi.removeAll();
      if (what.length === 1) return notificationsApi.remove(what[0]);
      for (const ids of chunk(what, 100)) await notificationsApi.removeMany(ids);
    },
    onMutate: async (what) => {
      await qc.cancelQueries({ queryKey: qk.notifications });
      const prevLists = qc.getQueriesData<Pages>({ queryKey: listKey });
      const prevCounts = qc.getQueryData<UnreadCounts>(countsKey);
      const gone = (n: ApiNotification) => what === "all" || what.includes(n.id);
      // Unread ones among them come off the bell badge
      let unreadGone = 0;
      for (const [, data] of prevLists.slice(0, 1))
        for (const p of data?.pages ?? [])
          for (const n of p.items) if (gone(n) && !n.readAt && !n.isRead) unreadGone++;
      qc.setQueriesData<Pages>({ queryKey: listKey }, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                items: p.items.filter((n) => !gone(n)),
              })),
            }
          : old,
      );
      if (prevCounts)
        qc.setQueryData<UnreadCounts>(countsKey, {
          ...prevCounts,
          notifications:
            what === "all"
              ? 0
              : Math.max(0, prevCounts.notifications - unreadGone),
        });
      return { prevLists, prevCounts };
    },
    onError: (_e, _v, ctx) => {
      ctx?.prevLists.forEach(([k, v]) => qc.setQueryData(k, v));
      if (ctx?.prevCounts) qc.setQueryData(countsKey, ctx.prevCounts);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notifications }),
  });
}
