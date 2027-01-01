import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import { codeBuildId } from "./src/lib/build/build-id";

const BASE_PATH_PATTERN = /^(\/[A-Za-z0-9._~-]+)*$/;

function readBasePath(): string {
  const value = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  if (!BASE_PATH_PATTERN.test(value)) {
    throw new Error(
      `NEXT_PUBLIC_BASE_PATH must be empty or look like "/clearsweep" (no trailing slash); got "${value}"`,
    );
  }
  return value;
}

/** "YYYY-MM-DD+<short commit>" (date only outside git), with the UTC build date. Shown as "Data as of … (UTC)" in the footer. */
function readDataVersion(): string {
  const preset = process.env.NEXT_PUBLIC_DATA_VERSION;
  if (preset !== undefined && preset !== "") return preset;
  const date = new Date().toISOString().slice(0, 10);
  try {
    const commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    return commit === "" ? date : `${date}+${commit}`;
  } catch {
    return date;
  }
}

const basePath = readBasePath();

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  generateBuildId: () => codeBuildId(process.cwd(), basePath),
  env: { NEXT_PUBLIC_DATA_VERSION: readDataVersion() },
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
