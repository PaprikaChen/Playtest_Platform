import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep server-only binary/zip helpers out of the bundler.
  serverExternalPackages: ["ts-ebml", "jszip", "@huggingface/transformers", "onnxruntime-node", "ffmpeg-static"],
  // Lets a production build run alongside `next dev` (e.g. NEXT_DIST_DIR=.next-build npm run build).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    // middleware.ts (creator password) sees every request; without this Next cuts request bodies at 10 MB,
    // which would break build uploads (ZIP_LIMITS.maxZipBytes is 100 MB).
    middlewareClientMaxBodySize: "110mb",
  },
};

export default nextConfig;
