# Stripe sandbox integration — remaining setup

30 November 2026. **FIXTURE_TESTED / HOSTED_SANDBOX_NOT_CONNECTED / LIVE_DISABLED.**
This is the single source of truth for remaining Stripe setup. No Stripe API call,
Checkout Session, payment, real customer account or external message was created.
Full AI Meme Radar intelligence-platform launch remains **NO_GO**; billing does not
satisfy scanner/holder/Wallet DNA/buyer/risk/passport/PVI/automation launch gates.
The current target is the complete platform, not an informational-only substitute.

## Existing implementation inspection

At website review parent91b9ecb, package.json had no dependencies and the existing
Node HTTP gateway had no Checkout call. Current Radar review tree had no Stripe
adapter/dependency. Scenario B applies. Reused the existing Node server, Basic test
authentication, response/security headers, body-size approach and research routes;
no Express, dotenv, new production database or duplicated login framework added.
The owner's two pasted exports were read and agree on billing_address_collection
**auto**. The generated sample's unsigned-webhook fallback is intentionally rejected:
the owner's controlling requirements mandate a signing secret and verified raw body.

## SDK and configured parameters

Files: [stripe-sandbox.cjs](stripe-sandbox.cjs), [package.json](package.json),
[package-lock.json](package-lock.json), [website-test-server.cjs](website-test-server.cjs).

No existing SDK was installed. npm metadata and actual installed declarations were
checked; exact stripe-node **23.2.0** is locked (Node >=20). Tests use its real HTTP
serialization and webhook verifier with an intercepted fake transport, not remote
Stripe. Installed SDK default API version is **2026-11-18.endive**, read from
Stripe.API_VERSION, not guessed or passed as an apiVersion override. Snapshot
webhooks must report this SDK version; unknown/missing versions fail closed.
Actual session parameter declarations include all owner fields below. Remote Stripe
sandbox acceptance remains NOT_RUN without approved test configuration.

| Parameter | Implemented sandbox value |
| --- | --- |
| ui_mode | hosted_page; validated installed SDK is above21 |
| mode | subscription |
| billing_address_collection | auto |
| phone_number_collection.enabled | false |
| automatic_tax.enabled | false; sandbox only, not a VAT policy |
| allow_promotion_codes | false |
| payment_method_collection | always |
| submit_type | auto |
| name_collection.individual | enabled true, optional true |
| origin_context | web |
| integration_identifier | hosted_web_0001 |
| line_items | one server-allowlisted recurring EUR monthly Price ID, quantity1 |
| customer / client_reference_id | trusted server account mapping; for first checkout omit customer, use authenticated identity and durable intent |
| subscription_data.metadata.radar_user_id | same authenticated server user |
| success_url | configured trusted origin + /research.html?billing=returned |
| cancel_url | configured trusted origin + /research.html?billing=cancelled |

Never rename hosted_page to hosted without separately checking a deliberately
changed SDK/API. Do not copy the SDK-version rule across unrelated language SDKs.
No public price offer is published. Owner-approved sandbox amounts are enforced
server-side as Pro EUR19.99 and Studio EUR49.99/month; they do not authorize a live offer.
Both checkout validation and signed canonical reconciliation reject mismatched
amounts, inactive Prices and non-recurring types. Remote mapping is still NOT_RUN.

## Owner-supplied Price IDs and remaining server-only configuration

The owner supplied both sandbox Price IDs on30November. They are known configuration inputs, not missing information; sandbox API verification has NOT_RUN. Do not request them again. Server-only runtime configuration remains unverified; no secret values should be committed or sent in chat. There are no active placeholder Price IDs, guessed products or fallback
keys. Missing configuration fails closed.

| Name | Missing input / scope |
| --- | --- |
| STRIPE_TEST_PRICE_PRO | owner-supplied Intelligence Pro Price ID known; set only in approved sandbox backend, then verify EUR/month and correct sandbox |
| STRIPE_TEST_PRICE_STUDIO | owner-supplied distinct Intelligence Studio Price ID known; verify same sandbox and EUR/month |
| STRIPE_SECRET_KEY | that sandbox's test secret; live keys rejected |
| STRIPE_WEBHOOK_SECRET | signing secret for the exact snapshot event destination |
| STRIPE_TEST_RETURN_ORIGIN | approved HTTPS origin, no path/query/fragment/userinfo; existing TEST gateway is a candidate only |
| RADAR_STRIPE_SANDBOX_ENABLED | must remain unset/false in currently hosted resources; true only in an explicitly approved connected test profile |

No publishable key is needed for server-created hosted Checkout redirects. Never
use VITE_, NEXT_PUBLIC_ or browser config.js for server secrets. Existing research
password and Radar backend key stay separate from billing keys and customer auth.

## Critical integration blockers (keys alone are insufficient)

1. Existing Basic reviewer login is shared test access, **not customer identity**.
   Implement/approve a genuine per-user authenticated session adapter, CSRF/session
   controls and trusted customer ownership mapping. Never trust a browser-provided
   user/customer ID or spoofable header. The x-fixture-user header exists in tests
   only, not application authentication.
2. The durable SQLite adapter is explicitly limited to newly created
   radar-stripe-fixture-* directories beneath the OS temp directory, state.sqlite.
   It is **not a hosted entitlement database**. It tests transactional event/access
   updates, duplicate/conflict handling, rollback and restart. Render Free storage
   does not establish durable hosted acceptance. A separately approved isolated
   durable account/billing store/adapter and backup/recovery acceptance are still
   required. Production PostgreSQL remains frozen; no schema was changed.
3. The server accepts an explicitly injected sandbox billing adapter. Default
   production/test startup injects none and returns503 for billing. Setting env
   variables alone does not connect an account/store adapter. Do not advertise
   checkout or deploy solely to add keys.
4. A read-only review account UI now inspects the existing server-side sandbox
   entitlement endpoint under explicitly injected test adapters. It is disabled
   by default and in the informational candidate. Trusted free identities need
   no Stripe customer; paid scope still needs a mapped customer and signed,
   current canonical subscription evidence. No checkout or portal controls are
   enabled. Billing entitlements are not wired into released research products.
   Use the draft access matrix only after genuine service acceptance. Critical
   risk warnings must remain available regardless of tier/payment state.
5. Refund/dispute/fraud processing, production audit/retention, account deletion,
   multi-instance reconciliation, real sandbox API lifecycle and customer-facing
   invoice/account/portal UX acceptance remain outstanding. No live graduation.

## Owner setup state — no repeated mobile customer or Price ID request

The owner has supplied both Price IDs, activated the sandbox customer portal and
configured branding. These are owner-reported setup facts, not verified API or
hosted lifecycle acceptance. Manual customer creation on Android is unnecessary.
First Checkout customer creation is now **FIXTURE_TESTED**. For an authenticated
unmapped identity, the isolated adapter reserves one durable intent before the
SDK creates a subscription session without a customer parameter. It stores the
test session ID before returning its URL. Only a signed completion reconciled
against Stripe's canonical paid Checkout session and active subscription with
matching user, intent, customer and exact monthly Price binds ownership and
entitlements atomically. Earlier subscription events remain unacknowledged until
the customer is mapped. A redirect or browser-provided user/customer ID cannot
establish ownership. The same intent can be retried within one hour using the
same idempotency key. A signed `checkout.session.expired` event now releases the
matching intent only after Stripe confirms that the exact test session is expired,
unpaid, and has no subscription. The event and release commit together. This path
passed fixture CI at `bf2521e`; no hosted Stripe lifecycle has been verified.
An intent without a recorded session remains held for reconciliation. Genuine per-user
authentication, hosted durable storage and sandbox API acceptance are outstanding. Do not
ask the owner to create a customer manually or enable checkout yet.

Do not change Render settings or deploy now. After genuine account authentication,
approved isolated durable storage and owner-approved TEST deployment exist, set
STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET server-side in that same sandbox;
never send values through chat. Set the two known IDs in STRIPE_TEST_PRICE_PRO and
STRIPE_TEST_PRICE_STUDIO and pin STRIPE_TEST_RETURN_ORIGIN to the approved HTTPS
origin. No publishable key is needed. The default profile remains disconnected.

Immediate prorated upgrades, period-end downgrades and portal cancellation settings
are **NOT_IMPLEMENTED / NOT_VERIFIED**. The existing portal session creator does
not prove these behaviours. Add SDK-validated lifecycle operations and durable
scheduled-change/reconciliation tests, then verify genuine sandbox invoices and
webhooks before claiming acceptance. Existing signed failure/renewal fixture tests
are partial evidence only. Free Research requires no card; Enterprise/API remains
contact-sales planning. No public prices or real checkout are approved here.

## Webhook setup — only after approved connected TEST candidate

The expected route is /api/billing/stripe-webhook. It is not a promise that the
currently deployed gateway implements/accepts it. After account/store work and
explicit deployment approval, verify that exact test service/revision first.

Stripe Dashboard → correct Sandbox → Workbench → Webhooks / Create event
 destination → Your account → **Snapshot**, not Thin → select API version matching
 installed SDK's observed Stripe.API_VERSION → select only implemented events:

- checkout.session.completed / expired
- customer.subscription.created / updated / deleted / paused / resumed
- invoice.paid / payment_failed / payment_action_required

Use the approved HTTPS test origin plus /api/billing/stripe-webhook. Store the
signing secret in STRIPE_WEBHOOK_SECRET on that approved test backend only. This
route bypasses the website's Basic prompt solely to verify Stripe's mandatory
signature; all customer routes retain website auth plus trusted per-user mapping.
Missing/invalid signatures, altered raw bytes, live events, bad snapshot version,
wrong customer/price and conflicting event identities fail closed. Max64KiB body,
5-second socket/SDK timeouts, no SDK retry loop, bounded checkout concurrency and
per-user cooldown. No raw event bodies, email, keys or provider responses logged.

## Implemented offline flow and tests

- POST /api/billing/checkout: authenticated server customer, exact origin, strict
  plan-only body, fixed server Price IDs, test recurring EUR monthly validation,
  SDK idempotency key and trusted Stripe-hosted response URL. Known subscriptions
  require portal/reconciliation rather than creating duplicate subscriptions. No access grant.
- POST /api/billing/portal: mapped customer and trusted return only.
- GET /api/billing/account and /invoices: own customer, test records only.
- Signed raw webhook: reconcile current test subscription and expanded latest
  invoice; only active, paid, allowed-price, unexpired state grants fixture tier.
  Trial/incomplete/past_due/unpaid/paused/canceled/unknown state holds it. Renewal
  and failed payment tested. Cancel-at-period-end remains bounded by paid expiry.
- Event ID/digest and entitlement commit in one SQLite transaction. Duplicate
  delivery/restart is idempotent; stale event timestamps cannot restore revoked
  access, equal-time conflicting state holds, failed write rolls back both rows.
- After 300 seconds, a sandbox account read can revalidate an existing paid
  period with one coalesced Stripe subscription lookup. The subscription, owner,
  tier and paid period must still match. Only a signed webhook can grant or
  change access, and a concurrent webhook wins over an older read. Failed
  revalidation displays Free Research. Usage events remain internal counters.

124 local Node checks passed, including6 new SDK/real HTTP server/real SQLite
fixture tests. Covered raw signature/tampering, live and malformed price rejection,
auth/origin/body spoofing, return-without-access, parallel duplicate, restart,
renewal/failure/cancellation/stale/equal-time events, rollback and usage replay.
Current CI must pass before any candidate recommendation. No online Stripe test
card was used; after approved hosted setup use Stripe's official test-payment
method instructions only, never real cards. Real API verification is still pending.

## Eligibility, VAT and legal gates before live

Stripe's restricted-business policy specifically covers crypto exchanges/wallets
and some financial services. Whether AI Meme Radar's actual evidence/data SaaS
service is eligible is **NOT_CONFIRMED**. Sandbox registration/products do not
prove acceptance. Owner must describe the real current service truthfully to
Stripe and obtain any required approval before live payments; do not disguise
crypto research, promise returns or include unapproved execution/custody/fundraising.
No support message was sent automatically.

Spain/EU VAT registration/place-of-supply, consumer subscription/withdrawal and
cancellation/refund terms, tax-inclusive/exclusive presentation, invoicing and
privacy/account retention need review with a qualified adviser. automatic_tax=false
is owner-selected sandbox configuration only; it is not legal/tax clearance or a
production decision. Redistribution licences and unit economics also remain gates.

Primary references checked30November2026:
- https://docs.stripe.com/api/checkout/sessions/create
- https://docs.stripe.com/webhooks
- https://docs.stripe.com/billing/subscriptions/webhooks
- https://docs.stripe.com/tax/checkout
- https://stripe.com/legal/restricted-businesses

## Files and rollback

[stripe-sandbox.cjs](stripe-sandbox.cjs),
[stripe-fixture-store.cjs](stripe-fixture-store.cjs),
[test-stripe-sandbox.cjs](test-stripe-sandbox.cjs),
[COMMERCIAL_ACCESS_DRAFT.md](COMMERCIAL_ACCESS_DRAFT.md).
Existing server receives optional adapter; dependency is pinned and installed in
CI without lifecycle scripts. No public payment UI, prices or enquiries were added.
No deployment occurred. Current hosted rollback remains owner-confirmed gateway
bb4d0c8 / Radar dc11725; keep suspended private production worker untouched.

## 1 December offline amount and expiry acceptance

Owner-supplied sandbox mapping (not a public/live offer):

| Tier | Owner Price ID | Expected EUR cents/month |
| --- | --- | --- |
| Pro | price_1UhYv2Jh5JveNmI3oOW5K7OW | 1999 |
| Studio | price_1UhYyoJh5JveNmI31KNMz57q | 4999 |

The same expected amount is checked before SDK Checkout creation and when granting
server-side fixture entitlements from a signed event plus canonical subscription.
Wrong amounts/types/inactive prices hold access; no redirect grants it. Offline
SDK transport/real HTTP server/isolated SQLite tests cover both allowlisted plans,
wrong amounts, paid Studio reconciliation, mismatched-amount revocation, and
period-end cancellation access expiring exactly at paid period end across restart.
This verifies reconciliation only: initiating immediate prorated upgrades and
period-end downgrade/cancellation operations remains NOT_IMPLEMENTED.

No Stripe API, RPC or Alchemy call was made. Existing desktop/mobile source6530fd0
and its screenshots/interaction CI are preserved; no new hosted or device
acceptance is claimed for billing. Trusted per-user authentication, approved
isolated durable hosted storage, Checkout-created customer binding and genuine
sandbox lifecycle verification remain engineering/integration gates. No new owner
setup request is justified before those gates are implemented.

## 1 December evening — concurrent internal usage acceptance

recordUsage now performs duplicate/conflict detection and insertion inside one
BEGIN IMMEDIATE transaction, with a bounded2-second SQLite busy timeout. Two
actual Node worker threads opening separate connections to the same disposable
fixture database race the same usage event: exactly one records it, the other
returns idempotent false; restart/replay keeps one unit. A conflicting quantity
rolls back without poisoning the next distinct event. Eight focused SDK/HTTP/SQLite
checks pass. These are INTERNAL usage counters, not Stripe metered billing calls.
No external API or payment occurred. This does not resolve trusted authentication,
hosted isolated durability, Checkout-created customer mapping or prorated/scheduled
plan operations. Existing desktop/mobile interactions are unchanged and reused;
new CI must pass before claiming this source verified. No hosted acceptance.

## Proposed USD catalogue in the sandbox

The hosted TEST gateway still requires trusted individual login and a review-approved
durable isolated billing adapter. A shared review password cannot identify a buyer.
The existing EUR fixtures remain available when the catalogue selector is unset.

Set `RADAR_STRIPE_TEST_CATALOGUE=proposed_usd` in the disposable fixture environment
to exercise the proposed USD catalogue. Provide eight distinct Stripe test Price IDs.
The route validates test mode, amount, USD currency and the exact recurring interval
both before Checkout and before accepting a paid period. The default amounts below
are in dollars. A test amount can be overridden in cents using the corresponding
`STRIPE_TEST_AMOUNT_*` environment variable.

| Proposed plan | Monthly | Annual | Price ID variables |
| --- | ---: | ---: | --- |
| Free Research | $0 | $0 | Account has Free Research without checkout |
| Professional Research | $39 | $390 | `STRIPE_TEST_PRICE_PROFESSIONAL_MONTHLY`, `STRIPE_TEST_PRICE_PROFESSIONAL_ANNUAL` |
| Developer Starter | $49 | $490 | `STRIPE_TEST_PRICE_DEVELOPER_STARTER_MONTHLY`, `STRIPE_TEST_PRICE_DEVELOPER_STARTER_ANNUAL` |
| Developer Pro | $99 | $990 | `STRIPE_TEST_PRICE_DEVELOPER_PRO_MONTHLY`, `STRIPE_TEST_PRICE_DEVELOPER_PRO_ANNUAL` |
| Developer Advanced | $299 | $2,990 | `STRIPE_TEST_PRICE_DEVELOPER_ADVANCED_MONTHLY`, `STRIPE_TEST_PRICE_DEVELOPER_ADVANCED_ANNUAL` |
| Enterprise | From $1,000 | Custom | Quotation and agreement outside self-service checkout |

The fixture exercises hosted Checkout session creation, Customer Portal,
signed webhook reconciliation and monthly/annual terms using intercepted
Stripe SDK traffic. Paid product access remains unverified. Hosted sandbox
acceptance still requires test Prices, real test Checkout and its signed
webhook delivered to the isolated adapter. Portal configuration and actual
upgrade or downgrade behavior require separate hosted verification.
