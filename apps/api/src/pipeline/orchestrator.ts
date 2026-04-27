import { TERMINAL_STATUSES, type DeploymentStatus } from "@brimble/shared";
import { config } from "../config.ts";
import { caddy } from "../services/caddy.ts";
import { containerNameFor, followLogs, run, stopContainer } from "../services/docker.ts";
import { deploymentsRepo } from "../services/deployments-repo.ts";
import { logBus } from "../services/log-bus.ts";
import { railpackBuild } from "./build.ts";
import { prepareSource, type SourceSpec } from "./source.ts";

interface Job {
  deploymentId: string;
  slug: string;
  source: SourceSpec;
  port?: number | null;
  env?: Record<string, string>;
  imageTag?: string;
}

const runtimeDisposers = new Map<string, () => void>();

const setStatus = (
  deploymentId: string,
  status: DeploymentStatus,
  patch: Parameters<typeof deploymentsRepo.update>[1] = {},
): void => {
  deploymentsRepo.update(deploymentId, { status, ...patch });
  logBus.emit(deploymentId, "system", `status -> ${status}`);
};

const fail = (deploymentId: string, err: unknown): void => {
  const message = err instanceof Error ? err.message : String(err);
  logBus.emit(deploymentId, "system", `pipeline failed: ${message}`);
  deploymentsRepo.update(deploymentId, {
    status: "failed",
    errorMessage: message,
  });
};

const detachRuntime = (deploymentId: string): void => {
  const dispose = runtimeDisposers.get(deploymentId);
  if (dispose) {
    try {
      dispose();
    } catch {
      logBus.emit(deploymentId, "system", `failed to dispose runtime`);
    }
    runtimeDisposers.delete(deploymentId);
  }
};

const runPipeline = async (job: Job): Promise<void> => {
  const { deploymentId, slug } = job;
  const containerName = containerNameFor(slug, deploymentId);

  let imageTag = job.imageTag ?? null;
  let cleanup: (() => Promise<void>) | null = null;

  try {
    if (!imageTag) {
      setStatus(deploymentId, "cloning");
      const prepared = await prepareSource(deploymentId, job.source);
      cleanup = prepared.cleanup;

      setStatus(deploymentId, "building");
      const built = await railpackBuild(
        deploymentId,
        slug,
        prepared.contextDir,
      );
      imageTag = built.imageTag;
      deploymentsRepo.recordImage(deploymentId, imageTag);
    } else {
      logBus.emit(
        deploymentId,
        "system",
        `reusing existing image ${imageTag} (skipping build)`,
      );
    }

    deploymentsRepo.update(deploymentId, { imageTag });
    setStatus(deploymentId, "deploying");
    detachRuntime(deploymentId);

    const port = job.port ?? config.defaultAppPort;
    const { id: containerId } = await run({
      deploymentId,
      imageTag,
      containerName,
      port,
      env: job.env ?? {},
    });
    deploymentsRepo.update(deploymentId, { containerId, port });

    await caddy.upsertRoute({
      deploymentId,
      slug,
      host: `${slug}.${config.deploymentDomain}`,
      upstreamHost: containerName,
      upstreamPort: port,
    });

    const dispose = await followLogs(deploymentId, containerName);
    runtimeDisposers.set(deploymentId, dispose);

    setStatus(deploymentId, "running");
    logBus.emit(deploymentId, "system", `live at ${config.deploymentUrl(slug)}`);
  } catch (err) {
    fail(deploymentId, err);
    await caddy.removeRoute(deploymentId).catch(() => {});
    await stopContainer(containerName).catch(() => {});
  } finally {
    if (cleanup) await cleanup().catch(() => {});
  }
};

class Queue {
  private waiting: Job[] = [];
  private active = 0;

  push(job: Job): void {
    this.waiting.push(job);
    this.drain();
  }

  private drain(): void {
    while (this.active < config.buildConcurrency && this.waiting.length) {
      const next = this.waiting.shift()!;
      this.active++;
      void runPipeline(next).finally(() => {
        this.active--;
        this.drain();
      });
    }
  }
}

const queue = new Queue();

export const orchestrator = {
  enqueue(job: Job): void {
    queue.push(job);
  },

  async stop(deploymentId: string): Promise<void> {
    const dep = deploymentsRepo.get(deploymentId);
    if (!dep) return;
    const containerName = containerNameFor(dep.slug, dep.id);
    detachRuntime(deploymentId);
    await caddy.removeRoute(deploymentId).catch(() => {});
    await stopContainer(containerName).catch(() => {});
    deploymentsRepo.update(deploymentId, {
      status: "stopped",
      containerId: null,
    });
    logBus.emit(deploymentId, "system", "stopped");
  },

  async destroy(deploymentId: string): Promise<void> {
    await this.stop(deploymentId).catch(() => {});
    deploymentsRepo.delete(deploymentId);
  },

  async reconcileOnBoot(): Promise<void> {
    for (const dep of deploymentsRepo.list()) {
      if (TERMINAL_STATUSES.has(dep.status)) continue;
      if (dep.status === "running") {
        const containerName = containerNameFor(dep.slug, dep.id);
        try {
          await caddy.upsertRoute({
            deploymentId: dep.id,
            slug: dep.slug,
            host: `${dep.slug}.${config.deploymentDomain}`,
            upstreamHost: containerName,
            upstreamPort: dep.port ?? config.defaultAppPort,
          });
          const dispose = await followLogs(dep.id, containerName);
          runtimeDisposers.set(dep.id, dispose);
          logBus.emit(dep.id, "system", "reattached after api restart");
          deploymentsRepo.update(dep.id, {
            errorMessage: null,
          });
        } catch (err) {
          deploymentsRepo.update(dep.id, {
            status: "failed",
            errorMessage: `failed to reattach: ${(err as Error).message}`,
          });
        }
      } else {
        deploymentsRepo.update(dep.id, {
          status: "failed",
          errorMessage: "api restarted while pipeline was in flight",
        });
      }
    }
  },
};
