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

/* ---------- Endpoints ---------- */

export const likesApi = {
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
 * Like a profile. Shows as liked straight away (discovery cards + profile
 * page); on a mutual like, says so and offers to open the new chat.
 */
export function useLikeProfile() {
  const qc = useQueryClient();
  const router = useRouter();

  const setLiked = (profileId: string, isLiked: boolean) => {
    const same = (p: ApiDiscoveryProfile) =>
      [p.id, p.userId, p.profileId].includes(profileId);
    qc.setQueriesData<FeedPages>({ queryKey: qk.profiles.all }, (old) =>
      old && "pages" in old
        ? {
            ...old,
            pages: old.pages.map((pg) => ({
              ...pg,
              items: pg.items.map((p) => (same(p) ? { ...p, isLiked } : p)),
            })),
          }
        : old,
    );
    qc.setQueryData<Record<string, unknown>>(
      qk.profiles.detail(profileId),
      (old) => (old ? { ...old, isLiked } : old),
    );
  };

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
