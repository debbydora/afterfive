import clsx from "clsx";
import Image from "next/image";

/** Logo for auth screens & splash (light, for dark backgrounds). Size via height class, e.g. `h-10`. */
export function AuthLogo({
  className,
  priority,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/svg/authLogo.svg"
      alt="Afterfive"
      width={326}
      height={62}
      priority={priority}
      className={clsx("w-auto select-none", className)}
    />
  );
}

/** Logo for the rest of the app. Size via height class, e.g. `h-6`. */
export function AppLogo({
  className,
  priority,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/svg/appLogo.svg"
      alt="Afterfive"
      width={84}
      height={16}
      priority={priority}
      className={clsx("w-auto select-none", className)}
    />
  );
}

const HEART =
  "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.1c2.1-.2 3.9.8 5.4 2.6 1.5-1.8 3.3-2.8 5.4-2.6 3.7.4 5.7 4.3 4.2 7.7C19.5 16.4 12 21 12 21z";

export function HeartMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d={HEART}
        fill="#FF1A6C"
        stroke="#FF1A6C"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d={HEART} transform="translate(5.4 5.6) scale(.55)" fill="#fff" />
    </svg>
  );
}

/** "afterfive" wordmark. `tone` controls the colour of "after". */
export function Wordmark({
  tone = "dark",
  accent = "five",
  className,
}: {
  tone?: "dark" | "light";
  accent?: string;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-block font-sans font-semibold leading-none tracking-[-0.04em] select-none",
        className,
      )}
    >
      <span className={tone === "light" ? "text-white" : "text-ink"}>
        after
      </span>
      <span className="text-[#FF1A6C]">{accent}</span>
    </span>
  );
}

export function LogoStacked({ className }: { className?: string }) {
  return (
    <span className={clsx("flex flex-col items-center gap-1", className)}>
      <HeartMark className="h-14 w-14" />
      <AppLogo className="h-4.5" />
    </span>
  );
}
