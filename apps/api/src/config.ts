import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const env = (key: string, fallback?: string): string => {
  const v = process.env[key];
  if (v && v.length > 0) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required env var: ${key}`);
};

const dataDir = resolve(env("DATA_DIR", "./_data"));
mkdirSync(dataDir, { recursive: true });

const buildsDir = resolve(env("BUILDS_DIR", "./_builds"));
mkdirSync(buildsDir, { recursive: true });

const uploadsDir = resolve(env("UPLOADS_DIR", "./_uploads"));
mkdirSync(uploadsDir, { recursive: true });

const publicBaseUrl = env("PUBLIC_BASE_URL", "http://localhost");

const deploymentDomain = env("DEPLOYMENT_DOMAIN", new URL(publicBaseUrl).hostname);

const deploymentUrl = (slug: string): string => {
  const u = new URL(publicBaseUrl);
  const port = u.port && u.port !== "80" && u.port !== "443" ? `:${u.port}` : "";
  return `${u.protocol}//${slug}.${deploymentDomain}${port}/`;
};

export const config = {
  port: Number(env("PORT", "3000")),
  dataDir,
  buildsDir,
  uploadsDir,
  databasePath: resolve(dataDir, "brimble.sqlite"),
  publicBaseUrl,
  deploymentDomain,
  deploymentUrl,
  caddyAdminUrl: env("CADDY_ADMIN_URL", "http://caddy:2019"),
  dockerSocketPath: env("DOCKER_SOCKET", "/var/run/docker.sock"),
  deploymentNetwork: env("DEPLOYMENT_NETWORK", "brimble_deployments"),
  containerPrefix: env("CONTAINER_PREFIX", "brimble-dep"),
  imagePrefix: env("IMAGE_PREFIX", "brimble-local"),
  defaultAppPort: Number(env("DEFAULT_APP_PORT", "3000")),
  buildConcurrency: Number(env("BUILD_CONCURRENCY", "2")),
  railpackBin: env("RAILPACK_BIN", "railpack"),
  buildkitHost: env("BUILDKIT_HOST", "tcp://buildkit:1234"),
} as const;

export type Config = typeof config;
