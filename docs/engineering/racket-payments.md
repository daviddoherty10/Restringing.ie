# Racket payments

Business owners choose payment options in **Stringer dashboard → Settings → Payments**:

- Cash onsite.
- Card onsite, using the business's own terminal.
- Online payment through the business's Stripe account, once setup is ready.

At least one option must remain enabled. Staff can view the setup and record
onsite receipts, but only owners and administrators can change payment settings
or open Stripe onboarding. Existing businesses default to onsite cash.

## Booking and payment records

Customers see only the available options. Their selection is part of the server
quote, saved draft and order. For signed-in customers, changes to a valid setup
automatically trigger a new price and availability check before confirmation. Onsite bookings
save which tenders were offered, so later settings changes do not rewrite history.
A stringer records cash or card received only after accepting the booking. This
records payment separately from fulfilment and does not operate a card terminal.
Older cash bookings and their receipt endpoint retain their existing meaning.

For online bookings, the booking page creates an unpaid order and opens Stripe-hosted
Checkout. If Checkout fails to open, customers can try again from the booking page
or continue from the existing order.
The server uses the saved EUR order total and connected account. It takes no
transaction fee. Business subscriptions remain a separate Stripe integration.

Payment becomes paid only after a signed webhook and a fresh Stripe lookup verify
the account, session, order, amount, currency and environment. The browser return
page cannot mark it paid. Checkout retries reuse a persisted attempt and provider
idempotency key. If Stripe confirms the active checkout expired unpaid, the app
cancels the booking and releases any reserved strings and grips. The customer
gets one in-app notification linking to the cancelled order. If a retry has
already opened a replacement checkout, the older expiry leaves that booking and
its stock alone. An ambiguous attempt that outlives its expiry needs support
reconciliation before another payment is opened.

After the server records verified payment, the customer can open and download
the booking confirmation from the order page. The download includes when the
server recorded the payment alongside the original booking and terms. It remains
available after a refund. The order page shows the current payment status.

The workshop can accept an online booking or start stringing only when Stripe
has verified payment and there is no payment review outstanding. The new-booking
notification is sent to the workshop when the order first becomes eligible for
acceptance. The customer also gets an in-app notice that their confirmation is
ready. Both notices are sent once, even when webhooks are repeated. Onsite
bookings still notify the stringer when the order is placed.

Cancellation expires an open checkout before releasing stock. A completed
asynchronous payment must settle before cancellation. Cancellation does not
itself refund a payment.

## Refunds and disputes

With `BOOKING_AUTOMATIC_REFUNDS=true`, customers can cancel an online booking
and get the full payment back before the stringer starts work. This includes
rackets already dropped off or picked up. Arrange the racket's return through
the order conversation. Once work starts, support reviews the request and any
work or materials already used in light of the customer's cancellation rights.
After completion, use the support route for service problems or other refund claims.

The app queues eligible refunds when the booking is cancelled. Stripe returns
the remaining balance of the original payment through the stringer's connected
account. Pending refunds are polled. Requests with an unclear outcome are retried
with the same Stripe idempotency key before reaching manual review. Support can
reconcile review cases in the Stripe Dashboard using the booking reference.
The automatic refund configuration starts disabled and the restricted Stripe key
needs read and write access to refunds before enabling it in sandbox.

The stringer handles formal disputes in their Stripe Dashboard and bears Stripe's
processing and dispute costs under the current account configuration.
Restringing.ie covers those costs when support confirms the platform caused the
issue. An unresolved payment review blocks automatic cancellation and starting work.

Manual cash financial facts remain separate from provider reconciliation. Onsite
card and online payments are not classified as cash receipts.

## Configure a sandbox first

The integration creates Accounts v2 merchant accounts with full Stripe Dashboard
access, Stripe-managed fee collection and negative-balance liability, and direct
charges to the stringer. No platform application fee is requested. Hosted Stripe
onboarding collects the business's verification and payout information.

Enable Connect in the platform's Stripe sandbox and set backend-only variables:

```dotenv
RACKET_PAYMENTS_PROVIDER=stripe
RACKET_STRIPE_KEY=
RACKET_STRIPE_WEBHOOK_SECRET=
RACKET_STRIPE_ACCOUNT_WEBHOOK_SECRET=
```

Use a restricted sandbox key with the required connected-account, account-link,
Checkout, charge and dispute permissions. Keep the key in the deployment secret
store. These variables are independent of subscription billing credentials.
The local preview script refuses live racket-payment keys.

Configure a **snapshot** destination for **connected accounts** at
`POST /api/v1/payments/stripe/webhook`. Put its signing secret in
`RACKET_STRIPE_WEBHOOK_SECRET` and subscribe to:

- `checkout.session.completed`
- `checkout.session.expired`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `charge.refunded`
- `charge.dispute.created` and `charge.dispute.closed`


For automatic Accounts v2 readiness updates, add a separate **thin** destination
for account merchant configuration events at the same URL. Put that
destination’s signing secret in `RACKET_STRIPE_ACCOUNT_WEBHOOK_SECRET`.
During a sandbox checkout test, the Payments dashboard can refresh readiness on
demand when only the snapshot destination is configured.

The handler supports v1 `account.updated` and v2 account events with a
`related_object` account ID. It fetches current capability state rather than
relying on event delivery order. Checkout always checks current readiness again.
Register and verify the applicable Stripe event destination/signing secret for the
chosen event format; use sandbox delivery tests before enabling production.

Run migration `00021_racket_payments.sql` before the API starts. A rollback refuses
to relabel onsite orders, discard checkout history or lose a linked Stripe account. Roll forward if
payment history exists. Then an owner opens **Set up or update Stripe**, completes
the hosted flow, refreshes status and enables online payments. Returning from
onboarding alone never enables payments.

Before live use, verify actual sandbox onboarding, Checkout, delayed payments,
refunds, disputes and webhook delivery, and review the business's published
payment/refund wording through the existing legal-release workflow. Automated
provider-contract tests do not establish that a live Stripe account is configured.

Official references: [Accounts v2 merchant setup](https://docs.stripe.com/connect/saas/tasks/create),
[hosted onboarding](https://docs.stripe.com/connect/saas/tasks/onboard),
[direct charges](https://docs.stripe.com/connect/direct-charges),
[Checkout fulfilment](https://docs.stripe.com/checkout/fulfillment).


## Hosted checkout expiry rehearsal

On 5 December 2026, the enabled connected-account sandbox destination
**Restringing.ie preview connected racket payments** was subscribed to
`checkout.session.expired`. A Stripe CLI fixture from the connected sandbox
account reached the hosted destination and Stripe reported zero pending
deliveries. The fixture had no Restringing.ie order. The local integration tests
cover releasing strings and grips, duplicate events and older sessions.

To finish the hosted stock rehearsal, book a tracked string and grip using a
designated preview test account and a sandbox-ready stringer. Verify stock is
reserved while checkout is open. Leave the session unpaid and expire it in the
connected Stripe sandbox. Verify that the order is cancelled and both items are
available again. Resend that expiry event and verify the stock figures stay the
same. Keep online-only booking off until the hosted rehearsal passes.

## Online-only launch

Before switching the launch environment, agree the cutover time and the list of
participating stringers. Confirm each business can take payments, has enabled
online payment in its dashboard, and has completed a hosted sandbox booking.
Identify existing onsite orders that still need service or a receipt. Keep
their agreed payment method and use the normal order workflow to finish them.
Stringers without a ready, enabled Stripe account stay in the directory with
booking closed.

After the hosted sandbox rehearsal and cutover approval, set
`BOOKING_REQUIRE_ONLINE_PAYMENT=true`. From a saved onsite quote, confirm that
the site asks for a fresh online quote. Open a ready listing and verify it
offers Stripe Checkout. From an unready listing, confirm that booking is
closed. Check that stringers can still record receipts for existing onsite
orders and that customers can still resume pending online checkout.

The local cutover test verified stale quote rejection, continued onsite receipts
and booking availability for a ready or unready listing. The online payment
tests cover resuming a pending checkout. The hosted check needs the actual
participating accounts and a controlled sandbox booking. If a business cannot accept new bookings safely, use the
[per-business pause](stringer-dashboard.md#pause-new-bookings) while resolving
its setup.
