# Carrickmines outdoor locker pilot

David will trial locker handovers with five to ten existing customers before opening paid bookings to the public. The locker gives customers a secure alternative to leaving their rackets in the changing rooms. Plan for zero extra bookings during the pilot and measure customer confidence, custody records and time spent on handovers.

## Site and operation

- Use the sheltered candidate spot on club grounds outside the member access gate. Confirm that customers can reach it without a club code during agreed hours. Obtain written club permission for siting, anchoring and visitor access.
- David owns customer support and in-person recovery. Agree the club contact, custody boundaries and what to do if a racket cannot be accounted for. Confirm cover for unattended customer rackets at this outdoor location, and cover for transport and work on the racket. [Trial and recovery procedure](locker-pilot-runbook.md)
- Plan for swappable battery power because a permanent supply at the preferred spot is unconfirmed. Keep one charged spare and schedule a weekly site visit. Aim for at least 14 days of tested runtime to allow a missed visit. Compare longer runtime against the extra cost.
- Test LTE-M with the intended modem and SIM at the actual cabinet location, with the doors shut. Use it for status updates and battery alerts. The proposed customer flow uses the booking website and a weatherproof keypad with a short-lived access code issued for the assigned bay. Locker firmware and the booking integration still need implementation and testing. [Handover implementation scope](../docs/engineering/racket-handovers.md#locker-pickup-extension)

## Build estimate

Budget **about €3,700 installed for four bays**, with a planning range of **€2,900–€4,700** including contingency. The allowances are in euro and include VAT provision where applicable. Retail prices are references. Get delivered prices and quotes for the completed cabinet and site work before committing.

| Item | Proposed specification and price basis | Low | Base | High |
| --- | --- | ---: | ---: | ---: |
| Cabinet | Fabricate four weather-resistant racket bays, roughly 780 × 350 × 150 mm clear per bay, plus a separate lockable service compartment. Include corrosion-resistant finish, protected hinges, drainage and a sealed electronics compartment. Fit-check actual rackets and covers first. [Fabrication quote route](https://www.sgsmechanical.ie/enclosures) | 1,200 | 1,500 | 1,900 |
| Four latch assemblies | Quote low-standby Southco outdoor rotary latches with strikers, latch feedback and provision for authorised mechanical recovery. Sense door position separately. [Outdoor latch catalogue](https://media.southco.com/media/static/Literature/r4-em-od.en.pdf#page=1) | 500 | 650 | 800 |
| LTE-M modem and controller | One LILYGO T-SIM7080G-S3 development board, listed at roughly €63–€67, plus antenna and mounting allowance. Validate the board and antenna in the finished cabinet. [Retail listing](https://www.sdrstore.eu/software-defined-radio/instruments/lilygo/lilygo-t-sim7080g-s3-esp32-s3-sim7080-development-board-cat-m-nb-iot-wifi-bluetooth-5-0-gps-16mb-flash-8mb-psram-en/) | 80 | 95 | 115 |
| Customer keypad | Outdoor Storm IP65 numeric keypad with simple status indication. The example keypad was listed at about €132 including VAT. [RS Ireland](https://ie.rs-online.com/web/p/keypads/0199425) | 130 | 135 | 160 |
| Battery and charger | Two protected 12.8 V, 6–7 Ah rechargeable packs and a compatible indoor charger. The example 6 Ah pack was listed at €42. Confirm delivered price, operating temperature and suitability for the complete unit. [Battery price reference](https://melitech-energy.com/products/battery-lifepo4-12-8v-6ah) | 145 | 180 | 230 |
| Power and control hardware | Protected power distribution, latch drivers, door sensors, battery monitoring, service connectors and wiring. Have the finished assembly checked. [Controller power notes](https://github.com/Xinyuan-LilyGO/LilyGo-Modem-Series/blob/main/docs/en/esp32s3/sim7080-s3-standard/README.MD) | 100 | 150 | 200 |
| Data SIM | One low-data IoT SIM. 1NCE lists €13 for the plan and physical SIM before VAT and delivery. The included 500 MB lasts up to ten years, subject to consumption. [Pricing](https://www.1nce.com/en-eu/1nce-connect/features/sim-cards/iot-sim-europe) · [Coverage list](https://a.storyblok.com/f/335000/x/8f7999b185/1nce-coverage-en.pdf) | 15 | 20 | 20 |
| Installation | Delivery, mounting, signage and commissioning. Confirm the foundation and anchoring scope. | 350 | 500 | 650 |
| **Subtotal** | | **2,520** | **3,230** | **4,075** |
| **Installed with 15% contingency** | | **2,898** | **3,714.50** | **4,686.25** |

The components outside the cabinet and installation add up to about **€1,230** in the base case. The installation estimate excludes major groundworks, insurance, club charges, maintenance, new firmware and website integration, and any external conformity assessment.

## Prove one bay first

Estimate **€580–€720** for one representative door and shared electronics. Keep the existing **€700 bench spending limit** and reuse suitable test equipment or request approval for any overrun. Reusable components count toward the assembly budget.

- Check racket fit, normal opening and closing, and whether the system distinguishes an open door from a closed door with an unsecured latch.
- Check low-battery reporting, data use, poor-signal retries and recovery from an outage. Confirm that losing power or changing a pack leaves the bays secured and that David can recover a dummy racket in person.
- Measure whole-unit energy use with representative door cycles, radio use and cold conditions. A nominal 12.8 V, 6 Ah pack is 76.8 Wh. Using 70% over 14 days gives a design budget of about 3.8 Wh per day, or 0.16 W average. Use the measured result to select the pack and swap interval. [Outdoor latch standby specification](https://media.southco.com/media/static/JDrawing/j-r4-em-7-1.pdf#page=4)
- Proceed to the cabinet once the bench checks pass, the site and insurance are agreed in writing, and the delivered build and installation are quoted.

## Club charges and payback

Propose a fee-free trial and ask what the club would charge for permanent operation. Ask the broker to quote cover and confirm the excess, per-racket and aggregate limits, unattended theft or damage coverage, and any installation conditions. The illustrative €1,500 cabinet scenario discussed earlier did not include insurance or club charges.

For a stress test, assume a **€5 club charge per racket**, a **€12 contribution per restring before the club charge**, and **€70/month** for connectivity, maintenance and insurance. The €70 is a placeholder for the full operating line, not a connectivity or insurance quote. The prepaid SIM is shown in setup cash above. Replace the connectivity allowance with measured data use once the pilot is running. The €5 charge is a scenario, not an offer to the club.

| Installed cost | 5 rackets/week | 10 rackets/week | 20 rackets/week |
| --- | ---: | ---: | ---: |
| €1,500 | 18 months | 6 months | 3 months |
| €2,500 | 31 months | 11 months | 5 months |
| €5,000 | 61 months | 21 months | 9 months |

Months are rounded. The calculation divides installed cost by average monthly contribution after the club fee and the €70 operating allowance. These figures show how long existing restring profits would take to fund the locker. At ten rackets per week, club fees and the operating allowance add about **€287/month**, before paying for the cabinet.

Count a financial return only when there is evidence of extra or retained bookings, useful time savings, or lower loss costs. The immediate pilot test is whether customers are more comfortable leaving rackets and every handover can be accounted for. Record how customers compare the locker with the changing rooms, as well as the completed cycles, incidents, recovery time and time spent on handovers.
