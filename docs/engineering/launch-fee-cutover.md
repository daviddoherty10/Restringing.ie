# Launch fee cutover and reconciliation

## Approved launch rules

Customers pay online before booking confirmation. Each stringing business gets its first 20 qualifying completed, paid restrings free of the platform service charge over the lifetime of the business account. Pay-as-you-go costs 5% per qualifying restring after that. Plus costs €25 per month and has zero per-job platform charge. Changing staff or crossing a calendar month does not create another allowance. A failed, unpaid, cancelled or incomplete job does not qualify. [Launch scope](../hosting/public-launch-checklist.md#1-set-the-launch-scope)

- Plus completions leave all unused lifetime free slots available if the business returns to pay-as-you-go.
- The 5% applies to the full saved job price. Collect the fee through Stripe as soon as the paid restring qualifies on completion. The supported way to collect and reverse the fee from the stringer’s Stripe balance still needs verification.
- Reverse the whole platform fee on a full refund. A partial refund leaves the full platform fee in place. Hold fees on disputed jobs until the dispute resolves.

## What is running now

| Area | Current behavior | Cutover work |
| --- | --- | --- |
| Booking allowance | `booking_usage` records accepted bookings, including those later cancelled. The backend enforces five acceptances per Irish calendar month on Free and unlimited bookings with active paid access. | Keep historical acceptance records. Use a separate completion-based record for the launch allowance. Remove the monthly ceiling from quotes, order creation, acceptance and public availability together. Preserve genuine booking gates such as workshop approval, availability, inventory and payment readiness. |
| Customer payments | Checkout creates a direct charge on the stringer's connected account using the saved order total. It takes no application fee. Payment, refunds and disputes are recorded separately from order fulfilment. | Keep the customer total and payment confirmation independent of platform fee collection. The final fee is determined when the job qualifies. |
| Plus subscription | Subscription access uses verified status and a paid-through timestamp. The checkout price comes from the configured Stripe Price. The dashboard still displays the old monthly Free usage and reset. | Verify the €25 recurring price and the handling of any existing subscribers. Update billing API fields, dashboard, public pricing copy and booking availability together. |
| Financial records | Admins can add attested `platform_fee` and `platform_fee_refund` facts. These entries do not collect or return money. | Reconcile fee assessments against actual collection and credit references. Preserve existing manual records and avoid recording the same money movement twice. |

[Current subscriptions](subscriptions-and-cash.md) · [Racket payments](racket-payments.md) · [Billing dashboard](../../frontend/src/features/management/BillingPanel.tsx) · [Financial facts](compliance-implementation.md#financial-facts-and-dac7-readiness-migration-18)

## Decisions to record before implementation

| Decision | What David needs to confirm |
| --- | --- |
| History and effective time | Set the cutover timestamp and opening allowance. Decide how to treat earlier onsite receipts, earlier online completions and bookings already in progress. |
| Plus transitions | Choose which event determines the plan when an upgrade or downgrade overlaps a job. Agree how to handle cancellation at period end, failed renewal or any grace period, and move existing subscriptions to the €25 price. |
| Rounding and invoicing | Confirm how to round fractional cents and agree the invoicing wording with the accountant. |
| Collection | Verify the Stripe mechanism for immediate collection from the stringer and full fee reversals. Agree retries and handling for insufficient balances or unavailable provider actions. |
| Refunds and disputes | Decide whether full refunds or lost disputes restore free slots, how to handle fees already collected before a dispute and how to settle a held fee after a win or loss. |

## Rehearsal cases

Run these in sandbox with a fresh business or a documented opening allowance. For open decisions, compare observed output to the decision record before accepting the rehearsal.

| Case | Expected result |
| --- | --- |
| A business with 19 qualifying jobs completes a verified paid restring, then the next one | Job 20 is free. Job 21 is the first 5% assessment on pay-as-you-go. |
| Job 20 qualifies just before midnight at an Irish month end and job 21 just after | The second job still starts the charged tier. A calendar month boundary does not reset lifetime slots. |
| Two paid jobs complete concurrently with 19 qualifying jobs on record | One free slot and one charge assessment. Replayed completion or payment events cannot allocate another slot. |
| A booking is unpaid, its checkout fails or expires, or it is declined or cancelled | No slot or service charge. A paid but incomplete booking also produces no assessment. Reconcile any payment reversal separately. |
| An active Plus business completes a paid restring | Zero per-job charge. The allowance stays unchanged. Repeat for an upgrade, scheduled cancellation and a failed renewal around completion. |
| Paid job is refunded or disputed | A full refund reverses any collected fee. A partial refund leaves it in place. An open dispute holds fee collection. Verify settlement and allowance adjustments once the open decisions are recorded, and replay events in reverse order. |
| Two businesses share an owner | Each has its own qualification history, balance and collection references. |

Use integer euro cents for the fee calculation. As a sandbox example, a saved order with €22 labour, €8 strings and a €4 grip produces a €1.70 fee on the full €34. A €25.90 basis produces 129.5 cents before rounding, or €1.30 with per-job half-up rounding. Half-up is the rehearsal assumption. Confirm the rounding rule before live use. [Saved price calculations](../../backend/internal/marketplace/pricing.go)

## Cutover and daily reconciliation

1. **Approve the policy and agree owners.** Assign an engineer for the feature switch, a billing operator for provider reconciliation, and a support contact for disputes. The stringer handles formal card disputes in their Stripe Dashboard. Restringing.ie support can investigate the booking and keep the customer informed. Record the approved fee policy version, effective time, participating businesses and opening allowance. Confirm online-only readiness through the [racket payments rehearsal](racket-payments.md#online-only-launch).
2. **Generate a fee report without collecting.** Record each qualifying order once per business after there is both completion and verified online payment evidence. Keep the order ID, qualification timestamp, allowance position, plan and rule snapshot, fee basis and assessed amount. Serialize allocations for the same business and write adjustments as separate records linked to the original. Mark incomplete or conflicting evidence for review.
3. **Reconcile the report in sandbox.** Match the order and saved total to the payment and refund/dispute events in the correct Stripe connected account. Separately match each fee or credit to the business's collection record and provider invoice or other approved reference. Split the report into customer payments, fee assessments, fee collections and credits, and Plus invoices. Compare each business's opening slots, new qualifying jobs, reinstatements, closing slots, amounts assessed, collected, credited and unresolved. Check that opening amount due plus assessments minus credits and successful collections equals closing amount due. Reconcile held amounts separately. Investigate missing evidence, duplicate references and mismatched cents before any collection. Keep the report limited to people responsible for billing and use order and provider references in place of customer contact details.
4. **Switch eligibility and rollout together.** Verify that an eligible pay-as-you-go business can accept more than five bookings in the same Irish month, including when it has used all 20 lifetime slots. Check that Plus members and staff see the right permissions and billing copy. Require the engineering and billing owners to approve the sandbox reconciliation and an agreed report-only run before enabling collection.
5. **Monitor collections from launch.** Reconcile each day with the billing operator. If the records diverge or a provider response is ambiguous, pause new fee collection and reconcile before retrying. Keep order processing and the audit history available. Do not lose or rewrite fee and payment evidence when pausing, and leave the old booking ceiling off once the launch model is active.

## Worked report-only reconciliation

Use these fictional rows as a comparison when the fee report is implemented. Both workshops share an owner. Ash starts with 19 free slots used and Birch starts with 7. Both open with €0.00 in fees due. Times are local to Ireland.

Use the approved full saved price, Plus and partial refund rules. The example uses provisional half-up rounding. No funds move during a report-only run. The €25 Plus invoice sits outside this report.

| Workshop and order | Local time | Evidence | Original customer payment | Customer refund | Free slots used after event | Fee assessed | Fee credit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ash A20 | 30 June 23:59 | Paid and completed on pay-as-you-go | €30.00 | — | 20 | €0.00 | — |
| Ash A21 | 1 July 00:01 | Paid and completed on pay-as-you-go | €34.00 | — | 20 | €1.70 | — |
| Ash A22 | 1 July 09:00 | Paid and completed on pay-as-you-go | €25.90 | — | 20 | €1.30 | — |
| Ash A21 | 1 July 09:10 | €4.00 partial refund against the earlier payment | — | €4.00 | 20 | — | €0.00 |
| Ash A23 | 1 July 10:00 | Checkout expired unpaid | — | — | 20 | — | — |
| Birch B21 | 1 July 11:00 | Paid and completed on Plus | €34.00 | — | 7 | €0.00 | — |

- **Ash closes June** with €30.00 in customer payments, all 20 free slots used, and €0.00 in fees due.
- **Ash closes July** with €59.90 in customer payments and €4.00 refunded. The fee balance is €0.00 opening + €3.00 assessed − €0.00 credited − €0.00 collected = **€3.00 due in the report**. A21 retains its original €1.70 assessment.
- **Birch closes July** with €34.00 in customer payments, seven free slots used and **€0.00 in booking fees due**. Birch's records reconcile separately from Ash's.

When checking the report, replay the completion for A22 and the refund for A21 using their original event references. Closing amounts and slot counts should match the first run. Then change a refund reference or amount on one side of the comparison and verify that the mismatch is flagged before collection.
