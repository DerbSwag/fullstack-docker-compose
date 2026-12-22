# Local lab incidents

## Frontend CRUD could not reach the backend (2026-12-21)

**Problem:** At baseline main `8848fd984e195e440934949a560b7b1811f3edef`, the UI
requested `/api/users` from Vite, but Vite had no API proxy. Backend routes were
`/users`, and direct backend checks did not exercise the browser's origin/path.
The repository also had no Compose frontend service. CRUD in the standalone UI
could fail despite green backend and frontend build checks.

**Root cause:** The old host Nginx path rewrite remained an implicit assumption
after the server was retired. There was no browser-to-API integration gate. On any
API error, App returned only an error heading and hid the form/list, preventing
correction and retry without a reload.

**Mitigation implemented:** Add a server-only configurable Vite proxy that strips
the `/api` boundary, a non-root Compose frontend using backend service DNS, and an
inline accessible error preserving the form/list. Empty state is displayed only
when there is no error. Add browser CRUD/persistence, validation/retry, real proxy
HTTP methods/errors and DB-down tests against a disposable MySQL stack.

**Verification:** See [Remediation Implemented](docs/REMEDIATION.md#remediation-implemented-frontend-crud)
and [test procedure](docs/PR_CI_VALIDATION.md#frontend-proxy-and-real-browser-e2e)
for actual local results and remaining limits. Remote CI for this new work requires
a future authorized push; this incident record does not claim it has run.

**Prevention:** Keep E2E alongside backend integration in PR/main CI. A direct
`/health` success and a static frontend build do not establish browser CRUD health.
This was a local lab issue; no production outage or retired GCP access was involved.

## Backend healthcheck failed after `mysql2` security update (2026-12-22)

**Problem:** After `npm audit fix` updated `backend/package-lock.json` from `mysql2`
`3.24.3` to `3.27.0` to resolve `GHSA-f763-mv98-7rv9`, `npm test` (mocked pool) passed
11/11, but `scripts/test-compose.sh` failed with `container fullstack-remediation-test-backend is unhealthy`
even though `API listening on port 3001` was logged.

**Root cause:** Two factors combined:
1. `mysql2@3.27.0` changed `allowPublicKeyRetrieval` to default `false`. Against MySQL
   9.7.2's default `caching_sha2_password` over a non-TLS connection, `pool.query("SELECT 1")`
   failed with `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`, causing `/health` to return 500.
2. `docker-compose.yml` checked `mysqladmin ping -h localhost`, which used the Unix
   socket during MySQL's temporary `--skip-networking` initialization server and marked
   `mysql` healthy before TCP port 3306 was open (`ECONNREFUSED` on early queries).

**Mitigation implemented:**
- Enabled TLS by default in `backend/src/db.js` (`ssl: { rejectUnauthorized: false }`,
  overridable with `DB_SSL=false`) so `mysql2@3.27.0` connects over MySQL 9.7.2's
  default TLS channel.
- Updated the `mysql` healthcheck in `docker-compose.yml` to
  `mysqladmin ping -h 127.0.0.1 --protocol=TCP -u root -p$$MYSQL_ROOT_PASSWORD`.

**Verification:** After both fixes, `scripts/test-compose.sh` and `scripts/test-e2e.sh`
both exited `0` sequentially against real MySQL 9.7.2, with 0 `npm audit` findings.
See [Remediation Implemented](docs/REMEDIATION.md#post-import-verification-rca-and-mysql2healthcheck-fix-2026-12-22).

**Prevention:** Re-run full Docker Compose integration suites after any lockfile
security update (mocked unit tests do not catch DB driver auth/TLS changes), and
always use TCP healthchecks for MySQL containers.
