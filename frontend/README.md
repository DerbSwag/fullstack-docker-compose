# Frontend

React + Vite development UI for the users CRUD API. See the [root README](../README.md)
for Docker Compose quickstart, architecture and lab scope.

`npm ci && npm run dev` starts Vite on port 3000 with a server-side `/api` proxy.
`API_PROXY_TARGET` defaults to `http://127.0.0.1:3001` for host use; Compose supplies
`http://backend:3001`. The `/api` prefix is removed before forwarding. This variable
is server-only and must not be renamed to a `VITE_` variable or contain credentials.
Vite preview inherits this proxy for local previews; it is not a production server.
Hosting static dist elsewhere needs a separately reviewed reverse proxy.

Run `npm run lint` and `npm run build` for static checks. To run real browser tests,
install Chromium with `npx playwright install --with-deps chromium`, then run
`bash scripts/test-e2e.sh` from the repository root. The script sets the required
disposable-project guard and base URL; running `npm run test:e2e` directly refuses
to target an unspecified stack. See the [test guide](../docs/PR_CI_VALIDATION.md).
