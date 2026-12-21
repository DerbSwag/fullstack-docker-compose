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

## Initial local verification at 3bf23cf (before push)

Verification used the baseline above plus this branch's changes on the selected
Cloud environment before the first branch push. These are historical local
results at `3bf23cf`; no remote CI or deployment had run during that phase.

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

## Historical verification limitations before push

These limitations describe the local-only phases at `3bf23cf` and `567f48e`,
before the later authorized push and Draft PR #17. They are not the current remote
CI status; see [Remote CI Verification](#remote-ci-verification).

- No GitHub-hosted workflow execution had been triggered during those local phases;
  their local commands and actionlint results did not establish remote CI success.
- Default container npm installation failed in that managed Cloud environment; the
  temporary proxy/CA adaptation is documented in [test procedure](PR_CI_VALIDATION.md).
  The local image-build evidence used that adaptation. Run #38 separately confirmed
  a normal build of the tracked Dockerfile on a GitHub-hosted runner.
- The initial commit left three backend dependency findings open. The follow-up
  below fixes these and the frontend development findings discovered by a fresh audit.
  Zero audit findings means none reported by the current advisory database, not a
  proof that every dependency or reachable code path is free of vulnerabilities.
- Lack of API authentication, broader validation, a deployment environment and
  production controls remains outside this remediation. No current GCP/IAM/server
  state or historical operational claims were revalidated.

## Initial local delivery (before push)

Initial commit: `3bf23cff5b8a67477a17520cca21974136b25b01`,
`chore: retire GCP CD and harden tested backend CI`, on
`maintenance/retire-gcp-ci-hardening`. The initial commit did not change dependency
lockfiles. It remains intact; follow-up work is a separate local commit.

## Remediation Implemented

### Follow-up baseline and review findings

The follow-up began with a clean tree at the exact initial commit above on the
same branch. Repository/parent AGENTS.md checks again found none; the earlier
approved instruction fallback remains applicable. No global settings were changed.
The complete initial commit diff was reviewed, preserving its existing work.

- Workflow review: only validate/integration jobs remain, with `contents: read`,
  checkout persistence disabled, frontend artifact upload and local image build/test.
  There are no image publish/deploy commands or active GCP auth/connection workflows.
- Isolation review: the script explicitly supplies its disposable project and
  override files, refuses existing test containers/volumes, removes backend host
  ports, and cleans only that project's resources. One invocation at a time remains
  required. The test volume is deliberately destroyed; normal stack data is untouched.
- HTTP/input review: real HTTP requests assert status and exact sanitized health/DB
  failure bodies, input is validated before SQL, and missing users return 404.
  Added gzip JSON compatibility coverage and symmetric invalid name/email cases.
- Runtime/build review: backend uses USER node; secret mounts are limited to the
  temporary npm build step. Workflow, runtime code and Compose files needed no
  additional confirmed fixes. The test/build adaptations stay outside Git.
- Documentation review: initial verification is now explicitly labeled by commit,
  and the earlier unresolved-dependency statement is superseded by this follow-up.

### Advisory assessment and versions

Fresh npm audits reproduced all three backend runtime findings and found two
additional frontend development package findings. The initial frontend
`--omit=dev` audit was already zero. These package severities are advisory ratings;
the application conditions below are a source/configuration assessment, not proof
of exploitation or a claim about a deployed environment.

| Package / advisory | Installed before → after | Scope and assessed conditions |
| --- | --- | --- |
| body-parser / [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828), high | 2.3.0 → 2.4.0 | Backend runtime via Express. `express.json()` accepts compressed bodies before route handling, so the vulnerable parser is on the HTTP path. Upgrade removes the reported affected version; valid gzip parsing is regression-tested. |
| proxy-addr / [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h), critical | 2.0.7 → 2.0.8 | Backend runtime via Express. Advisory involves IPv4-mapped IPv6 trust-subnet handling. Actual app has `trust proxy: false` and uses no req.ip/req.ips authorization; the stated trust-subnet condition is not enabled in this source. Still upgraded the installed dependency. |
| qs / [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw), moderate | 6.16.0 → 6.17.2 | Backend runtime via Express/body-parser. Reported condition requires qs.stringify with comma array format and particular values. App does not call stringify or install urlencoded middleware; Express query parser is `simple`. No matching application call path was found; the vulnerable installed version was replaced. |
| source-map-js / [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q), high | 1.2.1 → 1.3.0 | Frontend dev/build toolchain via PostCSS. Untrusted indexed sourcemap offsets are the reported DoS condition. No API handler consumes sourcemaps; trust in build inputs/dependencies still matters. It is absent from the frontend production-only inventory. |
| vite / seven advisories below, highest critical | 8.2.2 → 8.4.5 | Frontend development tool, absent from production-only inventory. Config binds to 0.0.0.0, so network exposure of a running dev server is relevant. Windows/editor/custom-middleware findings have additional conditions; no exploit or live dev-server reachability test was performed. |

Vite audit entries addressed by the upgrade:

- [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7): network-exposed dev-server RCE (critical).
- [GHSA-698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv): Windows editor argument escaping.
- [GHSA-r825-w8mm-5pxw](https://github.com/advisories/GHSA-r825-w8mm-5pxw): editor CLI flag interpretation.
- [GHSA-587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm): Windows editor file-existence check.
- [GHSA-9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw): cross-origin script execution in custom middleware.
- [GHSA-rq7h-c2jc-7f22](https://github.com/advisories/GHSA-rq7h-c2jc-7f22): filesystem allow-boundary handling.
- [GHSA-vfpm-58rq-9qcg](https://github.com/advisories/GHSA-vfpm-58rq-9qcg): partial file exposure through wasm query handling.

Updates were targeted using `npm update body-parser proxy-addr qs --package-lock-only
--ignore-scripts` and frontend `npm update vite source-map-js --package-lock-only
--ignore-scripts`, followed by explicitly raising the Vite manifest floor to
`^8.4.5` with npm install --save-dev --package-lock-only. All are compatible
patch/minor moves within existing major versions. A query/install attempt for
Vite 8.2.5 returned ETARGET (unpublished in the configured registry), so the available
8.4.5 minor was selected; no forced major upgrade or npm audit fix --force was used.
Vite's updated dependency requirements explain the accompanying Rolldown 1.5.1 and
platform bindings, @oxc-project/types 0.163.0, PostCSS 8.5.35, nanoid 3.3.20 and
optional platform-package changes. Express remains 5.2.1 and React is unchanged.
Both lockfiles retain HTTPS registry.npmjs.org URLs without embedded credentials.
No audit threshold or existing test gate was weakened.

### Local dependency verification at 567f48e (before push)

All results in this subsection were obtained locally after the lockfile updates,
before the first push, and delivered in commit
`567f48eb4f310014501eed66ad925c3f59dc567f`. npm CI/audit commands used workspace
caches to avoid the known non-writable home-cache path. These local results are
preserved independently of the later remote CI evidence below.

| Command/check | Observed result |
| --- | --- |
| `(cd backend && npm ci && npm audit && npm audit --omit=dev && npm test)` | Install succeeded; full/runtime audits each 0 findings (before: 3 each); 11 HTTP tests passed, 0 failed on host Node 24.22.1 |
| `(cd frontend && npm ci && npm audit && npm audit --omit=dev && npm run lint && npm run build)` | Install, lint and Vite 8.4.5 build succeeded; full audit 0 package findings (before: 2), production-only 0 (before: 0); dist/index.html non-empty |
| `npm ls body-parser proxy-addr qs express` | Express 5.2.1 resolves body-parser 2.4.0, proxy-addr 2.0.8 and deduplicated qs 6.17.2 |
| Docker preflight | Engine 29.9.2, Compose v2.40.3, managed socket reachable |
| `bash scripts/test-compose.sh` with temporary BuildKit proxy/CA adaptation | Exit 0; npm ci --omit=dev in image also reported 0 vulnerabilities |
| Container HTTP tests | 11 passed, 0 failed on Node 22.24.0, including gzip JSON compatibility |
| Real MySQL 9.7.2 | 1 integration test passed: CRUD, invalid payload 400, missing update/delete 404, duplicate-email generic 500 |
| Stopped DB | 1 integration test passed: health and all four CRUD methods return exact sanitized 500 bodies |
| Recovery/non-root | MySQL and backend healthy again; health 200; configured user node and runtime uid=1000/gid=1000 |
| Original stack preservation | Original MySQL/backend IDs, StartedAt timestamps and health identical before/after |
| Cleanup/refusal | Test containers, network and volume absent; an existing labeled sentinel volume caused refusal with exit 1 before build and remained intact, then was separately removed |
| `actionlint` 1.7.7, `bash -n scripts/test-compose.sh`, backend syntax, `git diff --cached --check` | Passed |
| Secrets | Gitleaks 8.24.2 history scan: 36 commits, no findings; staged snapshot scanned with redaction before commit, no findings |
| Session-material image check | 8 saved OCI layers / 4,114 files plus image config checked; no actual session proxy URLs or CA contents found |

The full container suite has 13 Node tests (11 HTTP + 1 real-DB + 1 DB-down),
plus runtime UID, recovery and isolation assertions. The 11 host HTTP tests repeat
the same HTTP suite; they are not 11 additional distinct scenarios. Test image:
`sha256:b946c89829d33c0b4c41c435bb28d17fb0543ba67c172b0fa3d512754e6ecdc5`.
At that local verification, both projects' full and production-only npm audits
reported no findings. npm audit does not cover base-image OS packages or the
globally bundled npm CLI; no image vulnerability scanner was run. No major upgrades
were required. That local phase did not test remote GitHub checks, browser/proxy
behavior, public deployment or historical GCP state. Its networking adjustment was
specific to the selected managed Cloud environment. A normal tracked-Dockerfile
build was subsequently verified in remote run #38 below.

Local evidence is retained outside Git in `/workspace/scratch/`: four
`*-audit-before.json` and four `*-audit-after.json` reports, `dependency-compose-test.log`,
`original-stack-before.txt`, redacted Gitleaks reports, the temporary Dockerfile and
saved image. These are environment-local artifacts, not committed product files.
The failed Vite 8.2.5 lookup and the zero-file legacy image probe were each resolved
by a different supported approach; no cause failed three times and no gate was bypassed.

That before-push follow-up was delivered as a local Conventional Commit,
`fix: resolve backend and frontend dependency advisories`, on
`maintenance/retire-gcp-ci-hardening`. The original 3bf23cf commit is not amended.
No push had occurred at completion of that local-only phase. The subsequent
user-authorized branch push and Draft PR are recorded below. No merge, image
publication, deployment or retired-server connection occurred in either phase.

### Reusable findings

A production-only audit would have missed the Vite findings despite the configured
network-facing development listener. Keep full and production-only results separate.
Do not infer application exploitability from package presence alone, or dismiss an
installed vulnerability solely because its current call conditions are absent.
Lockfile-only targeted updates preserve the runtime API while recording exact
resolved artifacts; rerun npm ci to ensure the installed tree matches those locks.
A saved Docker image uses OCI blob paths in this environment: layer inspection must
follow manifest.json and decompress each layer, rather than scan only legacy
`*/layer.tar` names. The corrected check read all eight layers and 4,114 files plus
configuration. No session proxy URLs or CA contents were found. The first legacy
layout probe read zero files and was not accepted as verification.

## Remote CI Verification

After the local phases above, the user authorized pushing
`maintenance/retire-gcp-ci-hardening` and opening
[Draft PR #17](https://github.com/DerbSwag/fullstack-docker-compose/pull/17) against
`main`. The remote branch and PR head were
`567f48eb4f310014501eed66ad925c3f59dc567f`; base main was
`951b4ac29ca1c7f6a04edc94f60a6f34294f7d7c`.

[CI run #38](https://github.com/DerbSwag/fullstack-docker-compose/actions/runs/50765899909)
for that PR head completed successfully on 2026-12-21 (UTC). Both job statuses and
job logs were checked; this result does not rely on an overall status alone.

| Remote job | Result and log evidence |
| --- | --- |
| [validate](https://github.com/DerbSwag/fullstack-docker-compose/actions/runs/50765899909/job/156656412429) | Success. Compose configuration and backend syntax passed; runner-host backend HTTP tests 11/11, 0 failed; frontend lint/build and non-empty build-output validation passed. Backend/frontend dependency installs each reported 0 vulnerabilities. Frontend build artifact upload succeeded. |
| [integration](https://github.com/DerbSwag/fullstack-docker-compose/actions/runs/50765899909/job/156656565253) | Success. Built the tracked backend Dockerfile normally; container HTTP tests 11/11, real-MySQL CRUD/invalid-input/not-found/duplicate-key test 1/1, stopped-DB test 1/1; all 0 failed. Runtime uid=1000(node)/gid=1000(node). MySQL/backend became healthy after DB restart; the script's health-200 assertion and cleanup completed. Disposable containers, network and volume were removed. |

The integration runner used Docker Engine `29.4.2` and Compose `v5.1.3`. Its build
used the repository Dockerfile without a temporary Cloud Dockerfile, session proxy
host mapping or session CA secret override. npm ci --omit=dev in the image reported
0 vulnerabilities. Thus the earlier temporary proxy/CA requirement is a limitation
of the managed Cloud local environment, not a failure of the normal remote build.
The 11 runner-host HTTP tests repeat the same suite as the 11 container HTTP tests;
the container suite has 13 Node tests total (11 HTTP + 1 real-DB + 1 DB-down).

No CI fixes, skipped tests or reduced gates were required for run #38. This section
records evidence for the exact head SHA above, not a CI result for later commits.
Consult PR #17's checks and description for verification of its current head.

### Remaining verification limits and lab scope

- Remote dependency-install audit summaries are distinct from the explicit full
  and production-only npm audits recorded in the earlier local phase. They do not
  prove that all dependencies are free of vulnerabilities.
- No base-image OS or globally bundled npm CLI vulnerability scan was performed.
- No browser/reverse-proxy integration, API authentication or broader production
  controls were verified. This remains a lab API without authentication and has
  no current server deployment.
- GCP and the former server remain retired. No GCP/IAM/server state was probed or
  restored; historical lab claims were not revalidated.
- PR #17 remains Draft. There was no merge, image publication or deployment, and
  PR #15/#16 were neither merged nor closed as part of this work.
