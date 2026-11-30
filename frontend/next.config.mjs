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
      afterFiles: [{ source: '/:path*', destination: '/' }],
      beforeFiles: [],
      fallback: [],
    }
  },
}

export default nextConfig
