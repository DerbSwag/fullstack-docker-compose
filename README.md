# Full-Stack DevOps Lab

[![CI](https://github.com/DerbSwag/fullstack-docker-compose/actions/workflows/ci.yml/badge.svg)](https://github.com/DerbSwag/fullstack-docker-compose/actions/workflows/ci.yml)

React + Express + MySQL CRUD application with local Docker Compose and CI build/test.
**GCP is a historical lab. The former GCP environment and server are retired;
there is currently no server deployment.**

Auto-CD, image publication and the former GCP connection-test workflow have been
removed. Pushes and pull requests targeting `main` only validate, build and test.
CI uses `contents: read`; it has no package-write or OIDC permissions.

## Current CI

| Job | Checks |
| --- | --- |
| `validate` | Compose configuration, backend syntax and HTTP tests (`npm test`), frontend lint/build; retain frontend build artifact |
| `integration` | Build backend image locally, run real MySQL, verify non-root, HTTP tests, CRUD, DB outage and recovery; remove disposable containers/volume |
| `e2e` | Real Chromium UI CRUD and persistence through Vite /api proxy, validation/error/empty states and DB outage/recovery with isolated Compose |

No workflow authenticates to GCP, publishes images, or deploys a server.
The integration job tests the same local image it builds without a publication handoff.

## Local use

Requires Docker Engine, Docker Compose v2.24.4+ (override `!reset` support for tests),
Node.js 22.12+ and npm. Frontend uses Vite's development server; no host Nginx is included.

```bash
cp .env.example .env
# Replace the example passwords in .env with local values; do not commit .env.
docker build -t fullstack-backend:local backend
docker compose config --quiet
docker compose up -d --build --wait mysql backend frontend
curl --fail http://127.0.0.1:3000/api/health
curl --fail http://127.0.0.1:3000/api/users
```

Open http://127.0.0.1:3000 to create, edit and delete users. Refresh retains
changes in MySQL. Frontend and backend run as non-root node users.
MySQL is private to Compose. Backend also listens on host loopback port 3001.
Optional phpMyAdmin (`docker compose up -d phpmyadmin`) binds host loopback port
8080. Check that ports are free first. `docker compose down` preserves DB data;
`docker compose down -v` deletes the project's database volume.

```bash
cd frontend
npm ci
npm run dev
```

Host-mode `npm run dev` proxies `/api/*` to `http://127.0.0.1:3001` by default.
Set server-only `API_PROXY_TARGET` in the process environment or `frontend/.env.local`
if the backend is elsewhere. Compose instead sets it to `http://backend:3001`;
localhost inside a frontend container would refer to that container. The proxy
strips exactly `/api` at a path boundary, so `/api/users` reaches `/users` and
`/api/health` reaches `/health`. The browser uses relative URLs and receives no
backend target or DB credentials. Never prefix the target with `VITE_` or put
credentials in its URL. Vite preview inherits this proxy for local build previews,
but is not a production server. Hosting static dist elsewhere requires a separately
reviewed reverse proxy.

```mermaid
flowchart LR
    Browser -->|127.0.0.1:3000| Vite[Frontend container: Vite]
    Vite -->|/api/users → /users| API[Backend container:3001]
    API --> DB[(MySQL:3306)]
```

`FRONTEND_PORT` selects the loopback host port (default 3000); `FRONTEND_IMAGE`
selects the locally built frontend image. These Compose settings are shown in
`.env.example`. No server deployment or GCP connection is needed.

The backend also supports `npm ci && npm start` with `DB_HOST`, `DB_PORT`,
`DB_NAME`, `DB_USER`, `DB_PASSWORD` and optional `PORT` configured in the process
environment. Compose supplies these automatically. There is no automatic dotenv loading.

## API

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/health` | 200 with connected DB; 500 with generic dependency error on failure |
| GET | `/users` | List users |
| POST | `/users` | Create user, 201 |
| PUT | `/users/:id` | Update user, 404 if missing |
| DELETE | `/users/:id` | Delete user, 404 if missing |

POST/PUT require non-empty string `name` and `email`, each at most 255 characters;
invalid input returns 400. Database failures return 500 with generic messages.
This remains a lab API without authentication or full email validation; it is not
ready for public production exposure.

## Tests and remediation

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run lint && npm run build)
bash scripts/test-compose.sh
(cd frontend && npx playwright install --with-deps chromium)
bash scripts/test-e2e.sh
```

The Compose suite uses a separate project and volume, no backend host port, and
only creates MySQL/backend containers. It intentionally stops its own MySQL to
check failure behavior, then verifies recovery and removes its test data.
It refuses to reuse a pre-existing test project or volume. The separate E2E suite
uses `fullstack-frontend-e2e`, a random loopback frontend port and a fresh DB. It
clears only that guarded test DB, runs actual Chromium CRUD/refresh checks through
Vite, stops/restarts only its MySQL, and removes test resources even on failure.
Do not run two copies of the same suite concurrently. See the test guide for
Cloud's existing Chromium and temporary build-networking adjustments.

- [Test procedure and expected results](docs/PR_CI_VALIDATION.md)
- [Remediation, PR comparison and actual verification results](docs/REMEDIATION.md)
- [Local proxy incident and root cause](INCIDENTS.md)
- [Local operation and test cleanup](RUNBOOK.md)
- [Change history](CHANGELOG.md)
- [Historical GCP architecture, rollback and observability evidence](docs/HISTORICAL_GCP_LAB.md)

The former deployment helpers in `ops/` and `scripts/deploy-*.sh` are retained
as historical source only. No active workflow calls them. Do not use them to
connect to or restore the retired server. A future deployment needs a separately
reviewed environment, credentials, access controls and release process.

## Lab architecture limitations (non-production)

This repository is verified for local Docker Compose and CI testing, but is not
hardened for direct public production exposure:

1. **Database TLS without CA pinning (`backend/src/db.js`):** `createPool()` enables
   TLS by default with `ssl: { rejectUnauthorized: false }` to support MySQL 9.7.2's
   self-signed certificate and `caching_sha2_password` inside the private Compose
   network (`fullstack-network`). For production, mount a trusted CA certificate and
   pin it (`ssl: { ca: fs.readFileSync(...) }`) instead of disabling certificate verification.
2. **No API authentication:** Endpoints (`/users`, `/health`) do not require an API
   key, JWT, or session cookie, and are intended only for loopback (`127.0.0.1`) lab
   testing. Production exposure requires authentication and authorization checks.
3. **Vite dev proxy for local dev/test only:** The frontend container runs Vite's
   development server to proxy `/api/*` in local and E2E runs. Production hosting
   should serve the static `frontend/dist/` build behind a dedicated reverse proxy
   (such as Nginx or Caddy) with TLS termination, rate limiting, and security headers.

License: [Apache 2.0](LICENSE).
