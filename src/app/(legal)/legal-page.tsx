import Link from "next/link";
import { AuthLogo } from "@/components/brand";

export function LegalPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-night-gradient px-4 py-6 lg:px-20">
        <Link href="/" aria-label="Afterfive home" className="rounded-md">
          <AuthLogo className="h-7" />
        </Link>
      </header>
      <main id="main" className="mx-auto max-w-180 px-4 py-10">
        <h1 className="font-serif text-[40px] font-semibold">{title}</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted [&_h2]:mt-8 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-ink">
          {children}
        </div>
      </main>
    </div>
  );
}
