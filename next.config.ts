import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The historical Markdown files in /data are read on the server.
  // Make sure they ship with every serverless function on Vercel.
  outputFileTracingIncludes: {
    "/**": ["./data/**/*"],
  },
  transpilePackages: ["three"],
};

export default nextConfig;
