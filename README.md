# infra-brimble

One-page deployment pipeline for the Brimble take-home in [doc.md](./doc.md).

It accepts a Git URL or project archive, builds it with Railpack, runs the image with Docker, adds a Caddy route, and streams build/runtime logs to the browser over SSE.

## Run

Requirements:

- Docker with Compose v2
- A running Docker daemon

```sh
docker compose up --build
```

Open <http://localhost>.

Deployment URLs use subdomains like `sample.localhost`. For a different wildcard host:

```sh
DEPLOYMENT_DOMAIN=lvh.me docker compose up --build
```

Reset local state:

```sh
docker compose down -v
docker rm -f $(docker ps -aq --filter "label=io.brimble.managed=true") 2>/dev/null || true
docker network rm brimble_deployments brimble_internal 2>/dev/null || true
```

## Smoke Test

```sh
tar -czf /tmp/sample.tar.gz -C examples/sample-app .
```

In the UI, choose Upload, use `/tmp/sample.tar.gz`, name it `sample`, and deploy. When it reaches `running`, open <http://sample.localhost/>.

## Stack

- Frontend: Vite, React, TanStack Router, TanStack Query, Tailwind
- API: Bun, Hono, Drizzle, SQLite
- Build: Railpack with BuildKit
- Runtime: Docker via mounted host socket
- Ingress: Caddy with dynamic routes through the admin API
- Logs: SQLite replay plus live SSE tail

## Flow

1. `POST /api/deployments` creates a pending deployment.
2. The API clones the repo or extracts the uploaded archive.
3. Railpack builds a Docker image through BuildKit.
4. The API starts a deployment container on `brimble_deployments`.
5. Caddy routes `<slug>.<DEPLOYMENT_DOMAIN>` to that container.
6. Logs are persisted and streamed through `/api/deployments/:id/stream`.

## API

```txt
GET    /api/health
POST   /api/uploads
GET    /api/deployments
POST   /api/deployments
GET    /api/deployments/:id
DELETE /api/deployments/:id
POST   /api/deployments/:id/redeploy
POST   /api/deployments/:id/rollback
POST   /api/deployments/:id/stop
GET    /api/deployments/:id/images
GET    /api/deployments/:id/logs?after=N
GET    /api/deployments/:id/stream
```

## Notes

- `docker compose up --build` starts the full system.
- Logs stream live over SSE and replay from SQLite.
- User apps are built by Railpack, not handwritten Dockerfiles.
- Caddy is the only public ingress.
- Rollback is supported from prior image tags.

## Brimble Feedback

Deployed at: TODO

Feedback: TODO

## Time Spent

TODO
