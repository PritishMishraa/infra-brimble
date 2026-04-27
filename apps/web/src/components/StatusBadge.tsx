import type { DeploymentStatus } from "@brimble/shared";

const STYLES: Record<DeploymentStatus, string> = {
  pending: "bg-zinc-800 text-zinc-300 ring-zinc-700",
  cloning: "bg-sky-950 text-sky-300 ring-sky-800",
  building: "bg-amber-950 text-amber-200 ring-amber-800",
  deploying: "bg-violet-950 text-violet-200 ring-violet-800",
  running: "bg-emerald-950 text-emerald-300 ring-emerald-800",
  failed: "bg-rose-950 text-rose-300 ring-rose-800",
  stopped: "bg-zinc-900 text-zinc-400 ring-zinc-700",
};

const SPINNING: ReadonlySet<DeploymentStatus> = new Set([
  "pending",
  "cloning",
  "building",
  "deploying",
]);

export const StatusBadge = ({
  status,
  className = "",
}: {
  status: DeploymentStatus;
  className?: string;
}) => {
  const style = STYLES[status];
  const isLive = SPINNING.has(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset tabular ${style} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "running"
            ? "bg-emerald-400"
            : status === "failed"
              ? "bg-rose-400"
              : status === "stopped"
                ? "bg-zinc-500"
                : "bg-current"
        } ${isLive ? "animate-pulse" : ""}`}
      />
      {status}
    </span>
  );
};
