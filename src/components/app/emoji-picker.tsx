"use client";

import clsx from "clsx";
import {
  EmojiPicker as Frimousse,
  type EmojiPickerListCategoryHeaderProps,
  type EmojiPickerListEmojiProps,
  type EmojiPickerListRowProps,
} from "frimousse";
import { Search } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * Emoji picker for the chat composer, built on frimousse (unstyled, so it's
 * styled here to match the app): full current emoji set, search, skin tones.
 *
 * Emoji data is self-hosted in public/emojibase/en (the CSP only allows
 * same-origin fetches). Refresh it after updating `emojibase-data` with
 * `npm run emoji:sync`. It's only downloaded the first time the picker opens.
 */
const EMOJIBASE_URL = "/emojibase";

export function EmojiPicker({
  open,
  onPick,
  onClose,
  className,
}: {
  open: boolean;
  onPick: (emoji: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (ref.current?.contains(t) || t.closest("[data-emoji-toggle]")) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Emoji picker"
      className={clsx(
        "w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-3xl bg-white shadow-[0_12px_40px_rgba(16,24,40,0.18)]",
        className,
      )}
    >
      <Frimousse.Root
        emojibaseUrl={EMOJIBASE_URL}
        columns={8}
        onEmojiSelect={({ emoji }) => onPick(emoji)}
        className="isolate flex h-80 flex-col"
      >
        <div className="flex items-center gap-2 border-b border-fill p-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle"
              aria-hidden
            />
            <Frimousse.Search
              placeholder="Search emoji"
              aria-label="Search emoji"
              className="h-10 w-full rounded-full bg-fill pr-3 pl-9 text-base outline-none placeholder:text-subtle focus:ring-2 focus:ring-brand/30 lg:text-sm"
            />
          </div>
          <Frimousse.SkinToneSelector
            aria-label="Change skin tone"
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-xl hover:bg-fill"
          />
        </div>
        <Frimousse.Viewport className="relative flex-1 outline-none">
          <Frimousse.Loading className="absolute inset-0 grid place-items-center text-sm text-muted">
            Loading emoji…
          </Frimousse.Loading>
          <Frimousse.Empty className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">
            {({ search }) => `No emoji found for “${search}”`}
          </Frimousse.Empty>
          <Frimousse.List
            className="pb-2 select-none"
            components={{ CategoryHeader, Row, Emoji }}
          />
        </Frimousse.Viewport>
      </Frimousse.Root>
    </div>
  );
}

function CategoryHeader({
  category,
  className,
  ...props
}: EmojiPickerListCategoryHeaderProps) {
  return (
    <div
      className={clsx(
        "bg-white px-4 pt-3 pb-1 text-xs font-medium text-muted",
        className,
      )}
      {...props}
    >
      {category.label}
    </div>
  );
}

function Row({ children, className, ...props }: EmojiPickerListRowProps) {
  return (
    <div className={clsx("scroll-my-1 px-2", className)} {...props}>
      {children}
    </div>
  );
}

function Emoji({ emoji, className, ...props }: EmojiPickerListEmojiProps) {
  return (
    <button
      type="button"
      aria-label={`Insert ${emoji.label}`}
      className={clsx(
        "grid aspect-square flex-1 cursor-pointer place-items-center rounded-xl text-2xl",
        emoji.isActive && "bg-fill",
        className,
      )}
      {...props}
    >
      {emoji.emoji}
    </button>
  );
}
