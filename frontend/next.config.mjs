/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      // v0's catch-all, so any page URL (like /sales) opens the app,
      // but it must never swallow /api or /_next requests
      afterFiles: [{ source: "/:path((?!api/|_next/).*)", destination: "/" }],
      beforeFiles: [],
      fallback: [],
    }
  },
}

export default nextConfig