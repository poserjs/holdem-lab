import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack(config) {
    config.experiments = {
      ...(config.experiments ?? {}),
      asyncWebAssembly: true,
    };
    config.output = {
      ...(config.output ?? {}),
      environment: {
        ...(config.output?.environment ?? {}),
        asyncFunction: true,
      },
    };
    return config;
  },
};

export default nextConfig;
