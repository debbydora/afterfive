"use client";

import clsx from "clsx";
import { Trash2 } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";

/** Width of the revealed "Delete" button */
const ACTION = 88;
/** Finger travel before deciding between a swipe and a scroll */
const SLOP = 8;

/**
 * Swipe right to delete, for touch screens (mouse users get other controls).
 * - Short swipe: the row stays open on a red "Delete" button.
 * - Swipe past half the width: the row slides away and is deleted.
 * - Mostly-vertical movement is left to the page (it scrolls as usual).
 * The row needs a solid background (`surface`) to cover the red action.
 */
export function SwipeToDelete({
  children,
  onDelete,
  label = "Delete",
  disabled,
  className,
  surface = "bg-canvas lg:bg-panel",
}: {
  children: ReactNode;
  onDelete: () => void;
  label?: string;
  disabled?: boolean;
  className?: string;
  surface?: string;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [animate, setAnimate] = useState(false);
  const drag = useRef<{
    x: number;
    y: number;
    base: number;
    dir?: "h" | "v";
  } | null>(null);
  /** A swipe just happened → swallow the click that follows it */
  const swiped = useRef(false);

  const width = () => rowRef.current?.offsetWidth ?? 320;

  function remove() {
    setAnimate(true);
    setX(width());
    setTimeout(onDelete, 200);
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.pointerType !== "touch") return;
    drag.current = { x: e.clientX, y: e.clientY, base: x };
    swiped.current = false;
    setAnimate(false);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      d.dir = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      if (d.dir === "h") e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.dir !== "h") return;
    swiped.current = true;
    setX(Math.max(0, Math.min(width(), d.base + dx)));
  }

  function up() {
    const d = drag.current;
    drag.current = null;
    if (d?.dir !== "h") return;
    setAnimate(true);
    if (x > width() / 2) remove();
    else setX(x > ACTION / 2 ? ACTION : 0);
  }

  const open = x > 0;

  return (
    <div className={clsx("relative overflow-hidden rounded-xl", className)}>
      {/* Behind the row */}
      <div className="absolute inset-0 flex items-center justify-start bg-[#d92d20]">
        <button
          type="button"
          onClick={remove}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          className="flex h-full w-22 cursor-pointer flex-col items-center justify-center gap-1 text-xs font-semibold text-white"
        >
          <Trash2 className="size-5" aria-hidden />
          {label}
        </button>
      </div>
      <div
        ref={rowRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          // The click at the end of a swipe: ignore it
          if (swiped.current) {
            e.preventDefault();
            e.stopPropagation();
            swiped.current = false;
            return;
          }
          // Tapping an open row closes it instead of opening the item
          if (open) {
            e.preventDefault();
            e.stopPropagation();
            setAnimate(true);
            setX(0);
          }
        }}
        style={{ transform: x ? `translateX(${x}px)` : undefined }}
        className={clsx(
          "relative touch-pan-y",
          surface,
          animate && "transition-transform duration-200 ease-out",
        )}
      >
        {children}
      </div>
    </div>
  );
}
