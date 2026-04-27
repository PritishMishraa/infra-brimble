import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Deployment } from "@brimble/shared";
import { TERMINAL_STATUSES } from "@brimble/shared";
import { api } from "../lib/api.ts";
import { queries } from "../lib/queries.ts";
import { qk } from "../lib/queryKeys.ts";
import { useLogStream } from "../hooks/useLogStream.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { LogViewer } from "./LogViewer.tsx";
import { StatusBadge } from "./StatusBadge.tsx";

interface Props {
  deployment: Deployment;
  onDeleted: () => void;
}

export const DeploymentDetail = ({ deployment, onDeleted }: Props) => {
  const qc = useQueryClient();
  const { lines, status: streamStatus } = useLogStream(deployment.id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rollbackTag, setRollbackTag] = useState<string | null>(null);

  const images = useQuery({
    ...queries.imagesForTag(deployment.id, deployment.imageTag),
    enabled: !!deployment.imageTag,
  });

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: qk.deployments }),
      qc.invalidateQueries({ queryKey: qk.deployment(deployment.id) }),
      qc.invalidateQueries({ queryKey: qk.images(deployment.id) }),
    ]);
  };

  const redeploy = useMutation({
    mutationFn: () => api.redeploy(deployment.id),
    onSuccess: invalidate,
  });
  const stop = useMutation({
    mutationFn: () => api.stop(deployment.id),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: () => api.remove(deployment.id),
    onSuccess: async () => {
      await invalidate();
      setConfirmDelete(false);
      onDeleted();
    },
  });
  const rollback = useMutation({
    mutationFn: (tag: string) => api.rollback(deployment.id, tag),
    onSuccess: async () => {
      await invalidate();
      setRollbackTag(null);
    },
  });

  const isTerminal = TERMINAL_STATUSES.has(deployment.status);
  const isInFlight =
    deployment.status === "cloning" ||
    deployment.status === "building" ||
    deployment.status === "deploying";

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-zinc-100">
                {deployment.name}
              </h2>
              <span className="font-mono text-xs text-zinc-500">
                /{deployment.slug}
              </span>
              <StatusBadge status={deployment.status} />
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
              <div className="flex gap-2">
                <dt className="w-16 text-zinc-500">image</dt>
                <dd className="truncate font-mono text-zinc-300">
                  {deployment.imageTag ?? "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-16 text-zinc-500">port</dt>
                <dd className="font-mono text-zinc-300 tabular">
                  {deployment.port ?? "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-16 text-zinc-500">url</dt>
                <dd className="truncate font-mono text-zinc-300">
                  {deployment.url ? (
                    <a
                      href={deployment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 underline-offset-2 hover:underline"
                    >
                      {deployment.url}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-16 text-zinc-500">source</dt>
                <dd className="truncate font-mono text-zinc-300">
                  {deployment.source.kind === "git"
                    ? `${deployment.source.repo}#${deployment.source.ref}`
                    : `upload ${deployment.source.uploadId.slice(0, 8)}`}
                </dd>
              </div>
            </dl>
            {deployment.errorMessage ? (
              <div className="mt-3 rounded-md border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
                {deployment.errorMessage}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isInFlight || redeploy.isPending}
              onClick={() => redeploy.mutate()}
              className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {redeploy.isPending ? "…" : "Redeploy"}
            </button>
            <button
              type="button"
              disabled={isInFlight || stop.isPending || isTerminal}
              onClick={() => stop.mutate()}
              className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {stop.isPending ? "…" : "Stop"}
            </button>
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() => setConfirmDelete(true)}
              className="rounded-md border border-rose-900/70 bg-rose-950/40 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-950 disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        </div>

        {(images.data?.images.length ?? 0) > 0 ? (
          <div className="mt-4 border-t border-zinc-800 pt-3">
            <div className="mb-1.5 text-xs text-zinc-500">
              {images.data!.images.length > 1
                ? "Image history (click to roll back)"
                : "Image history"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {images.data!.images.map((img) => {
                const isCurrent = img.tag === deployment.imageTag;
                const shortTag = img.tag.includes(":")
                  ? (img.tag.split(":").pop() ?? img.tag)
                  : img.tag;
                return (
                  <button
                    key={img.tag}
                    type="button"
                    disabled={isCurrent || rollback.isPending || isInFlight}
                    onClick={() => setRollbackTag(img.tag)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                      isCurrent
                        ? "border-emerald-900/70 bg-emerald-950/40 text-emerald-300"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                    }`}
                    title={img.createdAt}
                  >
                    {shortTag}
                    {isCurrent ? " (current)" : ""}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1">
        <LogViewer lines={lines} status={streamStatus} />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          if (!remove.isPending) setConfirmDelete(false);
        }}
        onConfirm={() => remove.mutate()}
        title={`Delete ${deployment.name}?`}
        description={
          <>
            This permanently removes the deployment, its container, and all
            built images. This action cannot be undone.
          </>
        }
        confirmText="Delete deployment"
        variant="destructive"
        isPending={remove.isPending}
      />

      <ConfirmDialog
        open={rollbackTag !== null}
        onClose={() => {
          if (!rollback.isPending) setRollbackTag(null);
        }}
        onConfirm={() => {
          if (rollbackTag) rollback.mutate(rollbackTag);
        }}
        title="Roll back deployment?"
        description={
          rollbackTag ? (
            <>
              Restart <span className="font-medium text-zinc-200">{deployment.name}</span>{" "}
              using image{" "}
              <span className="font-mono text-zinc-200">{rollbackTag}</span>.
              The current container will be replaced.
            </>
          ) : null
        }
        confirmText="Roll back"
        isPending={rollback.isPending}
      />
    </div>
  );
};
