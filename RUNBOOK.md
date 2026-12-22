# Local frontend and test runbook

GCP/server deployment is retired. Use the [README](README.md#local-use) for local
Compose startup. Do not run historical deployment helpers.

## Diagnose the local UI

1. Check Docker Engine and Compose first; inspect `docker compose ps`.
2. Check `http://127.0.0.1:3000/api/health` (or FRONTEND_PORT). It must return JSON
   200 when DB is healthy. Direct backend `/health` is on loopback port 3001.
3. Check `/api/users` through Vite, not just backend `/users`. Container target is
   `http://backend:3001`; host Vite defaults to `http://127.0.0.1:3001`.
4. A 400 indicates invalid input; duplicate email/DB errors return generic 500.
   Correct the form and retry. Do not expose raw database errors in the browser.
5. Inspect only relevant local service logs, protecting secrets. Check that Vite's
   port is free; strictPort prevents silently moving to another origin.

Vite dev proxy is not a production reverse proxy. Keep host publishing on loopback;
the unauthenticated lab must not be exposed as a production service.

## Disposable E2E cleanup

`scripts/test-e2e.sh` refuses a pre-existing test project and cleans its own resources
on normal exit, including test failures. For interrupted processes, inspect first:

```bash
docker ps -a --filter label=com.docker.compose.project=fullstack-frontend-e2e
docker volume ls --filter label=com.docker.compose.project=fullstack-frontend-e2e
docker network ls --filter label=com.docker.compose.project=fullstack-frontend-e2e
```

After verifying these are disposable E2E resources and no suite is active, remove
only that test project with all override files (this deletes its test database):

```bash
docker compose --env-file .env.example -p fullstack-frontend-e2e \
  -f docker-compose.yml -f docker-compose.test.yml -f docker-compose.e2e.yml down -v
```

Never substitute the normal project's name. Inspect retained failure traces in
`test-results/e2e/` or E2E_ARTIFACT_DIR. Run the script again only after finding and
fixing the cause. After three failures from the same cause, stop and record the
root cause/options; do not repeat a fourth attempt or weaken checks.

## Cloud storage exhaustion

Run local suites sequentially on small Docker VFS environments. This session's
7.9 GB filesystem ran out of space on three later attempts, including after a
serialized retry with 2.4 GB initially free. Do not treat host df alone as proof
of sufficient daemon capacity. Stop at three failures, retain logs and request
additional storage/a larger environment; do not stop the normal stack or run a
broad prune. See remediation for passing E2E results and the incomplete fresh
backend recovery check.


### Read-only snapshot and decision gate (2026-12-22)

The 01:35 UTC diagnostic measured 2,506,424,320 bytes (about 2.33 GiB) available
to the workspace user. Direct access to Docker's VFS data root was denied, so its
physical use/quota remains unverified. Proposed owned temporary artifacts total
about 388.53 MiB; reclaiming that estimate would leave only about 2.71 GiB and
still would not establish adequate capacity. Nothing was removed. See the exact
[candidate paths and snapshot](docs/REMEDIATION.md#read-only-capacity-snapshot-2026-12-22-0135-utc).

Neither disposable test project had leftover containers, networks or volumes.
The normal containers retained IDs 3c7a34bda591 and 79e5281e196c and were healthy,
but their StartedAt values changed from the old snapshot; do not claim that they
never restarted. The diagnostic did not run lifecycle commands on them.

Keep the initial E2E 5/5 result separate from the fresh backend suite's blocked
recovery and the npm-fault check that was not reached. Await the user's capacity
or cleanup choice before any new container attempt; this read-only snapshot does
not reset the 3-strike stop or authorize test number four.

### Post-import resolution in larger environment (2026-12-22)

The bundle was imported into a new `overlayfs` environment (`/var/lib/docker`,
`98G` total, `85G` available, 1% inodes used). Capacity is no longer blocked here,
and both `scripts/test-compose.sh` and `scripts/test-e2e.sh` passed sequentially
with exit `0` after fixing `mysql2@3.27.0` TLS and MySQL TCP healthchecks.

## Backend DB TLS and MySQL healthcheck

- `backend/src/db.js` enables TLS by default (`ssl: { rejectUnauthorized: false }`)
  because `mysql2@3.27.0+` disables `allowPublicKeyRetrieval` over non-TLS
  connections and MySQL 9.7.2 uses `caching_sha2_password`. Set `DB_SSL=false` only
  if targeting a MySQL server without TLS.
- `docker-compose.yml` uses `mysqladmin ping -h 127.0.0.1 --protocol=TCP` so Docker
  waits until MySQL's real TCP listener on port 3306 is ready, rather than passing
  on the temporary `--skip-networking` initialization socket.
