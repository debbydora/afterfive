"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./client";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

/** The editable privacy settings (body of PUT /me/privacy) */
export type PrivacySettings = {
  showJobTitle: boolean;
  incognito: boolean;
  readReceipts: boolean;
};

/**
 * GET /me/privacy also returns the same-company exclusion, which is always
 * on and can't be changed – so it's never sent back.
 */
type RawPrivacy = Partial<PrivacySettings> & Record<string, unknown>;

const pick = (raw: RawPrivacy | null | undefined): PrivacySettings => ({
  showJobTitle: !!raw?.showJobTitle,
  incognito: !!raw?.incognito,
  readReceipts: !!raw?.readReceipts,
});

export const privacyApi = {
  /** GET /me/privacy */
  get: () =>
    api.get<RawPrivacy>("/me/privacy", { silent: true }).then(pick),
  /** PUT /me/privacy – send all three flags so none get reset */
  update: (body: PrivacySettings) =>
    api.put<RawPrivacy | null>("/me/privacy", body),
};

const key = [...qk.me, "privacy"] as const;
const noop = () => () => {};

export function usePrivacySettings() {
  const enabled = useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
  return useQuery({ queryKey: key, queryFn: privacyApi.get, enabled });
}

/** Optimistic: the switch flips immediately, rolls back if the save fails */
export function useUpdatePrivacySettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: privacyApi.update,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<PrivacySettings>(key);
      qc.setQueryData(key, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (saved) => {
      if (saved && typeof saved === "object" && "incognito" in saved)
        qc.setQueryData(key, pick(saved));
      // Job title visibility / incognito change how my profile appears
      qc.invalidateQueries({ queryKey: qk.me, exact: true });
    },
  });
}
