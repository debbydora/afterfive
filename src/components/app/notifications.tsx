"use client";

import { EmptyState } from "@/components/app/bits";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RoundCheckbox } from "@/components/ui/round-checkbox";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import clsx from "clsx";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  toItem,
  useDeleteNotifications,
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
  const removeM = useDeleteNotifications();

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
    /** Permanent: some ids, or "all" */
    remove: (what: string[] | "all") => removeM.mutate(what),
    removing: removeM.isPending,
  };
}

/* ---------- Selecting + deleting ---------- */

/** Select mode for the notification list (checkboxes + bulk delete) */
export function useNotificationSelection(items: NotificationItem[]) {
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Only ids still in the list (deleted/refetched ones drop out)
  const selected = items.filter((n) => picked.has(n.id)).map((n) => n.id);
  return {
    selecting,
    selected,
    isSelected: (id: string) => picked.has(id),
    toggle: (id: string) =>
      setPicked((s) => {
        const next = new Set(s);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    allSelected: items.length > 0 && selected.length === items.length,
    toggleAll: () =>
      setPicked(
        selected.length === items.length
          ? new Set()
          : new Set(items.map((n) => n.id)),
      ),
    start: () => setSelecting(true),
    stop: () => {
      setSelecting(false);
      setPicked(new Set());
    },
  };
}

type Selection = ReturnType<typeof useNotificationSelection>;

/** "Select" / "Cancel" pill next to "Mark all as Read" */
export function SelectButton({
  selection,
  disabled,
}: {
  selection: Selection;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={selection.selecting ? selection.stop : selection.start}
      disabled={disabled && !selection.selecting}
      className="cursor-pointer rounded-full bg-fill px-2 py-1 text-xs font-semibold text-ink hover:bg-[#e2e5ea] disabled:opacity-60 lg:text-sm"
    >
      {selection.selecting ? "Cancel" : "Select"}
    </button>
  );
}

/**
 * Toolbar shown in select mode: "Select all" and ONE delete button that
 * follows the selection – none: disabled; some: "Delete (n)"; all:
 * "Delete all" (asks first, deletes every notification on the server).
 */
export function SelectionBar({
  selection,
  onDelete,
  busy,
  className,
}: {
  selection: Selection;
  onDelete: (what: string[] | "all") => void;
  busy?: boolean;
  className?: string;
}) {
  const [confirmAll, setConfirmAll] = useState(false);
  if (!selection.selecting) return null;
  const n = selection.selected.length;
  const all = selection.allSelected;
  return (
    <div
      className={clsx(
        "flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2",
        className,
      )}
    >
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <RoundCheckbox checked={all} onChange={selection.toggleAll} />
        Select all
      </label>
      <button
        type="button"
        onClick={() => {
          if (all) return setConfirmAll(true);
          onDelete(selection.selected);
          selection.stop();
        }}
        disabled={!n || busy}
        className="cursor-pointer rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm"
      >
        {all ? "Delete all" : n ? `Delete (${n})` : "Delete"}
      </button>
      <ConfirmDialog
        open={confirmAll}
        title="Delete all notifications"
        confirmLabel="Delete all"
        busy={busy}
        onClose={() => setConfirmAll(false)}
        onConfirm={() => {
          onDelete("all");
          setConfirmAll(false);
          selection.stop();
        }}
      >
        Every notification will be deleted permanently. This can’t be undone.
      </ConfirmDialog>
    </div>
  );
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
  selection,
  onDelete,
}: {
  items: NotificationItem[];
  /** Select mode: rows become checkboxes */
  selection?: Selection;
  /** Delete one (a bin button on hover, on devices with a mouse) */
  onDelete?: (id: string) => void;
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
          if (selection?.selecting)
            return (
              <li key={n.id}>
                <label className="-mx-3 flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-white">
                  <RoundCheckbox
                    checked={selection.isSelected(n.id)}
                    onChange={() => selection.toggle(n.id)}
                    aria-label={`Select: ${n.title}`}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">{inner}</div>
                </label>
              </li>
            );
          return (
            <li key={n.id} className="group relative">
              {onDelete && (
                <button
                  type="button"
                  aria-label={`Delete notification: ${n.title}`}
                  onClick={() => onDelete(n.id)}
                  // Mouse devices: appears on hover/keyboard focus. Touch
                  // devices use Select mode instead.
                  className="absolute top-1/2 right-0 z-10 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white text-muted shadow-sm hover:text-[#b42318] [@media(hover:hover)]:group-focus-within:grid [@media(hover:hover)]:group-hover:grid"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
              {(() => {
                const row = n.href ? (
                  <Link
                    href={n.href}
                    onClick={open}
                    className="block rounded-xl px-3 py-2 transition-colors hover:bg-white"
                  >
                    {inner}
                  </Link>
                ) : n.unread && onOpen ? (
                  <button
                    type="button"
                    onClick={open}
                    className="block w-full cursor-pointer rounded-xl px-3 py-2 text-left transition-colors hover:bg-white"
                  >
                    {inner}
                  </button>
                ) : (
                  <div className="px-3 py-2">{inner}</div>
                );
                // Touch screens: swipe right to delete
                return onDelete ? (
                  <SwipeToDelete
                    className="-mx-3"
                    onDelete={() => onDelete(n.id)}
                  >
                    {row}
                  </SwipeToDelete>
                ) : (
                  <div className="-mx-3">{row}</div>
                );
              })()}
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
