"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Industry, Profile } from "@/lib/data";
import { api } from "./client";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

/* ---------- Types ---------- */

/** Raw card from GET /discovery – response shape isn't documented, so stay loose */
export type ApiDiscoveryProfile = {
  id?: string;
  userId?: string;
  profileId?: string;
  firstName?: string;
  displayName?: string;
  age?: number;
  dateOfBirth?: string;
  jobTitle?: string;
  companyName?: string;
  company?: string | { name?: string };
  industry?: string | { name?: string };
  industryName?: string;
  bio?: string;
  interests?: (string | { name?: string })[];
  photos?: { url?: string | null; isPrimary?: boolean }[];
  primaryPhotoUrl?: string | null;
  photoUrl?: string | null;
  isLiked?: boolean;
  isMatch?: boolean;
  matchId?: string | null;
  [k: string]: unknown;
};

export type DiscoveryPage = {
  items: ApiDiscoveryProfile[];
  nextCursor: string | null;
  hasMore: boolean;
};

export type DiscoveryFilters = {
  search?: string;
  industryId?: string;
  pageSize?: number;
};

/* ---------- Endpoint ---------- */

export const discoveryApi = {
  /** GET /discovery?pageSize=&cursor=&industryId=&search= */
  list: (
    { search, industryId, pageSize = 20 }: DiscoveryFilters,
    cursor?: string | null,
  ) =>
    api.get<DiscoveryPage>("/discovery", {
      params: {
        pageSize,
        ...(cursor ? { cursor } : {}),
        ...(industryId ? { industryId } : {}),
        ...(search ? { search } : {}),
      },
      silent: true,
    }),
};

/* ---------- Mapping → UI Profile ---------- */

const PLACEHOLDER = "/images/amara-1.webp";
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const nameOf = (v: unknown) =>
  str(v) ??
  (v && typeof v === "object"
    ? str((v as { name?: unknown }).name)
    : undefined);

function ageFrom(dob?: string) {
  if (!dob) return 0;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return 0;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) age--;
  return age;
}

export function toProfile(p: ApiDiscoveryProfile): Profile {
  const photos = (p.photos ?? [])
    .map((x) => ({ url: str(x?.url), primary: !!x?.isPrimary }))
    .filter((x): x is { url: string; primary: boolean } => !!x.url)
    .sort((a, b) => Number(b.primary) - Number(a.primary))
    .map((x) => x.url);
  const cover =
    str(p.primaryPhotoUrl) ?? str(p.photoUrl) ?? photos[0] ?? PLACEHOLDER;
  return {
    id: str(p.id) ?? str(p.userId) ?? str(p.profileId) ?? "",
    firstName: str(p.firstName) ?? str(p.displayName) ?? "Someone",
    age: typeof p.age === "number" ? p.age : ageFrom(p.dateOfBirth),
    role: str(p.jobTitle) ?? "",
    company: str(p.companyName) ?? nameOf(p.company) ?? "",
    industry: (str(p.industryName) ??
      nameOf(p.industry) ??
      "Other") as Industry,
    bio: str(p.bio) ?? "",
    interests: (p.interests ?? []).map(nameOf).filter((x): x is string => !!x),
    avatar: cover,
    cover,
    gallery: photos.length ? photos : [cover],
    isLiked: p.isLiked === true,
    matchId: p.isMatch !== false ? (str(p.matchId) ?? null) : null,
  };
}

/* ---------- Hooks ---------- */

const noop = () => () => {};

/** Debounced value (search box) */
export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useDiscovery(filters: DiscoveryFilters) {
  const signedIn = useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
  const f = {
    search: filters.search?.trim() || undefined,
    industryId: filters.industryId || undefined,
    pageSize: filters.pageSize ?? 20,
  };
  return useInfiniteQuery({
    queryKey: qk.profiles.feed(f),
    queryFn: ({ pageParam }) => discoveryApi.list(f, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor : undefined),
    select: (data) => data.pages.flatMap((p) => p.items.map(toProfile)),
    placeholderData: keepPreviousData,
    enabled: signedIn,
  });
}
