/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@monorepo/ui"],
  experimental: {
    esmExternals: 'loose',
  },
}

module.exports = nextConfig
