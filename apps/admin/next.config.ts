import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'export',
  images: { unoptimized: true },

  // The admin is an internal static console: no API routes, no secrets, no
  // server runtime to deploy. Data overrides export as a reviewable JSON file.
  trailingSlash: true,
};

export default config;
