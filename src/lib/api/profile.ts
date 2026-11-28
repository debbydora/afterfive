"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./client";
import type { Photo, PhotoKind } from "./onboarding";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

/* ---------- Types ---------- */

type Named = { id?: string; name?: string } | string;

/** GET /me/profile */
export type MyProfile = {
  userId: string;
  email: string;
  workEmail: string | null;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  age: number | null;
  gender: string | null;
  jobTitle: string | null;
  companyId: string | null;
  companyName: string | null;
  industryId: string | null;
  industryName: string | null;
  careerLevelId: string | null;
  bio: string | null;
  idealDate: string | null;
  stateId: string | null;
  latitude: number | null;
  longitude: number | null;
  interestIds: string[];
  interests: Named[];
  photos: Photo[];
  primaryPhotoUrl: string | null;
  likesReceivedCount: number;
  workEmailVerified: boolean;
  onboardingComplete: boolean;
  overallProfileVerified: boolean;
  rowVersion: string | null;
};

/** GET /profiles/{id} – not documented; assumed to be a subset of MyProfile */
export type PublicProfile = Partial<MyProfile> & {
  id?: string;
  profileId?: string;
  [k: string]: unknown;
};

/** PUT /me/profile – full replace, every field must be sent */
export type UpdateProfile = {
  bio: string | null;
  idealDate: string | null;
  stateId: string;
  latitude: number;
  longitude: number;
  interestIds: string[];
  rowVersion: string | null;
};

/* ---------- Endpoints ---------- */

export const profileApi = {
  me: () => api.get<MyProfile>("/me/profile", { silent: true }),
  update: (body: UpdateProfile) => api.put<MyProfile>("/me/profile", body),
  byId: (id: string) =>
    api.get<PublicProfile>(`/profiles/${id}`, { silent: true }),

  /* Photos */
  uploadPhoto: (
    file: File,
    kind: PhotoKind = "other",
    replacingPhotoId?: string,
  ) => {
    const form = new FormData();
    form.append("Kind", kind);
    form.append("File", file);
    if (replacingPhotoId) form.append("ReplacingPhotoId", replacingPhotoId);
    return api.upload<Photo>("/me/photos", form);
  },
  deletePhoto: (id: string) => api.delete<unknown>(`/me/photos/${id}`),
  setPrimary: (id: string) => api.put<unknown>(`/me/photos/${id}/primary`, {}),
  /** PUT /me/photos/order – every photo id, in the new order */
  reorderPhotos: (photoIds: string[]) =>
    api.put<Photo[]>("/me/photos/order", { photoIds }),
};

const isPending = (p: Photo) =>
  String(p.reviewStatus).toLowerCase() === "pending";

/* ---------- Helpers ---------- */

export const nameOf = (v: Named | null | undefined) =>
  !v ? "" : typeof v === "string" ? v : (v.name ?? "");

/** Photos that can actually be shown (pending ones have no URL yet) */
export function photoUrls(photos: Photo[] | undefined) {
  return [...(photos ?? [])]
    .sort(
      (a, b) =>
        Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position,
    )
    .map((p) => p.url)
    .filter((u): u is string => !!u);
}

/** My best approved photo: the primary one if approved, else the first approved */
export function approvedPhotoUrl(photos: Photo[] | undefined) {
  const ok = (photos ?? []).filter(
    (p) => p.url && String(p.reviewStatus).toLowerCase() === "approved",
  );
  ok.sort(
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position,
  );
  return ok[0]?.url ?? null;
}

export const PLACEHOLDER_PHOTO = "/images/amara-1.webp";

/** API profile → what ProfileDetail renders (only what the page needs) */
export function toDetail(
  p: Partial<MyProfile> & Record<string, unknown>,
  interestNames: (id: string) => string | undefined = () => undefined,
) {
  const urls = photoUrls(p.photos);
  const avatar = p.primaryPhotoUrl ?? urls[0] ?? PLACEHOLDER_PHOTO;
  const fromObjects = (p.interests ?? []).map(nameOf).filter(Boolean);
  const interests = fromObjects.length
    ? fromObjects
    : (p.interestIds ?? []).map(interestNames).filter((x): x is string => !!x);
  return {
    firstName: p.firstName ?? "",
    lastName: p.lastName ?? "",
    age: p.age ?? null,
    role: p.jobTitle ?? "",
    company: p.companyName ?? "",
    bio: p.bio ?? "",
    idealDate: p.idealDate ?? "",
    interests,
    avatar,
    gallery: urls,
  };
}

/* ---------- Hooks ---------- */

const noop = () => () => {};
const useSignedIn = () =>
  useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );

/**
 * My profile. `watchReview`: while a photo is being reviewed, check again
 * every 20s (only while this tab is visible) so approval shows up.
 */
export function useMyProfile({ watchReview = false } = {}) {
  const enabled = useSignedIn();
  return useQuery({
    queryKey: qk.me,
    queryFn: profileApi.me,
    enabled,
    refetchInterval: (q) =>
      watchReview && q.state.data?.photos?.some(isPending) ? 20_000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useProfile(id: string) {
  const enabled = useSignedIn() && !!id;
  return useQuery({
    queryKey: qk.profiles.detail(id),
    queryFn: () => profileApi.byId(id),
    enabled,
  });
}

/**
 * Save profile text/interests. Fills in the fields that aren't edited here
 * (state, location, rowVersion) from the cached profile.
 */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      changes: Partial<
        Pick<UpdateProfile, "bio" | "idealDate" | "interestIds">
      >,
    ) => {
      const cur = qc.getQueryData<MyProfile>(qk.me) ?? (await profileApi.me());
      return profileApi.update({
        bio: cur.bio,
        idealDate: cur.idealDate,
        interestIds: cur.interestIds ?? [],
        stateId: cur.stateId ?? "",
        latitude: cur.latitude ?? 0,
        longitude: cur.longitude ?? 0,
        rowVersion: cur.rowVersion,
        ...changes,
      });
    },
    onSuccess: (saved) => {
      if (saved && typeof saved === "object") qc.setQueryData(qk.me, saved);
    },
    // Always pull the fresh rowVersion + interests
    onSettled: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}

/** Upload / delete / set-primary photos; refreshes the profile afterwards */
export function usePhotoActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.me });
  const upload = useMutation({
    mutationFn: (v: { file: File; kind?: PhotoKind; replacing?: string }) =>
      profileApi.uploadPhoto(v.file, v.kind, v.replacing),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: profileApi.deletePhoto,
    onSettled: refresh,
  });
  const primary = useMutation({
    mutationFn: profileApi.setPrimary,
    onSettled: refresh,
  });
  // New order shows straight away; put back if the API refuses it
  const reorder = useMutation({
    mutationFn: profileApi.reorderPhotos,
    onMutate: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: qk.me });
      const before = qc.getQueryData<MyProfile>(qk.me);
      if (before)
        qc.setQueryData<MyProfile>(qk.me, {
          ...before,
          photos: before.photos.map((p) => ({
            ...p,
            position: ids.indexOf(p.id),
          })),
        });
      return { before };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.before) qc.setQueryData(qk.me, ctx.before);
    },
    onSettled: refresh,
  });
  return { upload, remove, primary, reorder };
}
