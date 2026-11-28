"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import Image from "next/image";
import { useEffect } from "react";
import { Modal } from "@/components/ui/modal";

/** Full-screen photo viewer with prev/next + keyboard arrows */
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
  const i = index ?? 0;
  const many = images.length > 1;
  const prev = () => onIndex((i - 1 + images.length) % images.length);
  const next = () => onIndex((i + 1) % images.length);

  useEffect(() => {
    if (!open || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      label={round ? `${name}’s profile photo` : `${name}’s gallery`}
      className="h-[calc(100dvh-2rem)] max-w-275 backdrop:bg-[#7f7f7f]"
    >
      <div
        className="relative grid h-full place-items-center"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-0 right-0 z-10 grid size-11 place-items-center rounded-full bg-white/90 text-ink hover:bg-white"
        >
          <X className="size-5" aria-hidden />
        </button>
        {round ? (
          <div className="relative size-[min(70vw,290px)] overflow-hidden rounded-full lg:size-72.5">
            <Image
              src={images[i]}
              alt={`${name}’s profile photo`}
              fill
              sizes="290px"
              className="object-cover"
            />
          </div>
        ) : (
          <figure className="relative aspect-384/560 w-[min(92vw,calc((100dvh-6rem)*0.686),500px)] overflow-hidden rounded-[20px]">
            <Image
              src={images[i]}
              alt={`${name}, photo ${i + 1} of ${images.length}`}
              fill
              sizes="500px"
              className="object-cover"
            />
            <figcaption className="sr-only" aria-live="polite">
              Photo {i + 1} of {images.length}
            </figcaption>
          </figure>
        )}
        {many && !round && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous photo"
              className="absolute top-1/2 left-0 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-plum text-white hover:bg-plum/85 sm:left-2 lg:left-8 lg:size-14"
            >
              <ArrowLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next photo"
              className="absolute top-1/2 right-0 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-plum text-white hover:bg-plum/85 sm:right-2 lg:right-8 lg:size-14"
            >
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
