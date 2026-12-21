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
docker compose up -d --wait mysql backend
curl --fail http://127.0.0.1:3001/health
curl --fail http://127.0.0.1:3001/users
```

MySQL is private to Compose. Backend listens on host loopback port 3001.
Optional phpMyAdmin (`docker compose up -d phpmyadmin`) binds host loopback port
8080. Check that ports are free first. `docker compose down` preserves DB data;
`docker compose down -v` deletes the project's database volume.

```bash
cd frontend
npm ci
npm run dev
```

The frontend requests `/api/users`. The standalone Vite server has no API proxy;
using CRUD in the UI requires a local proxy forwarding `/api/*` to the backend
with `/api` removed. The checks here cover frontend lint/build and the direct API,
not an integrated browser/proxy flow.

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
```

The Compose suite uses a separate project and volume, no backend host port, and
only creates MySQL/backend containers. It intentionally stops its own MySQL to
check failure behavior, then verifies recovery and removes its test data.
It refuses to reuse a pre-existing test project or volume.

- [Test procedure and expected results](docs/PR_CI_VALIDATION.md)
- [Remediation, PR comparison and actual verification results](docs/REMEDIATION.md)
- [Historical GCP architecture, rollback and observability evidence](docs/HISTORICAL_GCP_LAB.md)

The former deployment helpers in `ops/` and `scripts/deploy-*.sh` are retained
as historical source only. No active workflow calls them. Do not use them to
connect to or restore the retired server. A future deployment needs a separately
reviewed environment, credentials, access controls and release process.

License: [Apache 2.0](LICENSE).
