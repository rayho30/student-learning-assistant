import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
