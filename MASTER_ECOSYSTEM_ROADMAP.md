# AI Meme Radar — Unified Master Ecosystem Roadmap

**Research Before Risk**  
**Evidence baseline: 13 November 2026**

AI Meme Radar provides multichain research with traceable evidence, clear limits
on what has been verified and an Android-friendly research terminal. Extend the
existing backend, providers and website in review branches and test environments.

## How the plans fit together

The OTC + Programmable roadmap supplies the implementation backlog. Living
Ecosystem Roadmap V2 supplies the long-term product horizon and the criteria
for advancing ideas into development. The two strategic proposals add
Conditional Research-Triggered Agents, institutional liquidity research,
multichain security and wallet analytics, developer feeds, and sustainable
service development. The four phases below organize those commitments.
The original plans remain available as references.

- OTC + Programmable Ecosystem Roadmap, 11 November 2026
- [Development plan and Living Ecosystem Roadmap V2](https://github.com/fervent7/ai-meme-radar/blob/364dbbf1f11de61f215cd0de26198af68ce81875/ECOSYSTEM_DEVELOPMENT_PLAN.md)
- [Programmable research design](https://github.com/fervent7/ai-meme-radar/blob/364dbbf1f11de61f215cd0de26198af68ce81875/PROGRAMMABLE_RESEARCH.md)

Implementation and passing tests establish review evidence. A hosted test
milestone requires observed behavior on the named service. Public availability
requires its own deployment evidence.

## 1. Core Intelligence Foundation

| Status | Implementation or milestone | Dependency or acceptance evidence |
| --- | --- | --- |
| Existing | Radar discovery and source-attributed market research. The website can display indexed pools, trading activity and reported liquidity. | Confirm provider coverage for Solana, BSC, Base and Ethereum by metric and preserve exact chain, token and pool identity. |
| Verified backend baseline | Whale Pad has two distinct Helius holder observations for the same Solana pool, 75 to 75 wallets, unchanged, 0%. | Display the original holder timestamps and the verified holder trend separately from unverified buyer growth on Android. |
| Review and CI | Cached backend research, history recovery and the website's authenticated history gateway. Tests cover timestamp precision, conflicting observations and unavailable evidence. | Verify hosted authentication and the same exact pool's saved history and rule result before and after a confirmed test-service restart. |
| Active development | Expand multichain security research, holder concentration, liquidity-change monitoring and provider reliability. | Verify sources, original timestamps and evidence for privileges, transfers and liquidity changes. Preserve missing or stale states and measure request budgets. |
| Blocked checks | Hosted Render and Supabase read-back, Android acceptance, and authenticated dRPC/Ankr comparison. Alchemy BNB Mainnet HTTP 429 is tracked separately in support ticket #27193. | Authorized test access, a verified deployed revision and bounded provider tests once credentials are available. |

Primary deliverable is the existing website reading verified persisted Radar
research over an authenticated server-side route. Compare market, holder and
buyer evidence separately. Use Solana wallet counts with the documented source
and scope. Treat missing evidence as unavailable. Prioritize test-service
verification, persistence, provider limits and Android usability before new
user-facing modules.

[Backend review](https://github.com/fervent7/ai-meme-radar/pull/1) ·
[Backend CI](https://github.com/fervent7/ai-meme-radar/actions/runs/43318324109) ·
[Website review](https://github.com/fervent7/ai-meme-radar-website/pull/3) ·
[Website history CI baseline](https://github.com/fervent7/ai-meme-radar-website/actions/runs/43400335997) ·
[Provider evaluation](https://github.com/fervent7/ai-meme-radar/pull/2)

## 2. Programmable Intelligence and Developer Services

- **In testing.** An authenticated rule preview evaluates cached exact-pool
  evidence. The owner-scoped rule store has local version, quota and
  deduplication tests. Hosted evaluation against restored history remains open.
- **Next.** Add trusted per-user identity, durable rule storage and evaluation
  history before scheduling. Conditional Research-Triggered Agents can evaluate
  user-defined research conditions and produce explanations, watchlist events or
  research alerts. Require source evidence, freshness, auditability, deduplication
  and authorized recipients before delivery.
- **Planned.** Add wallet concentration and transfer analytics with explicit
  confidence and provenance. Label coordinated-activity signals as hypotheses
  unless the evidence supports a stronger conclusion. Design versioned read-only
  API and feed contracts, scopes and quotas. Developer services remain gated on
  access controls, stable schemas, documentation and measured operational capacity.

## 3. Advanced Liquidity and Institutional Research

- **Existing evidence.** Token reports display provider-reported pool liquidity,
  volume and balances where available. Indicative route research is in testing.
- **Next.** Validate size-specific indicative quotes, liquidity and depth changes,
  route coverage, fees, price impact, slippage and quote age. Keep exact asset
  units and distinguish reported pool balances from executable depth. Add
  evidence-backed block-transfer and thin-liquidity research.
- **Future concepts.** Institutional research reports, OTC venue and block-trade
  intelligence, and feasibility studies for vetted research rooms. Any RFQ
  matching, order routing, escrow, custody or transaction facilitation requires
  separate authorization and product, security and applicable legal review.

## 4. Sustainable Ecosystem Evolution

- **Existing.** The website hosts research, roadmap, documentation and community
  navigation. Community feedback can help prioritize extensions.
- **Future.** Consider professional workspaces, portfolio research, partnerships,
  membership tiers and supported developer services after verified utilities and
  demonstrated demand. Require secure entitlements, operational support and
  sustainable service economics before proposing paid services.
- **Later review.** Consider token utility only after a working platform, real
  users, a sustainable model and a separate feasibility, security and legal
  review. Token issuance, paid services and any public trading integration
  require separate authorization. The Personal BSC Auto-Trader stays in its own
  repository and deployment.

### Wallet & Portfolio and Automated Trading — Planned — Not Available Yet

The roadmap links to both future areas from the shared navigation. The six
research and community pages remain the current site. The first wallet and
execution network is BNB Smart Chain. The independent Personal BSC Auto-Trader
is intended to evolve into a multichain engine supporting Solana, Base and
Ethereum in later, separately verified releases. Its repository, runtime and
release process remain independent.

| Interface | Future responsibilities |
| --- | --- |
| Wallet authentication | Chain-tagged address identity and proof of control using an expiring, single-use challenge scoped to the website origin. A session authenticates the user. Seed phrases and private keys never enter the website. |
| Portfolio reads | Separately consented balances, holdings, transaction history and performance. Preserve chain, asset, units, source, observation time and valuation provenance. |
| Strategy and risk | Network-independent inputs and outputs for allocation, concurrent positions, exposure, gas reserves, trailing-stop settings and emergency stop. Settings create versioned policy records. |
| Chain adapters | Network-specific wallet identity, address validation, routing, signing, native fees or gas, transaction submission and finality. Use explicit chain and asset identifiers throughout. |
| Execution service | The independent engine owns credentials, permission enforcement, idempotency, submission, confirmation, reconciliation and append-only execution logs. The website can present previews and request status through a versioned, scoped service interface. |
| Delegated permissions | Explicit, separately granted consent scoped to wallet, chain, allowed operations, spending and expiry. Revocation and emergency stop block further submissions. Record permission changes and order outcomes in an audit trail. |

Research alerts remain in the research service. A research result can be
reviewed by a user as evidence. Alert delivery confers no execution permission.
Connecting a wallet also grants no execution permission. The website will show
execution status, transaction previews, current permissions and audit history
once the independent engine and its integration pass security and end-to-end
verification and live use is separately approved. Each additional network
requires its own adapter and verification. This review introduces navigation
and documentation only.

## Verification addendum — 23 November 2026

Website review remains source-tested; authenticated hosted history, exact deployed
revision and physical Android acceptance are still HOLD. No new deployment is
established by this document.

The separate Personal BSC Auto-Trader has [signed disposable V3 receipt evidence](https://github.com/fervent7/personal-bsc-auto-trader/actions/runs/45228671174),
including sequential Transfer/tax/gas accounting and restart recovery. Its
scanner assertions and monitor prices in that artifact are synthetic/controlled,
so this is SIGNED_FORK partial proof, not autonomous scanner-to-exit acceptance.
The user's manual AIN transaction remains MANUAL_MAINNET and is not a bot trade.

[Review 8a52ec8](https://github.com/fervent7/personal-bsc-auto-trader/commit/8a52ec86a462583296e1be12bfb89c8e3e101276)
adds a bounded one-seed fresh normal-scanner capture alternative to inaccessible
retained TEST files. [Source CI](https://github.com/fervent7/personal-bsc-auto-trader/actions/runs/45238846526)
passed 1,143 tests. Genuine capture has NOT RUN; missing holder/security evidence
is not fabricated, and its read-only preview/cassette never authorizes trading.
See the [precise engineering handoff](https://github.com/fervent7/personal-bsc-auto-trader/blob/8a52ec86a462583296e1be12bfb89c8e3e101276/HOURLY_ACCEPTANCE_HANDOFF.md).

The independent engine's graduation sequence is: same genuine candidate through
an adversarial isolated fork and actual monitor decisions; at least 24 hours of
read-only mainnet shadow evidence; then a separately approved limited canary.
These gates are planned/blocked, not passed. Forks do not reproduce real mempool
conditions, and read-only calls cannot prove settlement or MEV protection.
Production personal-bsc-auto-trader remains user-suspended. Website wallet and
trading integration remains NOT AVAILABLE. No deployment, activation, provider
retry, new credential, paid service or token issuance is introduced here.

## Interfaces and sequencing

| Boundary | Minimum design contract |
| --- | --- |
| Evidence | Chain, token and pool identity, metric value and unit, provider, original observation time, verification and freshness state. Preserve the existing record shape as the source of truth. |
| Evaluation | Exact-pool evidence input, rule version, reason, evidence references and evaluation time. Cached preview precedes scheduled evaluations. |
| Research notifications | A separate delivery interface with consent, deduplication and audit history. Research agents have no execution capability. |
| Liquidity research | Trade size and units, indicative quote, fee and impact fields, provider, timestamp and explicit unavailable states. |
| Developer access | Versioned read-only contracts and scoped authorization. Paid access and external integrations remain future decisions. |

Near term, finish the authorized test deployment and authenticated restart
read-back. Use the saved Whale Pad report to verify both labels and original
timestamps across phone, tablet and desktop layouts. Continue offline regression work while hosted access or
provider evidence is pending. Keep the approved branding and existing research
interface in place. Preserve the working public service and release only from
verified evidence.

**Research Before Risk**

## Parallel work on public discovery

Maintain the [organic discovery and editorial plan](ORGANIC_DISCOVERY.md) alongside core intelligence work. Keep public methods, local tools and documentation in the informational build. Apply crawler exclusions and authentication separately to TEST. Validate metadata, sitemap coverage, accessibility and page weight in website CI. Search ownership and submissions follow public release approval. No search milestone changes holder, liquidity, buyer, monitoring or PVI acceptance requirements.
