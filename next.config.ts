import type { NextConfig } from "next";

const config: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "28mb" } },
  async redirects() {
    return [{ source: "/uploads/:path*", destination: "/api/anexos/:path*", permanent: false }];
  },
};

export default config;
