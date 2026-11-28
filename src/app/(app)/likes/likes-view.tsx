"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SearchBox, EmptyState } from "@/components/app/bits";
import { FilterChips } from "@/components/ui/chips";
import { useDebounced } from "@/lib/api/discovery";
import { useLikeProfile, useLikesReceived } from "@/lib/api/likes";
import { idByName, useReference } from "@/lib/api/reference";
import type { Industry } from "@/lib/data";

const remote = (src: string) => /^https?:|^blob:/.test(src);

/** People who liked me (GET /me/likes); liking back creates the match */
export function LikesView() {
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState<Industry | "All">("All");
  const industries = useReference("industries");
  const search = useDebounced(q, 300);
  const likes = useLikesReceived({
    search,
    industryId:
      industry === "All" ? undefined : idByName(industries.data, industry),
  });
  const like = useLikeProfile();
  const list = likes.data ?? [];
  const loading = likes.isPending && likes.fetchStatus !== "idle";

  // Load the next page when the end of the grid scrolls into view
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = likes;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      ([e]) => e.isIntersecting && !isFetchingNextPage && fetchNextPage(),
      { rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <main
      id="main"
      className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 md:px-20 lg:p-10"
    >
      <div className="lg:min-h-[calc(100dvh-5rem)] lg:rounded-4xl lg:bg-panel lg:p-6">
        <h1 className="font-serif text-[32px] font-semibold">Likes</h1>
        <p className="sr-only">People who liked your profile</p>
        <SearchBox
          value={q}
          onChange={setQ}
          label="Search likes"
          className="mt-6 lg:max-w-105.5"
        />
        <FilterChips value={industry} onChange={setIndustry} className="mt-4" />
        <ul
          className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4 xl:grid-cols-4"
          aria-live="polite"
          aria-busy={likes.isFetching}
        >
          {loading
            ? [0, 1, 2, 3].map((i) => (
                <li
                  key={i}
                  className="aspect-268/355 animate-pulse rounded-[20px] bg-fill"
                />
              ))
            : list.map((p, i) => {
                const pending =
                  like.isPending && like.variables?.profileId === p.id;
                return (
                  <li key={p.id || i} className="relative">
                    <Link
                      href={`/profile/${p.id}`}
                      className="group relative isolate block aspect-268/355 overflow-hidden rounded-[20px] bg-ink text-white"
                    >
                      <Image
                        src={p.cover}
                        alt=""
                        fill
                        unoptimized={remote(p.cover)}
                        sizes="(min-width: 1280px) 22vw, (min-width: 640px) 30vw, 50vw"
                        className="-z-10 object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-linear-to-b from-transparent to-black"
                      />
                      <span className="absolute inset-x-0 bottom-0 flex items-end gap-2 p-3 lg:p-4">
                        <span className="flex-1">
                          <span className="block font-serif text-base font-semibold lg:text-xl">
                            {p.age ? `${p.firstName}, ${p.age}` : p.firstName}
                          </span>
                          {(p.role || p.company) && (
                            <span className="mt-1 block text-[10px] leading-tight font-semibold lg:mt-2 lg:text-xs">
                              {p.role && p.company
                                ? `${p.role} at ${p.company}`
                                : p.role || p.company}
                            </span>
                          )}
                        </span>
                        {/* Room for the heart button, which sits on top */}
                        <span
                          aria-hidden="true"
                          className="size-8 shrink-0 lg:size-10"
                        />
                        <span className="sr-only">
                          , liked you. View profile.
                        </span>
                      </span>
                    </Link>
                    {/* Like back → creates the match (outside the link: no nested controls) */}
                    <button
                      type="button"
                      aria-label={`Like ${p.firstName} back`}
                      disabled={pending}
                      onClick={() =>
                        like.mutate({ profileId: p.id, firstName: p.firstName })
                      }
                      className="absolute right-3 bottom-3 grid size-8 cursor-pointer place-items-center rounded-full bg-brand text-white transition-colors hover:bg-brand-hover disabled:cursor-default disabled:opacity-60 lg:right-4 lg:bottom-4 lg:size-10"
                    >
                      <Heart
                        className="size-4 lg:size-5"
                        fill="currentColor"
                        aria-hidden
                      />
                    </button>
                  </li>
                );
              })}
          {isFetchingNextPage &&
            [0, 1].map((i) => (
              <li
                key={`more-${i}`}
                className="aspect-268/355 animate-pulse rounded-[20px] bg-fill"
              />
            ))}
        </ul>
        <div ref={sentinel} aria-hidden="true" />
        {!loading && list.length === 0 && (
          <EmptyState
            className="mt-6"
            {...(!likes.isError && !search.trim() && industry === "All"
              ? {
                  tone: "plain" as const,
                  image: "/images/likeEmpty.png",
                  title: "No likes yet",
                }
              : {})}
          >
            {likes.isError ? (
              <>
                We couldn’t load your likes.{" "}
                <button
                  type="button"
                  onClick={() => likes.refetch()}
                  className="cursor-pointer font-medium text-brand hover:underline"
                >
                  Try again
                </button>
              </>
            ) : search.trim() || industry !== "All" ? (
              "No likes match your search."
            ) : (
              "When someone likes your profile, they’ll show up here. Explore profiles and discover interesting people."
            )}
          </EmptyState>
        )}
      </div>
    </main>
  );
}
