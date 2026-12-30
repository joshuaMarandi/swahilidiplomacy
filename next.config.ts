import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  // Cache Components stays off on purpose: with it, an unknown program or event
  // address answers 200 instead of 404. Public pages are regenerated on a timer.
  poweredByHeader: false,
  // deploy/update.sh packs the site into one small folder.
  output: process.env.STANDALONE ? "standalone" : undefined,
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  serverExternalPackages: ["sharp"],
  images: {
    remotePatterns: supabaseUrl
      ? [new URL("/storage/v1/object/public/public-media/**", supabaseUrl)]
      : [],
  },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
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
