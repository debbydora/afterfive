"use client";

import { EmptyState } from "@/components/app/bits";
import clsx from "clsx";
import Link from "next/link";
import { useMemo } from "react";
import {
  toItem,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
  useUnreadCounts,
  type NotificationItem,
} from "@/lib/api/notifications";

/** Notifications + unread badge from the API */
export function useNotifications() {
  const list = useNotificationList();
  const counts = useUnreadCounts();
  const markOne = useMarkNotificationRead();
  const markAllM = useMarkAllNotificationsRead();

  const items = useMemo(
    () => list.data?.pages.flatMap((p) => p.items.map(toItem)) ?? [],
    [list.data],
  );
  const unread =
    counts.data?.notifications ?? items.filter((n) => n.unread).length;

  return {
    items,
    unread,
    unreadMessages: counts.data?.messages ?? 0,
    isLoading: list.isPending && list.fetchStatus !== "idle",
    isError: list.isError,
    hasMore: !!list.hasNextPage,
    loadingMore: list.isFetchingNextPage,
    loadMore: () => list.fetchNextPage(),
    markRead: (id: string) => markOne.mutate(id),
    markAll: () => markAllM.mutate(),
    markingAll: markAllM.isPending,
  };
}

export function MarkAllButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full cursor-pointer  bg-success-soft px-2 py-1 text-xs font-semibold text-success-text hover:bg-[#dcfae6] disabled:opacity-60 lg:text-sm"
    >
      Mark all as Read
    </button>
  );
}

export function NotificationList({
  items,
  level = "h3",
  onOpen,
  isLoading,
  isError,
  hasMore,
  loadingMore,
  onLoadMore,
  fit = "page",
}: {
  items: NotificationItem[];
  /** Empty message: most of the screen, or fill a full-height panel */
  fit?: "page" | "parent";
  level?: "h2" | "h3";
  /** Called when a notification is opened – marks it read */
  onOpen?: (id: string) => void;
  isLoading?: boolean;
  isError?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}) {
  const H = level;
  if (isLoading)
    return (
      <ul
        aria-busy="true"
        aria-label="Loading notifications"
        className="space-y-4"
      >
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-12 animate-pulse rounded-xl bg-white/60" />
        ))}
      </ul>
    );
  if (!items.length)
    return (
      <EmptyState tone="soft" fit={fit}>
        {isError
          ? "We couldn’t load your notifications."
          : "You’re all caught up. New likes and messages will show here."}
      </EmptyState>
    );
  return (
    <>
      <ul className="space-y-4 lg:space-y-6">
        {items.map((n) => {
          const inner = (
            <>
              <div className="flex items-start justify-between gap-4">
                <H className="flex items-center gap-1 font-serif text-[15px] font-bold text-ink lg:text-lg">
                  {n.unread && (
                    <>
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-success"
                      />
                      <span className="sr-only">Unread: </span>
                    </>
                  )}
                  {n.title}
                </H>
                <time
                  dateTime={n.createdAt}
                  className="shrink-0 text-[10px] font-light text-ink lg:text-sm"
                >
                  {n.time}
                </time>
              </div>
              <p className="mt-1 text-[11px] font-light text-ink lg:mt-2 md:text-sm">
                {n.body}
              </p>
            </>
          );
          const open = () => n.unread && onOpen?.(n.id);
          return (
            <li key={n.id}>
              {n.href ? (
                <Link
                  href={n.href}
                  onClick={open}
                  className={clsx(
                    "-mx-3 block rounded-xl px-3 py-2 transition-colors hover:bg-white",
                  )}
                >
                  {inner}
                </Link>
              ) : n.unread && onOpen ? (
                <button
                  type="button"
                  onClick={open}
                  className="-mx-3 block w-[calc(100%+1.5rem)] cursor-pointer rounded-xl px-3 py-2 text-left transition-colors hover:bg-white"
                >
                  {inner}
                </button>
              ) : (
                <div className="-mx-3 px-3 py-2">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
      {hasMore && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={loadingMore}
          className="mx-auto mt-6 block cursor-pointer text-sm font-medium text-brand hover:underline disabled:opacity-60"
        >
          {loadingMore ? "Loading…" : "Show older"}
        </button>
      )}
    </>
  );
}
