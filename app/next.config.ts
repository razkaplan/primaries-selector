import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // the election overview moved from /knesset to the home page, and later
      // to /overview when the live feed took the home page
      { source: "/knesset", destination: "/overview", permanent: false },
      // the live feed started at /live and became the home page
      { source: "/live", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
