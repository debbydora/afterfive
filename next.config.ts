import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/** Origin of the realtime hub (WebSockets go straight to the API host) */
function realtimeOrigins() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_REALTIME_URL ?? "");
    const ws = url.protocol === "http:" ? "ws:" : "wss:";
    return [url.origin, `${ws}//${url.host}`];
  } catch {
    return []; // relative URL → same origin, covered by 'self'
  }
}

/**
 * Content Security Policy: the browser only runs our own scripts, only talks
 * to our own server + the realtime hub, and refuses to be framed.
 * ('unsafe-inline' scripts are needed by Next.js's statically rendered
 * pages; external scripts are still blocked.)
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Profile/chat photos are signed Cloudinary (or other https) URLs
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  ["connect-src 'self'", ...realtimeOrigins(), ...(isDev ? ["ws:"] : [])].join(
    " ",
  ),
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Old-browser fallback for frame-ancestors (clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera/mic for calls, location for onboarding – this site only; the
  // rest switched off
  {
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), serial=(), bluetooth=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig: NextConfig = {
  // Don't advertise the framework/version
  poweredByHeader: false,

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The service worker must always be fresh and served from the root
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },

  // The backend doesn't allow browser (CORS) requests from our origin, so
  // API calls go to /api/v1/* on this app and Next forwards them.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, "");
    if (!target) return [];
    return [
      { source: "/api/v1/:path*", destination: `${target}/api/v1/:path*` },
    ];
  },
};

export default nextConfig;
