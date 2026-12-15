# V4 fresh research integration

## Accepted baseline

Owner physical Android QA at 17:24–17:26 on 15 December 2026 passed:
one address input, automatic saved liquidity pool selection, and retrieval of
12 historical observations. Those November 19 observations are historical;
loading them did not perform a fresh scan. The saved-only path is preserved.

## Implemented candidate

- Scan Token explicitly POSTs an authenticated, same-origin bounded request to
  the isolated engine. Saved History remains a separate saved-only action.
- Solana is identified by its mint format; EVM requires an explicit network
  context rather than spending requests on multiple chains or guessing.
- The engine's new token-scan path bypasses stale global scanner snapshots and
  reuses its existing market reader, bounded holder reader and history writer.
  No global scanner or watcher is started by this path. Coalescing and 60-second
  replay/backoff prevent repeated clicks from creating repeated measurements.
- The existing risk evaluator is called without manufacturing concentration,
  organic windows or transaction coverage. Missing evidence yields UNVERIFIED;
  dispatch remains disabled and PVI is NOT_ISSUED.
- Reported market liquidity, five-minute volume and transaction counts retain
  their retrieval clock. Holder evidence retains its original Helius clock.
  Growth needs distinct compatible verified observations. Unique buyers, wallet
  DNA, liquidity events and contract safety cannot be inferred from market data.
- Existing saved on-chain evidence remains inspectable for the scanned pool;
  it is not promoted to live evidence by a fresh market observation.
- V4 multipage navigation and desktop research columns remain. Header sizing,
  table headings and readable UTC labels receive targeted fixes only. Original
  timestamps remain in time attributes, titles and expandable provenance.

## Verification and release gates

Offline and browser fixtures are synthetic and explicitly labeled. Required
checks include saved-only zero-scan behavior, same-origin/auth checks, fixed
engine destination, stale/identity/positive-alert rejection, 1440×900 and
1920×1080 columns, responsive Android, no page overflow and no external calls.

The engine endpoint must be deployed to the isolated Radar TEST service before
the website can obtain genuine fresh observations. A missing route is shown as
unavailable; historical rows are never passed off as a fresh scan. Hosted
authenticated acceptance and real provider usage must be recorded separately.

No positive eleven-window organic-volume sequence, fresh unique-buyer producer,
live wallet tracing, verified liquidity withdrawal, security clearance, external
Telegram delivery or PVI issuance is established by this candidate. These remain
functional launch blockers pending genuine compatible evidence. No production,
paid infrastructure, frozen PostgreSQL implementation or Auto-Trader changes.
