"use client";

import { ImageOff, Plus, Trash2, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { LoadingModal, Modal, SuccessContent } from "@/components/ui/modal";
import type { Photo } from "@/lib/api/onboarding";
import {
  PLACEHOLDER_PHOTO,
  usePhotoActions,
  useMyProfile,
  useUpdateProfile,
  type MyProfile,
} from "@/lib/api/profile";
import { useReference, type ReferenceOption } from "@/lib/api/reference";

const MAX_PHOTOS = 8;
const MAX_INTERESTS = 10;
const MIN_SIDE = 600;

const remote = (src: string) => /^https?:|^blob:/.test(src);

function Card({
  title,
  children,
  id,
  fit,
}: {
  title: string;
  children: ReactNode;
  id: string;
  fit?: boolean;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`rounded-[20px] bg-white p-3 ${fit ? "w-fit" : ""}`}
    >
      <h3
        id={id}
        className="mb-4 font-serif text-[#010202] text-base md:text-lg font-bold"
      >
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Rejects images smaller than 600×600 (the API's minimum) */
function checkSize(file: File) {
  return new Promise<string | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(
        img.naturalWidth < MIN_SIDE || img.naturalHeight < MIN_SIDE
          ? `Photos must be at least ${MIN_SIDE}×${MIN_SIDE}px.`
          : null,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("That file isn’t a supported image.");
    };
    img.src = url;
  });
}

/** Loads the profile, then renders the form with it */
export function EditProfileForm() {
  const me = useMyProfile();
  const interests = useReference("interests");

  if (me.data && interests.data)
    return <Form profile={me.data} options={interests.data} />;

  return (
    <div className="rounded-3xl lg:bg-fill lg:p-4">
      <h2 className="mb-4  text-[#010202] font-serif text-2xl font-bold lg:text-2xl">
        Edit Profile
      </h2>
      {me.isError || interests.isError ? (
        <p className="rounded-[20px] bg-white p-6 text-center text-sm text-muted">
          {(me.error ?? interests.error)?.message}{" "}
          <button
            type="button"
            onClick={() => {
              me.refetch();
              interests.refetch();
            }}
            className="cursor-pointer font-medium text-brand hover:underline"
          >
            Try again
          </button>
        </p>
      ) : (
        <div
          className="animate-pulse space-y-4"
          aria-busy="true"
          aria-label="Loading profile"
        >
          <div className="h-36 w-32 rounded-[20px] bg-white" />
          <div className="h-56 rounded-[20px] bg-white" />
          <div className="h-32 rounded-[20px] bg-white" />
          <div className="h-32 rounded-[20px] bg-white" />
        </div>
      )}
    </div>
  );
}

function PhotoTile({
  photo,
  index,
  onRemove,
  removing,
}: {
  photo: Photo;
  index: number;
  onRemove: () => void;
  removing: boolean;
}) {
  return (
    <li className="relative aspect-99/137 overflow-hidden rounded-2xl bg-fill">
      {photo.url ? (
        <Image
          src={photo.url}
          alt={`Gallery photo ${index + 1}`}
          fill
          sizes="160px"
          unoptimized={remote(photo.url)}
          className="object-cover"
        />
      ) : (
        <div className="grid h-full place-items-center p-2 text-center text-[11px] text-muted">
          {photo.reviewStatus === "rejected" ? (
            <span>
              <ImageOff className="mx-auto mb-1 size-5" aria-hidden />
              {photo.rejectionMessage ?? "Rejected"}
            </span>
          ) : (
            "In review"
          )}
        </div>
      )}
      {photo.url && photo.reviewStatus === "pending" && (
        <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
          In review
        </span>
      )}
      <button
        type="button"
        onClick={onRemove}
        disabled={removing}
        aria-label={`Remove photo ${index + 1}`}
        className="absolute bottom-3 left-1/2 grid size-8 -translate-x-1/2 cursor-pointer place-items-center rounded-full bg-brand-soft text-brand hover:bg-brand-tint disabled:opacity-50"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  );
}

function Form({
  profile,
  options,
}: {
  profile: MyProfile;
  options: ReferenceOption[];
}) {
  const nameById = (id: string) => options.find((o) => o.id === id)?.name;
  const optionByName = (n: string) =>
    options.find((o) => o.name.toLowerCase() === n.trim().toLowerCase());

  const [about, setAbout] = useState(profile.bio ?? "");
  const [ideal, setIdeal] = useState(profile.idealDate ?? "");
  const [interestIds, setInterestIds] = useState<string[]>(
    profile.interestIds ?? [],
  );
  const [newInterest, setNewInterest] = useState("");
  const [interestError, setInterestError] = useState<string>();
  const [photoError, setPhotoError] = useState<string>();
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const update = useUpdateProfile();
  const { upload, remove, primary } = usePhotoActions();

  const photos = [...(profile.photos ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  const primaryPhoto = photos.find((p) => p.isPrimary);
  const avatar =
    avatarPreview ??
    profile.primaryPhotoUrl ??
    primaryPhoto?.url ??
    photos.find((p) => p.url)?.url ??
    PLACEHOLDER_PHOTO;
  const empty = Math.max(0, MAX_PHOTOS - photos.length);
  const photoBusy = upload.isPending || remove.isPending || primary.isPending;

  function addInterest() {
    if (!newInterest.trim()) return;
    const match = optionByName(newInterest);
    if (!match)
      return setInterestError("Pick an interest from the suggestions.");
    if (interestIds.includes(match.id))
      return setInterestError("You’ve already added that.");
    if (interestIds.length >= MAX_INTERESTS) return;
    setInterestIds([...interestIds, match.id]);
    setNewInterest("");
    setInterestError(undefined);
  }

  async function changeAvatar(file: File) {
    setPhotoError(undefined);
    const err = await checkSize(file);
    if (err) return setPhotoError(err);
    setAvatarPreview(URL.createObjectURL(file));
    upload.mutate(
      { file, kind: "portrait", replacing: primaryPhoto?.id },
      {
        onSuccess: (photo) => {
          if (photo?.id && !photo.isPrimary) primary.mutate(photo.id);
        },
        onError: () => setAvatarPreview(null),
      },
    );
  }

  async function addPhotos(files: File[]) {
    setPhotoError(undefined);
    for (const file of files.slice(0, empty)) {
      const err = await checkSize(file);
      if (err) {
        setPhotoError(err);
        continue;
      }
      await upload.mutateAsync({ file, kind: "other" }).catch(() => {});
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    update.mutate(
      {
        bio: about.trim() || null,
        idealDate: ideal.trim() || null,
        interestIds,
      },
      { onSuccess: () => setSaved(true) },
    );
  }

  const suggestions = options.filter((o) => !interestIds.includes(o.id));
  const addSlots = Math.max(0, empty - (upload.isPending ? 1 : 0));

  return (
    <form
      onSubmit={save}
      className="rounded-3xl lg:bg-fill lg:p-4"
      aria-labelledby="edit-title"
    >
      <h2
        id="edit-title"
        className="mb-4 font-serif text-2xl font-semibold lg:text-xl"
      >
        Edit Profile
      </h2>

      <div className="space-y-4">
        {/* <Card title="Profile Photo" id="pp-title" fit></Card> */}

        <div className="relative mx-auto size-24">
          <Image
            src={avatar}
            alt="Your profile photo"
            fill
            sizes="96px"
            unoptimized={remote(avatar)}
            className="rounded-full object-cover"
          />
          <button
            type="button"
            onClick={() => avatarInput.current?.click()}
            disabled={photoBusy}
            aria-label="Change profile photo"
            className="absolute -top-1 -right-1 grid size-8 cursor-pointer place-items-center  text-brand  disabled:opacity-50"
          >
            <svg
              width="40"
              height="40"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                x="0.5"
                y="0.5"
                width="39"
                height="39"
                rx="19.5"
                fill="#FCE4EC"
              />
              <rect
                x="0.5"
                y="0.5"
                width="39"
                height="39"
                rx="19.5"
                stroke="#D81B60"
              />
              <path
                d="M19 10H17C12 10 10 12 10 17V23C10 28 12 30 17 30H23C28 30 30 28 30 23V21"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                stroke="#D81B60"
              />
              <path
                d="M24.0399 11.0193L16.1599 18.8993C15.8599 19.1993 15.5599 19.7893 15.4999 20.2193L15.0699 23.2293C14.9099 24.3193 15.6799 25.0793 16.7699 24.9293L19.7799 24.4993C20.1999 24.4393 20.7899 24.1393 21.0999 23.8393L28.9799 15.9593C30.3399 14.5993 30.9799 13.0193 28.9799 11.0193C26.9799 9.01928 25.3999 9.65928 24.0399 11.0193Z"
                strokeWidth="1.5"
                strokeMiterlimit="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                stroke="#D81B60"
              />
              <path
                d="M22.9102 12.1504C23.5802 14.5404 25.4502 16.4104 27.8502 17.0904"
                strokeWidth="1.5"
                strokeMiterlimit="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                stroke="#D81B60"
              />
            </svg>
          </button>
          <input
            ref={avatarInput}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) changeAvatar(f);
              e.target.value = "";
            }}
          />
        </div>

        <Card title="Gallery" id="gal-title">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((p, i) => (
              <PhotoTile
                key={p.id}
                photo={p}
                index={i}
                removing={remove.isPending && remove.variables === p.id}
                onRemove={() => remove.mutate(p.id)}
              />
            ))}
            {upload.isPending && (
              <li
                className="aspect-99/137 animate-pulse rounded-2xl bg-fill"
                aria-label="Uploading photo"
              />
            )}
            {Array.from({ length: addSlots }, (_, i) => (
              <li key={`add-${i}`}>
                <button
                  type="button"
                  onClick={() => photoInput.current?.click()}
                  disabled={photoBusy}
                  aria-label="Add a photo"
                  className="grid aspect-99/137 w-full cursor-pointer place-items-center rounded-2xl border border-brand bg-brand-soft hover:bg-brand-tint/50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-white text-brand">
                    <Plus className="size-4" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {photoError && (
            <p role="alert" className="mt-3 text-sm text-[#b42318]">
              {photoError}
            </p>
          )}
          <p className="mt-3 text-xs text-muted">
            New photos are reviewed before they appear on your profile.
          </p>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              addPhotos(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </Card>

        <Card title="Life beyond work" id="about-title">
          <TextArea
            label="About me"
            maxLength={300}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
          />
        </Card>

        <Card title="My ideal after-work date" id="ideal-title">
          <TextArea
            label="After-work date"
            maxLength={100}
            value={ideal}
            placeholder="e.g. Suya and a long walk on the Lekki–Ikoyi bridge"
            onChange={(e) => setIdeal(e.target.value)}
          />
        </Card>

        <Card
          title={`Interests (${interestIds.length}/${MAX_INTERESTS})`}
          id="int-title"
        >
          <div className="flex items-start gap-3 sm:gap-4">
            <TextField
              className="flex-1"
              label="Add interest"
              placeholder="e.g. Gaming"
              list="interest-options"
              autoComplete="off"
              value={newInterest}
              error={interestError}
              onChange={(e) => {
                setNewInterest(e.target.value);
                setInterestError(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addInterest();
                }
              }}
              disabled={interestIds.length >= MAX_INTERESTS}
            />
            <datalist id="interest-options">
              {suggestions.map((o) => (
                <option key={o.id} value={o.name} />
              ))}
            </datalist>
            <Button
              variant="outline"
              onClick={addInterest}
              disabled={interestIds.length >= MAX_INTERESTS}
              className="w-24 text-brand! sm:w-24.25"
            >
              Add
            </Button>
          </div>
          <ul className="mt-4 flex flex-wrap gap-3" aria-live="polite">
            {interestIds.map((id) => {
              const name = nameById(id) ?? "Interest";
              return (
                <li
                  key={id}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-fill pr-2 pl-4 text-sm font-semibold"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() =>
                      setInterestIds(interestIds.filter((x) => x !== id))
                    }
                    aria-label={`Remove ${name}`}
                    className="grid size-6 cursor-pointer place-items-center rounded-full border border-brand text-brand hover:bg-brand-soft"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="mt-6 flex justify-center">
        <Button
          type="submit"
          size="md"
          className="w-full sm:w-40"
          disabled={update.isPending}
        >
          Save Changes
        </Button>
      </div>

      <LoadingModal open={update.isPending} label="Saving changes" />
      <Modal
        open={saved}
        onClose={() => setSaved(false)}
        labelledBy="saved-title"
        className="max-w-100"
      >
        <div className="rounded-3xl bg-canvas">
          <SuccessContent
            title="Changes saved"
            titleId="saved-title"
            message="Your profile is up to date."
            action="Done"
            onAction={() => setSaved(false)}
          />
        </div>
      </Modal>
    </form>
  );
}
