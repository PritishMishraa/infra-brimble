import { createRouter } from "@tanstack/react-router";
import { Route as RootRoute } from "./routes/__root.tsx";
import { Route as IndexRoute } from "./routes/index.tsx";
import { queryClient } from "./lib/queryClient.ts";

const routeTree = RootRoute.addChildren([IndexRoute]);

export const router = createRouter({
  routeTree,
  context: {
    queryClient,
  },
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
