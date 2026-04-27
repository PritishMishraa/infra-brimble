import { z } from "zod";

export const DEPLOYMENT_STATUSES = [
  "pending",
  "cloning",
  "building",
  "deploying",
  "running",
  "failed",
  "stopped",
] as const;

export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

// Terminal means no more automatic state or log changes.
export const TERMINAL_STATUSES: ReadonlySet<DeploymentStatus> = new Set([
  "failed",
  "stopped",
]);

// Settled includes running; use this for lazy polling, not SSE shutdown.
export const SETTLED_STATUSES: ReadonlySet<DeploymentStatus> = new Set([
  "running",
  "failed",
  "stopped",
]);

export const LOG_STREAMS = ["build", "runtime", "system"] as const;
export type LogStream = (typeof LOG_STREAMS)[number];

export const SourceKind = z.enum(["git", "upload"]);
export type SourceKind = z.infer<typeof SourceKind>;

const slugRegex = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export const CreateDeploymentInput = z.object({
  name: z
    .string()
    .min(1, "name is required")
    .max(40)
    .regex(
      slugRegex,
      "lowercase letters, digits, and dashes only; 1-40 chars; cannot start/end with a dash",
    ),
  source: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("git"),
      repo: z.string().url("repo must be a valid URL"),
      ref: z.string().min(1).max(120).default("main"),
    }),
    z.object({
      kind: z.literal("upload"),
      uploadId: z.string().uuid(),
    }),
  ]),
  port: z.number().int().positive().max(65535).optional(),
  envVars: z.record(z.string(), z.string()).optional(),
});

export type CreateDeploymentInput = z.infer<typeof CreateDeploymentInput>;

export const Deployment = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(DEPLOYMENT_STATUSES),
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("git"), repo: z.string(), ref: z.string() }),
    z.object({ kind: z.literal("upload"), uploadId: z.string() }),
  ]),
  imageTag: z.string().nullable(),
  containerId: z.string().nullable(),
  port: z.number().int().positive().nullable(),
  url: z.string().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Deployment = z.infer<typeof Deployment>;

export const LogLine = z.object({
  seq: z.number().int().nonnegative(),
  ts: z.string(),
  stream: z.enum(LOG_STREAMS),
  line: z.string(),
});

export type LogLine = z.infer<typeof LogLine>;

export const StatusEvent = z.object({
  type: z.literal("status"),
  status: z.enum(DEPLOYMENT_STATUSES),
  imageTag: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
});

export type StatusEvent = z.infer<typeof StatusEvent>;

export const UploadResponse = z.object({
  uploadId: z.string().uuid(),
  size: z.number().int().nonnegative(),
});

export type UploadResponse = z.infer<typeof UploadResponse>;
