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
real HTTP requests. It needs no MySQL. Expected: 10 passing tests covering health
success/failure, invalid POST/PUT payloads, missing users and database failures for
GET/POST/PUT/DELETE. Invalid input must return 400 before querying the DB; missing
users return 404. Failure responses must contain only the expected generic message.

## Real MySQL container suite

`scripts/test-compose.sh` builds the backend image and uses
`docker-compose.yml` plus `docker-compose.test.yml` under the fixed disposable
project `fullstack-remediation-test`. It refuses to reuse a pre-existing project
or volume. Run one copy at a time.

The suite:

1. Starts fresh MySQL 9.7.2 and backend containers, then waits for health.
2. Verifies non-root runtime and runs all 10 backend HTTP tests inside the image.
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
RUN --mount=type=secret,id=proxy_ca,required=true NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --omit=dev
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

Push and pull-request events targeting `main` run `validate` then `integration`.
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
