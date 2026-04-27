import { desc, eq } from "drizzle-orm";
import type { Deployment, DeploymentStatus } from "@brimble/shared";
import { config } from "../config.ts";
import { db } from "../db/client.ts";
import { deployments, images, type DeploymentRow } from "../db/schema.ts";

const toApi = (row: DeploymentRow): Deployment => {
  const source: Deployment["source"] =
    row.sourceKind === "git"
      ? {
          kind: "git",
          repo: row.sourceRepo ?? "",
          ref: row.sourceRef ?? "main",
        }
      : { kind: "upload", uploadId: row.uploadId ?? "" };

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status as DeploymentStatus,
    source,
    imageTag: row.imageTag,
    containerId: row.containerId,
    port: row.port,
    url: row.status === "running" ? config.deploymentUrl(row.slug) : null,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

export interface CreateRow {
  id: string;
  name: string;
  slug: string;
  sourceKind: "git" | "upload";
  sourceRepo?: string | null;
  sourceRef?: string | null;
  uploadId?: string | null;
  port?: number | null;
  envJson?: string | null;
}

export const deploymentsRepo = {
  list(): Deployment[] {
    return db
      .select()
      .from(deployments)
      .orderBy(desc(deployments.createdAt))
      .all()
      .map(toApi);
  },

  get(id: string): Deployment | null {
    const row = db
      .select()
      .from(deployments)
      .where(eq(deployments.id, id))
      .get();
    return row ? toApi(row) : null;
  },

  getRow(id: string): DeploymentRow | null {
    return (
      db.select().from(deployments).where(eq(deployments.id, id)).get() ?? null
    );
  },

  getBySlug(slug: string): Deployment | null {
    const row = db
      .select()
      .from(deployments)
      .where(eq(deployments.slug, slug))
      .get();
    return row ? toApi(row) : null;
  },

  create(input: CreateRow): Deployment {
    const now = new Date().toISOString();
    db.insert(deployments)
      .values({
        id: input.id,
        name: input.name,
        slug: input.slug,
        status: "pending",
        sourceKind: input.sourceKind,
        sourceRepo: input.sourceRepo ?? null,
        sourceRef: input.sourceRef ?? null,
        uploadId: input.uploadId ?? null,
        port: input.port ?? null,
        envJson: input.envJson ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const row = this.getRow(input.id);
    if (!row) throw new Error("insert failed");
    return toApi(row);
  },

  update(
    id: string,
    patch: Partial<{
      status: DeploymentStatus;
      imageTag: string | null;
      containerId: string | null;
      port: number | null;
      errorMessage: string | null;
    }>,
  ): Deployment {
    const updateValues: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (patch.status !== undefined) updateValues.status = patch.status;
    if (patch.imageTag !== undefined) updateValues.imageTag = patch.imageTag;
    if (patch.containerId !== undefined)
      updateValues.containerId = patch.containerId;
    if (patch.port !== undefined) updateValues.port = patch.port;
    if (patch.errorMessage !== undefined)
      updateValues.errorMessage = patch.errorMessage;

    db.update(deployments)
      .set(updateValues)
      .where(eq(deployments.id, id))
      .run();
    const row = this.getRow(id);
    if (!row) throw new Error("deployment vanished mid-update");
    return toApi(row);
  },

  recordImage(deploymentId: string, tag: string): void {
    try {
      db.insert(images).values({ deploymentId, tag }).run();
    } catch {
      // Tag is unique; redeploys with the same tag are fine.
    }
  },

  imagesFor(deploymentId: string): { tag: string; createdAt: string }[] {
    return db
      .select({ tag: images.tag, createdAt: images.createdAt })
      .from(images)
      .where(eq(images.deploymentId, deploymentId))
      .orderBy(desc(images.createdAt))
      .all();
  },

  delete(id: string): void {
    db.delete(deployments).where(eq(deployments.id, id)).run();
  },
};

export { toApi as deploymentRowToApi };
