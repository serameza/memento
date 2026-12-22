import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Enable standalone output for Docker
  output: 'standalone',

  // The guide reads its chapters and the size of its screenshots from disk
  outputFileTracingIncludes: {
    '/help': ['./content/help/**/*'],
    '/help/*': ['./content/help/**/*'],
  },

  // Type-check at build time (TS errors block the build)
  typescript: {
    ignoreBuildErrors: false,
  },

  // These server-side packages use Node.js internals (buffers, native modules, etc.)
  // and must not be bundled by Turbopack — they are required directly by Node.js at runtime.
  // exceljs pulls unzipper, whose S3 support requires an SDK that is not installed: do not bundle it.
  serverExternalPackages: ['pptxgenjs', 'dagre', 'elkjs', 'exceljs'],

  // Serve dynamically uploaded files via API route (public/ is read-only in production)
  async rewrites() {
    return [
      {
        source: '/uploads/:path*',
        destination: '/api/uploads/:path*',
      },
    ]
  },

  async headers() {
    return [
      {
        // Slides run in a sandbox without an origin of their own: fonts need this to load there.
        source: '/vendor/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
      {
        // Apply to all routes
        source: '/(.*)',
        headers: [
          // Prevent clickjacking
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Prevent MIME-type sniffing
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Limit referrer info to same-origin
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Disable browser features not needed by the app
          {
            key: 'Permissions-Policy',
            // microphone=(self): voice dictation in the editor needs it
            value: 'camera=(), microphone=(self), geolocation=(), payment=()',
          },
          // HSTS — enforce HTTPS for 1 year (prod only; harmless in dev)
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          // Baseline CSP that cannot break scripts or styles; a script-src policy with nonces
          // must first run in Report-Only (inline scripts, KaTeX, Mermaid, Excalidraw).
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
    ]
  },

  async redirects() {
    return [
      {
        source: '/shared',
        destination: '/?shared=1',
        permanent: false,
      },
      {
        source: '/reminders',
        destination: '/home?reminders=1',
        permanent: false,
      },
    ]
  },

  // Image optimization (enabled for better performance)
  images: {
    formats: ['image/avif', 'image/webp'],
  },

  // Hide the "compiling" indicator
  devIndicators: false,

  // React strict mode: double-invokes effects/renders in DEV ONLY (zero prod impact).
  // Catches missing cleanups and side-effects in render. May surface pre-existing
  // dev-mode issues that were hidden when this was disabled.
  reactStrictMode: true,
}

export default nextConfig
