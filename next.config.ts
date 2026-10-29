import type { NextConfig } from "next";
import { getActiveLanIp, getAllLanIps } from "./scripts/detect-lan";

// In development, automatically permit detected LAN IPv4 origins for Next.js 16 dev resources (HMR, fonts)
const isDev = process.env.NODE_ENV !== "production";
const devIps: string[] = process.env.SYNAPSE_LAN_IP
  ? [process.env.SYNAPSE_LAN_IP]
  : typeof getAllLanIps === "function"
  ? getAllLanIps()
  : [getActiveLanIp()].filter((ip): ip is string => Boolean(ip));

const allowedDevOrigins: string[] = isDev
  ? devIps.flatMap((ip) => [ip, `${ip}:3000`])
  : [];

const nextConfig: NextConfig = {
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  /* config options here */
};

export default nextConfig;


