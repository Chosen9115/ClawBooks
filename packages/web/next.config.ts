import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@clawbooks/core",
    "duckdb",
    "@mapbox/node-pre-gyp",
    "node-gyp",
    "@anthropic-ai/sdk",
    "execa",
  ],
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Externalize native/Node.js modules and workspace packages
      // that webpack cannot bundle (native bindings, import.meta.url, etc.)
      const externals = config.externals as unknown[];
      externals.push(
        /^@clawbooks\/core/,
        "duckdb",
        "@mapbox/node-pre-gyp",
        "node-gyp",
        "aws-sdk",
      );
    }
    return config;
  },
};

export default nextConfig;
