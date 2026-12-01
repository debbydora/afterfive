"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  UNLIKE_ENABLED,
  useLikeProfile,
  useUnlikeProfile,
} from "@/lib/api/likes";

type Target = {
  profileId: string;
  firstName: string;
  liked: boolean;
  /** Set when we're matched: unliking also ends the match */
  matchId?: string | null;
};

/**
 * The heart, both ways: like ↔ unlike. Unliking a match ends it (and the
 * chat, for both people), so that asks first. Render `dialog` once.
 * While unlike is switched off (UNLIKE_ENABLED), a liked heart does nothing.
 */
export function useLikeToggle() {
  const like = useLikeProfile();
  const unlike = useUnlikeProfile();
  const [confirm, setConfirm] = useState<Target | null>(null);

  function toggle(t: Target) {
    if (!t.liked)
      return like.mutate({ profileId: t.profileId, firstName: t.firstName });
    if (!UNLIKE_ENABLED) return;
    if (t.matchId) return setConfirm(t);
    unlike.mutate({ profileId: t.profileId });
  }

  const dialog = (
    <ConfirmDialog
      open={!!confirm}
      title={`Unlike ${confirm?.firstName ?? ""}?`}
      confirmLabel="Unlike"
      busy={unlike.isPending}
      onClose={() => setConfirm(null)}
      onConfirm={() => {
        if (confirm)
          unlike.mutate({
            profileId: confirm.profileId,
            matchId: confirm.matchId,
          });
        setConfirm(null);
      }}
    >
      You’re matched with {confirm?.firstName}, so this also ends your match.
      Your chat will be removed for both of you. You can still find each other
      in discovery.
    </ConfirmDialog>
  );

  return {
    toggle,
    dialog,
    /** A liked heart can be tapped to unlike */
    canUnlike: UNLIKE_ENABLED,
    isPending: (profileId: string) =>
      (like.isPending && like.variables?.profileId === profileId) ||
      (unlike.isPending && unlike.variables?.profileId === profileId),
  };
}
