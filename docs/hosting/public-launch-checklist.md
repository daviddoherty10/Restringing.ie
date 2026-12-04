# Public launch to-do list

Use this list before opening paid bookings on the public domain. Record the date, person responsible and evidence beside each completed item. Passing CI and seeing a page on preview are useful checks. A launch decision also needs a successful rehearsal on the configuration that will serve customers.

## 1. Set the launch scope

- [ ] **Confirm how customers pay.** The current flow supports onsite payment and optional Stripe checkout. The intended launch flow takes payment online before confirming the booking. Agree the cutover for existing orders and stringers who have yet to connect Stripe. [Current payment flow](../engineering/racket-payments.md)
- [ ] **Confirm business billing.** The agreed pay-as-you-go model is 5% after each stringer's first five completed, paid jobs per Irish calendar month, with a subscription option. Define partial refunds and disputes, the treatment of fully refunded jobs, and when fees are billed. The current allowance counts accepted bookings and can block further bookings. [Current billing rules](../engineering/subscriptions-and-cash.md)
- [ ] **Decide whether lockers are part of day one.** The business roadmap calls for a controlled trial at one indoor location. If the trial remains a launch requirement, agree the venue and insurance, rehearse lost access, failed handovers and staffed recovery, then finish the trial before advertising locker drop-off. If launching with staffed handover first, confirm every launch listing can explain where to drop off and collect. [Pilot roadmap](../../business/implementation-roadmap.md)

## 2. Finish the booking and payment flow

- [x] **Make the server price available during setup.**
  - [x] Show an estimate as the player changes strings and extras. If the server quote differs, show the new total for review before the player confirms. Verified by Codex on 3 December 2026 in the [desktop and mobile booking tests](../../frontend/tests/e2e/booking-journey.spec.ts).
  - [x] Check the server price automatically for signed-in players and remove the manual quote step. On 3 December 2026, Codex verified on [desktop and mobile](../../frontend/tests/e2e/booking-journey.spec.ts) that sold-out stock blocks booking and that players must review a changed total before confirming again.
- [ ] **Confirm only after verified payment.**
  - [x] Send players who choose online payment directly to Stripe Checkout. If checkout fails to open, let the player retry on the same booking. Verified by Codex on 3 December 2026 in the [desktop and mobile payment tests](../../frontend/tests/e2e/racket-payments.spec.ts) with a simulated Stripe handoff.
  - [x] For online bookings, require verified payment before the stringer can accept and before the new-booking notification is sent. On 3 December 2026, Codex verified delayed and duplicate webhooks and payment review using [local integration tests](../../backend/internal/marketplace/racket_payments_test.go).
  - [ ] Require online payment at launch and finish the customer confirmation flow after payment.
  - [ ] Verify on the hosted preview that stock stays reserved during checkout and is released on expiry or cancellation. Test repeated attempts and delayed or duplicate webhooks in Stripe sandbox.
- [ ] **Test fees, cancellations and refunds.** Verify the fifth and sixth qualifying jobs, a month boundary, an active subscription and a fully refunded job. Rehearse a declined paid booking and a card dispute, including how the customer gets a refund and who supports the case. Verify reconciliation in sandbox before switching to live settings.
- [ ] **Deliver order confirmation by email.** Configure the sender and delivery service, verify the sending domain and test a durable confirmation with the trader details, booking, price and applicable terms. Exercise retries and failed delivery. Confirm what happens when the customer has no email address on file.

## 3. Prepare the launch businesses and support

- [ ] **Onboard the first stringers.** Check public identity and contact details, service prices, stock, turnaround and handover instructions. Verify the review workflow and have each business accept and complete a test booking. Confirm Stripe account readiness for each stringer taking online payments.
- [ ] **Publish reviewed terms and policies.** Confirm the operator, contracting trader and support contacts. Have the appropriate advisers review the actual booking and payment arrangements, then publish the final notices and activate the reviewed disclosures. Use the [compliance checklist](compliance-launch-checklist.md) for the detailed sign-offs.
- [ ] **Assign support and incident owners.** Give customers a working help route. Rehearse failed sign-in, a lost or late racket, cancellations, refunds, disputes and a privacy request. Record who responds and how they escalate to the stringer or payment provider.

## 4. Rehearse production and decide whether to open

- [ ] **Verify the production deploy and rollback.** Confirm Coolify serves the intended commit over HTTPS, the correct domain routes reach the marketplace, and the API is ready after migrations. Record the last working release and rehearse rolling back safely with the current database schema. [Deployment guide](../../deploy/README.md)
  - [x] Check both hosted HTTPS routes and preview API readiness. On 3 December 2026, Codex confirmed HTTP 200 on the landing and marketplace and `{"status":"ok"}` from the readiness endpoint.
  - [x] Verify that the release check reads the commit served by the marketplace. On 3 December 2026, Codex confirmed in an isolated Docker stack that the check passes for the served commit and fails for a different one.
  - [x] Rehearse rolling back the web and API with the database still on the newer schema. On 3 December 2026, Codex verified the app rollback on schema 27 and the return to the newer app using populated PostgreSQL 17. [Local rehearsal results](../../deploy/README.md#local-rehearsal-on-3-december-2026)
  - [ ] Deploy a build with the commit marker and run the [served release check](../../deploy/README.md#verify-the-release-after-deploying) against the intended SHA. Record the last working hosted release and rehearse the rollback using the hosted deployment configuration. The preview API reported ready on 3 December 2026, but the marketplace HTML still had no build commit.
- [ ] **Prove backup recovery.** Restore a recent PostgreSQL backup to an isolated environment. Check orders, inventory and catalogue images, and record how long recovery took and how much data could be lost. [Recovery procedure](backup-recovery.md)
  - [x] Rehearse the dump and restore process with a populated local preview on PostgreSQL 17.
  - [ ] Recover the latest hosted backup and record hosted recovery timing and backup age.
- [ ] **Test monitoring and provider alerts.** Verify uptime and readiness alerts reach a named person. Check sanitized application errors in PostHog, SMS sign-in failures and Stripe webhook delivery. Confirm where to look for deploy, database and payment failures. [Monitoring guide](observability.md)
  - [x] Rehearse a database outage locally. On 3 December 2026, Codex verified that readiness failed, liveness stayed healthy, the request ID identified the error in the API logs, and readiness recovered without an API restart. [Rehearsal results](observability.md#database-outage-and-recovery-rehearsal)
  - [ ] Send hosted uptime and readiness test alerts to the named responder. Verify hosted PostHog error capture, SMS failure visibility and Stripe webhook delivery.
- [ ] **Run the launch rehearsal.** On a phone and desktop, sign in, book a full bed and a hybrid, verify the price and payment, receive the confirmation, and track the order through collection. Run the assigned stringer's workflow and check staff and admin permissions. Repeat keyboard and accessibility checks on the launch build.
  - [x] Complete a local full-bed and hybrid booking through collection. On 3 December 2026, Codex verified the totals, confirmation records, onsite receipts, stock consumption, review eligibility, and permissions for the four demo roles. [Local rehearsal results](../demo/README.md#local-rehearsal-on-3-december-2026)
  - [ ] Repeat on the hosted launch build with SMS sign-in, Stripe payment, email confirmation, and a phone and desktop accessibility check.
- [ ] **Switch on online-only bookings.** [Payment setup](../engineering/racket-payments.md#online-only-launch)
  - [x] Implement the online-only setting. On 4 December 2026, Codex verified that it closes bookings for unready Stripe accounts and preserves existing onsite orders in [local integration tests](../../backend/internal/marketplace/racket_payments_test.go).
  - [ ] After the hosted Stripe rehearsal, set `BOOKING_REQUIRE_ONLINE_PAYMENT=true` and verify that customers can only book through Stripe.
- [ ] **Make the go or no-go decision.** Record who approved launch, which stringers are enabled and when the team will check the first real bookings. Agree how to pause new bookings while keeping existing orders accessible if something goes wrong.
