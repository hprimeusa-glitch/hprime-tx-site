import type { NextConfig } from "next";
import { appliances } from "./lib/data/appliances";

const nextConfig: NextConfig = {
  // Image optimization
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  // Headers for security and performance
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
        ],
      },
      {
        // Preview deployments must never be indexed: the canonical points at the
        // production domain, but the alias is still crawlable on its own.
        source: '/:path*',
        has: [{ type: 'host', value: '.*\\.vercel\\.app' }],
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ];
  },

  // Redirects from old H-Prime WordPress site
  async redirects() {
    return [
      // Old nearby-city links appended a second suffix to the service URL.
      ...appliances.map(({ slug }) => ({
        source: `/cities/:city/brands/:brand/services/${slug}-repair-repair`,
        destination: `/cities/:city/brands/:brand/services/${slug}-repair`,
        statusCode: 301 as const,
      })),
      // Old service pages → New service pages
      {
        source: '/services/refrigerator-repair-service',
        destination: '/services/refrigerator-repair',
        permanent: true,
      },
      {
        source: '/services/washer-repair-service',
        destination: '/services/washer-repair',
        permanent: true,
      },
      {
        source: '/services/dryer-repair-service',
        destination: '/services/dryer-repair',
        permanent: true,
      },
      {
        source: '/services/dishwasher-repair-service',
        destination: '/services/dishwasher-repair',
        permanent: true,
      },
      {
        source: '/services/oven-repair-service',
        destination: '/services/oven-repair',
        permanent: true,
      },
      {
        source: '/services/freezer-repair-service',
        destination: '/services/freezer-repair',
        permanent: true,
      },
      // Contact page
      {
        source: '/contacts',
        destination: '/#contact',
        permanent: true,
      },
    ];
  },

  // Experimental features
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
