import { mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config.ts";
import { logBus } from "../services/log-bus.ts";
import { findUpload, isTarExtension } from "../services/uploads-store.ts";

export interface PreparedSource {
  contextDir: string;
  cleanup: () => Promise<void>;
}

const ensureCleanDir = async (dir: string): Promise<void> => {
  if (existsSync(dir)) await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
};

const spawn = async (
  deploymentId: string,
  cmd: string[],
  cwd: string,
): Promise<void> => {
  logBus.emit(deploymentId, "system", `$ ${cmd.join(" ")}`);
  const proc = Bun.spawn(cmd, {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });

  const pump = async (
    stream: ReadableStream<Uint8Array> | null,
  ): Promise<void> => {
    if (!stream) return;
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      logBus.pushChunk(deploymentId, "build", decoder.decode(value));
    }
  };

  await Promise.all([pump(proc.stdout), pump(proc.stderr)]);
  const code = await proc.exited;
  logBus.flushChunk(deploymentId, "build");
  if (code !== 0) {
    throw new Error(`${cmd[0]} exited with code ${code}`);
  }
};

export interface GitSource {
  kind: "git";
  repo: string;
  ref: string;
}

export interface UploadSource {
  kind: "upload";
  uploadId: string;
}

export type SourceSpec = GitSource | UploadSource;

export const prepareSource = async (
  deploymentId: string,
  spec: SourceSpec,
): Promise<PreparedSource> => {
  const contextDir = join(config.buildsDir, deploymentId);
  await ensureCleanDir(contextDir);

  const cleanup = async (): Promise<void> => {
    await rm(contextDir, { recursive: true, force: true }).catch(() => {});
  };

  try {
    if (spec.kind === "git") {
      logBus.emit(
        deploymentId,
        "system",
        `cloning ${spec.repo}@${spec.ref}`,
      );
      await spawn(
        deploymentId,
        [
          "git",
          "clone",
          "--depth",
          "1",
          "--branch",
          spec.ref,
          spec.repo,
          contextDir,
        ],
        config.buildsDir,
      );
    } else {
      const upload = findUpload(config.uploadsDir, spec.uploadId);
      if (!upload) {
        throw new Error(`upload ${spec.uploadId} not found on disk`);
      }
      logBus.emit(
        deploymentId,
        "system",
        `extracting upload ${spec.uploadId} (${upload.ext})`,
      );
      const cmd = isTarExtension(upload.ext)
        ? ["tar", "-xzf", upload.path, "-C", contextDir]
        : ["unzip", "-q", upload.path, "-d", contextDir];
      await spawn(deploymentId, cmd, config.buildsDir);
    }
  } catch (err) {
    await cleanup();
    throw err;
  }

  return { contextDir, cleanup };
};
