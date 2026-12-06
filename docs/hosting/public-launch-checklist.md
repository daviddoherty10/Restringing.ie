# Public launch to-do list

Use this list before opening paid bookings on the public domain. Record the date, person responsible and evidence beside each completed item. Passing CI and seeing a page on preview are useful checks. A launch decision also needs a successful rehearsal on the configuration that will serve customers.

## 1. Set the launch scope

Decisions confirmed by the project owner on 4 December 2026.

- [x] **Customers pay online.** Collect payment before confirming the booking. [Current payment flow](../engineering/racket-payments.md)
- [x] **Set business pricing.** Each stringing business gets its first 20 completed, paid restrings free of the platform service charge over the lifetime of the business account. After that, pay-as-you-go costs 5% per qualifying restring. Plus costs €25 per month and includes unlimited restrings with zero per-booking platform service charge. [Current billing rules](../engineering/subscriptions-and-cash.md)
- [x] **Include lockers at launch.** Complete the controlled trial at one indoor location before advertising locker drop-off. [Pilot roadmap](../../business/implementation-roadmap.md)
- [ ] Agree the online-only cutover for existing orders and stringers who have yet to connect Stripe.
- [ ] Confirm how Plus bookings count toward the lifetime allowance, when fees are billed, and how refunds and disputes affect the allowance and charges.
- [ ] Confirm the locker venue and insurance. Rehearse lost access, failed handovers and staffed recovery, and record the trial results.

## 2. Finish the booking and payment flow

- [x] **Make the server price available during setup.**
  - [x] Show an estimate as the player changes strings and extras. If the server quote differs, show the new total for review before the player confirms. Verified by Codex on 3 December 2026 in the [desktop and mobile booking tests](../../frontend/tests/e2e/booking-journey.spec.ts).
  - [x] Check the server price automatically for signed-in players and remove the manual quote step. On 3 December 2026, Codex verified on [desktop and mobile](../../frontend/tests/e2e/booking-journey.spec.ts) that sold-out stock blocks booking and that players must review a changed total before confirming again.
- [ ] **Confirm only after verified payment.**
  - [x] Send players who choose online payment directly to Stripe Checkout. If checkout fails to open, let the player retry on the same booking. Verified by Codex on 3 December 2026 in the [desktop and mobile payment tests](../../frontend/tests/e2e/racket-payments.spec.ts) with a simulated Stripe handoff.
  - [x] Show unpaid online bookings as awaiting payment in Your orders, with a way to resume checkout for the same booking. Covered by the [desktop and mobile payment tests](../../frontend/tests/e2e/racket-payments.spec.ts).
  - [x] For online bookings, require verified payment before the stringer can accept and before the new-booking notification is sent. On 3 December 2026, Codex verified delayed and duplicate webhooks and payment review using [local integration tests](../../backend/internal/marketplace/racket_payments_test.go).
  - [x] Make the customer confirmation available to view and download after verified online payment. On 3 December 2026, Codex verified the pending, paid and refunded paths in [payment integration tests](../../backend/internal/marketplace/racket_payments_test.go) and tested the download on [desktop and mobile](../../frontend/tests/e2e/racket-payments.spec.ts).
  - [ ] Require online payment at launch.
  - [x] On 4 December 2026, Codex verified [locally](../../backend/internal/marketplace/racket_payments_test.go) that an expired unpaid checkout releases stock, duplicate events leave inventory unchanged, and an older expiry preserves a replacement checkout.
  - [x] Subscribe the connected Stripe sandbox destination to `checkout.session.expired` and verify a synthetic event reaches preview. Codex verified the delivery on 5 December 2026. [Hosted expiry rehearsal](../engineering/racket-payments.md#hosted-checkout-expiry-rehearsal)
  - [ ] Rehearse a preview test booking with tracked stock. Verify the reservation survives while checkout is open, is released on expiry or cancellation, and is unaffected by repeated or delayed deliveries in Stripe sandbox.
- [ ] **Implement and test fees, cancellations and refunds.** Verify that the 20th and 21st qualifying lifetime jobs are treated correctly, the allowance carries over between months, and active Plus accounts pay no per-booking service charge. Cover plan changes and refunds once their rules are settled. Rehearse a declined paid booking and a card dispute, including how the customer gets a refund and who supports the case. Verify reconciliation in sandbox before switching to live settings.
  - [x] Rehearse a stringer cancelling a paid booking locally. Cancellation releases reserved stock and preserves the payment record. The app directs both parties to the refund follow-up and clears that guidance after a full refund. [Payment tests](../../backend/internal/marketplace/racket_payments_test.go) use simulated Stripe events.
  - [x] Rehearse a payment review arriving before confirmation. The order shows the review state and blocks another checkout. [Local payment tests](../../backend/internal/marketplace/racket_payments_test.go) cover review and its resolution using simulated Stripe events.
- [ ] **Deliver order confirmation by email.** Configure the sender and delivery service, verify the sending domain and test a durable confirmation with the trader details, booking, price and applicable terms. Exercise retries and failed delivery. Confirm what happens when the customer has no email address on file.

## 3. Prepare the launch businesses and support

- [ ] **Onboard the first stringers.** Check public identity and contact details, service prices, stock, turnaround and handover instructions. Verify the review workflow and have each business accept and complete a test booking. Confirm Stripe account readiness for each stringer taking online payments.
- [ ] **Publish reviewed terms and policies.** Confirm the operator, contracting trader and support contacts. Have the appropriate advisers review the actual booking and payment arrangements, then publish the final notices and activate the reviewed disclosures. Use the [compliance checklist](compliance-launch-checklist.md) for the detailed sign-offs.
- [ ] **Assign support and incident owners.** Give customers a working help route. Rehearse failed sign-in, a lost or late racket, cancellations, refunds, disputes and a privacy request. Record who responds and how they escalate to the stringer or payment provider. Review new submissions in **Admin → Complaints**, where reports awaiting review appear first.
  - [x] Rehearse failed sign-in locally. [Desktop and mobile tests](../../frontend/tests/e2e/auth.spec.ts) cover SMS unavailable, invalid codes and recovery after the server’s code-check rate limit.
  - [x] Add an order-specific help route. Customers can message the stringer or open a Restringing.ie support report from tracking. The report carries the order reference and shows a receipt and case updates.
  - [x] Rehearse a customer reporting a missed collection. On 5 December 2026, Codex opened the order-specific report from signed-in hosted tracking on [`197947a`](https://github.com/daviddoherty10/Restringing.ie/commit/197947ac5ce472073545b45a774dcf3a345627cc) and verified the return link. An [isolated integration test](../../backend/internal/marketplace/complaints_test.go) verified duplicate submission, order ownership checks, administrator resolution and the customer update.
  - [x] Rehearse a privacy access request locally. Codex verified submission, admin review, private download and access controls on desktop and mobile. [Rehearsal steps and results](../engineering/compliance-implementation.md#local-privacy-request-rehearsal)
  - [ ] Assign a named responder for customer reports and confirm how new cases are noticed during the launch trial.

## 4. Rehearse production and decide whether to open

- [ ] **Verify the production deploy and rollback.** Confirm Coolify serves the intended commit over HTTPS, the correct domain routes reach the marketplace, and the API is ready after migrations. Record the last working release and rehearse rolling back safely with the current database schema. [Deployment guide](../../deploy/README.md)
  - [x] Check both hosted HTTPS routes and preview API readiness. On 3 December 2026, Codex confirmed HTTP 200 on the landing and marketplace and `{"status":"ok"}` from the readiness endpoint.
  - [x] Verify that the release check reads the commit served by the marketplace. On 3 December 2026, Codex confirmed in an isolated Docker stack that the check passes for the served commit and fails for a different one.
  - [x] Rehearse rolling back the web and API with the database still on the newer schema. On 3 December 2026, Codex verified the app rollback on schema 27 and the return to the newer app using populated PostgreSQL 17. [Local rehearsal results](../../deploy/README.md#local-rehearsal-on-3-december-2026)
  - [x] Deploy a build with the commit marker and run the [served release check](../../deploy/README.md#verify-the-release-after-deploying). On 4 December 2026, Codex redeployed preview in Coolify and verified both HTTPS routes, API readiness and the exact served commit. The verified release at that rehearsal was [`d4b948f`](https://github.com/daviddoherty10/Restringing.ie/commit/d4b948fa111f13c25e494939c63c9d44443f05c2). The previous verified release was [`dc4efc4`](https://github.com/daviddoherty10/Restringing.ie/commit/dc4efc43c1ff27ef3f8b85afba1cbd5cc49aefc7).
  - [x] Identify the fallback for the hosted preview and verify its published image pair. On 5 December 2026, Codex ran `d4b948f` on schema 28 and restored `6ac0e5d` in an isolated Compose project. [Published image rehearsal](../../deploy/README.md#published-preview-images-on-5-december-2026)
  - [ ] Rehearse switching only the hosted web and API to the verified fallback and back. Keep the two pinned image pairs available and record actual recovery time.
- [ ] **Prove backup recovery.** Restore a recent PostgreSQL backup to an isolated environment. Check orders, inventory and catalogue images, and record how long recovery took and how much data could be lost. [Recovery procedure](backup-recovery.md)
  - [x] Rehearse the dump and restore process with a populated local preview on PostgreSQL 17.
  - [x] Restore a fresh hosted preview backup to isolated PostgreSQL. On 4 December 2026, Codex verified the recovered records against the source in 5 seconds. [Hosted database rehearsal](backup-recovery.md#hosted-recovery-result-on-4-december-2026)
  - [ ] Schedule an off-server PostgreSQL backup, then recover the latest scheduled archive and record its age and the time to restore a usable application.
- [ ] **Test monitoring and provider alerts.** Verify uptime and readiness alerts reach a named person. Check sanitized application errors in PostHog, SMS sign-in failures and Stripe webhook delivery. Confirm where to look for deploy, database and payment failures. [Monitoring guide](observability.md)
  - [x] Rehearse a database outage locally. On 3 December 2026, Codex verified that readiness failed, liveness stayed healthy, the request ID identified the error in the API logs, and readiness recovered without an API restart. [Rehearsal results](observability.md#database-outage-and-recovery-rehearsal)
  - [x] Deploy the preview with PostHog error tracking enabled. On 5 December 2026, the [hosted bundle check](observability.md#posthog-and-sms-verification) confirmed the EU ingestion settings and the error payload filter in the served release.
  - [x] Confirm a redacted browser error appears in PostHog from the hosted preview. Codex matched the synthetic event to the stored issue and verified the stored message and stack redaction. [Hosted rehearsal](observability.md#posthog-and-sms-verification)
  - [x] Add an off-server availability check for the landing page, marketplace and API readiness. On 5 December 2026, Codex verified the check against preview. [Monitoring guide](observability.md#external-uptime-alerts)
  - [ ] Send hosted uptime and readiness test alerts to the named responder. Verify SMS failure visibility and Stripe webhook delivery.
- [ ] **Run the launch rehearsal.** On a phone and desktop, sign in, book a full bed and a hybrid, verify the price and payment, receive the confirmation, and track the order through collection. Run the assigned stringer's workflow and check staff and admin permissions. Repeat keyboard and accessibility checks on the launch build.
  - [x] Complete a local full-bed and hybrid booking through collection. On 3 December 2026, Codex verified the totals, confirmation records, onsite receipts, stock consumption, review eligibility, and permissions for the four demo roles. [Local rehearsal results](../demo/README.md#local-rehearsal-on-3-december-2026)
  - [ ] Repeat on the hosted launch build with SMS sign-in, Stripe payment, email confirmation, and a phone and desktop accessibility check.
- [ ] **Switch on online-only bookings.** [Payment setup](../engineering/racket-payments.md#online-only-launch)
  - [x] Implement the online-only setting. On 4 December 2026, Codex verified that it closes bookings for unready Stripe accounts and preserves existing onsite orders in [local integration tests](../../backend/internal/marketplace/racket_payments_test.go).
  - [x] Handle saved booking links when a stringer is unable to take required online payments. Customers see the booking status and a link back to the directory. [Desktop and mobile payment tests](../../frontend/tests/e2e/racket-payments.spec.ts) cover this state and reopening the saved setup when payments become available again.
  - [ ] After the hosted Stripe rehearsal, set `BOOKING_REQUIRE_ONLINE_PAYMENT=true` and verify that customers can only book through Stripe.
- [ ] **Make the go or no-go decision.** Record who approved launch, which stringers are enabled and when the team will check the first real bookings. Agree how to pause new bookings while keeping existing orders accessible if something goes wrong.
  - [x] Rehearse the [per-business pause and reopening procedure](../engineering/stringer-dashboard.md#pause-new-bookings) locally. Verified that the pause blocks new quotes and orders from old quotes, and that existing online orders can still be recovered, paid and tracked.
