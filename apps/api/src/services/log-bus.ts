import type { LogLine, LogStream } from "@brimble/shared";
import { db } from "../db/client.ts";
import { deploymentLogs } from "../db/schema.ts";
import { and, asc, eq, gt } from "drizzle-orm";

type Subscriber = (line: LogLine) => void;

class LogBus {
  private subscribers = new Map<string, Set<Subscriber>>();
  private seqCache = new Map<string, number>();

  primeSeq(deploymentId: string): void {
    if (this.seqCache.has(deploymentId)) return;
    const row = db
      .select({ seq: deploymentLogs.seq })
      .from(deploymentLogs)
      .where(eq(deploymentLogs.deploymentId, deploymentId))
      .orderBy(asc(deploymentLogs.seq))
      .all();
    const max = row.length ? row[row.length - 1]!.seq : -1;
    this.seqCache.set(deploymentId, max);
  }

  emit(deploymentId: string, stream: LogStream, line: string): LogLine {
    this.primeSeq(deploymentId);
    const seq = (this.seqCache.get(deploymentId) ?? -1) + 1;
    this.seqCache.set(deploymentId, seq);

    const ts = new Date().toISOString();
    const entry: LogLine = { seq, ts, stream, line };

    db.insert(deploymentLogs)
      .values({ deploymentId, seq, ts, stream, line })
      .run();

    const subs = this.subscribers.get(deploymentId);
    if (subs) {
      for (const sub of subs) {
        try {
          sub(entry);
        } catch {
          // Subscribers must not break log producers.
        }
      }
    }
    return entry;
  }

  private leftovers = new Map<string, { stream: LogStream; buf: string }>();

  pushChunk(deploymentId: string, stream: LogStream, chunk: string): void {
    const key = `${deploymentId}:${stream}`;
    const prev = this.leftovers.get(key);
    const text = (prev?.buf ?? "") + chunk;
    const parts = text.split(/\r?\n/);
    const tail = parts.pop() ?? "";
    for (const part of parts) {
      if (part.length === 0) continue;
      this.emit(deploymentId, stream, part);
    }
    if (tail.length > 0) {
      this.leftovers.set(key, { stream, buf: tail });
    } else {
      this.leftovers.delete(key);
    }
  }

  flushChunk(deploymentId: string, stream: LogStream): void {
    const key = `${deploymentId}:${stream}`;
    const prev = this.leftovers.get(key);
    if (prev && prev.buf.length > 0) {
      this.emit(deploymentId, stream, prev.buf);
    }
    this.leftovers.delete(key);
  }

  subscribe(deploymentId: string, sub: Subscriber): () => void {
    let set = this.subscribers.get(deploymentId);
    if (!set) {
      set = new Set();
      this.subscribers.set(deploymentId, set);
    }
    set.add(sub);
    return () => {
      const s = this.subscribers.get(deploymentId);
      if (!s) return;
      s.delete(sub);
      if (s.size === 0) this.subscribers.delete(deploymentId);
    };
  }

  replay(deploymentId: string, afterSeq: number): LogLine[] {
    const rows = db
      .select({
        seq: deploymentLogs.seq,
        ts: deploymentLogs.ts,
        stream: deploymentLogs.stream,
        line: deploymentLogs.line,
      })
      .from(deploymentLogs)
      .where(
        and(
          eq(deploymentLogs.deploymentId, deploymentId),
          gt(deploymentLogs.seq, afterSeq),
        ),
      )
      .orderBy(asc(deploymentLogs.seq))
      .all();
    return rows.map((r) => ({
      seq: r.seq,
      ts: r.ts,
      stream: r.stream as LogStream,
      line: r.line,
    }));
  }
}

export const logBus = new LogBus();
