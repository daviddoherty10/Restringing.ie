# Racket handovers

Under **Settings → Profile → Racket handovers**, a business owner can choose one handover method and enter a location customers can see. Existing listings continue to arrange handovers with the customer until an owner sets a method.

- **Shop drop-off and collection** shows the shop location at booking. Both stages retain the saved location if the business edits its profile later.
- **Meet by appointment** lets the owner offer individual drop-off and collection times. The customer chooses drop-off before confirming the booking and chooses collection from tracking after the order reaches **Ready**. Times appear in Ireland time. The order conversation remains available for changes and missed appointments.

An owner can offer times in 15-minute increments up to 90 days ahead. Drop-off options close one hour before the appointment. An unpaid online order holds its slot until cancellation, including cancellation from a Stripe expiry event. A new checkout cannot open within 45 minutes of drop-off, which leaves enough time for the existing 35-minute checkout session. A held appointment and any stock reservation are saved in the same transaction. Staff can read saved handovers through order tracking. After a booked collection, the stringer team receives the existing order notification.

## Locker pickup extension

The handover record uses a separate stage for drop-off and collection, with the method and location saved on each. To add locker pickup, let a listing configure collection independently and add a locker collection method after the pilot is ready. Save the assigned venue and bay against the collection record, with access grants in separate private storage. Use the existing order permissions for access and issue a grant only after the racket is ready and return to the locker is recorded. Keep the grant out of public listings and support notifications. Record collection and staffed recovery in the custody workflow before marking the order complete.

The [outdoor locker pilot specification](../../business/outdoor-locker-pilot.md) covers the visitor-side site, battery and modem choices, and build budget. The locker pilot runbook defines venue permission, insurance, custody, recovery and hardware checks. Locker pickup has no customer option or live integration in this release. [Locker pilot runbook](../../business/locker-pilot-runbook.md)
