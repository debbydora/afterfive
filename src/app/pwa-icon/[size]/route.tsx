import { ImageResponse } from "next/og";
import { AppIcon } from "@/lib/app-icon";

/**
 * PNG install icons for the web app manifest (Android needs 192 + 512).
 * /pwa-icon/192, /pwa-icon/512, and /pwa-icon/512-maskable (extra padding
 * so Android's circle/squircle masks don't cut the heart).
 */
const SIZES = { "192": 192, "512": 512, "512-maskable": 512 } as const;

export const dynamic = "force-static";
export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size: key } = await params;
  const px = SIZES[key as keyof typeof SIZES];
  if (!px) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    <AppIcon size={px} inset={key.endsWith("maskable") ? 0.56 : 0.72} />,
    { width: px, height: px },
  );
}
