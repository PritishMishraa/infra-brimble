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

The sample app used for local testing lives in [`examples/sample-app`](./examples/sample-app).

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

Brimble deploy: <https://json.brimble.app/>

Source deployed on Brimble: <https://github.com/PritishMishraa/json>

I deployed a small JSON-related project from GitHub to Brimble. The happy path was straightforward once I was inside the product: I connected GitHub, selected the repository, reviewed the detected project settings, and deployed. The onboarding flow was clear, the UI felt clutter-free, and the live URL worked after deployment without routing, SSL, or DNS issues. Build/deploy status and logs were also clear enough during the deployment.

The biggest issue I hit was login. My normal browser session showed a broken/unstyled login page for a long time and I could not sign in there, but the same flow worked in Incognito with Google login. Project detection was mixed: a Next.js repo was detected correctly, a plain HTML/CSS/JS repo was incorrectly detected as Node.js and had to be manually changed to HTML, and a repo with a single HTML page was detected correctly. Environment variable entry also felt inefficient because each variable has to be added manually; Vercel's ability to paste a whole `.env` file and auto-split it into key/value pairs is much faster. I also hit a bug when entering a database URL, where the URL appeared to be interpreted as a key/value-like entry instead of being accepted cleanly as a secret value. The two main things I would improve are bulk `.env` input and a better way to view and switch between logs for different deployments.

## Submission Checklist

- Public GitHub repo: <https://github.com/PritishMishraa/infra-brimble>
- One-command local run: `docker compose up --build`
- Sample app: [`examples/sample-app`](./examples/sample-app)
- Brimble deploy: <https://json.brimble.app/>
- Brimble deploy source: <https://github.com/PritishMishraa/json>
- Loom walkthrough: <https://youtu.be/oEcmmtZjifQ>
- Rough time spent: a weekend

## Time Spent

A weekend.

## With Another Weekend

- Make deployment orchestration more durable. Right now the in-memory queue is simple and works for the take-home, but an API restart during an in-flight build marks that deployment as failed. I would persist queued/running jobs and resume or retry them cleanly on boot.
- Add health checks before switching traffic. The current pipeline starts the container, updates Caddy, then marks it running. I would wait for the app to answer on its configured port, then update Caddy, and only stop the previous container after the new one is healthy.
- Expose port and environment variable inputs in the UI. The API already supports `port` and `envVars`, but the create form currently only submits source details. I would add a compact env editor, plus paste-from-`.env` support.
- Add cleanup and retention policies for old containers, images, uploads, and build directories so repeated local deploys do not leave unnecessary artifacts behind.
- Add focused tests around status transitions, queue behavior, Caddy route updates, rollback, and SSE log replay.
