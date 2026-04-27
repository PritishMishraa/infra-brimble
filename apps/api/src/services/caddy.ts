import { config } from "../config.ts";
import { logBus } from "./log-bus.ts";

const ROUTE_ID_PREFIX = "dep-";

export interface UpsertRouteParams {
  deploymentId: string;
  slug: string;
  host: string;
  upstreamHost: string;
  upstreamPort: number;
}

const adminUrl = (path: string): string =>
  `${config.caddyAdminUrl.replace(/\/+$/, "")}${path}`;

const request = async (
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> => {
  const res = await fetch(adminUrl(path), {
    method,
    headers: body != null ? { "content-type": "application/json" } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text().catch(() => "");
    throw new Error(`caddy ${method} ${path} -> ${res.status}: ${text}`);
  }
  return res;
};

const routePath = (deploymentId: string): string =>
  `/id/${ROUTE_ID_PREFIX}${deploymentId}`;

export const buildRoute = (p: UpsertRouteParams) => ({
  "@id": `${ROUTE_ID_PREFIX}${p.deploymentId}`,
  match: [{ host: [p.host] }],
  handle: [
    {
      handler: "reverse_proxy",
      upstreams: [{ dial: `${p.upstreamHost}:${p.upstreamPort}` }],
    },
  ],
  terminal: true,
});

export const caddy = {
  async upsertRoute(p: UpsertRouteParams): Promise<void> {
    await request("DELETE", routePath(p.deploymentId));
    const route = buildRoute(p);
    // Deployment routes must win against the catch-all platform route.
    await request("PUT", "/config/apps/http/servers/srv0/routes/0", route);
    logBus.emit(
      p.deploymentId,
      "system",
      `caddy: route host ${p.host} -> ${p.upstreamHost}:${p.upstreamPort}`,
    );
  },

  async removeRoute(deploymentId: string): Promise<void> {
    await request("DELETE", routePath(deploymentId));
  },

  async waitUntilReady(timeoutMs = 30_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastErr: unknown;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(adminUrl("/config/"));
        if (res.ok) return;
      } catch (err) {
        lastErr = err;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`caddy admin api never came up: ${String(lastErr)}`);
  },
};
