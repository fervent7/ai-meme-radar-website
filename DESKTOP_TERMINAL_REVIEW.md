# Desktop and mobile research parity — 1 December 2026

Review implementation, not deployed. Full intelligence launch remains NO_GO.

The Research Terminal now uses a persistent navigation rail and separate sticky
search/control column at desktop widths >=1280px. View/context controls and evidence
occupy the larger second column. Tablet/mobile retain the same controls and exact
chain/token/pool context in a stacked layout. Desktop widths>=1440 place the saved chart
and scrollable evidence table side by side. Existing official assets, six navigation
groups, wallet graph, source-clock/freshness policies, authentication and disabled
billing/alert boundaries are reused. No new provider or backend route is added.

Screenshot review moved the workbench ahead of legacy evidence panels, with a
progressive exact-scope inspector and larger chart labels. All original warnings
and evidence remain below; no records or unknown states were removed.

A saved-evidence workbench renders only the existing normalized authenticated
history (maximum24 records): attributed reported-liquidity or five-minute-volume
points at original market times, a zero baseline, numeric sortable columns, missing
values last in both directions, available-metric filtering and keyboard-selectable
original observation details. Missing/unattributed/invalid values are not plotted;
no interpolation, holder growth, depth, withdrawal or risk conclusion is invented.
Original holder lookup clocks remain separate. Sorting and chart inspection do not
request or refresh evidence. Selected observations retain keyboard focus on redraw.
The exact selected pool passes from the saved evidence audit into Studio, where
missing conditions remain insufficient and alert enablement remains disabled.

## Measurable acceptance

- Desktop1280/1440/1920: assert distinct search/evidence column geometry and sticky
  navigation during scroll, then exercise the complete flow below.
- Tablet768/1024 and mobile360/390: same functionality, no page overflow; wide table
  remains keyboard-focusable and scrolls inside its labelled region.
- Actual authenticated Node gateway, synthetic upstream fixture: deny anonymous
  access; load exact saved target; distinguish100/0/missing; keyboard-sort both
  directions; select an observation and preserve focus; switch chart metric and
  filter; use keyboard Research tabs; switch pool; follow the exact-context Studio
  link; evaluate insufficient evidence; keep alert disabled.
- Assert sorting/inspection/filtering make no new evidence requests. Block all
  external requests. Capture actual review-page screenshots at all7 widths with
  an explicit synthetic-data banner. Existing wallet-graph/proof and saved-history
  browser regressions remain enabled.
- Local139 Node checks passed, including four new meaningful model regressions
  for unknown/zero/provenance, stable numeric sorting and real elapsed-time plot
  geometry and positive sub-cent display. Exact selected market values remain inspectable. Browser acceptance runs in CI; local Chromium is unavailable. Neither
  viewport checks alone nor these synthetic interactions prove genuine hosted
  intelligence, physical Android acceptance or current application connectivity.

## Module evidence, dependency and next action

| Module | Current evidence / acceptance still needed | Next action |
| --- | --- | --- |
| Scanner/network/pool/history | Existing automatic exact-context contracts; owner Nov29 hosted CAKE case retained. New7-device synthetic Research-to-Studio flow; genuine95/100 reliability NOT_RUN | Genuine bounded hosted scanner acceptance after separately approved test deployment |
| Holders/growth | Existing saved endpoint comparison and separate lookup clocks; complete reconciled counts and comparable growth/distribution remain unverified | Obtain complete independently authenticated holder windows; never convert samples to exact counts |
| Wallet DNA/monitoring | Existing saved-link graph/proof inspection retained; new layout reuses same backend and view context | Genuine traceable hosted wallet coverage and continuous/restart acceptance |
| Buyer intelligence | Existing unsafe transfer-as-buyer fallback remains held; signer/table rows do not prove organic buyers | Independently scoped swap/buyer evidence and comparable windows |
| Liquidity/risk | New reported saved-point chart/table, source labels and missing/zero controls; current depth, flow attribution and sellability remain unavailable | Genuine independent reserve/depth/security evidence; no safety conclusion from reported changes |
| Passport/PVI | Existing selected saved dossier retained; no PVI issuance or independent expiry/revocation acceptance | Trusted scoped issuer/expiry/revocation evidence, then hosted inspection |
| Automation Studio | Existing saved-evidence dry-run reached from changed exact pool; no rule persistence/delivery | Durable deduplicated outbox, lease/restart and actual alert acceptance |
| Developer API | Existing authenticated backend/gateway reused without new endpoint; dedicated sandbox/docs incomplete | Versioned developer surface and auth/limits acceptance |
| Commercial | Disabled Stripe fixture foundation unchanged; supplied Price IDs known, manual customer creation unnecessary | Trusted per-user auth, isolated durable-store wiring, Checkout-created customer binding and genuine sandbox lifecycle/proration |
| Private BSC | Current5d7e5eb and CI46536751442 PASS1329 inspected; RPC jobs skipped. Genuine complete holder/security provenance and reachable independent TEST feed still missing | Complete authenticated source boundary before connected scanner-origin fork; no unchanged provider capture or owner action requested |
| Future public execution/token/vaults/expansion | Approved eight-phase roadmap preserved; no new execution/issuance/financial service | Remain future and separately gated |

Dedicated interface representation remains9/14; this increment completes additional
research controls, not additional launch modules. No production/database/config
mutation, merge/deploy, spending, payment, signing, trading or schedule change.
Radar review dd9da41 contract is reused; no backend code change or new genuine
provider evidence in this increment. Existing owner-confirmed hosted rollback is
Radar dc11725 / gateway bb4d0c8. See STRIPE_INTEGRATION_TODO.md and the master roadmap.
