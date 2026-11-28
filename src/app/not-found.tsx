import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};
import { HeartMark } from "@/components/brand";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-canvas px-4 text-center">
      <div>
        <HeartMark className="mx-auto size-16" />
        <h1 className="mt-6 font-serif text-[40px] font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">This page clocked out early.</p>
        <ButtonLink href="/" className="mt-8 w-[200px]">
          Go home
        </ButtonLink>
      </div>
    </main>
  );
}
