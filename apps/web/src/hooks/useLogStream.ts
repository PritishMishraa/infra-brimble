import { useCallback, useEffect, useRef, useState } from "react";
import type { DeploymentStatus, LogLine } from "@brimble/shared";
import { TERMINAL_STATUSES } from "@brimble/shared";

export type LogStreamStatus = "connecting" | "live" | "disconnected" | "ended";

export interface LogStreamState {
  lines: LogLine[];
  status: LogStreamStatus;
  error: string | null;
}

type InternalLogStreamState = LogStreamState & {
  deploymentId: string | null;
};

const initialState = (deploymentId: string | null): InternalLogStreamState => ({
  deploymentId,
  lines: [],
  status: deploymentId ? "connecting" : "ended",
  error: null,
});

export const useLogStream = (
  deploymentId: string | null,
): LogStreamState & { reset: () => void } => {
  const [state, setState] = useState<InternalLogStreamState>(() =>
    initialState(deploymentId),
  );
  const seenSeqRef = useRef<number>(-1);

  const reset = useCallback((): void => {
    seenSeqRef.current = -1;
    setState(initialState(deploymentId));
  }, [deploymentId]);

  useEffect(() => {
    if (!deploymentId) return;
    seenSeqRef.current = -1;

    const es = new EventSource(
      `/api/deployments/${deploymentId}/stream?after=-1`,
    );
    let endedByServer = false;
    let clearErrorTimer: number | undefined;

    es.addEventListener("open", () => {
      if (endedByServer) return;
      setState({ deploymentId, lines: [], status: "live", error: null });
    });

    es.addEventListener("log", (ev) => {
      try {
        const line = JSON.parse((ev as MessageEvent<string>).data) as LogLine;
        if (line.seq <= seenSeqRef.current) return;
        seenSeqRef.current = line.seq;
        setState((prev) => {
          const base =
            prev.deploymentId === deploymentId ? prev : initialState(deploymentId);
          return {
            ...base,
            lines: [...base.lines, line],
            status: base.status === "connecting" ? "live" : base.status,
          };
        });
      } catch {
        return;
      }
    });

    es.addEventListener("status", (ev) => {
      try {
        const { status: depStatus } = JSON.parse(
          (ev as MessageEvent<string>).data,
        ) as { status: DeploymentStatus };
        if (TERMINAL_STATUSES.has(depStatus)) {
          endedByServer = true;
          es.close();
          setState((prev) => ({
            ...(prev.deploymentId === deploymentId
              ? prev
              : initialState(deploymentId)),
            status: "ended",
            error: null,
          }));
        }
      } catch {
        return;
      }
    });

    es.addEventListener("ping", () => undefined);

    es.addEventListener("error", () => {
      if (endedByServer) return;
      setState((prev) => ({
        ...(prev.deploymentId === deploymentId ? prev : initialState(deploymentId)),
        status: "disconnected",
        error: "connection lost, reconnecting…",
      }));
      if (clearErrorTimer !== undefined) window.clearTimeout(clearErrorTimer);
      clearErrorTimer = window.setTimeout(() => {
        setState((prev) =>
          prev.deploymentId === deploymentId ? { ...prev, error: null } : prev,
        );
      }, 4000);
    });

    return () => {
      endedByServer = true;
      if (clearErrorTimer !== undefined) window.clearTimeout(clearErrorTimer);
      es.close();
    };
  }, [deploymentId]);

  const currentState =
    state.deploymentId === deploymentId ? state : initialState(deploymentId);

  return {
    lines: currentState.lines,
    status: currentState.status,
    error: currentState.error,
    reset,
  };
};
