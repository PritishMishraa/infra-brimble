import type { QueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { queries } from "../lib/queries.ts";

interface RouterContext {
  queryClient: QueryClient;
}

const Header = () => {
  const health = useQuery(queries.health());
  const ok = health.data?.ok === true;
  return (
    <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-350 items-center justify-between px-6 py-3">
        <div className="flex items-center gap-3">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-sky-600 text-sm font-bold text-white shadow-sm">
            B
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-zinc-100">Brimble</div>
            <div className="text-[11px] text-zinc-500">deployment pipeline</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-zinc-500 tabular">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              ok ? "bg-emerald-400" : "bg-rose-500"
            }`}
          />
          api {ok ? "healthy" : health.isLoading ? "…" : "down"}
        </div>
      </div>
    </header>
  );
};

export const Route = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <div className="flex min-h-full flex-col">
      <Header />
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  ),
});
