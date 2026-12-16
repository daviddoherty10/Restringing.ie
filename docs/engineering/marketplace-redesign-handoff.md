# Restringing.ie marketplace redesign

**Implementation brief · 1 December 2026**

Source: the “Restringing.ie UI and branding redesign” handoff in the Business Plan chat.

A player arriving with a broken string needs to know who is nearby, what the job will cost and how to get their racket back. A stringer opening the dashboard needs to see which racket needs attention next. Design the two sides around those jobs. Keep the Restringing.ie name.

The original review found that the forest green, pale backgrounds, large sans-serif headlines and rounded panels made the site feel close to STRUNG by Unstrung Customs. The marks themselves differ. Give the marketplace its own identity, starting with the local search and the information a player uses to choose a stringer.

## Status

The first pass reached the homepage, search results and incoming orders, including the dashboard charts. Search results show locality and published labour prices when available. The listing API supplies no per-listing distance figure. The remaining booking and account screens are listed in section 2. [Marketplace redesign PR](https://github.com/daviddoherty10/Restringing.ie/pull/88)

The public `/for-stringers` page uses the same wordmark and palette, with a link to `/manage`. It reuses the workbench image from the separate coming-soon deployment. Its locker section describes a planned trial. [For stringers PR](https://github.com/daviddoherty10/Restringing.ie/pull/89)

## 1. Prove the direction on three screens

Start from the current target branch. Capture the existing homepage, populated search results and stringer’s incoming orders at 390 and 1440 pixels wide. Use the same fixture records before and after so reviewers can compare the layouts. Check the standalone coming-soon page in `deploy/landing/index.html`. It already has a workbench photograph and a revised wordmark. Keep that deployment separate from the React marketplace. Record whether the wordmark and photo can serve both.

**Proposed direction for the first pass.** Use the character of a local racket workshop. Try near-black ink on warm white, with a deep blue for links, selected controls and the main action. Reserve status colours for order states and pair each with text. Use a plainly legible sans serif, aligned prices and tabular figures for tensions and dates. Draw a compact mark from the crossing of a main and a cross. Test it beside “Restringing.ie” and on its own at 16 pixels. Try the existing bench photograph on the homepage if it crops well on mobile. Let the search and orders screens stand on their information.

- **Homepage.** Lead with “Find a racket stringer near you”. Put the town or Eircode field and search button together in the first view. On mobile, give the field the full width. Keep returning players’ orders and the stringer sign-in easy to reach.
- **Results.** Give the business name, locality and published price consistent positions so a player can scan down the page. Put any distance estimate beside the locality and label it as approximate. Make the profile link obvious. With no matches, keep the query in the field and offer a way to edit it.
- **Incoming orders.** Fit a racket, its current stage and the next available action on one readable row. On a phone, keep the racket and stage together with the action beneath. Retain the dashboard’s existing analytics and filters.

Show the six views together before rolling the design through the remaining screens. Include the small mark, button and field states, and a short note explaining the choice of type, colour and photograph. The proposed palette and mark are open for review at this point.

## 2. Carry the design through a complete booking

| Surface | Implementation detail |
| --- | --- |
| Stringer profile | Put the published address, available contact methods, services and prices near the booking action. A player should be able to work out where to bring a racket. Show hours and collection instructions when the listing supplies them. |
| String selection | Keep both the guided finder and advanced picker. Make the full-bed choice clear. For a hybrid, label mains and crosses where the player selects them and again in the summary. Keep material, gauge, tension units, stock availability and existing junior restrictions intact. |
| Quote and review | Group the string setup, stringing instructions, itemised price and total in reading order. Keep the existing payment choices, terms, validation and edit paths. Editing one choice should preserve the rest of the booking. |
| Confirmation and tracking | Lead with what happens next. Give the player a clear route back to the order, conversation and collection details. Use the actual order stage and the stringer’s instructions to decide what to show. |
| Dashboard and services | Apply the incoming-order layout to the existing order workflow. In service management, keep the service, price and edit action together. Preserve staff permissions and existing save and error feedback. |
| Sign-in and navigation | Carry the same mark and control styles through sign-in. Preserve return to the booking after authentication, role-specific destinations, keyboard navigation and focus return when the mobile menu closes. |

## 3. Work in the existing frontend

Start with `components/ui/BrandLogo.tsx`, `components/layout/SiteHeader.tsx` and `components/layout/MarketplaceLayout.tsx` under `frontend/src`. Check shared typography, spacing, colour, control and focus rules in `index.css` and `App.css` before editing feature styles. Keep route wiring in `App.tsx`. Change a shared control once and check it in both the player and staff views.

Follow the booking through the `stringers`, `recommendations`, `hybrids` and `bookings` feature directories. Finish in `orders`, `tracking`, `management` and `auth`. Use existing data and actions throughout. Pricing, recommendation logic, payment handling and API changes fall outside this redesign. Lockers and tournament services were ideas in the source material and should stay out of listing and booking copy.

## 4. Check the result

- Search for Carrickmines and a nearby Eircode using seeded listings. Verify the existing exact and nearby matches, the approximate-location label and the empty state. Open a listing with public contact information and another with optional details missing.
- Take a stocked full bed and a hybrid through review. For a concrete hybrid, use polyester mains and synthetic gut crosses at 48 lb where the fixture offers them. Check the summary after editing a string, changing tension units and returning from sign-in.
- Open the confirmed booking as a player and as the assigned stringer. Verify the order stage, conversation and collection details after an allowed status change.
- Check keyboard-only booking, visible focus, contrast, reduced motion, 200% zoom and narrow layouts at 320 pixels. Inspect tablet at 768 pixels, particularly the order rows. A long business name or validation message must leave the next action accessible.
- From `frontend/`, run `npm run build`, `npm run lint`, `npm test` and the relevant Playwright suites with `npm run test:e2e --` followed by their spec paths. Cover navigation, accessibility, guided selection, hybrids, tension units, booking, payments, tracking, dashboard and auth. Include before-and-after views, the checks run and any fixture-only coverage in the implementation PR.
