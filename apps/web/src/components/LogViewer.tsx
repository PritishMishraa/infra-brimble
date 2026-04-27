import { useEffect, useRef, useState } from "react";
import type { LogLine } from "@brimble/shared";
import type { LogStreamStatus } from "../hooks/useLogStream.ts";

const STREAM_COLORS: Record<LogLine["stream"], string> = {
  build: "text-amber-400",
  runtime: "text-sky-400",
  system: "text-zinc-500",
};

const STATUS_PRESENTATION: Record<
  LogStreamStatus,
  { label: string; dot: string; pulse: boolean }
> = {
  connecting: { label: "connecting…", dot: "bg-zinc-600", pulse: false },
  live: { label: "live", dot: "bg-emerald-400", pulse: true },
  disconnected: {
    label: "reconnecting…",
    dot: "bg-amber-500",
    pulse: true,
  },
  ended: { label: "ended", dot: "bg-zinc-600", pulse: false },
};

interface Props {
  lines: LogLine[];
  status: LogStreamStatus;
}

export const LogViewer = ({ lines, status }: Props) => {
  const presentation = STATUS_PRESENTATION[status];
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (!autoScroll) return;
    const el = containerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [lines, autoScroll]);

  const onScroll = (): void => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    setAutoScroll(atBottom);
  };

  return (
    <div className="flex h-full min-h-0 max-h-125 flex-col overflow-hidden rounded-xl border border-zinc-800 bg-black/60">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2 text-xs text-zinc-400">
        <div className="flex items-center gap-2">
          <span
            className={`h-1.5 w-1.5 rounded-full ${presentation.dot} ${
              presentation.pulse ? "animate-pulse" : ""
            }`}
          />
          <span className="tabular">
            {presentation.label} · {lines.length} lines
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            const el = containerRef.current;
            if (!el) return;
            el.scrollTop = el.scrollHeight;
            setAutoScroll(true);
          }}
          className="rounded-md border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
        >
          jump to bottom
        </button>
      </div>
      <div
        ref={containerRef}
        onScroll={onScroll}
        className="scroll-thin flex-1 overflow-y-auto overscroll-contain px-3 py-2 font-mono text-[12.5px] leading-[1.55]"
      >
        {lines.length === 0 ? (
          <div className="text-zinc-600">waiting for logs…</div>
        ) : (
          lines.map((line) => (
            <div key={line.seq} className="flex gap-3 whitespace-pre-wrap">
              <span className="shrink-0 select-none text-zinc-700 tabular">
                {line.ts.slice(11, 19)}
              </span>
              <span
                className={`w-14.5 shrink-0 select-none uppercase tracking-wide ${STREAM_COLORS[line.stream]}`}
              >
                {line.stream}
              </span>
              <span className="break-all text-zinc-200">{line.line}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
