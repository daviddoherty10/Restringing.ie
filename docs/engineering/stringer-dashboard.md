# Stringer dashboard

Use **Account → Stringer dashboard** when you belong to a business, or **Account → Team invitations** when you have an invitation and no current membership. To apply as a new business, open **For stringers → Open stringer dashboard** on the marketplace site. Sign in if prompted and choose **Register your stringing business**. The public page is also available locally at <http://127.0.0.1:5174/for-stringers>.

The `/manage` dashboard supports business owners, staff and platform administrators.
It uses the authenticated marketplace API. Local preview sessions let you explore each role without an SMS account or provider connection. The command below disables SMS for the preview API process, even if your shell has partial Twilio credentials. For phone OTP setup, see `docs/engineering/phone-auth.md`.

## Preview it

From the repository root, run:

```bash
npm --prefix frontend ci
bash scripts/preview.sh seed
AUTH_SMS_PROVIDER= BILLING_PROVIDER= bash scripts/preview.sh api
```

In a second terminal:

```bash
bash scripts/preview.sh web
```

In a third terminal, choose a fictional account:

```bash
bash scripts/preview.sh session stringer
# Or: bash scripts/preview.sh session staff
# Or: bash scripts/preview.sh session admin
```

Open <http://127.0.0.1:5174/manage> and follow the session command's guarded browser
instructions. The stringer and staff fixtures belong to `Preview — Baseline Workshop`.
The administrator can open the [shared catalogue](admin-catalogue.md) at `/admin/catalogue` to curate products, variants and racket models, and use **Admin → Overview** to inspect and decide the pending
fictional application. The cookie expires after an hour; issue another preview
session when necessary. These credentials never send SMS or change production data.

A business can be linked directly using a UUID:
<http://127.0.0.1:5174/manage?business=90000000-0000-4000-8000-000000000101>.
Selecting a business replaces the workspace and prevents late responses from the
previous business from appearing. A private endpoint verifies access before any
management data is shown; public profile data is never an authorization fallback.

Sample edits persist across seed reruns. If you want a fresh fictional fixture,
follow the explicit separate-volume reset procedure in `docs/demo/preview-data.md`.

## What can be managed

The dashboard opens on **Orders**. Incoming rackets and their next actions appear first, followed by monthly restring activity and all-time booking totals. Choose a string to chart its use across the last 3, 6 or 12 months. **Admin → Overview** shows the same trends across businesses and the number of stringers receiving bookings each month. **Inventory** groups strings and grips. **Settings** groups the business profile, payments, billing and owner-managed team access. You can register a business from the dashboard when you have no memberships, or register another from **Settings → Profile**.

| Screen | Behaviour |
| --- | --- |
| Booking totals | Business-wide all-time counts and non-cancelled booking value, independent of the current order page/filter |
| Plan & billing | Irish calendar-month usage, remaining free allowance and owner-only subscription checkout/management |
| Cash receipts | Confirm the saved amount received after acceptance; audit separately from fulfilment |
| Orders | Paginated incoming orders, status filter, immutable setup/pricing, customer instructions, private fulfilment contact and status history |
| Fulfilment | Advance placed → accepted → received → in progress → ready → completed; cancel only before work starts |
| Stocked strings | Search/filter/paginate local offerings, edit material prices and availability |
| Add from catalogue | Select shared catalogue variants; exact variant lookup preserves an existing local price |
| Receive stock | Receive individually counted sets with a package length, or reels measured in metres |
| Stock lots | Search/filter/paginate labelled lots, including inactive catalogue products; show physical, reserved and free quantities separately |
| Stock corrections | Signed quantity corrections with a required reason; backend refuses removal of reserved stock |
| Services | Configure each sport's labour, own strings, stencil, knot patterns, separate tensions and pre-stretch options. Four-knot stringing is included in the labour price. |
| Profile | Edit name, description, area/county and new-booking availability |
| Applications | Submit a business application; administrators review a paginated queue with a recorded reason |

Money inputs use euros but are converted to integer cents before submission.
Tension settings use kg and become integer centi-kg. Reel inputs use metres and
become integer millimetres. Set balances always count sets, not metres. A receipt
requires the labelled/measured package length; the UI does not invent racket limits.
A free pre-stretch option remains a valid offered option.

## Permissions

| Operation | Owner | Staff | Platform admin |
| --- | --- | --- | --- |
| Read associated business/orders/contact/stock/services | Yes | Yes | Yes, using a business link |
| Manage order status, stock and material prices | Yes | Yes | Yes |
| Edit profile and service capabilities/prices | Yes | No | Yes |
| Approve/reject business applications | No | No | Yes |

A user can be staff at one business and an owner at another. `GET /me/stringers`
now returns private `ManagementProfile` objects: the previous profile fields plus
`membership_role` and effective `permissions`. Public profiles still use `Stringer`
and expose no user role or membership. These UI flags describe permissions;
backend authorization remains mandatory on every request and reflects membership
revocation immediately. Business plans add migration 00006; no role assignment endpoint is introduced.

Pending/suspended businesses can manage existing data and orders, but the existing
backend approval gate blocks public listing/new bookings as applicable. Pausing
new bookings does not cancel existing orders. Application reasons are recorded in
the existing approval audit table; stock changes use the existing stock ledger.

## Onboard a launch stringer

1. Ask the owner to register through **For stringers → Register your business**.
   In **Stringer dashboard → Settings → Profile**, submit **Business verification**
   with the contact details customers should see.
2. In **Admin → Verification**, review the identity and contact details. When
   they are verified, record the application decision in **Admin → Overview**.
   Open the public profile and check that it shows the intended contact details.
3. In **Services** and **Inventory**, set up the offered sports, labour, strings,
   prices and tracked stock. Confirm the turnaround and the actual drop-off
   and collection instructions with the owner.
4. In **Settings → Payments**, complete Stripe setup, refresh its status and
   enable online payments. In **Settings → Profile**, enable new bookings.
   Confirm that the public profile now shows **Book a restring**.
5. Place and pay for a sandbox test booking, then work it through collection.
   Check the price, saved confirmation and stock movement. Record the business
   and test order references for the launch review.

The [local onboarding rehearsal](../../backend/internal/marketplace/stringer_onboarding_test.go)
covers verification, approval, a listing that stays closed until bookings and
payments are enabled, and a completed booking with tracked stock. It uses
fictional businesses and simulated Stripe events.

## Pause new bookings

Use **Stringer dashboard → Settings → Profile**. Clear **Accept new bookings
when approved** and select **Save business profile**. An administrator can open
the business dashboard directly using its business link. For a marketplace-wide
pause during launch, repeat this for each business accepting bookings and record
which ones you changed.

Check that each listing still opens, its booking button is gone, and a saved
booking link shows **Bookings paused**. Confirm that customers can still track
existing orders and finish payment on orders already created. The workshop can
continue accepting and processing existing orders.

When the incident is resolved, re-enable new bookings only for the businesses
you paused. Check that the booking button returns and that a customer can get a
new price. If online payments are required, Stripe must also be ready.

## Management API

All paths are relative to `/api/v1` and require the existing verified session:

- `GET /stringers/{id}/manage/profile`: private profile, membership and permissions.
- `GET /stringers/{id}/manage/summary`: all-time counts and booking value in EUR.
- `GET /stringers/{id}/orders/{order_id}`: business-scoped order detail with the
  customer's current verified phone/name, for fulfilment. Ordinary customer order
  responses and order lists do not gain contact fields. A different business's
  order never returns contact details through this route.
- `GET /stringers/{id}/inventory/lots`: adds variant/product labels to each lot and
  supports `q`, `sport`, `variant_id`, `page`, and `page_size`. Physical lots remain
  visible even after a global catalogue item is deactivated.
- Catalogue and inventory searches also accept exact `variant_id` to look up a
  local offering without guessing which page contains it.

The dashboard uses the existing profile/service/inventory/stock/order mutation
endpoints. OpenAPI and the generated TypeScript declarations describe the current
responses. Money and quantity conversions are tested; prices and technical rules
are always validated again by the backend.

## Payment and retry boundaries

The dashboard shows booking value, payment status and fulfilment separately. Owners configure the payment methods their business offers. Staff can record onsite receipts, and online orders are marked paid after Stripe verification. See [racket payments](racket-payments.md) and [business subscriptions](subscriptions-and-cash.md) for setup and booking allowances. Booked value excludes cancelled orders and uses saved prices.

Stock receipt/correction POSTs are not automatically retried. If a network or
server error leaves a write uncertain, the editor disables repeating that write
and asks the operator to check refreshed stock balances first. Price/service/profile
updates use the existing replacement PUT endpoints. Server-side idempotency for
manual stock receipt/correction is a future extension; order creation retains its
existing idempotency support.

## Validation

Real PostgreSQL integration tests cover owner/staff/admin metadata and writes,
revoked memberships, non-public profiles, per-business summaries/contact isolation,
filtered/paginated lots, exact variant lookup and inactive catalogue stock labels.
The existing race tests continue to cover reservations, consumption, cancellation
and order idempotency. Browser tests run on desktop and mobile with mocked API
responses, covering fulfilment, prices/stock units, reserved-stock rejection,
services, permissions, business switching, admin review, errors and uncertain writes.
No Twilio credentials, real customers or live messages are used by those tests.
