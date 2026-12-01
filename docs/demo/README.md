# Local demo

Follow [local preview setup](preview-data.md) to start a dedicated database, API and frontend from the repository root. The guide includes prerequisites, sample accounts and reset instructions. The demo uses fictional businesses and orders, and you can explore it without Twilio or Stripe credentials.

1. Browse stringers and open a profile. Use **For stringers** in the main navigation to read about business setup and the planned locker trial.
2. Try the guided setup or choose your own strings. Sign in to see the checked total before confirming.
3. Use a customer preview session to place an order and open its tracking page.
4. Switch to a stringer owner session to accept the booking, update its status and inspect stock.
5. Use the administrator session to review the catalogue and business applications.

## Booking-to-collection rehearsal

Use the Baseline Workshop in the local preview. Its current catalogue starts in
availability-only mode. As the owner, enable full-bed stock tracking on one
offering and hybrid stock tracking on two others. Receive one or more full sets
and at least one half-racket portion for each hybrid string.

Place one full-bed booking and one hybrid booking as the fictional customer.
Check the price and the downloadable booking confirmation. Request a collection
date from the order tracker.

As the workshop owner, accept each booking, confirm a ready time, and add
collection instructions. Use the staff account to mark the racket received and
start stringing. The owner can then mark it ready, record a fictional onsite
payment, and mark it collected. Check the original price, confirmation and
tracking history from the customer account before leaving a review.

Check that the staff account can manage workshop orders and that business
profile edits are restricted to the owner and administrators. Use the admin
account to check the review queue. Customer, staff and owner accounts should be
denied access to that queue.

### Local rehearsal on 3 December 2026

Codex ran both bookings through the deployed local API on
[`3b032fc`](https://github.com/daviddoherty10/Restringing.ie/commit/3b032fca26083d76dd38e898620bebeafa910e9c).
Each quote total was €25.00 and the confirmation retained 48.33 lb. Retrying
either booking returned the original order. Each booking went through collection
and onsite payment. One full-bed reservation and two hybrid reservations moved
from reserved to consumed. Both reviews saved and stayed private below the
public review threshold. The four demo roles passed the permission checks above.

Separately, 86 desktop and mobile browser tests passed with simulated API
responses. They covered sign-in, booking, tracking, payments, reviews, dashboard
permissions, and keyboard and accessibility checks on the privacy and reporting
pages. Hosted SMS, Stripe, email delivery and the launch build still need a rehearsal.

For an empty database and regular development setup, see the [engineering guides](../engineering/README.md).
