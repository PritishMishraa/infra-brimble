import { createRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { SETTLED_STATUSES } from "@brimble/shared";
import { queries } from "../lib/queries.ts";
import { Route as RootRoute } from "./__root.tsx";
import { CreateDeploymentForm } from "../components/CreateDeploymentForm.tsx";
import { DeploymentDetail } from "../components/DeploymentDetail.tsx";
import { DeploymentList } from "../components/DeploymentList.tsx";

const searchSchema = z.object({
  id: z.string().optional(),
});

const getActiveDeploymentId = (
  requestedId: string | null,
  deployments: { id: string }[],
): string | null => {
  if (requestedId) {
    return deployments.some((d) => d.id === requestedId) ? requestedId : null;
  }
  return deployments[0]?.id ?? null;
};

const Page = () => {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const selectedId = search.id ?? null;

  const list = useSuspenseQuery({
    ...queries.deployments(),
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data) return 5000;
      const anyInFlight = data.deployments.some(
        (d) => !SETTLED_STATUSES.has(d.status),
      );
      return anyInFlight ? 1500 : 8000;
    },
  });

  const deployments = list.data.deployments;
  const activeId = getActiveDeploymentId(selectedId, deployments);

  const detail = useQuery({
    ...queries.deployment(activeId ?? "__none__"),
    enabled: activeId !== null,
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data) return false;
      return SETTLED_STATUSES.has(data.status) ? 5000 : 1500;
    },
  });

  const handleDeleted = () => {
    const nextDeployment = deployments.find((d) => d.id !== activeId);
    void navigate({
      to: "/",
      search: nextDeployment ? { id: nextDeployment.id } : {},
      replace: true,
    });
  };

  return (
    <div className="mx-auto grid h-full max-w-350 grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-[360px_1fr]">
      <aside className="flex min-h-0 flex-col gap-4 lg:overflow-y-auto lg:pr-1 scroll-thin">
        <CreateDeploymentForm
          onCreated={(id) => void navigate({ to: "/", search: { id } })}
        />
        <div>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Deployments
          </h2>
          <DeploymentList
            deployments={deployments}
            selectedId={activeId}
            onSelect={(id) => void navigate({ to: "/", search: { id } })}
          />
        </div>
      </aside>
      <section className="flex min-h-0 flex-col">
        {detail.data ? (
          <DeploymentDetail deployment={detail.data} onDeleted={handleDeleted} />
        ) : (
          <div className="grid h-full place-items-center rounded-xl border border-dashed border-zinc-800 text-sm text-zinc-500">
            {deployments.length === 0
              ? "Create a deployment to get started."
              : "Select a deployment to see logs."}
          </div>
        )}
      </section>
    </div>
  );
};

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: "/",
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ id: search.id ?? null }),
  loader: async ({ context, deps }) => {
    const list = await context.queryClient.ensureQueryData(
      queries.deployments(),
    );
    const activeId = getActiveDeploymentId(deps.id, list.deployments);
    if (activeId) {
      await context.queryClient.ensureQueryData(queries.deployment(activeId));
    }
  },
  component: Page,
});
