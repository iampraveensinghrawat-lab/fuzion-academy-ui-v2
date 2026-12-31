/** @type {import('next').NextConfig} */
function resolveSupabaseHost() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (raw) {
    try {
      return new URL(raw).hostname.toLowerCase();
    } catch {
      // fallback below
    }
  }
  return 'sohjuzelzhfzygtmkzkt.supabase.co';
}

const SUPABASE_HOST = resolveSupabaseHost();
const IS_VERCEL_PREVIEW = process.env.VERCEL_ENV === 'preview';
const PREVIEW_SCRIPT_SRC = IS_VERCEL_PREVIEW ? ' https://vercel.live' : '';
const PREVIEW_CONNECT_SRC = IS_VERCEL_PREVIEW
  ? ' https://vercel.live wss://ws-us3.pusher.com'
  : '';
const PREVIEW_FRAME_SRC = IS_VERCEL_PREVIEW ? ' https://vercel.live' : '';

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false, // Disables 'X-Powered-By: Next.js' to prevent framework fingerprinting
  productionBrowserSourceMaps: false,

  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', 'recharts'],
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2592000,
    dangerouslyAllowSVG: false, // Mitigates SVG XSS / RCE vulnerabilities
    contentDispositionType: 'inline',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      { protocol: 'https', hostname: 'placehold.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: SUPABASE_HOST },
    ],
  },

  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'fuzion-academy-ui-v2.vercel.app' }],
        destination: 'https://shineyourskill.com/:path*',
        permanent: true,
      },
    ];
  },

  async headers() {
    const gameSandboxCsp =
      "default-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://fonts.googleapis.com https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://esm.sh data: blob:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-same-origin allow-forms allow-modals;";

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Content-Security-Policy',
            value:
              `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'${PREVIEW_SCRIPT_SRC}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; connect-src 'self' https://${SUPABASE_HOST} wss://${SUPABASE_HOST} https://generativelanguage.googleapis.com${PREVIEW_CONNECT_SRC}; frame-src 'self' https://${SUPABASE_HOST} https://www.google.com https://maps.google.com https://www.youtube-nocookie.com https://drive.google.com${PREVIEW_FRAME_SRC} blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self';`,
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
      {
        source: '/games/:path+',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: gameSandboxCsp },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
      {
        source: '/api/game-runner',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: gameSandboxCsp },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
