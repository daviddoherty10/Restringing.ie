# Outdoor locker pilot runbook

The first locker trial is planned for Carrickmines Tennis Club. David will lead
the trial and restring for a small group of his existing customers. The pilot
covers online-paid bookings and an in-person fallback led by David. His workshop
is the only one enabled for launch. Other stringers can apply and join after
approval, Stripe readiness and a hosted test booking.

Club permission, insurance and the physical trial still need confirmation. The
[roadmap](implementation-roadmap.md) sets the trial size and launch gates. The
[outdoor build and budget](outdoor-locker-pilot.md) covers the visitor-side site,
swappable batteries and LTE-M.

## Before inviting customers

- Record the opening hours, staff handover point, venue duty contact and backup
  responder in the private trial log. Give customers the staffed handover
  instructions and a working contact route.
- Obtain written club permission for anchoring and visitor access at the sheltered
  outdoor spot. Agree any club charges and who holds custody at each handover.
  Confirm whose insurance covers rackets from drop-off to collection, including
  locker storage, transport and work on the racket. Complete the planned
  installation, electrical and conformity checks. Agree who may operate the
  venue's staff recovery procedure.
- Demonstrate a drop-off and a collection with a dummy racket. Verify the door
  and latch indications, late or failed access, loss of connectivity, a battery
  swap and an in-person recovery led by David. Invite five to ten existing
  customers once these checks pass.

## Run a booking

1. **Agree the handover.** Check the booking and verified online payment. Confirm
   the booked racket, venue, hours and drop-off instructions. Assign an empty
   drop-off bay and keep capacity for returns. If the site is unavailable, agree
   a staffed handover or rearrange the booking.
2. **Take custody.** The player deposits the racket and secures the door. Record
   the deposit only when there is evidence of both a secured bay and the racket
   being handed over. Door and latch events alone cannot confirm the contents.
   A staff member can verify a deposit in person if the electronic record is
   unclear.
3. **Move to the workshop and back.** The assigned stringer checks the racket
   against the booking, then records pickup before leaving the venue. After
   restringing, assign a return bay and record the racket back into venue custody.
   Send the ready-to-collect instructions once the racket is in the correct
   secured bay or a named staff member has accepted it for desk collection.
4. **Hand back the racket.** Record collection when the player or an agreed
   delegate has received the racket. Close the order and return the bay to use
   once collection is recorded and the bay is checked empty.

For each transfer, keep the order and bay references, time, outgoing and incoming
custodian, condition or discrepancy, and how the transfer was confirmed. Record
door and latch events separately. Keep the log private and omit access
credentials and unnecessary customer details. Use order messages for updates
where the customer can sign in. Use the agreed venue contact if they cannot.

## Recover a failed handover

David leads in-person recovery. A backup can act only after being named and
authorised under the agreed recovery procedure.

| Situation | First action | How to close it |
| --- | --- | --- |
| Customer loses access to their phone or locker | Direct them to the named staff contact. Compare the booking and verify who may collect using the agreed process before releasing anything. | Arrange a staffed handover or a new time. Record who verified and handed over the racket. If verification fails or the venue is closed, leave the racket secured and the order open. |
| Bay fails to open, jammed door, or venue is offline | Take the bay out of use. Check who last held the racket. If the player still has it, use a verified desk drop-off or rearrange. If a racket is inside, ask authorised venue staff to use the agreed recovery procedure. | Check the racket against the booking and record every handover. Leave the bay unavailable until staff check it is safe to use again. |
| Door reports closed but deposit, return or collection is uncertain | Mark custody as unconfirmed, reserve the bay and pause ready or collected messages. Ask the last confirmed custodian and have authorised staff inspect the bay. | Reconcile the racket, order and custody record before releasing the bay. If the racket cannot be accounted for, preserve the records and escalate to the trial lead and venue contact for the agreed incident and insurance process. |

For any incident, tell the customer who owns the follow-up and when to expect the
next update. Keep the incident open until the custodian and outcome are confirmed.
Use the existing order conversation or [order support process](../docs/engineering/compliance-implementation.md#transparency-and-complaints-migration-17)
for unresolved service issues.

## Record the trial and decide

Record each order's completed or failed cycle, the number of occupied bay-days,
the incident and recovery outcome, customer wait and staff time. Record who ran
the recovery drill, when, what they verified and where the evidence is kept.
The trial passes for public launch once there are at least five completed cycles,
a successful in-person recovery drill and no remaining custody incidents. Ask
customers whether the locker felt more secure than the changing rooms. Record
the decision and approver. Keep paid public bookings closed until the trial and
the other launch checks pass.

### Tabletop rehearsal

Codex walked through these fictional cases as an operator. The results are
expected outcomes from the written procedure.

| Case | Expected outcome confirmed in the walkthrough |
| --- | --- |
| Online-paid order completes both locker handovers | The order closes after verified collection. Pickup and return each have their own custodian, and the empty bay can be used again. |
| Player loses their phone after the venue closes | The racket remains secured overnight. Staff verify the booking and collector during opening hours before handing it over. |
| Door jams during drop-off while the player still has the racket | Staff take the bay out of use and offer a staffed drop-off or a new time. Custody stays with the player until a handover is confirmed. |
| Venue loses connectivity with a racket still in the bay | Authorised staff identify the racket and record its transfer to the desk if recovery is safe. The bay stays unavailable until checked. |
| Door reports closed but the racket is missing | The bay remains held and the order stays open. Authorised staff check the bay, then escalate an unresolved discrepancy with the custody record intact. |

Tabletop coverage is complete. Venue permission, insurance, installed hardware
and the physical staffed recovery drill still need verification.
