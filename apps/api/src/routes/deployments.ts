import { Hono } from "hono";
import { z } from "zod";
import { CreateDeploymentInput, type DeploymentStatus } from "@brimble/shared";
import { orchestrator } from "../pipeline/orchestrator.ts";
import { deploymentsRepo } from "../services/deployments-repo.ts";
import type { SourceSpec } from "../pipeline/source.ts";

const RollbackInput = z.object({ imageTag: z.string().min(1) });
const EnvVars = z.record(z.string(), z.string());

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "app";

const ensureUniqueSlug = (base: string): string => {
  let slug = base;
  let n = 1;
  while (deploymentsRepo.getBySlug(slug)) {
    n += 1;
    const suffix = `-${n}`;
    slug = base.slice(0, 40 - suffix.length) + suffix;
  }
  return slug;
};

const deploymentToSourceSpec = (
  dep: ReturnType<typeof deploymentsRepo.get>,
): SourceSpec => {
  if (!dep) throw new Error("deployment not found");
  if (dep.source.kind === "git") {
    return { kind: "git", repo: dep.source.repo, ref: dep.source.ref };
  }
  return { kind: "upload", uploadId: dep.source.uploadId };
};

const parseEnvJson = (envJson: string | null): Record<string, string> | undefined => {
  if (!envJson) return undefined;
  const parsed: unknown = JSON.parse(envJson);
  return EnvVars.parse(parsed);
};

export const deploymentsRouter = new Hono()
  .get("/", (c) => c.json({ deployments: deploymentsRepo.list() }))

  .post("/", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = CreateDeploymentInput.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "invalid input", issues: parsed.error.flatten() },
        400,
      );
    }
    const input = parsed.data;
    const id = crypto.randomUUID();
    const slug = ensureUniqueSlug(slugify(input.name));

    const dep = deploymentsRepo.create({
      id,
      name: input.name,
      slug,
      sourceKind: input.source.kind,
      sourceRepo: input.source.kind === "git" ? input.source.repo : null,
      sourceRef: input.source.kind === "git" ? input.source.ref : null,
      uploadId: input.source.kind === "upload" ? input.source.uploadId : null,
      port: input.port ?? null,
      envJson: input.envVars ? JSON.stringify(input.envVars) : null,
    });

    orchestrator.enqueue({
      deploymentId: id,
      slug,
      source:
        input.source.kind === "git"
          ? {
              kind: "git",
              repo: input.source.repo,
              ref: input.source.ref,
            }
          : { kind: "upload", uploadId: input.source.uploadId },
      port: input.port ?? null,
      env: input.envVars,
    });

    return c.json(dep, 201);
  })

  .get("/:id", (c) => {
    const dep = deploymentsRepo.get(c.req.param("id"));
    if (!dep) return c.json({ error: "not found" }, 404);
    return c.json(dep);
  })

  .post("/:id/redeploy", (c) => {
    const id = c.req.param("id");
    const dep = deploymentsRepo.get(id);
    if (!dep) return c.json({ error: "not found" }, 404);

    const inFlight: DeploymentStatus[] = ["cloning", "building", "deploying"];
    if (inFlight.includes(dep.status)) {
      return c.json({ error: `cannot redeploy while ${dep.status}` }, 409);
    }

    deploymentsRepo.update(id, {
      status: "pending",
      errorMessage: null,
    });
    const fresh = deploymentsRepo.get(id)!;
    const row = deploymentsRepo.getRow(id)!;
    orchestrator.enqueue({
      deploymentId: id,
      slug: dep.slug,
      source: deploymentToSourceSpec(dep),
      port: dep.port,
      env: parseEnvJson(row.envJson),
    });
    return c.json(fresh);
  })

  .post("/:id/rollback", async (c) => {
    const id = c.req.param("id");
    const dep = deploymentsRepo.get(id);
    if (!dep) return c.json({ error: "not found" }, 404);

    const body: unknown = await c.req.json().catch(() => null);
    const parsed = RollbackInput.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "imageTag required" }, 400);
    }
    const imageTag = parsed.data.imageTag;
    const known = deploymentsRepo.imagesFor(id).some((i) => i.tag === imageTag);
    if (!known) {
      return c.json({ error: "imageTag not in this deployment's history" }, 400);
    }
    if (imageTag === dep.imageTag && dep.status === "running") {
      return c.json(dep);
    }

    deploymentsRepo.update(id, {
      status: "pending",
      imageTag,
      errorMessage: null,
    });
    const fresh = deploymentsRepo.get(id)!;
    const row = deploymentsRepo.getRow(id)!;
    orchestrator.enqueue({
      deploymentId: id,
      slug: dep.slug,
      source: deploymentToSourceSpec(dep),
      port: dep.port,
      env: parseEnvJson(row.envJson),
      imageTag,
    });
    return c.json(fresh);
  })

  .post("/:id/stop", async (c) => {
    const id = c.req.param("id");
    const dep = deploymentsRepo.get(id);
    if (!dep) return c.json({ error: "not found" }, 404);
    await orchestrator.stop(id);
    return c.json(deploymentsRepo.get(id));
  })

  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    const dep = deploymentsRepo.get(id);
    if (!dep) return c.json({ error: "not found" }, 404);
    await orchestrator.destroy(id);
    return c.body(null, 204);
  })

  .get("/:id/images", (c) => {
    const id = c.req.param("id");
    if (!deploymentsRepo.get(id)) return c.json({ error: "not found" }, 404);
    return c.json({ images: deploymentsRepo.imagesFor(id) });
  });
