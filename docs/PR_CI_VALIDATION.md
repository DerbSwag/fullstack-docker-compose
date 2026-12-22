# Build and test procedure

GCP and the former server are retired. There is currently no server deployment.
Tests run locally or in GitHub Actions and do not connect to the old infrastructure.
See [remediation](REMEDIATION.md) for actual results and verification limits.

## Prerequisites and checks

Use Node.js 22.12+ and npm, Docker Engine, and Docker Compose v2.24.4+.
Check Docker Engine and Compose before running containers:

```bash
docker info --format '{{.ServerVersion}}'
docker compose version
docker compose --env-file .env.example config --quiet
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run lint && npm run build)
test -s frontend/dist/index.html
bash -n scripts/test-compose.sh
bash scripts/test-compose.sh
```

`npm test` starts an ephemeral HTTP server with a controlled pool fixture and makes
real HTTP requests. It needs no MySQL. Expected: 11 passing tests covering health
success/failure, valid gzip JSON parsing, invalid POST/PUT payloads, missing users and database failures for
GET/POST/PUT/DELETE. Invalid input must return 400 before querying the DB; missing
users return 404. Failure responses must contain only the expected generic message.

## Real MySQL container suite

`scripts/test-compose.sh` builds the backend image and uses
`docker-compose.yml` plus `docker-compose.test.yml` under the fixed disposable
project `fullstack-remediation-test`. It refuses to reuse a pre-existing project
or volume. Run one copy at a time.

The suite:

1. Starts fresh MySQL 9.7.2 and backend containers, then waits for health.
2. Verifies non-root runtime and runs all 11 backend HTTP tests inside the image.
3. Calls the running API backed by real MySQL: health 200, list/create/update/delete,
   duplicate-email failure 500 without SQL details, invalid payload 400, and missing
   update/delete 404. The test creates its own uniquely named record.
4. Stops only this project's MySQL and checks health plus all four CRUD methods
   return 500 with exact sanitized response bodies.
5. Restarts MySQL, waits for healthy services and verifies `/health` returns 200.
6. Removes only its disposable containers, network and database volume on exit,
   including failure. A cleanup failure also fails the script.

No backend host port is published, normal project containers are left alone, and
phpMyAdmin is not started. Never substitute the normal project name in cleanup:
`down -v` deletes that project's database data. `npm run test:integration` and
`npm run test:db-down` are orchestrated by the script and expect the API at
localhost:3001 inside the backend container, with the test DB running or stopped.

## Cloud environment adjustments

Use the environment's managed Docker socket. This session used
`unix:///var/run/docker.sock`, clearing inherited Docker context/TLS settings.
Do not change a working daemon or restart it.

If npm cannot write its default cache, use a writable local cache:

```bash
(cd backend && npm ci --cache /workspace/scratch/npm-backend-cache && npm test)
(cd frontend && npm ci --cache /workspace/scratch/npm-frontend-cache && npm run lint && npm run build)
```

The normal Docker build failed during npm installation. Container DNS could not
resolve external names; the session proxy hostname needed a local host mapping.
Testing used a temporary Dockerfile outside the repository, identical to
`backend/Dockerfile` except for the dependency installation step:

```dockerfile
RUN --mount=type=secret,id=proxy_ca,required=true NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --omit=dev --cache=/tmp/npm-build-cache && rm -rf /tmp/npm-build-cache
```

Set `TEST_BACKEND_DOCKERFILE` to that temporary file. Arguments to the script are
forwarded to `docker build`, allowing `--secret id=proxy_ca,src=...`,
`--add-host proxy:<session-resolved-address>`, `--build-arg HTTPS_PROXY` and
`--build-arg HTTP_PROXY`. Resolve the existing proxy address in the current session;
never copy an expired address or put proxy credentials in source control. Keep
TLS verification enabled. The CA is mounted only for that step and is not copied
into an image layer. CI builds the repository Dockerfile normally.

This checkout initially had `mysql/init.sql` mode 600; MySQL could not read its bind
mount. `chmod 644 mysql/init.sql` fixed local testing. Ordinary Git checkouts create
this non-executable file readable; Git does not track the difference between 600/644.

## CI and pre-commit review

Push and pull-request events targeting `main` run `validate`, followed by independent
`integration` and `e2e` jobs.
`validate` runs `npm test` and frontend lint/build. `integration` runs the same
Compose script with a 15-minute job timeout. The backend is built once and tested
directly; there are no publish/deploy jobs or GCP auth tests. Only `contents: read`
is granted and checkout credential persistence is disabled.

Before committing, review the complete staged diff, run `git diff --cached --check`,
lint workflow syntax with `actionlint`, and scan Git history and the exact staged
snapshot with a secrets scanner using redaction. Keep dependencies, generated build
output, local env files, reports and session CA files out of the commit. Investigate
secret findings without printing the secret. Local commit only; no merge, push,
image publication or deployment.

## Dependency remediation verification

After a dependency change, use the lockfile and check both full and production-only
inventories. The production-only audit does not substitute for the full audit:
Vite and PostCSS tooling remain security-relevant development/build dependencies.
Use a writable npm cache in Cloud as described above.

```bash
(cd backend && npm ci && npm audit && npm audit --omit=dev && npm test)
(cd frontend && npm ci && npm audit && npm audit --omit=dev && npm run lint && npm run build)
/workspace/scratch/bin/actionlint  # or actionlint installed on PATH
bash scripts/test-compose.sh
```

The current HTTP suite has 11 tests. The gzip test verifies valid compressed JSON
still reaches the users handler after the body-parser upgrade; it is not an exploit
reproduction. POST/PUT invalid cases cover both name and email types, missing fields,
blank strings and 256-character values. Separate real-MySQL tests exercise actual
constraint failures and the disconnected database, rather than relying only on mocks.

Compare the original stack's container IDs, start times and health before/after the
isolated suite. Verify that its test containers/network/volume are gone afterward.
For a session-specific Docker build, remove the temporary npm cache in the same RUN
step so build logs are not retained. Check saved image layers and configuration for
actual session proxy URL/CA contents without printing them; a scan reporting zero
files is not verification. Do not disable TLS or commit the temporary Dockerfile,
CA, image archive, local reports or dependency directories. Review every lockfile
URL for HTTPS registry continuity and absence of embedded credentials.

Update [Remediation Implemented](REMEDIATION.md#remediation-implemented) with package
versions, advisory applicability, command results and remaining limits. Follow the
3-strike rule: stop if the same underlying cause fails three times, record the cause
and evidence, and do not repeat the same attempt or relax security checks.

## Frontend proxy and real browser E2E

The new `e2e` CI job runs after validate alongside the unchanged backend integration
job. It installs the locked Playwright 1.66.1 package and Chromium, then invokes:

```bash
(cd frontend && npm ci && npx playwright install --with-deps chromium)
bash scripts/test-e2e.sh
```

This uses base Compose plus test/e2e overrides, project `fullstack-frontend-e2e`,
no backend host port and a random frontend port on 127.0.0.1. Existing containers,
volumes or networks for that test project cause refusal before build/cleanup.
Only this guarded project's fresh users table is cleared to test the empty UI.
The normal stack's seed records and volumes are not touched. One copy at a time.

Five tests use real MySQL/backend/Vite, with no mocked API or network interception:

1. Browser empty state backed by an empty disposable database.
2. Browser create/list/edit/delete, with reloads confirming DB persistence/deletion.
3. Native required-field validation, backend whitespace rejection (400), duplicate
   email (500), and recovery by correcting the form while existing rows remain visible.
4. GET/POST/PUT/DELETE and health through the frontend origin, asserting rewrite,
   JSON responses and forwarded 400/404/500 status codes.
5. With only test MySQL stopped: generic 500 responses for proxied health/users and
   an accessible UI error that preserves the form and does not claim the DB is empty.

The script checks non-root for both app services, restarts MySQL, waits for healthy
backend/frontend and asserts proxied health 200. EXIT cleanup removes its resources
on success or ordinary command failure. Forced termination (SIGKILL/runner loss)
cannot execute a shell trap; see [RUNBOOK](../RUNBOOK.md) for inspection and cleanup.

Playwright uses accessible labels/roles, unique synthetic data, response/state waits,
one worker and no retries or fixed sleeps. Failures retain traces/screenshots under
`test-results/e2e/` (gitignored) or `E2E_ARTIFACT_DIR` outside Git; CI uploads failure
artifacts. The DB-down phase has its own output subdirectory to preserve prior traces.

For Cloud's installed Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`.
Use the same managed Docker socket and temporary proxy/CA technique documented above.
`TEST_FRONTEND_DOCKERFILE` can select a session-only frontend Dockerfile; its npm RUN
secret mount must use uid=1000,gid=1000 because npm installation runs as node. Keep
the CA out of layers, remove npm's temporary build cache in that same RUN, and leave
TLS verification enabled. The script forwards build arguments to both image builds.
Do not add these environment-specific materials to tracked Dockerfiles.

Check host-mode proxy configuration separately from Compose service-DNS targeting.
A build with an inert `API_PROXY_TARGET` sentinel must not contain that value in
`dist/`. `API_PROXY_TARGET` is not a browser environment variable. Backend HTTP/DB
suites remain mandatory and do not substitute for browser checks.

### Capacity limit observed in the managed Cloud session

The first E2E run completed all five tests and recovery/cleanup. Later verification
hit `No space left on device` three times across backend recovery, E2E fault-check
startup and a serialized backend retry. The overlay was 7.9 GB; after cleanup it
reported 2.4 GB available, which still did not establish sufficient daemon capacity.
The third attempt failed creating MySQL's schema. Container starts were stopped at
the 3-strike limit; no fourth attempt was made. Do not interpret the backend's 13
passing tests before its failed recovery as a fully passing fresh backend suite.

Run suites sequentially in constrained environments, avoid retaining large image
archives and inspect daemon storage, not only inode counts. If capacity remains
inadequate, expand storage or use a sufficiently sized environment before rerunning
the backend suite and planned npm-exit-42 cleanup fault check. Never prune or stop
the normal stack to force tests through. Failure cleanup was observed removing the
owned resources after the actual Docker/DB startup failures; the npm-42 injection
was not reached. CI jobs use separate runners, but this new workflow has not been
run remotely because this task is local-only and no push is authorized.
