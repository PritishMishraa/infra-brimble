import { config } from "../config.ts";
import { logBus } from "../services/log-bus.ts";

export interface BuildResult {
  imageTag: string;
}

export const railpackBuild = async (
  deploymentId: string,
  slug: string,
  contextDir: string,
): Promise<BuildResult> => {
  const tag = `${config.imagePrefix}/${slug}:${Date.now().toString(36)}`;
  const cmd = [config.railpackBin, "build", contextDir, "--name", tag];

  logBus.emit(
    deploymentId,
    "system",
    `building image ${tag} via railpack (BUILDKIT_HOST=${config.buildkitHost})`,
  );
  logBus.emit(deploymentId, "system", `$ ${cmd.join(" ")}`);

  const proc = Bun.spawn(cmd, {
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      BUILDKIT_HOST: config.buildkitHost,
      DOCKER_HOST: `unix://${config.dockerSocketPath}`,
    },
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
    throw new Error(`railpack build failed (exit ${code})`);
  }
  return { imageTag: tag };
};
