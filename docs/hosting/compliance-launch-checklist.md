# Compliance release checklist (draft, not legal advice)

This is a working engineering checklist, not proof of compliance. The site's legal information is deliberately marked as draft until the actual operator, contracts, disclosures, processors and retention periods are verified by an Irish professional.

## Before accepting public bookings

- [ ] Confirm legal operator name, registered address, business registration, VAT position, and support/privacy contact details.
- [x] Record the intended launch model. The named stringing business contracts with the customer for the restring. Restringing.ie provides the booking platform and helps resolve reported complaints.
- [ ] Have an Irish adviser review how responsibilities are shared between the stringer, Restringing.ie and, for locker orders, the venue. Verify that checkout and the saved confirmation identify the contracting trader and provide their geographic address and contact route. [CCPC guidance for marketplaces](https://www.ccpc.ie/information-for-businesses/selling-goods-and-services/selling-services#what-information-must-online-marketplaces-provide-to-consumers)
- [ ] Have Irish legal advice confirm cancellation/withdrawal information, when performance may begin within the withdrawal period, and the appropriate separate express request and acknowledgement flow. Distinguish statutory remedies for defective services.
- [ ] Implement versioned checkout disclosures and **server-side** acceptance/early-performance records; do not rely on UI-only checkboxes. Store confirmations with orders and send durable confirmations.
- [ ] Review and publish final privacy notice, terms, cancellation policy and cookie notice, replacing all draft warnings.
- [ ] Implement authenticated data-access and erasure-request handling; documented retention and deletion for accounts, order messages, OTP metadata, logs and backups, observing lawful retention exceptions.
- [ ] Document actual subprocessors, transfer safeguards, processing agreements, security/incident procedures and DPA contact.
- [ ] Assess DSA, P2B, DAC7, VAT, e-commerce accessibility and relevant micro/small-business exemptions with qualified advisers.
- [ ] Assess real trader verification obligations; keep private verification evidence away from public APIs.
- [x] Confirm the search ranking statement matches the backend sort order. Review it when the sort changes. See [search transparency](../engineering/compliance-implementation.md#transparency-and-complaints-migration-17).
- [x] Document the implemented Stripe subscription billing, VAT display, invoicing, renewals and cancellation. Before enabling live billing, verify the approved launch pricing and account configuration. See the [billing runbook](../engineering/subscriptions-and-cash.md#vat-display-invoices-and-renewal).
- [ ] Review non-essential cookies/scripts before enabling analytics, and implement consent if applicable.
- [ ] Conduct accessibility and security checks before deployment.
  - [x] Check the hosted preview HTTPS redirect, certificate, response headers, readiness and served web revision. [11 December 2026 edge evidence](observability.md#hosted-preview-edge-check-on-11-december-2026)
  - [x] Build, smoke-test and scan local ARM64 images. [11 December 2026 image findings](observability.md#local-release-image-checks-on-11-december-2026)
  - [x] Scan the published AMD64 web, API, migration and landing images for `7ac69b8`. [15 December 2026 image findings](../../deploy/README.md#published-release-rehearsal-on-15-december-2026)
  - [ ] Repeat against the intended release and verify the edge access decision, HSTS, trusted proxy configuration, authenticated responses and published image scan.

## Engineering notes
The current booking flow supports onsite payments and optional online payment through a stringer’s Stripe account. See [racket payments](../engineering/racket-payments.md) for how payment is recorded and the [public launch to-do list](public-launch-checklist.md) for the planned checkout changes. A public legal page linking to an incomplete draft is not a substitute for a completed privacy notice. Do not publish the draft as an operative legal agreement.

The integration includes server-side checkout records, reviewed privacy requests,
private trader verification, complaints/reviews and actual cash facts (migrations
14 to 19). These capabilities do not complete the unchecked release decisions above.
See [integration evidence and decisions](../archive/compliance-integration.md) and keep both
enforcement flags disabled pending the applicable approvals.
