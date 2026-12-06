import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Mirror the original WordPress URL structure (every route ends with "/").
  trailingSlash: true,
  images: {
    // AVIF first (smallest at equal quality), WebP fallback; masters in /public/media are high-quality WebP
    // (long edge ≤ 2560px) so every srcset width is a single fresh encode from the best available original.
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    // All imagery is downloaded locally into /public/media by scripts/download-media.mjs.
    // (SVG icons/logos are rendered with `unoptimized` so no SVG optimisation is enabled.)
    localPatterns: [{ pathname: "/media/**" }, { pathname: "/brand/**" }],
  },
};

export default nextConfig;
