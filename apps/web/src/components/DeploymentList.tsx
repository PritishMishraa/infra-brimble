import type { Deployment } from "@brimble/shared";
import { StatusBadge } from "./StatusBadge.tsx";

interface Props {
  deployments: Deployment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const DeploymentList = ({ deployments, selectedId, onSelect }: Props) => {
  if (deployments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
        No deployments yet. Submit one above to see it appear here.
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {deployments.map((d) => {
        const selected = d.id === selectedId;
        return (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => onSelect(d.id)}
              className={`group flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                selected
                  ? "border-sky-800 bg-sky-950/40"
                  : "border-zinc-800 bg-zinc-900/30 hover:border-zinc-700 hover:bg-zinc-900/60"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-zinc-100">
                    {d.name}
                  </span>
                  <span className="truncate font-mono text-[11px] text-zinc-500">
                    /{d.slug}
                  </span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                  {d.source.kind === "git"
                    ? `${d.source.repo}#${d.source.ref}`
                    : `upload ${d.source.uploadId.slice(0, 8)}`}
                </div>
              </div>
              <StatusBadge status={d.status} />
            </button>
          </li>
        );
      })}
    </ul>
  );
};
