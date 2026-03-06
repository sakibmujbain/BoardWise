import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@chess/shared', '@chess/db'],
};

export default nextConfig;
