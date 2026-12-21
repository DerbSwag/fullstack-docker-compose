#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Fixed disposable namespace; refuse to touch a pre-existing project or volume.
export COMPOSE_PROJECT_NAME=fullstack-remediation-test
export BACKEND_IMAGE=fullstack-backend:remediation-test
export MYSQL_ROOT_PASSWORD=test_only_root_password
export MYSQL_DATABASE=fullstack
export MYSQL_USER=test_user
export MYSQL_PASSWORD=test_only_app_password

docker info --format 'Docker Engine {{.ServerVersion}}'
docker compose version
if [ -n "$(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME")" ] ||
   [ -n "$(docker volume ls -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME")" ]; then
  echo 'Disposable test project already exists; inspect it before rerunning.' >&2
  exit 1
fi

compose=(docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.yml -f docker-compose.test.yml)
cleanup() {
  result=$?
  trap - EXIT
  if [ "$result" -ne 0 ]; then "${compose[@]}" logs --tail=100 mysql backend || true; fi
  "${compose[@]}" down -v --remove-orphans || { [ "$result" -ne 0 ] || result=1; }
  exit "$result"
}
trap cleanup EXIT
"${compose[@]}" config --quiet
docker build "$@" --file "${TEST_BACKEND_DOCKERFILE:-backend/Dockerfile}" --tag "$BACKEND_IMAGE" backend
"${compose[@]}" up -d --wait --wait-timeout 180 mysql backend
"${compose[@]}" exec -T backend sh -ec 'test "$(id -u)" -ne 0; id'
"${compose[@]}" exec -T backend npm test
"${compose[@]}" exec -T backend npm run test:integration
"${compose[@]}" stop mysql
"${compose[@]}" exec -T backend npm run test:db-down
"${compose[@]}" start mysql
"${compose[@]}" up -d --wait --wait-timeout 180 mysql backend
"${compose[@]}" exec -T backend node -e '
fetch("http://127.0.0.1:3001/health").then(async (response) => {
  const assert = require("node:assert/strict");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {status: "ok", database: "connected"});
}).catch((error) => { console.error(error); process.exitCode = 1; });'
