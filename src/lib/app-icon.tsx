/** Heart app icon for generated PNGs (Apple touch icon, PWA install icons) */
const HEART =
  "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.1c2.1-.2 3.9.8 5.4 2.6 1.5-1.8 3.3-2.8 5.4-2.6 3.7.4 5.7 4.3 4.2 7.7C19.5 16.4 12 21 12 21z";

/** `inset`: share of the canvas the heart may use (maskable icons need ~0.6) */
export function AppIcon({ size, inset = 0.72 }: { size: number; inset?: number }) {
  const heart = Math.round(size * inset);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fdfdfc",
      }}
    >
      <svg width={heart} height={heart} viewBox="0 0 24 24">
        <path
          d={HEART}
          fill="#FF1A6C"
          stroke="#FF1A6C"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d={HEART} transform="translate(5.4 5.6) scale(.55)" fill="#fff" />
      </svg>
    </div>
  );
}
