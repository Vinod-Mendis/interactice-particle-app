import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Required to silence the "webpack config but no turbopack config" error in Next.js 16
  turbopack: {},
  webpack: (config) => {
    // TensorFlow.js references some Node.js built-ins; tell webpack they're
    // absent in the browser so it doesn't try to bundle them.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      os: false,
    };
    return config;
  },
};

export default nextConfig;
