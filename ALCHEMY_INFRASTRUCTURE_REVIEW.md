# Radar provider controls and proposed trial

Petar Todorov's guidance highlights account-wide CU budgeting, Retry-After,
jittered exponential backoff, static caching, bounded batches, staggered jobs
and event-driven monitoring. Radar Engine and Personal BSC Auto-Trader remain
separate. Any future account-level allowance must reserve headroom for every
app sharing that provider account.

| Area | Radar evidence | Remaining work |
| --- | --- | --- |
| Rate limits | Explicit TEST scan admission, per-target coalescing, a bounded scan deadline, shared DexScreener pacing and provider cooldown. Holder lookups have their own bounded pages, cache, pacing and cooldown. | There is no verified Alchemy account-wide rolling CU admission controller for Radar. Keep the existing Alchemy hold in `rpc_conservation.py` until scope and budget are verified. |
| Retry and failover | The current research market reader honors its provider cooldown. Legacy Solana reads have bounded configured-provider failover. | Preserve explicit-stop behavior for current scans. Before an Alchemy trial, account for every physical attempt, honor Retry-After, jitter only eligible retries, and validate equivalent method and chain before fallback. |
| Cache and batch | Market single-flight retains the original observation timestamp. Explicit TEST scans reuse a current holder cache entry when present. The isolated wallet verification CLI counts physical calls and uses a bounded cache. | Batch only verified-compatible, chain-scoped reads. Charge each subrequest against the budget. Immutable data can be shared only inside its chain and block or version scope. |
| Incremental collection | The wallet research collector stores per-account cursor, page and call budgets in isolated SQLite/PostgreSQL adapters. | Build a durable finalized EVM transfer cursor with block hash, idempotency, reorg reconciliation and an authenticated initial owner baseline before claiming growth. |
| Webhooks and streaming | No Alchemy feed was activated or used for this review. | Stage signature verification, deduplication, bounded queues, finality and gap reconciliation using fixtures. Evaluate narrow EVM filters on Free before considering Solana streaming or PAYG. |

The initial PAYG proposal is a **$20 monthly maximum**, subject to separate
approval after hosted Radar acceptance. Verify the actual account's current
usage rate, included throughput, spend-limit enforcement, notification
behavior and any add-ons in writing or in the Alchemy dashboard first.
At the two publicly documented compute rates of $0.50 and $0.525 per million
CU, $20 buys roughly 38–40 million compute units before other charges.
Treat that as a calculation, not a quote or a guaranteed usage cap.
Keep automatic upgrades, add-ons and billing changes out of this phase.

Sources

- https://www.alchemy.com/docs/reference/throughput
- https://www.alchemy.com/docs/reference/pricing-plans
- https://support.alchemy.com/articles/2300474614-understanding-alchemy-s-pay-as-you-go-billing-model
- https://www.alchemy.com/docs/reference/notify-api-quickstart
- https://docs.dexscreener.com/api/api-terms-and-conditions
- https://legal.alchemy.com/
