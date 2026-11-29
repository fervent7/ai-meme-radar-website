# Saved-history retrieval — 29 November 2026

Parent3ee30dea5db3aefbc1cdc416d71553b5f16bf2df; review/verified-research-terminal PR3.

## Evidence and root-cause boundaries

Owner Android screenshot1000072397 shows the running Node gateway and a30second
history retry. Screenshot1000072396 shows exact CAKE pool
0x7f51c8aaa6b0599abd16674e2b17fec7a9f674a1. The handoff string omitted one 'a'
and is only39hex characters; it must never be padded or silently substituted.
CAKE token0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82.
Owner reports85 SQL observations on Pool1 and11 on Pool3. These are owner evidence,
not a newly executed authenticated database/API acceptance result.

The Node resource now EXISTS per owner context:
https://ai-meme-radar-research-gateway-test.onrender.com (owner-reported3ee30de).
The prior proposal/nonexistence blocker is superseded; do not ask to create it again.
This run's one unauthenticated /healthz attempt timed out without a response.
No configured runtime credentials/database access were available to this executor;
this does not imply missing deployed secrets. Deployed Radar revision was not freshly
verified. Last owner-supplied deployment34132e6 is historical, not assumed current.

Code3ee30de has no local history throttle. Browser30s can mean upstream HTTP429
with a missing Retry-After; an edge before the gateway can also return429. Review
risk-history handler has no explicit429 and does not call Gecko. No actual authenticated
response headers/log correlation were captured here, so edge vs application remains
UNATTRIBUTED. Do not diagnose Gecko, RPC cap or database failure from the retry label.

## Implemented

- Shared bounded raw history transport: exact upstream, two simultaneous requests,
  same-token coalescing across pool index/selection, three-second original-byte cache,
  max32 entries/1MiB each; no automatic network retries. Shared cooldown honors
  Retry-After including HTTP dates; no repeat physical request during cooldown.
- Server-generated request UUID, safe status/origin/revision-only logs/diagnostics.
  GATEWAY_COOLDOWN and GATEWAY_BUDGET are distinct from UPSTREAM_UNATTRIBUTED.
  RADAR_APPLICATION requires the backend to echo the generated correlation and its
  application marker; an old/unmarked backend is not labelled an edge conclusively.
- Authenticated /api/radar/history-pools validates saved identity and each returned
  pool. Counts are RETURNED WINDOW counts, not total SQL counts or current evidence.
- Research Terminal “Open saved history” works independently of market refresh,
  automatically loads a saved pool and exposes exact-pool selection. Deep links with
  source=saved&chain=...&address=...&pool=... do not request market data. Missing exact
  requested pool never falls back to another. Original dates/unknowns remain.
- Existing manual history retry now displays safe correlation/origin on429.

108 Node tests passed locally. New CAKE-address fixtures are explicitly SYNTHETIC,
not85 genuine observations. New360/390/1440 browser selection test runs in CI and
labels its screenshots as synthetic. Existing wider browser suite retained.
Genuine CAKE85-record retrieval: NOT_RUN_AUTHENTICATED_ACCESS_UNAVAILABLE.
No hosted before/after availability improvement is claimed before deployment.

## Next approval gate and Android verification (do not repeat unchanged tests)

Keep current3ee30de test deployment as rollback. No automatic deployment performed.
After both review candidates pass CI and owner approves TEST deployment, deploy only
this existing Node gateway's pinned website candidate, using its existing npm ci /
npm start settings and existing server-only credentials. Radar marker/read-only
restore candidate separately requires review/test deployment approval; never deploy
one repository by changing the other or change production database/schema/settings.

Then ONE exact CAKE source=saved deep-link check may establish actual returned pool,
original timestamps and diagnostics. A bounded window may return12 records rather
than all85. If429 persists, retain HTTP status, Retry-After, X-Radar-History-Hop,
X-Radar-Request-Id, gateway revision and backend revision (no keys/cookies/authheaders).
Correlate the UUID with the sanitized application log. If application marker is absent,
first verify actual deployed Radar revision; do not blame provider metadata or retry
repeatedly. No owner scan or paid provider setup is needed for saved-history reading.

Full launch-critical genuine intelligence and private auto-trading remain NOT_READY.
This run changed review code only; no deployment/restart/DB mutation/paid call/signing.

Security correction: initial run46278934844 reported2 generic-api-key findings.
Pinned Gitleaks8.24.3 independently reproduced them at check-saved-history-browser.py:5
and test-history-transport.cjs:5: public CAKE asset addresses labelled TOKEN/token.
Clarified ASSET_ADDRESS/assetAddress variable names; no address/value, credential,
allowlist, suppression or scanner rule changed. Clean pinned local rescan passed.

Browser correction: initial run46278934832 identified two identically labelled
history buttons after a market search also auto-opened the independent saved view.
Removed the market-search coupling: Open saved history and source=saved links own
the independent saved context and still auto-load their exact selected pool. Market
search alone retains its existing single manual history panel. No assertion was
removed or made less strict.

Additional bounded reliability correction: both history interfaces now honor HTTP-date
Retry-After even when429 is returned before the Node gateway. A90second header is
not reduced to30seconds; the regression confirms no second request after35seconds.
Independent lookups capture their own abort controller and reject malformed preferred
pools before requesting data. No automatic retry loop was introduced.

Browser run46279219955 passed the full existing8route/11viewport flow, then the
new test's broad article locator matched nested evidence articles. Scoped that
assertion to the selected outer research-pool card; retained the assertion that
the old pool timestamp is absent after switching pools. This is a test selector
correction, not evidence of a hosted or provider failure.
