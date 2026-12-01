"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { api } from "./client";
import { useDebounced } from "./discovery";
import { closePushNotifications } from "./push";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

/* ---------- Types (API guide → "Chats and file sharing") ---------- */

export type Attachment = {
  id: string;
  url: string;
  contentType: string;
  width: number | null;
  height: number | null;
};

export type ChatMessage = {
  id: string;
  matchId: string;
  senderUserId: string;
  isMine: boolean;
  body: string | null;
  attachments: Attachment[];
  createdAt: string;
  readAt: string | null;
  /** Client-only: optimistic message not yet confirmed by the server */
  pending?: boolean;
};

export type ChatSummary = {
  matchId: string;
  userId: string;
  firstName: string;
  age: number | null;
  primaryPhotoUrl: string | null;
  industryName: string | null;
  lastMessage: {
    id: string;
    senderUserId: string;
    preview: string | null;
    hasAttachments: boolean;
    createdAt: string;
    /** Not in the API guide yet – used if the API adds it */
    readAt?: string | null;
  } | null;
  unreadCount: number;
  matchedAt: string;
};

export type Page<T> = { items: T[]; nextCursor: string | null; hasMore: boolean };

type MessagePages = InfiniteData<Page<ChatMessage>, string | null>;
type ChatPages = InfiniteData<Page<ChatSummary>, string | null>;

/* ---------- Endpoints ---------- */

export const chatsApi = {
  /** GET /chats?pageSize&cursor&search */
  list: (
    search: string | undefined,
    cursor?: string | null,
    pageSize = 20,
    industryId?: string,
  ) =>
    api.get<Page<ChatSummary>>("/chats", {
      params: {
        pageSize,
        ...(cursor ? { cursor } : {}),
        ...(search ? { search } : {}),
        ...(industryId ? { industryId } : {}),
      },
      silent: true,
    }),
  /** GET /chats/{matchId} – thread header (same shape as a list item) */
  get: (matchId: string) =>
    api.get<ChatSummary>(`/chats/${matchId}`, { silent: true }),
  /** GET /chats/{matchId}/messages – newest first; nextCursor = older */
  messages: (matchId: string, cursor?: string | null, pageSize = 30) =>
    api.get<Page<ChatMessage>>(`/chats/${matchId}/messages`, {
      params: { pageSize, ...(cursor ? { cursor } : {}) },
      silent: true,
    }),
  /** POST /chats/{matchId}/messages – text (≤2000) and/or 1–5 attachments */
  send: (matchId: string, body: { body: string; attachmentIds: string[] }) =>
    // Silent: the message appearing in the thread is the confirmation
    api.post<ChatMessage>(`/chats/${matchId}/messages`, body, { silent: true }),
  /** POST /chats/{matchId}/attachments – JPEG/PNG/WebP ≤10 MB */
  uploadAttachment: (matchId: string, file: Blob, name = "photo.jpg") => {
    const form = new FormData();
    form.append("file", file, name);
    // Silent: the photo preview in the composer is the confirmation
    return api.upload<Attachment>(
      `/chats/${matchId}/attachments`,
      form,
      undefined,
      { silent: true },
    );
  },
  /** PUT /chats/{matchId}/read – also clears that chat's message notifications */
  markRead: (matchId: string) =>
    api.put<unknown>(`/chats/${matchId}/read`, {}, { silent: true }),
  /** DELETE /chats/{matchId}/messages – clears the chat for me only */
  clear: (matchId: string) => api.delete<unknown>(`/chats/${matchId}/messages`),
  /** DELETE /chats { matchIds } – clears up to 50 chats for me only */
  clearMany: (matchIds: string[]) =>
    api.delete<{ cleared: number }>("/chats", { data: { matchIds } }),
};

/* ---------- Cache helpers (also used by the realtime hub) ---------- */

const messagesKey = qk.chats.messages;

/** Add a message to the newest page of a loaded thread (no duplicates) */
export function appendMessage(qc: QueryClient, msg: ChatMessage) {
  qc.setQueryData<MessagePages>(messagesKey(msg.matchId), (old) => {
    if (!old?.pages.length) return old;
    if (old.pages.some((p) => p.items.some((m) => m.id === msg.id)))
      return old;
    const [first, ...rest] = old.pages;
    return {
      ...old,
      pages: [{ ...first, items: [msg, ...first.items] }, ...rest],
    };
  });
}

function patchMessages(
  qc: QueryClient,
  matchId: string,
  fn: (m: ChatMessage) => ChatMessage | null,
) {
  qc.setQueryData<MessagePages>(messagesKey(matchId), (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            items: p.items
              .map(fn)
              .filter((m): m is ChatMessage => m !== null),
          })),
        }
      : old,
  );
}

/** The other person read my messages up to `readAt` */
export function markMineRead(qc: QueryClient, matchId: string, readAt: string) {
  patchMessages(qc, matchId, (m) =>
    m.isMine && !m.readAt && !m.pending && m.createdAt <= readAt
      ? { ...m, readAt }
      : m,
  );
  // Chat list: my last message there is now read too
  qc.setQueriesData<ChatPages>({ queryKey: qk.chats.list }, (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            items: p.items.map((c) =>
              c.matchId === matchId &&
              c.lastMessage &&
              isMineInList(c) &&
              c.lastMessage.createdAt <= readAt
                ? { ...c, lastMessage: { ...c.lastMessage, readAt } }
                : c,
            ),
          })),
        }
      : old,
  );
}

/** The chat list's last message was sent by me (not the other person) */
export const isMineInList = (c: ChatSummary) =>
  !!c.lastMessage && c.lastMessage.senderUserId !== c.userId;

/**
 * When my last message in a chat was read (null = not yet / unknown).
 * The list API doesn't include it, so also look in that chat's loaded messages.
 */
export function lastMessageReadAt(qc: QueryClient, c: ChatSummary) {
  const last = c.lastMessage;
  if (!last || !isMineInList(c)) return null;
  if (last.readAt) return last.readAt;
  const pages = qc.getQueryData<MessagePages>(messagesKey(c.matchId));
  for (const p of pages?.pages ?? [])
    for (const m of p.items) if (m.id === last.id) return m.readAt ?? null;
  return null;
}

function clearUnread(qc: QueryClient, matchId: string) {
  qc.setQueriesData<ChatPages>({ queryKey: qk.chats.list }, (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            items: p.items.map((c) =>
              c.matchId === matchId ? { ...c, unreadCount: 0 } : c,
            ),
          })),
        }
      : old,
  );
}

/* ---------- Hooks ---------- */

const noop = () => () => {};
function useSignedIn() {
  return useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
}

export function useChatList(search: string, industryId?: string) {
  const enabled = useSignedIn();
  const q = useDebounced(search.trim());
  return useInfiniteQuery({
    queryKey: [...qk.chats.list, q.toLowerCase(), industryId ?? ""],
    queryFn: ({ pageParam }) =>
      chatsApi.list(q || undefined, pageParam, 20, industryId),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : undefined),
    select: (data) => data.pages.flatMap((p) => p.items),
    placeholderData: (prev) => prev,
    enabled,
  });
}

export function useChat(matchId: string | undefined) {
  const enabled = useSignedIn() && !!matchId;
  return useQuery({
    queryKey: qk.chats.detail(matchId ?? ""),
    queryFn: () => chatsApi.get(matchId!),
    enabled,
  });
}

/** Messages oldest → newest (pages are fetched newest first) */
export function useMessages(matchId: string | undefined) {
  const enabled = useSignedIn() && !!matchId;
  return useInfiniteQuery({
    queryKey: messagesKey(matchId ?? ""),
    queryFn: ({ pageParam }) => chatsApi.messages(matchId!, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : undefined),
    select: (data) =>
      data.pages.flatMap((p) => p.items).slice().reverse(),
    enabled,
  });
}

/** Optimistic: shows the message straight away, swaps in the saved one */
export function useSendMessage(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { body: string; attachments: Attachment[] }) =>
      chatsApi.send(matchId, {
        body: v.body,
        attachmentIds: v.attachments.map((a) => a.id),
      }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: messagesKey(matchId) });
      const tempId = `temp-${crypto.randomUUID()}`;
      appendMessage(qc, {
        id: tempId,
        matchId,
        senderUserId: "",
        isMine: true,
        body: v.body || null,
        attachments: v.attachments,
        createdAt: new Date().toISOString(),
        readAt: null,
        pending: true,
      });
      return { tempId };
    },
    onSuccess: (saved, _v, ctx) => {
      patchMessages(qc, matchId, (m) =>
        m.id === ctx.tempId ? { ...saved, isMine: true } : m,
      );
    },
    onError: (e, _v, ctx) => {
      toast.error(e.message || "Your message wasn’t sent.");
      if (ctx) patchMessages(qc, matchId, (m) => (m.id === ctx.tempId ? null : m));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.chats.list }),
  });
}

export function useUploadAttachment(matchId: string) {
  return useMutation({
    mutationFn: (file: Blob) => chatsApi.uploadAttachment(matchId, file),
    onError: (e) => toast.error(e.message || "Couldn’t upload that photo."),
  });
}

export function useMarkChatRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: chatsApi.markRead,
    onMutate: (matchId: string) => clearUnread(qc, matchId),
    onSuccess: (_d, matchId) => {
      // Chats tab badge + message notifications (incl. unread-counts)
      qc.invalidateQueries({ queryKey: qk.notifications });
      // Push notifications for this chat are now stale
      closePushNotifications(`chat:${matchId}`).catch(() => {});
    },
    // Didn't go through → show the real unread count again
    onError: () => qc.invalidateQueries({ queryKey: qk.chats.list }),
  });
}

/**
 * Clear chats for me only: their messages, list preview and unread count go;
 * the chats stay in the list and new messages appear as usual. Applied to
 * the screen straight away; restored if the API call fails.
 */
export function useClearChats() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (matchIds: string[]) => {
      if (matchIds.length === 1) return chatsApi.clear(matchIds[0]);
      for (let i = 0; i < matchIds.length; i += 50)
        await chatsApi.clearMany(matchIds.slice(i, i + 50));
    },
    onMutate: async (matchIds) => {
      await qc.cancelQueries({ queryKey: qk.chats.all });
      const prevLists = qc.getQueriesData<ChatPages>({ queryKey: qk.chats.list });
      const prevThreads = matchIds.map(
        (id) => [id, qc.getQueryData<MessagePages>(messagesKey(id))] as const,
      );
      qc.setQueriesData<ChatPages>({ queryKey: qk.chats.list }, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                items: p.items.map((c) =>
                  matchIds.includes(c.matchId)
                    ? { ...c, lastMessage: null, unreadCount: 0 }
                    : c,
                ),
              })),
            }
          : old,
      );
      // Open threads: empty, with no older pages left to load
      for (const id of matchIds)
        qc.setQueryData<MessagePages>(messagesKey(id), (old) =>
          old?.pages.length
            ? {
                pages: [{ items: [], nextCursor: null, hasMore: false }],
                pageParams: [old.pageParams[0]],
              }
            : old,
        );
      return { prevLists, prevThreads };
    },
    onError: (_e, _v, ctx) => {
      ctx?.prevLists.forEach(([k, v]) => qc.setQueryData(k, v));
      ctx?.prevThreads.forEach(([id, v]) => qc.setQueryData(messagesKey(id), v));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.chats.all });
      // Cleared chats' message notifications are marked read (badges)
      qc.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}
