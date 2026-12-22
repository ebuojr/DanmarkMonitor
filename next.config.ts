import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: process.cwd() },
  // Always put titles and canonical links in <head>. Next otherwise streams
  // them into the body for crawlers it does not know, such as those of AI search.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
