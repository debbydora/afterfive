import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
