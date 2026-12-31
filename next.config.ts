import type { NextConfig } from 'next';

const config: NextConfig = {
  // The Docker image uses the self-contained build. `npm start` uses the normal one.
  output: process.env.STANDALONE ? 'standalone' : undefined,
  devIndicators: false,
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    },
  ],
  // The PDF report reads its fonts and logo from here
  outputFileTracingIncludes: { '/api/reviews/*/report': ['src/print/*'] },
  outputFileTracingExcludes: { '*': ['data/**', 'design/**', 'tests/**', '.env*'] },
};

export default config;
