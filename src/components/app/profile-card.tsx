"use client";

import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import { InterestDots } from "@/components/ui/chips";
import type { Profile } from "@/lib/data";
import { Workplace } from "./bits";
import { useLikeToggle } from "./like-toggle";
import { LikeIcon, Message2Icon } from "../icons";

export function ProfileCard({
  profile,
  priority,
}: {
  profile: Profile;
  priority?: boolean;
}) {
  const heart = useLikeToggle();
  const liked = !!profile.isLiked;
  /** Liked and unlike is off → the heart just shows "liked" */
  const locked = liked && !heart.canUnlike;
  const name = `${profile.firstName}, ${profile.age}`;
  return (
    <article
      aria-label={name}
      className="relative isolate aspect-398/556 w-full overflow-hidden rounded-3xl bg-ink text-white sm:aspect-560/592"
    >
      <Image
        src={profile.cover}
        alt={`Photo of ${profile.firstName}`}
        fill
        priority={priority}
        unoptimized={profile.cover.startsWith("http")}
        sizes="(min-width: 1024px) 560px, 100vw"
        className="-z-10 object-cover object-top"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-[62%] bg-linear-to-b from-transparent via-black/75 to-black"
      />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <h2 className="font-serif text-[32px] leading-tight font-semibold">
          {name}
        </h2>
        <Workplace className="mt-1" iconClass="text-success">
          {profile.role} at {profile.company}
        </Workplace>
        <p className="mt-2 line-clamp-2 text-sm leading-normal text-white/95">
          {profile.bio}
        </p>
        <InterestDots items={profile.interests} tone="light" className="mt-2" />
        <div className="mt-4 flex items-center gap-2">
          {/* The heart works both ways (unlike behind UNLIKE_ENABLED) */}
          <button
            type="button"
            aria-pressed={liked}
            aria-disabled={locked || undefined}
            aria-label={
              liked
                ? heart.canUnlike
                  ? `Unlike ${profile.firstName}`
                  : `You liked ${profile.firstName}`
                : `Like ${profile.firstName}`
            }
            disabled={heart.isPending(profile.id)}
            onClick={() =>
              heart.toggle({
                profileId: profile.id,
                firstName: profile.firstName,
                liked,
                matchId: profile.matchId,
              })
            }
            className={clsx(
              "grid size-14 place-items-center rounded-full border border-white/10 backdrop-blur transition-colors",
              liked
                ? locked
                  ? "cursor-default bg-brand"
                  : "cursor-pointer bg-brand hover:bg-brand/85"
                : "cursor-pointer bg-white/15 hover:bg-white/25",
            )}
          >
            <LikeIcon
              className="size-6"
              color={liked ? "currentColor" : "white"}
              size={1.6}
              aria-hidden
            />
          </button>
          {/* Messaging is for matches only */}
          {profile.matchId ? (
            <Link
              href={`/chats/${profile.matchId}`}
              aria-label={`Message ${profile.firstName}`}
              className="grid size-14 place-items-center rounded-full border border-white/10 bg-white/15 backdrop-blur hover:bg-white/25"
            >
              <Message2Icon className="size-6" aria-hidden />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={`Message ${profile.firstName} (available once you match)`}
              title="You can message once you’ve matched"
              className="grid size-14 cursor-not-allowed place-items-center rounded-full border border-white/10 bg-white/15 opacity-50 backdrop-blur"
            >
              <Message2Icon className="size-6" aria-hidden />
            </span>
          )}
          <Link
            href={`/profile/${profile.id}`}
            className="inline-flex h-14 w-30 items-center justify-center rounded-full border border-white/10 bg-white/15 font-semibold backdrop-blur hover:bg-white/25"
          >
            View profile
          </Link>
        </div>
      </div>
      {heart.dialog}
    </article>
  );
}

/** Placeholder with the same size/layout as ProfileCard */
export function ProfileCardSkeleton() {
  const bar = "rounded-full bg-white/15";
  return (
    <div
      aria-hidden="true"
      className="relative aspect-398/556 w-full animate-pulse overflow-hidden rounded-3xl bg-[#e4e7ec] sm:aspect-560/592"
    >
      <div className="absolute inset-x-0 bottom-0 h-[62%] bg-linear-to-b from-transparent via-black/20 to-black/40" />
      <div className="absolute inset-x-0 bottom-0 space-y-3 p-4">
        <div className={clsx(bar, "h-8 w-1/2")} />
        <div className={clsx(bar, "h-4 w-2/3")} />
        <div className={clsx(bar, "h-3 w-full")} />
        <div className={clsx(bar, "h-3 w-4/5")} />
        <div className="flex gap-2 pt-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={clsx(bar, "h-5 w-14")} />
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <div className={clsx(bar, "size-14")} />
          <div className={clsx(bar, "size-14")} />
          <div className={clsx(bar, "h-14 w-30")} />
        </div>
      </div>
    </div>
  );
}
