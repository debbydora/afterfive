import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/app/bits";
import { SECTIONS } from "../sections";
import { SettingsPanel } from "../settings-panels";
import { EditProfileForm } from "../edit-profile";

export function generateStaticParams() {
  return SECTIONS.map((s) => ({ section: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  const s = SECTIONS.find((x) => x.slug === section);
  return { title: s?.label ?? "More" };
}

export default async function MoreSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const s = SECTIONS.find((x) => x.slug === section);
  if (!s) notFound();
  return (
    <>
      <div className="mb-2 flex items-center lg:hidden">
        <BackLink fallback="/more" className="-ml-2" label="Back to More" />
      </div>
      <h1 className="sr-only lg:hidden">{s.label}</h1>
      {section === "edit-profile" ? (
        <EditProfileForm />
      ) : (
        <SettingsPanel slug={section} />
      )}
    </>
  );
}
