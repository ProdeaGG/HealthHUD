/**
 * Next.js Server Configuration
 * HealthHUD: Self-hosted fitness & biometrics command center.
 * Configured for standalone Docker deployment on Linux/CasaOS/Proxmox.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["ws"],
  /* config options here */
};

export default nextConfig;
