"use client";

import { EmptyState } from "@/components/app/bits";
import Link from "next/link";
import {
  ProfileDetail,
  ProfileDetailSkeleton,
} from "@/components/app/profile-detail";
import { toDetail, useMyProfile } from "@/lib/api/profile";
import { useReference } from "@/lib/api/reference";

export function MyProfileView() {
  const me = useMyProfile();
  const interests = useReference("interests");
  const top = (
    <h1 className="mb-6 font-serif text-[32px] font-semibold lg:mb-8">
      Profile
    </h1>
  );

  const p = me.data
    ? toDetail(me.data, (id) => interests.data?.find((o) => o.id === id)?.name)
    : null;

  return (
    <main
      id="main"
      className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32 md:px-20 lg:p-10"
    >
      {!p ? (
        me.isError ? (
          <div className="lg:rounded-4xl lg:bg-panel lg:p-6">
            {top}
            <EmptyState>
              {me.error.message}{" "}
              <button
                type="button"
                onClick={() => me.refetch()}
                className="cursor-pointer font-medium text-brand hover:underline"
              >
                Try again
              </button>
            </EmptyState>
          </div>
        ) : (
          <ProfileDetailSkeleton top={top} />
        )
      ) : (
        <ProfileDetail
          headingLevel="h2"
          data={{ ...p, name: `${p.firstName} ${p.lastName}`.trim() }}
          top={top}
          actions={
            <>
              <Link
                href="/likes"
                className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand-soft text-sm font-medium hover:bg-brand-tint/60 sm:max-w-47 lg:h-14"
              >
                Likes ({me.data?.likesReceivedCount ?? 0})
              </Link>
              {/* <Link
                href="/more/edit-profile"
                className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-fill text-sm font-medium hover:bg-[#e2e5ea] sm:max-w-47 lg:hidden"
              >
                Edit Profile
              </Link> */}
            </>
          }
        />
      )}
    </main>
  );
}
