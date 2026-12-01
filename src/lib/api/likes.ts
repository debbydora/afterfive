"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { api } from "./client";
import {
  toProfile,
  type ApiDiscoveryProfile,
  type DiscoveryFilters,
  type DiscoveryPage,
} from "./discovery";
import { ApiError } from "./errors";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

/* ---------- Types (API guide → "Discovery and matching") ---------- */

/** POST /profiles/{id}/likes → 201. Shape isn't documented, so stay loose. */
export type LikeResult = {
  isMatch?: boolean;
  matchId?: string | null;
  match?: { id?: string; matchId?: string } | null;
  [k: string]: unknown;
} | null;

export type ApiMatch = {
  matchId?: string;
  id?: string;
  userId?: string;
  [k: string]: unknown;
};

/**
 * Unlike: switched OFF until the backend ships it. Set NEXT_PUBLIC_UNLIKE=on
 * and redeploy. Agreed behaviour (not in the API guide/Swagger yet):
 *   DELETE /profiles/{profileId}/likes – removes my like; safe to repeat.
 *   - Not matched: my like leaves their Likes tab; their "liked you"
 *     notification is removed.
 *   - Matched: also ends the match – the chat is gone for BOTH people
 *     (chats only exist between matches). Both can still discover each other.
 *   - Counts against subscription limits once those are enforced (server).
 */
export const UNLIKE_ENABLED = process.env.NEXT_PUBLIC_UNLIKE === "on";

/* ---------- Endpoints ---------- */

export const likesApi = {
  /** DELETE /profiles/{profileId}/likes (see UNLIKE_ENABLED) */
  unlike: (profileId: string) =>
    // Silent: the heart is the confirmation; errors are toasted by the hook
    api.delete<unknown>(`/profiles/${profileId}/likes`, { silent: true }),
  /** POST /profiles/{profileId}/likes – a like back creates the match */
  like: (profileId: string) =>
    api.post<LikeResult>(`/profiles/${profileId}/likes`, {}, { silent: true }),
  /** GET /me/likes – people who liked me, not yet matched, newest first */
  received: (
    { search, industryId, pageSize = 20 }: DiscoveryFilters,
    cursor?: string | null,
  ) =>
    api.get<DiscoveryPage>("/me/likes", {
      params: {
        pageSize,
        ...(cursor ? { cursor } : {}),
        ...(industryId ? { industryId } : {}),
        ...(search ? { search } : {}),
      },
      silent: true,
    }),
  /** GET /matches – my mutual matches */
  matches: () => api.get<ApiMatch[]>("/matches", { silent: true }),
};

/** matchId from a like response, if it created a match */
export function matchIdOf(r: LikeResult): string | null {
  if (!r) return null;
  const id = r.matchId ?? r.match?.matchId ?? r.match?.id ?? null;
  return r.isMatch === false ? null : (id ?? null);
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

export function useLikesReceived(filters: DiscoveryFilters) {
  const enabled = useSignedIn();
  const f = {
    search: filters.search?.trim() || undefined,
    industryId: filters.industryId || undefined,
    pageSize: filters.pageSize ?? 20,
  };
  return useInfiniteQuery({
    queryKey: qk.likes.list(JSON.stringify(f)),
    queryFn: ({ pageParam }) => likesApi.received(f, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : undefined),
    select: (data) => data.pages.flatMap((p) => p.items.map(toProfile)),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMatches() {
  const enabled = useSignedIn();
  return useQuery({ queryKey: qk.matches, queryFn: likesApi.matches, enabled });
}

type FeedPages = InfiniteData<DiscoveryPage, string | null>;

/**
 * Flip "liked" on a profile everywhere it's cached (discovery cards +
 * profile page). `unmatched` also drops the match (unlike after a match).
 */
function setLikedInCache(
  qc: ReturnType<typeof useQueryClient>,
  profileId: string,
  isLiked: boolean,
  unmatched = false,
) {
  const same = (p: ApiDiscoveryProfile) =>
    [p.id, p.userId, p.profileId].includes(profileId);
  const patch = unmatched
    ? { isLiked, isMatch: false, matchId: null }
    : { isLiked };
  qc.setQueriesData<FeedPages>({ queryKey: qk.profiles.all }, (old) =>
    old && "pages" in old
      ? {
          ...old,
          pages: old.pages.map((pg) => ({
            ...pg,
            items: pg.items.map((p) => (same(p) ? { ...p, ...patch } : p)),
          })),
        }
      : old,
  );
  qc.setQueryData<Record<string, unknown>>(
    qk.profiles.detail(profileId),
    (old) => (old ? { ...old, ...patch } : old),
  );
}

/**
 * Like a profile. Shows as liked straight away (discovery cards + profile
 * page); on a mutual like, says so and offers to open the new chat.
 */
export function useLikeProfile() {
  const qc = useQueryClient();
  const router = useRouter();
  const setLiked = (profileId: string, isLiked: boolean) =>
    setLikedInCache(qc, profileId, isLiked);

  return useMutation({
    mutationFn: (v: { profileId: string; firstName?: string }) =>
      likesApi.like(v.profileId),
    onMutate: async ({ profileId }) => {
      await qc.cancelQueries({ queryKey: qk.profiles.all });
      setLiked(profileId, true);
    },
    onSuccess: (res, { firstName }) => {
      const matchId = matchIdOf(res);
      if (matchId || res?.isMatch) {
        toast.success(
          firstName ? `It’s a match with ${firstName}!` : "It’s a match!",
          matchId
            ? {
                action: {
                  label: "Message",
                  onClick: () => router.push(`/chats/${matchId}`),
                },
              }
            : undefined,
        );
        qc.invalidateQueries({ queryKey: qk.chats.all });
        qc.invalidateQueries({ queryKey: qk.matches });
      }
    },
    onError: (err, { profileId }) => {
      // 409 = already liked → it IS liked, nothing to undo
      if (err instanceof ApiError && err.status === 409) return;
      setLiked(profileId, false);
      toast.error(err.message);
    },
    onSettled: (_r, _e, { profileId }) => {
      // Liked-back people leave the Likes list; profile gains isMatch/matchId
      qc.invalidateQueries({ queryKey: qk.likes.all });
      qc.invalidateQueries({ queryKey: qk.profiles.detail(profileId) });
    },
  });
}

/**
 * Unlike a profile (see UNLIKE_ENABLED). Un-liked straight away; restored if
 * the API call fails. Unliking a match also ends it, so the chat goes too.
 */
export function useUnlikeProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { profileId: string; matchId?: string | null }) => {
      try {
        await likesApi.unlike(v.profileId);
      } catch (err) {
        // Not liked (any more) → already the state we want
        if (err instanceof ApiError && err.status === 404) return;
        throw err;
      }
    },
    onMutate: async ({ profileId, matchId }) => {
      await qc.cancelQueries({ queryKey: qk.profiles.all });
      const prevFeeds = qc.getQueriesData({ queryKey: qk.profiles.all });
      setLikedInCache(qc, profileId, false, !!matchId);
      return { prevFeeds };
    },
    onError: (err, _v, ctx) => {
      ctx?.prevFeeds.forEach(([k, v]) => qc.setQueryData(k, v));
      toast.error(err.message);
    },
    onSettled: (_r, _e, { profileId, matchId }) => {
      qc.invalidateQueries({ queryKey: qk.profiles.detail(profileId) });
      qc.invalidateQueries({ queryKey: qk.likes.all });
      if (matchId) {
        // The match and its chat are gone
        qc.invalidateQueries({ queryKey: qk.matches });
        qc.invalidateQueries({ queryKey: qk.chats.all });
        qc.invalidateQueries({ queryKey: qk.notifications });
      }
    },
  });
}
