# Retired GCP lab remediation

## Scope and baseline

Work starts from remote `main` at `951b4ac29ca1c7f6a04edc94f60a6f34294f7d7c`.
The initial working tree was clean and HEAD matched that commit. Remote main was
checked again during verification and still matched. No repository or parent
`AGENTS.md` was present, and the cloud personalization reader was unavailable.
The user approved continuing with truthful documentation, secrets checks and a
local commit. No global instruction setting or substitute file was modified.

GCP and the former server are retired. There is currently no server deployment.
No connection to, recovery of, or changes to the retired GCP environment were made.
Historical architecture and evidence are preserved in
[the GCP lab archive](HISTORICAL_GCP_LAB.md), separate from current instructions.

## PR comparison before implementation

Both PRs were open against the same baseline main. Full local diffs against main
and GitHub metadata were inspected before changes. Neither was merged or
cherry-picked; relevant changes were applied manually.

| PR | Reviewed head | Decision |
| --- | --- | --- |
| [#15](https://github.com/DerbSwag/fullstack-docker-compose/pull/15) | `2b183d0c131cbbd8482cbfa8ccdabd36952e26d2` | Artifact handoff, checksum/metadata verification and rerun guards support publication, which is now removed. Retain its useful idea of building once and testing that local image; omit handoff/upload/publish/deploy code. |
| [#16](https://github.com/DerbSwag/fullstack-docker-compose/pull/16) | `def522c492c34fa9fb2a8485c64ca8a3be2462df` | Apply `USER node`, owned source copy, generic health failure and non-root verification. Keep only `contents: read`; publish/deploy-specific write permissions are unnecessary because those jobs are removed. |

## Implemented changes

- Removed image-publish/deploy jobs and the entire manually dispatched GCP
  authentication/privilege-test workflow. CI retains frontend lint/build and backend
  image build/test, with read-only contents permission and no persisted Git credential.
- Backend Docker runtime uses the unprivileged `node` user. `/health` preserves its
  existing 200/500 contract but never returns the raw database exception.
- Added HTTP tests with a controlled pool fixture and real-MySQL CRUD/outage tests.
  `npm test` is required by CI. Invalid name/email values must be non-empty strings
  within the schema's 255-character limit, preventing wrong-type, whitespace-only
  or oversized values reaching SQL.
- Added isolated Compose tests checking non-root, stopped DB, recovery and cleanup
  of only disposable test resources.
- Rewrote README for current local use and absent server deployment. The example
  backend image is built locally; old deployment scripts remain historical source.

## Verification results

Verification used the baseline above plus this branch's changes on the selected
Cloud environment. These are local results; no remote CI/deployment was run.

| Check | Observed result |
| --- | --- |
| Docker preflight | Engine `29.9.2`, Compose `v2.40.3`, managed socket `/var/run/docker.sock` reachable |
| Host backend | `npm ci` with workspace cache, `npm test`: 10 passed, 0 failed; syntax check passed (Node `24.22.1`) |
| Frontend | `npm ci` with workspace cache, `npm run lint`, `npm run build`, non-empty `dist/index.html`: passed |
| Compose configuration and script | Base/override configuration validation and `bash -n`: passed |
| Backend image | Built with session proxy/CA adaptation; configured user `node`; image ID `sha256:e42bbad34023217911fdb503f64797fdc3ef95f22dcc5e7b08cbc3e9b28ee181` |
| Container HTTP tests | 10 passed, 0 failed under Node `22.24.0` |
| Non-root and health | Runtime `uid=1000(node) gid=1000(node)`; MySQL/backend healthy |
| Real MySQL API | CRUD, invalid input 400, missing user 404, duplicate-email generic 500: passed |
| Stopped MySQL | Health and GET/POST/PUT/DELETE each returned 500 with exact generic bodies: passed |
| Recovery and cleanup | MySQL restarted, backend healthy and health 200; disposable containers/network/volume removed; original containers remained healthy |
| Workflow syntax | `actionlint` v1.7.7: passed |
| Secrets | Gitleaks v8.24.2: all 35 fetched commits scanned with redaction, no findings; staged file snapshot scan also found no leaks |

The first host npm installs failed because the default cache was not writable;
workspace caches resolved that. The first ordinary Docker build failed at npm
(`Exit handler never called`), and a container network probe reported `EAI_AGAIN`.
Passing the session proxy mapping/CA through a temporary Dockerfile resolved the
build. The first isolated MySQL startup failed reading the checkout's mode-600
`init.sql`; a local mode-644 adjustment resolved that. Only the final adapted suite
completed successfully. Details and reproduction options are in the test procedure.

## Remaining limitations

- No GitHub-hosted workflow execution was triggered; local commands and actionlint
  provide evidence for proposed CI, not a claim of green remote checks.
- Default container npm installation failed in this managed session; the temporary
  proxy/CA build adaptation is documented in [test procedure](PR_CI_VALIDATION.md).
  This is not an unmodified-Dockerfile build success claim.
- `npm audit` on the existing backend lockfile reported 3 transitive findings:
  `body-parser` high (GHSA-27r3-jxmh-p828), `proxy-addr` critical
  (GHSA-jqcg-44mw-7w3h), and `qs` moderate (GHSA-6pq8-jhm2-2vcw).
  Fixes were reported available; dependencies were not changed in this task.
- Lack of API authentication, broader validation, a deployment environment and
  production controls remains outside this remediation. No current GCP/IAM/server
  state or historical operational claims were revalidated.

## Local delivery

Gitleaks found no leaks in the staged file snapshot. `git diff --cached --check`
passed. Delivery is limited to a local commit on
`maintenance/retire-gcp-ci-hardening`, with subject
`chore: retire GCP CD and harden tested backend CI`. Resolve its SHA with
`git log -1 --format=%H` on that branch. No merge, push, image publication or
deployment was performed. The dependency lockfiles are unchanged.
