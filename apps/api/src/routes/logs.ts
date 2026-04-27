import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { TERMINAL_STATUSES, type LogLine } from "@brimble/shared";
import { deploymentsRepo } from "../services/deployments-repo.ts";
import { logBus } from "../services/log-bus.ts";

const HEARTBEAT_MS = 15_000;

export const logsRouter = new Hono()
  .get("/:id/logs", (c) => {
    const id = c.req.param("id");
    if (!deploymentsRepo.get(id)) return c.json({ error: "not found" }, 404);
    const after = Number(c.req.query("after") ?? "-1");
    const lines = logBus.replay(id, Number.isFinite(after) ? after : -1);
    return c.json({ lines });
  })

  .get("/:id/stream", (c) => {
    const id = c.req.param("id");
    if (!deploymentsRepo.get(id)) return c.json({ error: "not found" }, 404);
    const afterRaw = Number(c.req.query("after") ?? "-1");
    const after = Number.isFinite(afterRaw) ? afterRaw : -1;

    // Keep proxies from buffering SSE.
    c.header("Cache-Control", "no-cache, no-transform");
    c.header("X-Accel-Buffering", "no");

    return streamSSE(c, async (stream) => {
      const queue: LogLine[] = [];
      let waiter: (() => void) | null = null;
      const wake = (): void => {
        if (waiter) {
          waiter();
          waiter = null;
        }
      };

      // Subscribe before replay so no log line is lost during handoff.
      const unsubscribe = logBus.subscribe(id, (line) => {
        queue.push(line);
        wake();
      });

      let highWater = after;
      const send = async (line: LogLine): Promise<void> => {
        if (line.seq <= highWater) return;
        highWater = line.seq;
        await stream.writeSSE({
          id: String(line.seq),
          event: "log",
          data: JSON.stringify(line),
        });
      };

      try {
        for (const line of logBus.replay(id, highWater)) {
          await send(line);
        }

        const initial = deploymentsRepo.get(id);
        await stream.writeSSE({
          event: "status",
          data: JSON.stringify({ status: initial?.status ?? "stopped" }),
        });

        let lastHeartbeat = Date.now();
        while (!stream.aborted) {
          while (queue.length > 0) {
            await send(queue.shift()!);
          }
          const fresh = deploymentsRepo.get(id);
          if (
            fresh &&
            TERMINAL_STATUSES.has(fresh.status) &&
            queue.length === 0
          ) {
            await stream.writeSSE({
              event: "status",
              data: JSON.stringify({ status: fresh.status }),
            });
            // Let final system logs arrive before closing.
            await stream.sleep(500);
            if (queue.length === 0) break;
          }
          if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
            await stream.writeSSE({ event: "ping", data: "" });
            lastHeartbeat = Date.now();
          }
          await new Promise<void>((resolve) => {
            waiter = resolve;
            setTimeout(wake, 1000);
          });
        }
      } finally {
        unsubscribe();
      }
    });
  });
