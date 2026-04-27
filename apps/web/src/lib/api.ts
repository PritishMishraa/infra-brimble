import {
  CreateDeploymentInput,
  Deployment,
  UploadResponse,
  type Deployment as DeploymentDto,
  type CreateDeploymentInput as CreateDeploymentDto,
} from "@brimble/shared";

type DeploymentListResponse = { deployments: DeploymentDto[] };
type ImageHistoryResponse = { images: { tag: string; createdAt: string }[] };
type HealthResponse = { ok: boolean; publicBaseUrl: string };

const json = async <T>(
  res: Response,
  parse: (value: unknown) => T,
): Promise<T> => {
  const body: unknown = await res.json().catch((): null => null);
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String(body.error)
        : `${res.status} ${res.statusText}`;
    throw new Error(message);
  }
  return parse(body);
};

const request = <T>(
  path: string,
  init: RequestInit | undefined,
  parse: (value: unknown) => T,
): Promise<T> => fetch(path, init).then((res) => json(res, parse));

const deploymentList = (value: unknown): DeploymentListResponse => {
  const deployments = Array.isArray(
    (value as DeploymentListResponse)?.deployments,
  )
    ? (value as DeploymentListResponse).deployments.map((d) =>
        Deployment.parse(d),
      )
    : [];
  return { deployments };
};

const images = (value: unknown): ImageHistoryResponse => ({
  images: Array.isArray((value as ImageHistoryResponse)?.images)
    ? (value as ImageHistoryResponse).images
    : [],
});

export const api = {
  health: (): Promise<HealthResponse> =>
    request("/api/health", undefined, (value) => value as HealthResponse),

  listDeployments: (): Promise<DeploymentListResponse> =>
    request("/api/deployments", undefined, deploymentList),

  getDeployment: (id: string): Promise<DeploymentDto> =>
    request(`/api/deployments/${id}`, undefined, (value) =>
      Deployment.parse(value),
    ),

  createDeployment: (input: CreateDeploymentDto): Promise<DeploymentDto> => {
    const body = CreateDeploymentInput.parse(input);
    return request(
      "/api/deployments",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      (value) => Deployment.parse(value),
    );
  },

  uploadArchive: (file: File): Promise<UploadResponse> => {
    const body = new FormData();
    body.set("file", file);
    return request(
      "/api/uploads",
      { method: "POST", body },
      (value) => UploadResponse.parse(value),
    );
  },

  redeploy: (id: string): Promise<DeploymentDto> =>
    request(`/api/deployments/${id}/redeploy`, { method: "POST" }, (value) =>
      Deployment.parse(value),
    ),

  rollback: (id: string, imageTag: string): Promise<DeploymentDto> =>
    request(
      `/api/deployments/${id}/rollback`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageTag }),
      },
      (value) => Deployment.parse(value),
    ),

  stop: (id: string): Promise<DeploymentDto> =>
    request(`/api/deployments/${id}/stop`, { method: "POST" }, (value) =>
      Deployment.parse(value),
    ),

  remove: async (id: string): Promise<void> => {
    const res = await fetch(`/api/deployments/${id}`, { method: "DELETE" });
    if (!res.ok) {
      await json(res, (value) => value);
    }
  },

  listImages: (id: string): Promise<ImageHistoryResponse> =>
    request(`/api/deployments/${id}/images`, undefined, images),
};
