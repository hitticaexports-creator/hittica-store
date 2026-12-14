import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Local preview of the partner surface: http://partners.localhost:3000
  allowedDevOrigins: ["partners.localhost", "*.localhost"],
  partialPrefetching: true,
  // Allow the 20 MiB catalogue archive and its multipart envelope through the auth proxy.
  experimental: { proxyClientMaxBodySize: "22mb" },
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
