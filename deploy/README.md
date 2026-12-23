# Deploying with Docker Compose and Coolify

The deployment separates the application preview from the public coming-soon page:
- `preview.restringing.ie` → `web` (React/Vite, Nginx) → `api` (Go) → PostgreSQL.
- `restringing.ie` → `landing` (standalone static coming-soon site, no API or database).

The application stays on the preview subdomain while it is under development. The launch plan calls for a separate production deployment for real bookings and access-controlled preview for invited testers using test data. That separation and the preview access gate are still to be verified. [Public launch checklist](../docs/hosting/public-launch-checklist.md#1-set-the-launch-scope) This stack does not reuse the repository's local-development `compose.yaml` or isolated `compose.preview.yaml`. The local fictional fixture seeder is restricted to a loopback database and **cannot** be used against the public-preview VPS database.

## Local smoke test

Copy `deploy/.env.example` to `deploy/.env`, and replace the password in both `POSTGRES_PASSWORD` and `DATABASE_URL` with matching, secure values.

For staging and production, set `DATABASE_URL` to a restricted application role and set
`MIGRATION_DATABASE_URL` to a separate role with the privileges required to run migrations.
The setting works for both source-built and prebuilt deployments. Existing setups with
`MIGRATION_DATABASE_URL` unset or empty keep using `DATABASE_URL` for migrations.
Provision both roles and verify their grants against the target database before switching.

From the repository root:

```sh
docker compose --project-directory . --env-file deploy/.env -f deploy/compose.yml up -d --build
docker compose --project-directory . --env-file deploy/.env -f deploy/compose.yml ps -a
curl -fsS http://localhost:8080/api/v1/health
curl -fsS http://localhost:8082/
```

- Preview application: http://localhost:8080
- Coming-soon page: http://localhost:8082

The frontend calls relative `/api/v1`, proxied by Nginx to the API. Neither the API nor database exposes a host port. The preview's initial database contains **no fictional fixtures**; it can be empty until you add approved catalogue/stringer content.

Logs:

```sh
docker compose --project-directory . --env-file deploy/.env -f deploy/compose.yml logs -f api web landing migrate
```

Stop with `docker compose --project-directory . --env-file deploy/.env -f deploy/compose.yml down`. **Do not use `down -v`**, which deletes the database volume.

## Coolify and DNS

1. Deploy `deploy/compose.yml` from GitHub as a Compose application. Add secrets/environment variables from `deploy/.env.example` within Coolify; do not commit `deploy/.env`. Coolify uses the repository root as the Compose project directory, so build contexts are relative to the repository root. The local commands above explicitly do the same with `--project-directory .`.
2. Route **`https://preview.restringing.ie` to the `web` service, internal port 80**. Route **`https://restringing.ie` to the `landing` service, internal port 80**. Optionally redirect `www.restringing.ie` to the apex domain.
3. Set `FRONTEND_ORIGIN=https://preview.restringing.ie` exactly, without a trailing slash. The backend requires HTTPS for a non-loopback frontend and will set secure session cookies.
4. Configure DNS for the main and preview hostnames to point to the VPS/proxy. Enable automatic HTTPS on both domains.
5. The Compose file binds `web` and `landing` to localhost ports 8080 and 8082, respectively, for self-managed reverse proxies. For Coolify's container-based routing, set `WEB_PORT=0` and `LANDING_PORT=0` in Coolify and keep both bind addresses at `127.0.0.1`. Docker assigns unused loopback ports, avoiding conflicts with Coolify or older containers; route domains to each service's **internal port 80**, not the assigned host port. No Compose edits are needed.
6. Keep PostgreSQL and Go private; never expose port 5432 or 8081. Configure `AUTH_TRUSTED_PROXY_CIDRS` only to known trusted proxies when needed. Do not use an open wildcard range.

### Verify the release after deploying

For builds in Coolify, set `VITE_RELEASE` as a build-time variable with the
value `$SOURCE_COMMIT`. In **Advanced → Build**, set **Source commit availability**
to **Available during build**. GitHub's prebuilt images already pass the commit
to the frontend build. [Coolify environment variables](https://coolify.io/docs/applications/configuration/environment-variables)

From the repository root, run the check with the full commit SHA shown for the
intended deployment:

```sh
python3 scripts/check-hosted-release.py <commit-sha>
```

The check verifies both HTTPS routes, confirms the API can reach PostgreSQL,
and compares the expected SHA with the one embedded in the marketplace HTML.

### Rehearse a rollback

Before a migration release, record the current commit, the exact web and API
images, the newest applied migration and the latest verified database backup.
Keep the previous images available. Use a disposable copy of the database to
rehearse the same release pair before switching the hosted services.

1. Deploy the new release and confirm its migrations and release check pass.
2. Replace only the web and API containers with the previous images. Keep the
   database volume and migration service in place. In a local Compose rehearsal,
   this is `docker compose up -d --no-deps --force-recreate --no-build api web`
   with the previous app images selected and the same Compose project.
3. Check that the migration version stayed the same. Verify the served web
   release, API readiness, a signed-in customer's existing orders and a stringer's
   inventory. For an older build without a commit marker, compare the served HTML
   and asset references with what you recorded before upgrading.
4. Restore the newer app images and repeat the checks. Record the time from the
   rollback switch to a working release and any differences in order or stock data.

Treat a whole-stack redeploy of an older Coolify release as a separate operation.
It can also replace and rerun the migration container. If the old application
cannot work with the current schema, or Coolify cannot switch the app images
independently, keep bookings paused and deploy a forward fix. Handle a database
restore through the [recovery procedure](../docs/hosting/backup-recovery.md).

#### Verify the published rollback image pairs

Set `CURRENT_SHA` and `FALLBACK_SHA` to the full commits recorded for the
current release and its rehearsed fallback. Run this from an operator machine
with Docker Buildx and access to the same GHCR packages used by the deployment:

```sh
python3 scripts/check-rollback-images.py "$CURRENT_SHA" "$FALLBACK_SHA" --arch amd64
```

Choose the architecture of the deployment host. The check reads the registry
metadata for both web and API images in each pair and verifies their platform
and revision labels. Save the four digest references with the release record.
Stop if any image is missing or fails a check. Also confirm registry access
from Coolify before switching. The preflight does not start containers or
prove compatibility with the deployed schema.

On 8 December 2026, the preflight accepted all four AMD64 artifacts for the
published release pair rehearsed below.

#### Hosted readiness and registry preflight on 13 December 2026

The public landing, preview marketplace and preview readiness endpoint returned
HTTP 200 over HTTPS. Readiness returned `{"status":"ok"}`. The landing still
showed “Your next restring. Made easier.” and the preview reported `197947a`.
The served-release check passed for that revision and reported a mismatch against
`fba32a0`, the release containing the new landing design.

GHCR published Linux AMD64 web, API, migration and landing images with matching
revision labels for `fba32a0`. The registry preflight also confirmed the web and
API images for `197947a`, `6ac0e5d` and `d4b948f`. Confirm the configured image
digests, schema and recovery point in Coolify before switching. Repeat the
served-release check after deploying, then verify web and API rollback and
record recovery time on the host.

Trivy 0.77.0 scanned those exact AMD64 image digests using its 11 December 2026
advisory snapshot. It reported zero package findings in the web and landing
images, zero critical or high findings in the API, and 1 critical and 24 high
findings in the migration image. Refresh the advisory database and scan the
images for the release that will be deployed.

#### Published release rehearsal on 15 December 2026

The public landing, preview and preview readiness endpoint returned HTTPS 200.
The public landing still showed “Your next restring. Made easier.” and preview
served `197947a`. The rehearsal used the published AMD64 images for
[`7ac69b8`](https://github.com/daviddoherty10/Restringing.ie/commit/7ac69b832d0bda5827a8dcbec08877059c8435f9)
as the candidate and the published web and API images for [`197947a`](https://github.com/daviddoherty10/Restringing.ie/commit/197947ac5ce472073545b45a774dcf3a345627cc)
as the fallback.

In isolated Compose, the candidate migrated PostgreSQL 17 to schema 28 and
served the redesigned landing page. With images already pulled, switching the
web and API to the fallback took 1.5 seconds through verification. Switching
back also took 1.5 seconds. The release marker, API readiness, signed-in order
list and public inventory passed at every stage. Checksums matched for eight
orders, 192 stock lots and eight reservations. The database, migration and
landing containers stayed in place.

Trivy 0.77.0 scanned these published AMD64 image digests against the advisory
database refreshed on 15 December at 07:15 UTC.

| Candidate image | SHA-256 digest | Package findings |
| --- | --- | --- |
| Web | `c124866ab89c3ede0cb397a8337d6a614671e84857915d26d96e97f05b005628` | 0 |
| API | `1989f6f18b956870a2c787e6a067ba2ddf264154be3b8d48985f801d71b4e088` | 1 medium, 4 unknown |
| Migration | `e166de06575ce0b2f75ceb391ed8853f9b0ae0a6dd4b2adb67ef6929b61d4532` | 0 |
| Landing | `eea7780ca681f62934666888494a015d3f8a4f6ef306f1cf2f6f1795482f104a` | 0 |

Verify the Coolify image configuration and repeat the rollback on the hosted
preview to measure hosted recovery time. Review the PostgreSQL base image
separately.

#### Local rehearsal on 3 December 2026

Codex started release [`3032018`](https://github.com/daviddoherty10/Restringing.ie/commit/30320188ff641bac32aa68b4724e3b1a1df68ba4)
on PostgreSQL 17.12 at schema version 26, then deployed
[`c0d1c2a`](https://github.com/daviddoherty10/Restringing.ie/commit/c0d1c2afdbc9bcb26f63888bbd62962eed44f044)
and applied migration 27. The older web and API images ran on schema 27 and
the newer images were then restored. Both routes, database readiness, signed-in
order history and public inventory passed at each stage. The database and
migration containers stayed in place during the app switches. Checksums matched
for all 8 demo orders, 192 stock lots and 8 stock reservations after the rehearsal.
The rollback switch and read checks took about one second with the images
already built locally.

#### Published preview images on 5 December 2026

Codex rehearsed the exact AMD64 images for the verified preview release
[`6ac0e5d`](https://github.com/daviddoherty10/Restringing.ie/commit/6ac0e5ddc67ec66223b8ebe52e4c7722b33f9ca3)
and fallback
[`d4b948f`](https://github.com/daviddoherty10/Restringing.ie/commit/d4b948fa111f13c25e494939c63c9d44443f05c2).
The drill used `deploy/compose.prebuilt.yml` in a disposable local Compose project
with PostgreSQL 17 at schema 28 and fictional data. Keep both SHA-tagged web
and API images available in GHCR. The fallback predates migration 28.

With both pairs pulled, switch only `api` and `web` in the rehearsal project
using `docker compose up -d --no-deps --force-recreate --pull never api web`
with `IMAGE_TAG` set to the intended SHA plus `-amd64`. Keep the database,
migration and landing containers in place. Check the release marker and API
readiness after each switch.

The verified fallback switch took two seconds locally and returning to the
newer pair took one second, with both pairs already pulled. The signed-in
order list and public inventory responses matched through both switches. The
database and migration containers stayed in place at schema 28, and checksums
matched for all eight fixture orders, 192 stock lots and eight reservations.
The hosted preview continued serving the newer release. A live Coolify rollback
and its recovery time still need a rehearsal.

### Preview access and provider settings

A preview subdomain still needs access control if it is private. If the preview is private, put it behind proxy basic authentication or another access gateway. Keep Twilio and Stripe disabled or strictly in sandbox mode. Do not accept real transactions or personal data until the relevant flows and policies are ready. The main-domain landing page does not need these integrations.

## Database, deploys and portability

For outage alerts, database readiness, request logs and server monitoring, follow
the [observability runbook](../docs/hosting/observability.md).

Both build-based and prebuilt deployments forward `BOOKING_LEGAL_ENFORCEMENT`
and `TRADER_VERIFICATION_ENFORCEMENT`, with disabled defaults. Leave them false
until the business/legal review and staging checks in
[`compliance-implementation.md`](../docs/engineering/compliance-implementation.md) are complete.
Run `python3 scripts/check-deployment.py` from the repository root to check both
deployment configurations without starting services or touching a database.

A one-off Goose migration container runs before the API is started. Back up the database before shipping schema migrations; avoid simultaneous deployments against one database. The `postgres_data` named volume survives normal restarts but is **not a backup**. Schedule off-VPS encrypted backups (S3/R2/B2), retain multiple generations, and periodically test restores.

You can move the stack to another provider by restoring PostgreSQL, deploying this same Compose file, configuring equivalent HTTPS routing and changing DNS. S3-compatible user-image uploading remains future work.

Optional customer racket payments use separate backend credentials and a connected-account webhook. Follow [racket payment setup](../docs/engineering/racket-payments.md) before enabling `RACKET_PAYMENTS_PROVIDER=stripe`. Subscription billing configuration does not enable customer payments.
