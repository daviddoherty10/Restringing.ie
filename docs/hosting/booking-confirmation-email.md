# Booking confirmation email

Use `support@restringing.ie` as the sender and reply address for customer email. Amazon SES in Europe (Ireland), `eu-west-1`, is the recommended delivery service. Confirm the provider account and set up and verify the monitored support inbox before enabling delivery. The app can [render a local draft](../demo/preview-data.md#preview-a-booking-confirmation-email) from a saved confirmation today. Customer address verification, sending and delivery tracking still need implementation.

## Prepare the sender

1. Open **Amazon SES** in **Europe (Ireland)**. Under **Verified identities**, create a domain identity for `restringing.ie` with Easy DKIM. Use `support@restringing.ie` as the sender and reply address. Arrange that inbox with the domain's mail provider. SES domain verification enables sending. It does not create an inbox. [AWS SES setup](https://docs.aws.amazon.com/ses/latest/dg/getting-started-sending.html)
2. Publish the exact DKIM records SES supplies at the DNS provider. Wait until the identity and DKIM both show success in the same SES region. Confirm that the support inbox can receive replies.
3. Create an SES configuration set for preview and route delivery, bounce and complaint events to a destination the operator can inspect. Use a separate production configuration set when the app is ready. Scope the app's sending permissions to the sending identity and store application credentials in its runtime secret store. [SES event publishing](https://docs.aws.amazon.com/ses/latest/dg/monitor-sending-activity-using-notifications.html)

## Verify SES independently

Leave the account in the SES sandbox for this rehearsal. Run the following with the AWS CLI signed in to the intended account. Use the approved sender and replace `restringing-preview` if you chose a different configuration set name. The mailbox simulator accepts synthetic messages without contacting customers. [SES mailbox simulator](https://docs.aws.amazon.com/ses/latest/dg/send-an-email-from-console.html)

```sh
for scenario in success bounce complaint; do
  aws sesv2 send-email --region eu-west-1 \
    --from-email-address support@restringing.ie \
    --configuration-set-name restringing-preview \
    --destination "ToAddresses=${scenario}@simulator.amazonses.com" \
    --content 'Simple={Subject={Data="Restringing.ie sandbox check"},Body={Text={Data="Fictional provider test"}}}' ||
    break
done
```

Confirm the delivery, hard bounce and complaint events by message ID in the preview event destination.

Then verify an email address belonging to the team in SES and send a fictional booking test to that inbox. Confirm the sender, DKIM result and reply address. The simulator tests event handling. The controlled inbox checks what a recipient sees. Record the date, region, configuration set, message IDs and outcomes without recording customer addresses or message bodies in GitHub.

Request **transactional** production access in the Ireland region after the rehearsal. Use a working contact address and describe how the team will handle bounces and complaints. The SES sandbox restriction and a customer's in-app email verification serve different purposes. Keep the application verification requirement after SES grants production access. [Request SES production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)

## Verify the app on hosted preview

Run these checks with fictional orders and controlled inboxes when email verification and delivery are implemented.

| Case | Expected result |
| --- | --- |
| Paid booking with a verified email | Send one durable confirmation with the saved trader details, setup, price and applicable terms. Match it to the saved order and a delivery event. |
| Unpaid checkout or payment still in review | No paid confirmation is sent while payment is unverified. |
| Missing, unverified or recently changed address | Send no private booking details. Keep the signed-in confirmation and printable copy available once the booking qualifies. |
| Duplicate payment event or worker retry | Keep one logical confirmation per order. Use the stored attempt and provider outcome to reconcile an ambiguous send before retrying it. |
| Temporary provider failure | Retry with a delay and record the eventual result. |
| Hard bounce or complaint | Stop automatic retries to that address. Surface the outcome to the named support owner. |

Record the hosted release, fictional order ID and final delivery outcome for each case. Keep email delivery disabled in the launch environment until the [launch checklist](public-launch-checklist.md) is signed off for email.
