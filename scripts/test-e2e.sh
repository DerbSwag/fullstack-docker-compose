#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME=fullstack-frontend-e2e
export E2E_DISPOSABLE_PROJECT=$COMPOSE_PROJECT_NAME
export BACKEND_IMAGE=fullstack-backend:frontend-e2e
export FRONTEND_IMAGE=fullstack-frontend:frontend-e2e
export MYSQL_ROOT_PASSWORD=test_only_root_password
export MYSQL_DATABASE=fullstack
export MYSQL_USER=test_user
export MYSQL_PASSWORD=test_only_app_password

docker info --format 'Docker Engine {{.ServerVersion}}'
docker compose version
for kind in containers volumes networks; do
  case "$kind" in
    containers) existing=$(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME");;
    volumes) existing=$(docker volume ls -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME");;
    networks) existing=$(docker network ls -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME");;
  esac
  if [ -n "$existing" ]; then
    echo 'Disposable E2E project already exists; inspect it before rerunning.' >&2
    exit 1
  fi
done
compose=(docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.yml -f docker-compose.test.yml -f docker-compose.e2e.yml)
cleanup() {
  result=$?
  trap - EXIT
  if [ "$result" -ne 0 ]; then "${compose[@]}" logs --tail=100 mysql backend frontend || true; fi
  "${compose[@]}" down -v --remove-orphans || { [ "$result" -ne 0 ] || result=1; }
  exit "$result"
}
trap cleanup EXIT
"${compose[@]}" config --quiet
docker build "$@" -f "${TEST_BACKEND_DOCKERFILE:-backend/Dockerfile}" -t "$BACKEND_IMAGE" backend
docker build "$@" -f "${TEST_FRONTEND_DOCKERFILE:-frontend/Dockerfile}" -t "$FRONTEND_IMAGE" frontend
"${compose[@]}" up -d --no-build --wait --wait-timeout 180 mysql backend frontend
for service in backend frontend; do
  "${compose[@]}" exec -T "$service" sh -ec 'test "$(id -u)" -ne 0; id'
done
# Only this guarded disposable project's data is reset; normal seed data is retained elsewhere.
"${compose[@]}" exec -T mysql sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --user="$MYSQL_USER" "$MYSQL_DATABASE" -e "DELETE FROM users;"'
export E2E_BASE_URL="http://$("${compose[@]}" port frontend 3000)"
export E2E_ARTIFACT_DIR="${E2E_ARTIFACT_DIR:-$PWD/test-results/e2e}"
mkdir -p "$E2E_ARTIFACT_DIR"
export E2E_ARTIFACT_DIR="$(cd "$E2E_ARTIFACT_DIR" && pwd)"
(cd frontend && npm run test:e2e -- --project=chromium)
"${compose[@]}" stop mysql
(cd frontend && npm run test:e2e -- --project=db-down --output="$E2E_ARTIFACT_DIR/db-down")
"${compose[@]}" start mysql
"${compose[@]}" up -d --no-build --wait --wait-timeout 180 mysql backend frontend
"${compose[@]}" exec -T frontend node -e '
fetch("http://127.0.0.1:3000/api/health").then(async r => {
  const assert = require("node:assert/strict");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), {status: "ok", database: "connected"});
}).catch(e => { console.error(e); process.exitCode = 1; });'
