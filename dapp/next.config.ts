import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "app.focus-pet.xyz" }],
        destination: "/app",
        permanent: false,
      },
    ];
  },
  // Allow ngrok and any tunnel host for local MiniPay testing
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok.io", "*.loca.lt"],
  // Pictures in the social preview are read from disk while the server runs.
  outputFileTracingIncludes: { "/api/og": ["./assets/og/*"] },
  async headers() {
    return [
      // Art keeps its name for good: a new picture gets a new file name.
      { source: "/(pets|items|scenes|badges|sounds)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=31536000" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: [
      "framer-motion",
      "lucide-react",
      "wagmi",
      "viem",
      "@supabase/supabase-js",
    ],
  },
};

export default nextConfig;
