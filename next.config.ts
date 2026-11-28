import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },

  serverExternalPackages: ["mysql2"],
};

export default nextConfig;