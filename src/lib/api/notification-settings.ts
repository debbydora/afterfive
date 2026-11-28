"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./client";
import { qk } from "./query-keys";
import { tokens } from "./tokens";

export type NotificationSettings = {
  newMessages: boolean;
  likes: boolean;
  matches: boolean;
  profileTips: boolean;
};

export const notificationSettingsApi = {
  /** GET /me/notification-settings */
  get: () =>
    api.get<NotificationSettings>("/me/notification-settings", {
      silent: true,
    }),
  /**
   * PUT /me/notification-settings – replaces ALL settings (missing fields
   * become false), so always send the full object.
   */
  update: (body: NotificationSettings) =>
    api.put<NotificationSettings>("/me/notification-settings", body),
};

const key = [...qk.notifications, "settings"] as const;
const noop = () => () => {};

export function useNotificationSettings() {
  const enabled = useSyncExternalStore(
    noop,
    () => !!tokens.refresh,
    () => false,
  );
  return useQuery({
    queryKey: key,
    queryFn: notificationSettingsApi.get,
    enabled,
  });
}

/** Optimistic: the switch flips immediately, rolls back if the save fails */
export function useUpdateNotificationSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: notificationSettingsApi.update,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<NotificationSettings>(key);
      qc.setQueryData(key, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (saved) => {
      if (saved) qc.setQueryData(key, saved);
    },
  });
}
