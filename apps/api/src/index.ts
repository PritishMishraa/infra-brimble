import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { config } from "./config.ts";
import { runMigrations } from "./db/migrate.ts";
import { orchestrator } from "./pipeline/orchestrator.ts";
import { deploymentsRouter } from "./routes/deployments.ts";
import { logsRouter } from "./routes/logs.ts";
import { uploadsRouter } from "./routes/uploads.ts";
import { caddy } from "./services/caddy.ts";
import { ping as dockerPing } from "./services/docker.ts";

runMigrations();

const app = new Hono();

app.use("*", logger());
app.use("/api/*", cors({ origin: "*", credentials: false }));

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    publicBaseUrl: config.publicBaseUrl,
  }),
);

app.route("/api/uploads", uploadsRouter);
app.route("/api/deployments", deploymentsRouter);
app.route("/api/deployments", logsRouter);

const startupChecks = async (): Promise<void> => {
  try {
    await dockerPing();
    console.log("[boot] docker socket reachable");
  } catch (err) {
    console.error("[boot] docker socket NOT reachable:", err);
  }

  try {
    await caddy.waitUntilReady();
    console.log("[boot] caddy admin api reachable");
  } catch (err) {
    console.error("[boot] caddy admin api never came up:", err);
  }

  await orchestrator.reconcileOnBoot();
};

void startupChecks();

const server = Bun.serve({
  port: config.port,
  hostname: "0.0.0.0",
  fetch: app.fetch,
  idleTimeout: 0,
});

console.log(`[boot] api listening on http://0.0.0.0:${server.port}`);

const shutdown = (signal: string): void => {
  console.log(`[shutdown] received ${signal}, draining...`);
  void server
    .stop(false)
    .catch((err: unknown) => {
      console.error("[shutdown] failed to stop server:", err);
    })
    .finally(() => {
      setTimeout(() => process.exit(0), 100);
    });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
