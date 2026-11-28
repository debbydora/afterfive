"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { InterestDots } from "@/components/ui/chips";
import { Lightbox } from "./lightbox";
import { Workplace } from "./bits";

export type DetailData = {
  name: string;
  firstName: string;
  role: string;
  company: string;
  bio: string;
  idealDate?: string;
  interests: string[];
  avatar: string;
  gallery: string[];
};

const remote = (src: string) => /^https?:|^blob:/.test(src);

/** Loading placeholder with the same layout as ProfileDetail */
export function ProfileDetailSkeleton({ top }: { top?: ReactNode }) {
  const bar = "rounded-full bg-fill";
  return (
    <div
      className="animate-pulse lg:rounded-4xl lg:bg-panel lg:p-6"
      aria-busy="true"
      aria-label="Loading profile"
    >
      {top}
      <div className="flex items-center gap-3">
        <div className="size-12 rounded-full bg-fill lg:size-16" />
        <div className={`${bar} h-8 w-48`} />
      </div>
      <div className={`${bar} mt-4 h-4 w-60`} />
      <div className={`${bar} mt-3 h-3 w-full max-w-150`} />
      <div className={`${bar} mt-2 h-3 w-4/5 max-w-120`} />
      <div className="mt-6 flex gap-4">
        <div className={`${bar} h-12 flex-1 lg:max-w-60`} />
        <div className={`${bar} h-12 flex-1 lg:max-w-33`} />
      </div>
      <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="aspect-268/391 rounded-[14px] bg-fill lg:rounded-[20px]"
          />
        ))}
      </div>
    </div>
  );
}

export function ProfileDetail({
  data,
  top,
  actions,
  headingLevel = "h1",
}: {
  data: DetailData;
  top?: ReactNode;
  actions: ReactNode;
  headingLevel?: "h1" | "h2";
}) {
  const [photo, setPhoto] = useState<number | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const H = headingLevel;

  return (
    <div className="lg:rounded-4xl lg:bg-panel lg:p-6">
      {top}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setAvatarOpen(true)}
          aria-label={`View ${data.firstName}’s profile photo`}
          className="relative size-12 shrink-0 overflow-hidden rounded-full lg:size-16"
        >
          <Image
            src={data.avatar}
            alt=""
            fill
            sizes="64px"
            unoptimized={remote(data.avatar)}
            priority
            className="object-cover"
          />
        </button>
        <H className="font-serif text-[28px] leading-tight font-semibold text-brand lg:text-[32px]">
          {data.name}
        </H>
      </div>
      {(data.role || data.company) && (
        <Workplace className="mt-3 lg:mt-4">
          {[data.role, data.company].filter(Boolean).join(" at ")}
        </Workplace>
      )}
      {data.bio && (
        <p className="mt-2 max-w-190 text-sm leading-normal">{data.bio}</p>
      )}
      {data.idealDate && (
        <p className="mt-2 max-w-190 text-sm leading-normal">
          <span className="font-semibold">Ideal after-work date: </span>
          {data.idealDate}
        </p>
      )}
      {data.interests.length > 0 && (
        <InterestDots items={data.interests} className="mt-3" />
      )}

      <div className="mt-6 flex gap-4 lg:mt-8">{actions}</div>

      {data.gallery.length > 0 && (
        <section aria-labelledby="gallery-title" className="mt-6 lg:mt-8">
          <div className="flex items-center gap-2">
            <h2 id="gallery-title" className="text-sm font-semibold">
              Gallery
            </h2>
            <span
              aria-hidden="true"
              className="h-px flex-1 border-t border-dotted border-brand/70"
            />
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
            {data.gallery.map((src, i) => (
              <li key={src + i}>
                <button
                  type="button"
                  onClick={() => setPhoto(i)}
                  aria-label={`Open photo ${i + 1} of ${data.gallery.length}`}
                  className="relative block aspect-268/391 w-full overflow-hidden rounded-[14px] lg:rounded-[20px]"
                >
                  <Image
                    src={src}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    unoptimized={remote(src)}
                    priority={i < 2}
                    className="object-cover transition-transform duration-300 hover:scale-[1.03]"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Lightbox
        images={data.gallery}
        index={photo}
        onIndex={setPhoto}
        onClose={() => setPhoto(null)}
        name={data.firstName}
      />
      <Lightbox
        images={[data.avatar]}
        index={avatarOpen ? 0 : null}
        onIndex={() => {}}
        onClose={() => setAvatarOpen(false)}
        name={data.firstName}
        round
      />
    </div>
  );
}
