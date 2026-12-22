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
