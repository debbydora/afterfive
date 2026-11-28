import clsx from "clsx";
import Image from "next/image";

/**
 * Three photo cards. The centre card pops in, then the two side cards
 * slide out from behind it — one to the left, one to the right.
 * `delay` (seconds) lets the sequence wait for e.g. the splash screen.
 */
export function Collage({
  single,
  delay = 0.2,
  className,
}: {
  single?: boolean;
  delay?: number;
  className?: string;
}) {
  if (single) {
    return (
      <div
        style={{ animationDelay: `${delay}s` }}
        className={clsx(
          "relative mx-auto aspect-206/308 w-51.5 animate-card-pop motion-reduce:animate-none",
          className,
        )}
      >
        <Image
          src="/images/amara-1.webp"
          alt="A smiling Afterfive member"
          fill
          priority
          sizes="206px"
          className="rounded-[40px] object-cover"
        />
      </div>
    );
  }
  return (
    <div
      className={clsx(
        "relative mx-auto aspect-430/328 w-full max-w-107.5",
        className,
      )}
      aria-hidden="true"
    >
      <div
        style={{ animationDelay: `${delay + 0.35}s` }}
        className="absolute top-[11%] left-[4%] aspect-206/284 w-[45%] animate-fan-left overflow-hidden rounded-[13%/9%] shadow-lg motion-reduce:animate-none"
      >
        <Image
          src="/svg/left.svg"
          alt=""
          fill
          sizes="200px"
          className="object-cover object-[30%_30%]"
        />
      </div>
      <div
        style={{ animationDelay: `${delay + 0.35}s` }}
        className="absolute top-[9%] right-3 aspect-206/295 w-[45%]  animate-fan-right overflow-hidden rounded-[13%/9%] shadow-lg motion-reduce:animate-none"
      >
        <Image
          src="/svg/right.svg"
          alt=""
          fill
          sizes="200px"
          className="object-cover "
        />
      </div>
      <div
        style={{ animationDelay: `${delay}s` }}
        className="absolute top-[3%] left-[27%] aspect-206/308 w-[48%] animate-card-pop overflow-hidden rounded-[13%/9%] shadow-xl  motion-reduce:animate-none"
      >
        <Image
          src="/svg/middle.svg"
          alt=""
          fill
          priority
          sizes="210px"
          className="object-cover"
        />
      </div>
    </div>
  );
}
