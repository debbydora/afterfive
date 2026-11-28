"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthLogo } from "@/components/brand";

/**
 * Branded splash: logo holds on the dark gradient, then shrinks away.
 * If `redirectTo` is set, navigates there when the animation finishes
 * (the overlay stays up until the next page replaces it — no flash).
 */
export function SplashIntro({
  redirectTo: target,
  redirectDesktopOnly,
}: {
  redirectTo?: string;
  /** On mobile, fade out to reveal the page instead of redirecting. */
  redirectDesktopOnly?: boolean;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"show" | "zoom" | "done">("show");
  const [redirectTo, setRedirectTo] = useState(target);

  useEffect(() => {
    // Tablet and up skip the welcome screen and go straight to `target`
    const isDesktop = window.matchMedia("(min-width: 768px)").matches;
    const dest = redirectDesktopOnly && !isDesktop ? undefined : target;
    setRedirectTo(dest);
    if (dest) router.prefetch(dest);
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const hold = reduce ? 600 : 1200;
    const t1 = setTimeout(() => setPhase("zoom"), hold);
    const t2 = setTimeout(() => {
      if (dest) router.replace(dest);
      else setPhase("done");
    }, hold + 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [target, redirectDesktopOnly, router]);

  if (phase === "done") return null;
  const zoom = phase === "zoom";
  // When redirecting, keep the background solid and only shrink the logo.
  const fade = zoom && !redirectTo;
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 grid place-items-center overflow-hidden bg-[#13060f] transition-opacity duration-700 ease-in motion-reduce:duration-300 ${
        fade ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        backgroundImage:
          "linear-gradient(160deg, #3a0424 0%, #1a0614 35%, #12050f 65%, #3a0424 100%)",
      }}
    >
      <div
        className={`transition-transform duration-700 ease-in motion-reduce:transition-none ${
          zoom ? "scale-0" : "scale-100"
        }`}
      >
        <AuthLogo priority className="h-[min(14vw,62px)]" />
      </div>
    </div>
  );
}
