import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * Link preview card (WhatsApp, iMessage, X, LinkedIn, Slack…):
 * heart mark + Afterfive wordmark + tagline on the app's light background.
 */
export const alt = "Afterfive — Love beyond the 9-to-5";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const HEART =
  "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.1c2.1-.2 3.9.8 5.4 2.6 1.5-1.8 3.3-2.8 5.4-2.6 3.7.4 5.7 4.3 4.2 7.7C19.5 16.4 12 21 12 21z";

const file = (...p: string[]) => readFile(join(process.cwd(), "public", ...p));

export default async function OgImage() {
  const [wordmark, serif, sans] = await Promise.all([
    file("images", "app-logo-wordmark.png"),
    file("fonts", "cormorant", "CormorantGaramond-SemiBold.ttf"),
    file("fonts", "Outfit", "Outfit-Regular.ttf"),
  ]);
  const logo = `data:image/png;base64,${wordmark.toString("base64")}`;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#fdfdfc",
        backgroundImage:
          "radial-gradient(circle at 0% 0%, #fce4ec 0%, rgba(253,253,252,0) 45%), radial-gradient(circle at 100% 100%, #fce4ec 0%, rgba(253,253,252,0) 45%)",
        color: "#0b0b0c",
      }}
    >
      <svg width={132} height={132} viewBox="0 0 24 24">
        <path
          d={HEART}
          fill="#FF1A6C"
          stroke="#FF1A6C"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d={HEART} transform="translate(5.4 5.6) scale(.55)" fill="#fff" />
      </svg>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- decorative; the card has alt text */}
      <img
        src={logo}
        width={520}
        height={97}
        style={{ marginTop: 28 }}
      />
      <div
        style={{
          marginTop: 44,
          fontFamily: "Cormorant",
          fontSize: 68,
          lineHeight: 1.1,
        }}
      >
        Love beyond the 9-to-5
      </div>
      <div
        style={{
          marginTop: 14,
          fontFamily: "Outfit",
          fontSize: 28,
          color: "#475467",
        }}
      >
        Dating for busy professionals. Every workplace is verified.
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Cormorant", data: serif, weight: 600, style: "normal" },
        { name: "Outfit", data: sans, weight: 400, style: "normal" },
      ],
    },
  );
}
