"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SearchBox, EmptyState } from "@/components/app/bits";
import {
  MarkAllButton,
  NotificationList,
  SelectButton,
  SelectionBar,
  useNotificationSelection,
  useNotifications,
} from "@/components/app/notifications";
import {
  ProfileCard,
  ProfileCardSkeleton,
} from "@/components/app/profile-card";
import { PushPrompt } from "@/components/app/push-prompt";
import { FilterChips } from "@/components/ui/chips";
import { useDebounced, useDiscovery } from "@/lib/api/discovery";
import { idByName, useReference } from "@/lib/api/reference";
import type { Industry } from "@/lib/data";

const PAGE_SIZE = 10;

export function HomeView() {
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState<Industry | "All">("All");
  const notes = useNotifications();
  const selection = useNotificationSelection(notes.items);
  const industries = useReference("industries");
  const search = useDebounced(q, 300);

  const feed = useDiscovery({
    search,
    industryId:
      industry === "All" ? undefined : idByName(industries.data, industry),
    pageSize: PAGE_SIZE,
  });
  const results = feed.data ?? [];
  /** Any discovery call except "load next page" (which appends a skeleton instead) */
  const loading =
    (feed.isFetching && !feed.isFetchingNextPage) ||
    (feed.isPending && feed.fetchStatus !== "idle");

  // Load the next page when the bottom of the list scrolls into view
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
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
      className="flex gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 lg:px-10 lg:pt-10 lg:pb-10 xl:gap-25"
    >
      <section
        aria-labelledby="picks-title"
        className="w-full lg:max-w-148 lg:rounded-4xl lg:bg-panel md:px-16 lg:px-6 lg:pt-6 lg:pb-4 xl:shrink-0"
      >
        <div className="flex items-center gap-4">
          <SearchBox
            value={q}
            onChange={setQ}
            label="Search profiles"
            className="flex-1"
          />
          <Link
            href="/notifications"
            aria-label={`Notifications, ${notes.unread} unread`}
            className="relative grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand xl:hidden"
          >
            <Bell className="size-5" fill="currentColor" aria-hidden />
            {notes.unread > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[9px] font-semibold text-white"
              >
                {notes.unread > 99 ? "99+" : notes.unread}
              </span>
            )}
          </Link>
        </div>
        <FilterChips
          value={industry}
          onChange={setIndustry}
          className="mt-4 "
        />
        <PushPrompt className="mt-4" />
        {/* <h1
          id="picks-title"
          className="mt-6 font-serif text-[32px] leading-tight font-semibold "
        >
          Worth logging off for
        </h1> */}
        <p className="sr-only" aria-live="polite">
          {loading
            ? "Loading profiles"
            : `${results.length} ${results.length === 1 ? "profile" : "profiles"} shown`}
        </p>
        <div className="mt-6 space-y-4 " aria-busy={feed.isFetching}>
          {loading
            ? [0, 1].map((i) => <ProfileCardSkeleton key={i} />)
            : results.map((p, i) => (
                <ProfileCard key={p.id || i} profile={p} priority={i === 0} />
              ))}
          {!loading && !feed.isPending && results.length === 0 && (
            <EmptyState>
              {feed.isError
                ? feed.error.message
                : search || industry !== "All"
                  ? "No matches yet. Try another search or filter."
                  : "No one new right now. Check back soon."}
            </EmptyState>
          )}
          <div ref={sentinel} aria-hidden="true" />
          {isFetchingNextPage && <ProfileCardSkeleton />}
        </div>
      </section>

      <aside
        aria-labelledby="notif-title"
        className="sticky top-10 hidden h-[calc(100dvh-5rem)] flex-1 flex-col rounded-4xl bg-panel p-6 xl:flex xl:max-w-119.5"
      >
        <div className="mb-6 flex shrink-0 items-center justify-between gap-4">
          <h2 id="notif-title" className="font-serif text-[32px] font-semibold">
            Notifications
          </h2>
          <div className="flex items-center gap-2">
            {!selection.selecting && (
              <MarkAllButton
                onClick={notes.markAll}
                disabled={!notes.unread || notes.markingAll}
              />
            )}
            <SelectButton
              selection={selection}
              disabled={!notes.items.length}
            />
          </div>
        </div>
        <SelectionBar
          selection={selection}
          onDelete={notes.remove}
          busy={notes.removing}
          className="mb-4 shrink-0"
        />
        {/* Panel stays within the screen; the list scrolls inside it */}
        <div className="-mx-3 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3">
          <NotificationList
            items={notes.items}
            selection={selection}
            onDelete={(id) => notes.remove([id])}
            onOpen={notes.markRead}
            isLoading={notes.isLoading}
            isError={notes.isError}
            hasMore={notes.hasMore}
            loadingMore={notes.loadingMore}
            onLoadMore={notes.loadMore}
            fit="parent"
          />
        </div>
      </aside>
    </main>
  );
}
