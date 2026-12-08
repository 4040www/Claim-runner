import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads the signed-in session and live SQLite data, so pages render per request.
  cacheComponents: false,
  serverExternalPackages: ["better-sqlite3"],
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
