# Changelog

## Unreleased

- Add server-only Vite /api proxy for host and Compose service-DNS targets, with
  prefix rewriting and a strict development port.
- Add a loopback-published, non-root Compose frontend and inline recoverable API
  errors, accessible edit controls and a real empty-list state.
- Add locked @playwright/test 1.66.1 (playwright/playwright-core 1.66.1) development
  dependencies, real Chromium/MySQL E2E tests and a separate CI job; retain all
  backend integration checks and read-only workflow permissions.
- Document frontend remediation, local incident, operation/cleanup and verification.
  GCP remains historical; there is no current server deployment.
- Update `backend/package-lock.json` via `npm audit fix` (`mysql2@3.27.0`, resolving
  `GHSA-f763-mv98-7rv9`), enable default TLS in `backend/src/db.js` for
  `caching_sha2_password`, and switch the `mysql` Compose healthcheck to TCP.
