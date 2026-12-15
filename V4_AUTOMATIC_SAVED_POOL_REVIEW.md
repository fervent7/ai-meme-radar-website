# V4 address-only saved research

Scope: existing website review branch and isolated website review TEST service only.

The V4 Research Terminal accepts one token contract address. Its saved-target
lookup preserves every returned pool internally. A pure selector excludes held
records and chooses the highest available historical, provider-reported saved
liquidity within one chain. Ties use the latest saved metadata time and then the
pool identifier. When liquidity is unknown, the latest eligible saved context is
used with an explicit unavailable-ranking disclosure. This is not a current
liquidity measurement or an executable-route recommendation.

The selected identity is passed to the existing authenticated history reader.
No indexed discovery or blockchain RPC call is required. Multiple matching
networks require network disambiguation; histories are never merged across
chains. Exact report bookmarks retain their identity and never silently switch
to another pool. Held, missing, unavailable and rate-limited evidence remain
distinct states. The existing bounded lookup and cooldown protections remain.

The V4 terminal removes the manual pool selector, visible pool list and second
fictional ticker/contract search field. Pool provenance remains available in
the existing saved-evidence audit details. Legacy workspaces retain their
existing behavior. No pool records, backend tables or configuration are changed.

Verification:

- `node --test test-*.cjs`: complete offline regression suite.
- `test-automatic-saved-pool.cjs`: ranking, held records, unknown versus zero,
  identity preservation, network ambiguity and immutable retained targets.
- `python check-v4-auto-pool-browser.py`: synthetic authenticated saved history
  through the real website gateway at 320, 390, 430, 768, 1366, 1440 and 1920 px;
  touch/keyboard submission, automatic exact history retrieval, no manual pool
  selector, no pool columns, no page overflow, readable minimum-width table cells,
  keyboard-scrollable mobile history, held/network gates and no
  external requests. Screenshots and JSON report are CI artifacts.
- Existing hosted regression/browser/security jobs remain required.

Synthetic browser tests do not establish genuine hosted database acceptance.
After TEST deployment, verify `/healthz` against the tested commit, then check
the authenticated V4 terminal with an existing saved token. Do not start a fresh
scan or infer missing holder/buyer data. Physical Android acceptance is separate
from Chromium touch/viewport emulation.
