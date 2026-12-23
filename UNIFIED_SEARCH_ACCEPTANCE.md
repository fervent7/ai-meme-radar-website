# Unified address research — 29 November 2026

Parent bb4d0c88a07e2fd1f0367f70912eb31467c36fc0; review/verified-research-terminal PR3.

## Preserved genuine hosted milestone

OWNER_ANDROID_ACCEPTANCE: Radar dc11725 deployed17:54 Spain and existing Node gateway
bb4d0c8 deployed17:57. At18:04 Spain CAKE BSC asset
0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82 / pool
0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1 automatically loaded saved observations.
Original DexScreener time2026-11-29T14:23:38UTC, liquidity4652319.47USD and five-minute
volume289.38 were displayed. No429 on this attempt. Holder count unavailable, trend
insufficient, buyer growth unverified. This case PASSED; root cause and sustained
availability remain unverified. No unchanged hosted CAKE request was repeated.

## Review implementation

Research token now combines one bounded indexed address query and authenticated
saved-target metadata. All networks discovers matching chains; ambiguous EVM bytes
require explicit chain choice before any saved pool is selected. Within that chain,
pools rank by available reported liquidity with INDEXED_REPORTED / HISTORICAL_SAVED_REPORTED
labels. Unknown is null, not0. Exact chain/asset/pool keys and Solana case are retained.
One selected evidence context feeds the existing research tabs without duplicate history
panels. Market refresh does not replace saved evidence. Manual network override remains.

Open saved history remains independent, supports All networks, and pauses market polling.
Saved-only mode performs zero indexed-provider requests. Exact requested pools never fall
back to another. Missing/held/unavailable/cooldown states remain distinct and none clear
security, holders, buyer growth, sellability, passport or trade permission.

Indexed queries share pending responses, five-second cache (max16 bounded1MiB entries),
max2 in flight and Retry-After cooldown; no automatic retries. Shared saved transport
retains its own existing budget/cache/cooldown. Normal All search uses one indexed
query, one saved-target query and at most one selected history query before user changes
selection. Metadata and original dates are not fresh verification. Backend index snapshots
memory/restored records only; no new scanner/provider or database schema changes.

114 local Node checks passed. Focused synthetic Android/browser coverage is added for
ambiguous chains, top-liquidity pool, manual chain choice, saved-only tokens and missing
evidence. Existing wider browser/security suites are retained. Fixture screenshots must
remain explicitly labelled SYNTHETIC_UNIFIED_SEARCH_ONLY.

## Deployment and remaining gates

This is review code only. Existing hosted gateway bb4d0c8 and Radar dc11725 remain the
last owner-confirmed TEST deployments and the rollback pair. All-network saved metadata
requires the paired Radar /api/research/saved-targets candidate; an old backend route404
is labelled unavailable, not empty. No new service/credentials/paid provider are needed.
After CI, any TEST candidate deployment requires separate owner approval. No deploy,
restart, production/config/database mutation, paid call or live execution was performed.

Functional research launch remains NOT_READY. Holder/security independent evidence,
buyer growth, Wallet DNA/PVI service acceptance and sustained hosted scanner reliability
remain separate gates; current interface inventory stays7/14 rather than claiming a new
product from this UX integration. Private BSC bot remains separate and disabled.

Initial CI46301844982 found two integration defects before release: the new saved-target
transport allowlist change was missing from the committed file set (the coalescing test
observed zero upstream calls), and a broad saved-result select rule reduced nested
Wallet DNA controls below48px. Included the exact fixed upstream path and scoped
styles to direct pool/chain controls. Assertions/security gates remain unchanged.
