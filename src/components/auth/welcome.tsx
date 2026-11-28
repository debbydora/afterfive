import { AppLogo } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { Terms } from "./auth-shell";
import { Collage } from "./collage";

function Actions() {
  return (
    <div className="flex gap-3">
      <ButtonLink href="/signup" className="flex-1">
        Get started
      </ButtonLink>
      <ButtonLink href="/login" variant="dark" className="w-25 shrink-0">
        Log in
      </ButtonLink>
    </div>
  );
}

/**
 * Welcome screen shown after the splash on mobile & tablet (< lg).
 * Desktop skips it — the splash redirects straight to /login.
 */
export function Welcome() {
  return (
    <>
      {/* Mobile */}
      <div className="flex min-h-dvh flex-col bg-canvas px-4 pt-[calc(env(safe-area-inset-top)+40px)] pb-[calc(env(safe-area-inset-bottom)+24px)] md:hidden">
        <AppLogo priority className="mx-auto h-7" />

        <Collage delay={2} className="mt-12" />

        <div className="mt-auto pt-10">
          {/* The page's main heading (also what search engines read) */}
          <h1 className="font-serif text-[40px] leading-[1.2] font-semibold text-ink">
            <span className="sr-only">Afterfive: </span>
            Love beyond
            <br />
            the 9-to-5
          </h1>
          <p className="mt-1 text-sm text-ink">
            Meet fellow 9-to-5 professionals. Every workplace is verified.
          </p>
          <div className="mt-12">
            <Actions />
          </div>
          <Terms className="mt-4" />
        </div>
      </div>
    </>
  );
}
