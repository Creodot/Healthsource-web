import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  // Mirror the original WordPress URL structure (every route ends with "/").
  trailingSlash: true,
  images: {
    // GitHub Pages serves the local image files directly without Next's image optimizer.
    unoptimized: true,
  },
};

export default nextConfig;
