"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { BackLink, EmptyState, useDocumentTitle } from "@/components/app/bits";
import {
  ProfileDetail,
  ProfileDetailSkeleton,
} from "@/components/app/profile-detail";
import { ApiError } from "@/lib/api/errors";
import { toDetail, useProfile } from "@/lib/api/profile";
import { useReference } from "@/lib/api/reference";
import { useLikeToggle } from "@/components/app/like-toggle";

export function ProfileView({ id }: { id: string }) {
  const query = useProfile(id);
  const interests = useReference("interests");
  const heart = useLikeToggle();
  const liked = (query.data as { isLiked?: boolean } | undefined)?.isLiked === true;
  /** Liked and unlike is off → the button just shows "Liked" */
  const locked = liked && !heart.canUnlike;
  const [leaving, setLeaving] = useState(false);

  const p = query.data
    ? toDetail(
        query.data,
        (iid) => interests.data?.find((o) => o.id === iid)?.name,
      )
    : null;
  useDocumentTitle(p?.firstName ? `${p.firstName}’s profile` : null);

  // On mobile, slide the page out to the right before going back
  const onBack = (go: () => void) => {
    const animate =
      !window.matchMedia("(min-width: 1024px)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate) return go();
    setLeaving(true);
    setTimeout(go, 300);
  };

  return (
    <main
      id="main"
      className={clsx(
        "px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10 md:px-20 motion-reduce:animate-none lg:animate-none lg:p-10",
        leaving ? "animate-slide-out-right" : "animate-slide-in-right",
      )}
    >
      {renderContent()}
    </main>
  );

  function renderContent() {
    const top = (
      <BackLink
        fallback="/home"
        onBack={onBack}
        className="-ml-2 mb-6 lg:mb-10"
      />
    );
    if (!p) {
      if (query.isError) {
        const notFound =
          query.error instanceof ApiError &&
          (query.error.status === 404 || query.error.status === 403);
        return (
          <div className="lg:rounded-4xl lg:bg-panel lg:p-6">
            {top}
            <EmptyState>
              {notFound ? "This profile isn’t available." : query.error.message}{" "}
              {!notFound && (
                <button
                  type="button"
                  onClick={() => query.refetch()}
                  className="cursor-pointer font-medium text-brand hover:underline"
                >
                  Try again
                </button>
              )}
            </EmptyState>
          </div>
        );
      }
      return <ProfileDetailSkeleton top={top} />;
    }
    const name = p.age ? `${p.firstName}, ${p.age}` : p.firstName;
    const raw = query.data as { isMatch?: boolean; matchId?: string | null };
    const matchId = raw?.isMatch && raw.matchId ? raw.matchId : null;
    return (
      <ProfileDetail
        data={{ ...p, name }}
        top={top}
        actions={
          <>
            <button
              type="button"
              aria-pressed={liked}
              aria-disabled={locked || undefined}
              // Works both ways (unlike behind UNLIKE_ENABLED)
              title={liked && heart.canUnlike ? "Tap to unlike" : undefined}
              disabled={heart.isPending(id)}
              onClick={() =>
                heart.toggle({
                  profileId: id,
                  firstName: p.firstName,
                  liked,
                  matchId,
                })
              }
              className={clsx(
                "h-12 flex-1 rounded-full text-sm font-medium transition-colors lg:h-14 lg:max-w-60 lg:text-base",
                liked
                  ? locked
                    ? "cursor-default bg-fill text-ink"
                    : "cursor-pointer bg-fill text-ink hover:bg-[#e2e5ea]"
                  : "cursor-pointer bg-brand text-white hover:bg-brand-hover",
              )}
            >
              {liked ? "Liked" : "Like"}
              <span className="sr-only">
                {" "}
                {p.firstName}
                {liked && heart.canUnlike ? ". Tap to unlike" : ""}
              </span>
            </button>
            {heart.dialog}
            {/* Messaging is for matches only (API: isMatch + matchId) */}
            {matchId ? (
              <Link
                href={`/chats/${matchId}`}
                className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand-soft text-sm font-medium text-ink hover:bg-brand-tint/60 lg:h-14 lg:max-w-33 lg:text-base"
              >
                Message
              </Link>
            ) : (
              <span
                role="link"
                aria-disabled="true"
                title="You can message once you’ve matched"
                className="inline-flex h-12 flex-1 cursor-not-allowed items-center justify-center rounded-full bg-brand-soft text-sm font-medium text-ink opacity-50 lg:h-14 lg:max-w-33 lg:text-base"
              >
                Message
              </span>
            )}
          </>
        }
      />
    );
  }
}
