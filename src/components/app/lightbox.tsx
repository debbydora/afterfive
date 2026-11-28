"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { Modal } from "@/components/ui/modal";

/** API photos are signed Cloudinary URLs – load them as-is */
const remote = (src: string) => /^https?:|^blob:/.test(src);

/**
 * Full-screen photo viewer: the page blurs behind a large photo, with
 * prev/next arrows at the screen edges, keyboard arrows and swipe.
 */
export function Lightbox({
  images,
  index,
  onIndex,
  onClose,
  name,
  round,
}: {
  images: string[];
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  name: string;
  round?: boolean;
}) {
  const open = index !== null;
  const i = Math.min(index ?? 0, Math.max(0, images.length - 1));
  const many = images.length > 1 && !round;
  const prev = () => onIndex((i - 1 + images.length) % images.length);
  const next = () => onIndex((i + 1) % images.length);
  const swipeFrom = useRef<number | null>(null);

  useEffect(() => {
    if (!open || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Preload the neighbours so the arrows feel instant
  useEffect(() => {
    if (!open || !many) return;
    for (const j of [i - 1, i + 1]) {
      const src = images[(j + images.length) % images.length];
      if (src) new window.Image().src = src;
    }
  }, [open, many, i, images]);

  const src = images[i];

  return (
    <Modal
      open={open}
      onClose={onClose}
      label={round ? `${name}’s profile photo` : `${name}’s gallery`}
      className="m-0 h-dvh max-h-none w-screen max-w-none backdrop:bg-white/55 backdrop:backdrop-blur-md"
    >
      <div
        className="relative grid h-full place-items-center p-4"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onPointerDown={(e) => (swipeFrom.current = e.clientX)}
        onPointerUp={(e) => {
          const from = swipeFrom.current;
          swipeFrom.current = null;
          if (!many || from === null) return;
          const dx = e.clientX - from;
          if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-white text-ink shadow-md hover:bg-fill lg:top-6 lg:right-6"
        >
          <X className="size-5" aria-hidden />
        </button>

        {src &&
          (round ? (
            <div className="relative size-[min(80vw,420px)] overflow-hidden rounded-full shadow-2xl">
              <Image
                src={src}
                alt={`${name}’s profile photo`}
                fill
                sizes="420px"
                unoptimized={remote(src)}
                className="object-cover"
              />
            </div>
          ) : (
            <figure className="relative aspect-384/560 w-[min(calc(100vw-2rem),calc((100dvh-4rem)*0.686))] overflow-hidden rounded-3xl bg-fill shadow-2xl">
              <Image
                key={src}
                src={src}
                alt={`${name}, photo ${i + 1} of ${images.length}`}
                fill
                sizes="(min-width: 1024px) 700px, 100vw"
                unoptimized={remote(src)}
                draggable={false}
                className="object-cover select-none"
              />
              <figcaption className="sr-only" aria-live="polite">
                Photo {i + 1} of {images.length}
              </figcaption>
            </figure>
          ))}

        {many && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous photo"
              className="absolute top-1/2 left-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-plum text-white shadow-lg hover:bg-plum/85 lg:left-16 lg:size-16"
            >
              <ArrowLeft className="size-5 lg:size-6" aria-hidden />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next photo"
              className="absolute top-1/2 right-3 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-plum text-white shadow-lg hover:bg-plum/85 lg:right-16 lg:size-16"
            >
              <ArrowRight className="size-5 lg:size-6" aria-hidden />
            </button>
            <p
              aria-hidden="true"
              className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs text-white"
            >
              {i + 1} / {images.length}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
