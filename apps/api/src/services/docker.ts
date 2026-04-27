import Dockerode from "dockerode";
import { config } from "../config.ts";
import { logBus } from "./log-bus.ts";

export const docker = new Dockerode({ socketPath: config.dockerSocketPath });

export const containerNameFor = (slug: string, deploymentId: string): string => {
  const short = deploymentId.replace(/-/g, "").slice(0, 8);
  return `${config.containerPrefix}-${slug}-${short}`;
};

export const removeIfExists = async (name: string): Promise<void> => {
  const container = docker.getContainer(name);
  try {
    await container.stop({ t: 5 }).catch((err: { statusCode?: number }) => {
      if (err.statusCode !== 304 && err.statusCode !== 404) throw err;
    });
    await container.remove({ force: true });
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status !== 404) throw err;
  }
};

export interface RunOpts {
  deploymentId: string;
  imageTag: string;
  containerName: string;
  port: number;
  env: Record<string, string>;
}

export const run = async (opts: RunOpts): Promise<{ id: string }> => {
  await removeIfExists(opts.containerName);

  const envArr = [
    `PORT=${opts.port}`,
    `HOST=0.0.0.0`,
    ...Object.entries(opts.env).map(([k, v]) => `${k}=${v}`),
  ];

  const container = await docker.createContainer({
    name: opts.containerName,
    Image: opts.imageTag,
    Env: envArr,
    Labels: {
      "io.brimble.deployment": opts.deploymentId,
      "io.brimble.managed": "true",
    },
    HostConfig: {
      NetworkMode: config.deploymentNetwork,
      RestartPolicy: { Name: "unless-stopped" },
    },
  });
  await container.start();
  return { id: container.id };
};

export const followLogs = async (
  deploymentId: string,
  containerName: string,
): Promise<() => void> => {
  const container = docker.getContainer(containerName);
  const stream = await container.logs({
    follow: true,
    stdout: true,
    stderr: true,
    tail: 0,
    timestamps: false,
  });

  let closed = false;

  // Docker multiplexes non-TTY streams; dockerode strips the frame headers.
  const stdoutSink = new (class {
    write(chunk: Buffer): void {
      logBus.pushChunk(deploymentId, "runtime", chunk.toString("utf8"));
    }
    end(): void {
      logBus.flushChunk(deploymentId, "runtime");
    }
  })();
  const stderrSink = new (class {
    write(chunk: Buffer): void {
      logBus.pushChunk(deploymentId, "runtime", chunk.toString("utf8"));
    }
    end(): void {
      logBus.flushChunk(deploymentId, "runtime");
    }
  })();

  docker.modem.demuxStream(stream, stdoutSink as never, stderrSink as never);
  stream.on("end", () => {
    if (!closed) logBus.emit(deploymentId, "system", "container log stream ended");
  });

  return () => {
    closed = true;
    (stream as unknown as { destroy?: () => void }).destroy?.();
  };
};

export const stopContainer = async (containerName: string): Promise<void> => {
  await removeIfExists(containerName);
};

export const ping = async (): Promise<void> => {
  await docker.ping();
};
