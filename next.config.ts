import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Dev only: let phones on the home network (http://192.168.x.x:3000) load the
  // dev server's scripts, so testing on a real phone works
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  experimental: {
    // Keep navigations and Server Actions pending while offline, and retry them
    // when the connection returns. Exposes useOffline() from next/offline.
    useOffline: true,
    serverActions: {
      // Recipe photos upload through a Server Action; the storage bucket caps them at 5 MB
      bodySizeLimit: "6mb",
    },
  },
  async headers() {
    return [
      {
        // The service worker must always be re-checked so updates roll out
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
