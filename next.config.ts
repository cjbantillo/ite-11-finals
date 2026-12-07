import type { NextConfig } from "next";

// Old static-site addresses keep working (students may have bookmarked them).
const old: [string, string][] = [
  ["/index.html", "/"],
  ["/topic5.html", "/topics/5"],
  ["/topic6.html", "/topics/6"],
  ["/topic7.html", "/topics/7"],
  ["/topic8.html", "/topics/8"],
  ["/login.html", "/login"],
  ["/exam.html", "/exam"],
  ["/admin.html", "/admin"],
];

const nextConfig: NextConfig = {
  async redirects() {
    return old.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default nextConfig;
