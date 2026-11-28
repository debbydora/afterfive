"use client";

import clsx from "clsx";
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./button";

/** Accessible modal built on the native <dialog> element (focus trap, Esc, inert background). */
export function Modal({
  open,
  onClose,
  labelledBy,
  label,
  children,
  className,
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  label?: string;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
      className={clsx(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-visible bg-transparent p-0 text-ink backdrop:bg-black/40",
        className,
      )}
    >
      {open && children}
    </dialog>
  );
}

/** White card with the brand loader: a black dot emerges from the top of the pink dot, then orbits it. */
export function LoadingCard({
  label = "Loading",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        "grid place-items-center rounded-4xl bg-white",
        className,
      )}
    >
      <span
        className="relative grid size-16 place-items-center"
        aria-hidden="true"
      >
        {/* Orbit track — rotates around the pink dot's centre */}
        <span className="absolute inset-0 grid animate-orbit place-items-center motion-reduce:animate-none">
          <span className="size-7 animate-orbit-emerge rounded-full bg-black motion-reduce:animate-none motion-reduce:-translate-y-14.5" />
        </span>
        <span className="relative size-16 rounded-full bg-brand" />
      </span>
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function LoadingModal({
  open,
  label,
}: {
  open: boolean;
  label?: string;
}) {
  return (
    <Modal
      open={open}
      onClose={() => {}}
      dismissible={false}
      label={label ?? "Loading"}
      className="max-w-62.5"
    >
      <LoadingCard label={label} className="aspect-square w-full" />
    </Modal>
  );
}

export function SuccessContent({
  title = "All Done!",
  message,
  action,
  onAction,
  titleId,
}: {
  title?: string;
  message: string;
  action: string;
  onAction: () => void;
  titleId?: string;
}) {
  return (
    <div className="flex flex-col items-center px-6 pt-6 pb-6 text-center sm:px-8">
      <Image
        src="/success.png"
        alt=""
        width={196}
        height={196}
        className="size-40 sm:size-48"
        priority
      />
      <h2 id={titleId} className="mt-6 text-2xl font-semibold sm:text-[28px]">
        {title}
      </h2>
      <p className="mt-3 text-sm text-ink">{message}</p>
      <Button block className="mt-8" onClick={onAction} autoFocus>
        {action}
      </Button>
    </div>
  );
}
