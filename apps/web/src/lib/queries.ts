import { queryOptions } from "@tanstack/react-query";
import { api } from "./api.ts";
import { qk } from "./queryKeys.ts";

export const queries = {
  health: () =>
    queryOptions({
      queryKey: qk.health,
      queryFn: api.health,
      refetchInterval: 10_000,
      retry: false,
    }),

  deployments: () =>
    queryOptions({
      queryKey: qk.deployments,
      queryFn: api.listDeployments,
    }),

  deployment: (id: string) =>
    queryOptions({
      queryKey: qk.deployment(id),
      queryFn: () => api.getDeployment(id),
    }),

  imagesForTag: (id: string, imageTag: string | null) =>
    queryOptions({
      queryKey: qk.imagesForTag(id, imageTag),
      queryFn: () => api.listImages(id),
    }),
};
