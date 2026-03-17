/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  transpilePackages: ["wagmi", "viem", "@wagmi/core", "@wagmi/connectors"],
  webpack(config, { isServer }) {
    config.resolve.fallback = { fs: false, net: false, tls: false };

    // We only use MetaMask — stub out the Safe connector's problematic CJS deps
    // so webpack never tries to parse their `import.meta` syntax.
    config.resolve.alias = {
      ...config.resolve.alias,
      "@safe-global/safe-apps-sdk":      false,
      "@safe-global/safe-apps-provider": false,
    };

    config.plugins.push(
      new (require("webpack").IgnorePlugin)({
        resourceRegExp: /^@react-native-async-storage\/async-storage$/,
      })
    );
    return config;
  },
};

module.exports = nextConfig;
