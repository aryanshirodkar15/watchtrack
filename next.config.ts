import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @libsql/client is a native module; keep it external to the server bundle.
  serverExternalPackages: ["@libsql/client"],
};

export default nextConfig;
