# Move Restringing.ie to company-owned accounts

Move control of the domain, hosting, code and integrations to Restringing.ie before taking live payments or relying on SMS for customer sign-in. The recommended setup is a private working repo in the company’s GitHub organization and a separate public demo with runnable source code.

## Prepare the handover

1. List each service with its current owner, company administrator, billing and recovery contacts, resources to move, and dependencies such as DNS records, webhooks and deployment credentials. Record the cutover check and rollback steps for each service. Keep credentials and recovery codes in the company password vault.
2. Transfer project-only resources where the provider supports it. For accounts that also contain personal projects, create a company workspace and move the Restringing.ie resources into it. Confirm the provider’s process before scheduling any change that affects customer traffic or billing.
3. Use named admin accounts with MFA, company billing details and a recovery route independent of `restringing.ie` email. Add a second trusted administrator where practical. In GitHub, each administrator can use their own existing personal login to manage the company organization. [GitHub organization accounts](https://docs.github.com/en/organizations/managing-membership-in-your-organization/can-i-create-accounts-for-people-in-my-organization)

## Move services in order

| Service | Handover | Verify before retiring the old setup |
| --- | --- | --- |
| Domain, DNS and email | Move registrar control and renewals to the company. Record the DNS zone and preserve website and email records through the cutover. | The company can renew the domain and edit DNS. The landing page and preview load over HTTPS, and email sends and receives. |
| GitHub and container images | Transfer the working repository to the company organization. If Coolify uses prebuilt images, publish them under the organization’s GitHub Container Registry namespace and update the Compose image references and registry access. Container packages retain their original owner when the repo transfers. Review Actions access, deployment credentials and package visibility. [Repository transfers](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository) · [Package permissions](https://docs.github.com/en/packages/learn-github-packages/about-permissions-for-github-packages) · [Prebuilt deployment guide](../../deploy/PREBUILT.md) | GitHub Actions can publish an image and Coolify can deploy it. Keep the last working image and its registry access available through verification. |
| Hetzner, Coolify and PostgreSQL | Move the VPS into a company-owned Hetzner project if eligible. Move Coolify administration and verify a PostgreSQL backup by restoring it in a separate environment. If rebuilding, restore and test the new deployment before changing DNS. [Hetzner product migration](https://docs.hetzner.com/general/billing-and-account-management/product-migration/) · [Deployment guide](../../deploy/README.md) | The company can administer the VPS and Coolify, restore PostgreSQL, deploy the app and reach the health checks. |
| Stripe | If payments are in test mode, set up live payments under the company’s legal and banking details. If payments are already live, confirm the transfer path with Stripe for both platform subscriptions and marketplace payments through connected accounts. [Stripe account transfers](https://support.stripe.com/questions/transfer-a-stripe-account-to-a-different-entity-due-to-a-business-sale-or-acquisition) · [Subscriptions](../engineering/subscriptions-and-cash.md) · [Marketplace payments](../engineering/racket-payments.md) | Verify checkout and webhook delivery for both flows in test mode, then confirm live configuration and payout details before enabling payments. |
| Twilio | If SMS is still in testing, configure the company account before launch. If a number is already live, confirm the transfer process and plan to reconfigure messaging and any applicable registrations or opt-out settings. [Twilio number transfers](https://help.twilio.com/articles/223135327) · [Phone sign-in](../engineering/phone-auth.md) · [Order notifications](../engineering/notifications-team-and-images.md) | Test phone sign-in and order notifications end to end. |
| PostHog and uptime monitoring | Move project administration, billing and alert recipients to company control. Replace personal API keys used by automation where the provider supports it. [Observability guide](observability.md) | Confirm that browser errors, source-map uploads and uptime alerts reach the right project or recipients. |

After each cutover, check that the company can operate the service using its own access. Keep the previous access available until the checks pass, then revoke superseded credentials and record the completion date. Track launch readiness in the [public launch checklist](compliance-launch-checklist.md).

## Decide what source code to publish

**Recommended: private working repo and public demo.** Use the [local demo](../demo/README.md) as the starting point for a separate repository with fresh history and synthetic data. Include enough of the React and Go code to show a complete booking flow, including price validation and stock reservation. Add screenshots and setup instructions, then pin the demo to your personal GitHub profile. Review the files you publish for credentials, customer data, business planning and production access details.

**If you want the entire codebase to stay readable:** keep the working repo public under the company organization and move private business and operations material to a separate private location. Review what the current repo has already published, including its Git history. Changing a repo to private leaves existing public forks and local copies in place. If you discover an exposed credential, revoke and replace it. [GitHub visibility changes](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)

Decide what reuse rights you want to grant before publishing the demo or keeping the full repo public. GitHub allows users to view and fork a public repository even without a license. An open-source license grants additional rights to use, modify and distribute the code under its terms. [GitHub licensing guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
docs/hosting/README.md | 1 +
 1 file changed, 1 insertion(+)

Changes:

docs/hosting/README.md
@@ -4,5 +4,6 @@
 2. [Prebuilt images and updates](../../deploy/PREBUILT.md) covers GitHub-built images and controlled Coolify updates.
 3. [Observability](observability.md) covers health checks, logs, external uptime monitoring and PostHog.
 4. [Public launch checklist](compliance-launch-checklist.md) tracks legal review, provider checks and launch evidence.
+5. [Move Restringing.ie to company-owned accounts](company-account-migration.md) covers the service handover and how to keep a public source-code demo.
 
 For provider-specific configuration, see [phone sign-in](../engineering/phone-auth.md), [order SMS](../engineering/notifications-team-and-images.md), [subscriptions](../engineering/subscriptions-and-cash.md) and [online racket payments](../engineering/racket-payments.md).
  +1 -0
