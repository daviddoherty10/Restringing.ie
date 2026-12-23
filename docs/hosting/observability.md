# Operating the preview

Start with external outage alerts, Coolify's server/container metrics and API logs.
PostHog adds browser error tracking; it does not replace an external uptime check.
There is no need to run a separate monitoring stack on the application VPS yet.

## External uptime alerts

The **Hosted availability** GitHub Actions workflow requests a check of these
routes every 10 minutes on the default branch. Each run reports the result for
all three routes. Run it on demand from the Actions tab. Scheduled runs can be
delayed and GitHub notifications depend on the workflow actor's settings.
Use a dedicated uptime monitor for the launch alert and recovery rehearsal.
[GitHub schedule limitations](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
· [GitHub notifications](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)

On 15 December 2026, the latest five scheduled runs all passed, but consecutive
runs were about 13–17 hours apart. Treat the results as availability samples and
verify the dedicated monitor's alert and recovery delivery before launch.
[Latest scheduled run at the time of review](https://github.com/daviddoherty10/Restringing.ie/actions/runs/49401380773)

Use a hosted monitor outside the Hetzner VPS, for example
[Better Stack](https://betterstack.com/docs/uptime/monitoring-start/).
Create these HTTP monitors after deploying the readiness endpoint:

| Monitor | Expected result |
| --- | --- |
| `https://restringing.ie/` | HTTP 200 and `Restringing.ie` in the body |
| `https://preview.restringing.ie/` | HTTP 200 |
| `https://preview.restringing.ie/api/v1/ready` | HTTP 200 and `"status":"ok"` |

Start with a one-minute interval, five-second timeout and an alert after two
consecutive failures. Enable recovery and TLS-expiry alerts where available.
Select your alert email in the provider's dashboard, confirm it and send a test
alert. If the preview is behind an access gate, use dedicated monitor credentials
in the provider's secret settings, never in the URL.

`GET /api/v1/health` is a process-only liveness check. `GET /api/v1/ready` also pings PostgreSQL with a two-second deadline and returns
503 `not_ready` when unavailable. It never calls Twilio or Stripe, sends SMS,
creates payments or exposes database errors. Keep liveness separate from
readiness: restarting the API repeatedly will not fix a database outage.
Readiness checks connectivity, not migration completeness or the booking flow.

### Rehearse availability check failure and recovery

Run the same CLI used by the scheduled workflow against a local test server:

```sh
python3 -B -m unittest discover -s scripts -p test_check_hosted_release.py
```

With both web pages healthy, the test returns HTTP 503 from the readiness route
and verifies the check exits with status 1. When readiness returns HTTP 200
and `{"status":"ok"}`, the check exits with status 0. Deployment CI also runs
this rehearsal. No hosted endpoints or alert recipients are involved.

If an HTTP error includes a valid `X-Request-ID`, the check prints it alongside
the failing route. Search for that ID in the API logs to find the request.

## Coolify metrics and notifications

Enable [Sentinel metrics](https://coolify.io/docs/core/observability/monitoring/sentinel)
on the existing server. Inspect CPU, memory, disk usage and container restarts.
Investigate sustained CPU/memory above 80%, disk above 80%, and unexpected
restarts. These are starting thresholds, not measured capacity limits.
Both Compose deployments now rotate API logs at 10 MB, retaining three files.
Check rotation for the other containers too so they cannot fill the disk.

In the team's [Notifications](https://coolify.io/docs/core/notifications/overview),
configure an email channel and enable deployment failure, container/server
failure and backup failure events supported by the installed Coolify version.
Send a test notification. Coolify alone cannot notify you reliably when the
server hosting Coolify itself is unreachable; keep the external monitor.

The web and landing Nginx access logs record response status, byte count and duration. Review access and error logging separately at the external ingress and any log drain.

## API request logs

The API writes JSON to stdout. In Coolify's API logs, `http_request` entries include
method, matched route template, response status, duration in milliseconds and
request ID. Responses include the same `X-Request-ID`; use it to correlate a
response with its log entry. Server errors (5xx) are logged at ERROR level.
Unknown paths use `unmatched` or a static router wildcard rather than the URL.

Request logs omit URL/query values, path identifiers, cookies, authorization
headers, request/response bodies, phone numbers and user identities. Request IDs
are included; do not put personal data in an `X-Request-ID` header. Restrict log
access, choose a short retention period and avoid copying raw operational logs
into public issues. A log drain is optional later; local logs are lost with the
server and are not a durable audit store.

If `/ready` fails, check PostgreSQL container health and disk space, then API logs
and the latest deployment/migration result. If only the frontend fails, check the
web container and proxy routing. If the API is healthy but login or billing fails,
check `/api/v1/auth/config`, Twilio delivery failures and Stripe webhook delivery
history. An unavailable provider is not proof that the whole app needs a restart.

## Hand off a customer support case

During the launch trial, have the named responder check **Admin → Complaints**
at the agreed times and hand off open cases to the backup before going off duty.
Use the case reference to find the order and workshop. If a customer calls again,
look up the existing case so the next responder can use the same record.

Set the case to **In review** and explain who will follow up and when the
customer should expect another update. For example, “We’re checking the
collection details with the workshop and will update this case by 6 pm.”
The customer and workshop owner can see the outcome. Keep private contact
details out of the outcome and use the case audit history to review earlier
decisions. If the app says the case changed, refresh it, read the latest
update, and decide whether the proposed response still applies.

Verify the recorded resolution and tell the customer and workshop owner where
to read their case update. In the [local rehearsal][case-test], an administrator opened a
review, a second tab tried to dismiss the older version, and a refreshed tab
resolved it. The stale edit left the review intact, and each accepted update
generated one in-app notification for the customer and one for the workshop owner.

[case-test]: ../../backend/internal/marketplace/complaints_test.go

## Browser errors with PostHog

The PostHog project is Restringing.ie, ID 353943, in EU Cloud.
The frontend captures unhandled JavaScript errors, promise rejections and React
render errors using [PostHog Error Tracking](https://posthog.com/docs/error-tracking/installation/react).
Product autocapture, replay, pageviews, console capture, surveys, feature-flag
fetching, persistence and user identification are disabled. Only `$exception`
events pass the payload filter. Each page load gets a random identifier; the
filter drops error messages and browser/user properties, retaining the build
commit as `app_release` and same-origin `/assets/*.js` stack locations with query strings removed.
Location enrichment is disabled in the payload. The vendor still receives network
requests; this is data minimization, not a claim of zero personal-data processing.
To find events from a build, query `$exception` events in PostHog using
`properties.app_release` and the commit shown in the served page’s release
marker. The query also works when PostHog has no source maps for that build.

The project token and host are configured in the ignored `frontend/.env.local`
for local verification. A missing configuration is a production no-op and emits
a development console error without preventing the app from rendering.

For **prebuilt images**, add these repository Actions **variables** before publishing:

| Variable | Value |
| --- | --- |
| `VITE_POSTHOG_PROJECT_TOKEN` | Public project token from PostHog project settings |
| `VITE_POSTHOG_HOST` | `https://eu.i.posthog.com` |
| `POSTHOG_PROJECT_ID` | `353943` |
| `POSTHOG_HOST` | `https://eu.posthog.com` |

The workflow supplies `VITE_RELEASE` from the commit SHA. Setting Vite variables
only in Coolify's runtime environment will not change an already-built image.
For source builds, set the public Vite values in `deploy/.env`; Compose forwards
them to the web build. Never put a personal API key in a `VITE_` variable.

[Private source-map uploads](https://posthog.com/docs/error-tracking/upload-source-maps/vite)
are wired through the Vite plugin and GitHub's `POSTHOG_PERSONAL_API_KEY` secret,
using a BuildKit secret mount only for the web image. Give that key error-tracking
write and organization read access. It is not an image build argument or browser
variable. The secret is not configured yet. Builds work without it, source-map upload is skipped, and error stacks remain minified. When enabled, the plugin
uploads maps and deletes them before Nginx receives the build output. Do not serve
maps publicly. Native ARM64 and AMD64 builds may both upload their matching maps.

Review retention and processor/privacy arrangements, configure an error alert
and usage limit, and verify a synthetic error after deploying. Keep analytics and
replay disabled. A same-origin ingestion proxy can help if ad blockers drop error
events, but is deferred until needed.

### Browser storage check on 15 December 2026

A fresh Chromium profile loaded the local production build with a fictional
PostHog token. On the homepage it wrote only `restringing:booking-generation`
to local storage and wrote no cookies or session storage. The SDK attempted a
configuration request to `eu-assets.i.posthog.com`. It sent no pageview or
replay request during that check. The test intercepted all external requests.
The redaction unit test passed independently. Review the configuration request,
booking storage and configured error reporting with the release's consent
review. Repeat the inventory on the deployed build and during sign-in, booking,
and provider redirects.

## Verification and remaining setup

Run `go -C backend test -race ./internal/marketplace` with `TEST_DATABASE_URL`
pointing only at a disposable PostgreSQL database. Tests cover database readiness,
unavailable connections, unchanged liveness and omission of private request data
from route-template logs.

After deploying, verify the three monitor targets over HTTPS, correlate a log
entry with its response request ID, and send test notifications. Rehearse database
outages only in an isolated test environment. Backup completion alerts are not a
substitute for a restore test.

### Database outage and recovery rehearsal

In a disposable Compose project, check `/api/v1/ready` through the web service,
stop only the `db` service, and check both endpoints again. Expect `/health` to
return HTTP 200 and `/ready` to return HTTP 503 with `not_ready`. Match the
`X-Request-ID` response header to the `http_request` error in the API logs.
Start `db` and confirm readiness returns to HTTP 200 while the same API container
continues running.

On 3 December 2026, Codex ran this rehearsal on PostgreSQL 17 in an isolated
Docker stack. Both statuses matched, the response request ID matched the API
error, and the synthetic query value was absent from both API and web logs.
Readiness returned to HTTP 200 about two seconds of restarting PostgreSQL, with
no API restart. Hosted alert delivery still needs a separate test.

### Hosted preview edge check on 11 December 2026

Codex checked the documented preview homepage and readiness endpoint from outside
Coolify, without a session. The marketplace reported build `197947a`. These
results apply to that hosted build. Repeat the check against the intended release.

| Check | Result |
| --- | --- |
| HTTP redirect | The preview homepage returned HTTP 307 to the same URL over HTTPS. |
| TLS certificate | Verification passed for `preview.restringing.ie`. The Let's Encrypt certificate expires on 14 February 2027 at 22:42 UTC. |
| Homepage headers | The HTTPS response included Content Security Policy with framing denied, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and a permissions policy disabling camera, microphone and geolocation. |
| Readiness | `/api/v1/ready` returned HTTP 200 with `{"status":"ok"}`, `Cache-Control: no-store` and a request ID. |

Both HTTPS routes returned HTTP 200 without edge authentication during this
check. The launch decision is to keep preview restricted to invited testers using
test data. Verify the access gate and test-only provider configuration before the
hosted rehearsal. Neither response included HSTS. Review and verify HSTS at the TLS
terminator. The public check could not verify the API image digest, trusted proxy
settings, signed-in API errors or downloads, provider modes or image scan results.

### Local release image checks on 11 December 2026

Codex built and exercised the baseline release `7679945` and the updated
candidate in isolated Linux ARM64 Compose stacks with providers disabled. The
release marker and readiness passed after migration. The unauthenticated account endpoint returned HTTP 401,
the landing service returned HTTP 404 for the API route, and the API returned
`Cache-Control: no-store`. PostgreSQL, the API and the migration runner had no
published host ports.

Trivy 0.77.0 scanned local Linux ARM64 images with the vulnerability database
dated 11 December 2026. Counts are package findings at the scanner's severity.

| Image | Baseline critical / high | Updated critical / high |
| --- | ---: | ---: |
| API | 0 / 0 | 0 / 0 |
| Migration runner | 3 / 36 | 1 / 24 |
| Web | 8 / 91 | 0 / 0 |
| Landing | 8 / 91 | 0 / 0 |
| PostgreSQL 17 base | 2 / 102 | Pending refreshed image |

Both Nginx configurations passed syntax validation in the rebuilt images using
`nginx:1.30.9-alpine-slim` with BusyBox and zlib package updates. Trivy reported
zero findings in both rebuilt images.

Goose 3.30.2 replaces the migration runner's affected pgx version. The rebuilt
runner applied all 28 migrations, rolled back to version zero, and reapplied all
28 on disposable PostgreSQL 17. The source-built and prebuilt Compose checks
verify that an optional migration URL reaches only the migration runner and
that existing deployments fall back to the application URL when it is empty.

Review the remaining OS and database findings, then scan the actual published
digests for the deployment architecture. Confirm the runtime and migration roles
and their grants on staging. Local scan evidence does not establish the hosted
image versions or the reachability of each reported package finding.

### Updated API image check on 15 December 2026

The published API image for `7ac69b8` reported a chi advisory and four Debian
package findings. The rebuilt Linux AMD64 API uses chi 5.5.0 and Distroless
Debian 13. Trivy 0.77.0 reported zero findings in that local image with its
15 December 07:15 UTC advisory snapshot. The rebuilt image became ready
against disposable PostgreSQL 17, served the public directory and required
authentication for the account route. Scan the published replacement digest
after the image workflow runs.

### PostHog and SMS verification

PostHog's project is configured and a sanitized local browser event was accepted
by EU ingestion and grouped into a
[synthetic verification issue](https://eu.posthog.com/project/353943/error-tracking/01a1e913-b85e-7990-8dbb-036a96f3274b).
Browser verification also checked captured stack locations,
omission of synthetic private values, no analytics events and no persistence.
On 5 December 2026, the public PostHog project settings were added to GitHub
Actions and the [published AMD64 release](https://github.com/daviddoherty10/Restringing.ie/actions/runs/47520559634)
was deployed to preview. The release checker confirmed the served commit and
API readiness. The hosted JavaScript contains the EU ingestion endpoint and
the error payload filter. The SDK filtered the first test exception from the
headless browser.

Codex also ran a hosted rehearsal against
[`197947a`](https://github.com/daviddoherty10/Restringing.ie/commit/197947ac5ce472073545b45a774dcf3a345627cc).
A signed-out Chrome tab generated one synthetic error. The SDK's
[bot-filter override](https://posthog.com/docs/references/posthog-js/types/PostHogConfig)
was applied only in that test tab, because automated Chrome was filtered by
default. PostHog accepted the event and the exact event UUID matched the
[stored synthetic issue](https://eu.posthog.com/project/353943/error-tracking/01a24b38-c0bf-79d2-ac93-b1f689028e0f).
The stored message was redacted and the stack retained the hosted asset
location without the synthetic query string.

The outgoing event included the served commit, but PostHog's stored event had
no release value and filtering by that commit did not find the issue. Use the
issue link or its asset path to identify this rehearsal. The SDK's remote
configuration request returned HTTP 401 during the test. Exception ingestion
returned HTTP 200.

For future releases, publish all four AMD64 images, set the exact commit's
AMD64 tag in Coolify, redeploy and check the served release. External uptime
monitoring, alert delivery and Sentinel remain separate setup steps.

## SMS delivery checks

The [SMS runbook](../engineering/notifications-team-and-images.md) explains outbox states, signed callbacks, limits and unknown-send reconciliation. Monitor failed/unknown entries and pending age before enabling real traffic.
