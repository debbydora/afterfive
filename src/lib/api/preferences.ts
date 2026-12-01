"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./client";
import { ApiError } from "./errors";
import type { DatingPreferences, Gender } from "./onboarding";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

export type { DatingPreferences };

/** List fields the API may return as ids or as `{ id, name }` objects */
type IdList = (string | { id: string })[] | null | undefined;

type RawPreferences = {
  preferredGender?: Gender | null;
  minimumAge?: number | null;
  maximumAge?: number | null;
  maximumDistanceKilometres?: number | null;
  stateId?: string | null;
  state?: { id: string } | null;
  preferredStateIds?: IdList;
  preferredIndustryIds?: IdList;
  preferredCareerLevelIds?: IdList;
  relationshipIntentionIds?: IdList;
  dateAvailabilityIds?: IdList;
  preferredStates?: IdList;
  preferredIndustries?: IdList;
  preferredCareerLevels?: IdList;
  relationshipIntentions?: IdList;
  dateAvailabilities?: IdList;
  dateAvailability?: IdList;
};

const ids = (...lists: IdList[]) => {
  const list = lists.find((l) => Array.isArray(l)) ?? [];
  return list
    .map((x) => (typeof x === "string" ? x : x?.id))
    .filter((x): x is string => !!x);
};

/** GET returns the saved filters; tolerate ids or expanded objects */
function normalize(raw: RawPreferences | null): DatingPreferences | null {
  if (!raw) return null;
  return {
    preferredGender: raw.preferredGender ?? "woman",
    minimumAge: raw.minimumAge ?? 18,
    maximumAge: raw.maximumAge ?? 65,
    stateId: raw.stateId ?? raw.state?.id ?? "",
    maximumDistanceKilometres: raw.maximumDistanceKilometres ?? null,
    preferredStateIds: ids(raw.preferredStateIds, raw.preferredStates),
    preferredIndustryIds: ids(raw.preferredIndustryIds, raw.preferredIndustries),
    preferredCareerLevelIds: ids(
      raw.preferredCareerLevelIds,
      raw.preferredCareerLevels,
    ),
    relationshipIntentionIds: ids(
      raw.relationshipIntentionIds,
      raw.relationshipIntentions,
    ),
    dateAvailabilityIds: ids(
      raw.dateAvailabilityIds,
      raw.dateAvailabilities,
      raw.dateAvailability,
    ),
  };
}

export const preferencesApi = {
  /** GET /me/preferences */
  get: () =>
    api
      .get<RawPreferences | null>("/me/preferences", { silent: true })
      .then(normalize)
      // 404 = nothing saved yet
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }),
  /**
   * PUT /me/preferences – replaces ALL filters, so always send the full
   * object (unedited fields come from the saved preferences).
   */
  update: (body: DatingPreferences) =>
    api.put<RawPreferences | null>(
      "/me/preferences",
      { ...body, stateId: body.stateId || null },
      // More → Dating Preferences shows its own "changes saved" message
      { quietSuccess: true },
    ),
};

const key = [...qk.me, "preferences"] as const;
const noop = () => () => {};

export function useDatingPreferences() {
  const enabled = useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
  return useQuery({ queryKey: key, queryFn: preferencesApi.get, enabled });
}

export function useUpdateDatingPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: preferencesApi.update,
    onSuccess: (saved, sent) => {
      const echoed = saved && typeof saved === "object" && "minimumAge" in saved;
      qc.setQueryData(key, echoed ? normalize(saved) : sent);
      // Discovery is filtered by these preferences
      qc.invalidateQueries({ queryKey: qk.profiles.all });
    },
  });
}
