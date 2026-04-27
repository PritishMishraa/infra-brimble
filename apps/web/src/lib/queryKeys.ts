export const qk = {
  health: ["health"] as const,
  deployments: ["deployments"] as const,
  deployment: (id: string) => ["deployments", id] as const,
  images: (id: string) => ["deployments", id, "images"] as const,
  imagesForTag: (id: string, imageTag: string | null) =>
    [...qk.images(id), imageTag ?? "none"] as const,
};
