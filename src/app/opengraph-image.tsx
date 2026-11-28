import { ImageResponse } from "next/og";

export const alt = "Afterfive — Love beyond the 9-to-5";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        color: "white",
        background: "radial-gradient(circle at 0% 0%, #44041f, #160512 60%)",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 64,
          fontWeight: 700,
          letterSpacing: -2,
        }}
      >
        <span>after</span>
        <span style={{ color: "#FF1A6C" }}>five</span>
      </div>
      <div style={{ fontSize: 80, marginTop: 40, lineHeight: 1.1 }}>
        Love beyond the 9-to-5
      </div>
      <div style={{ fontSize: 32, marginTop: 24, opacity: 0.85 }}>
        Dating for busy professionals. Every member’s workplace is verified.
      </div>
    </div>,
    size,
  );
}
