# Developer Portal — 2 December 2026

Review implementation, not deployed and not a public developer API launch.
Developers now has its own six-group navigation destination, developers.html.
Research's saved workbench links the exact chain/token/pool into the builder.
Editing or loading the page sends no request. One explicit saved GET uses the
existing authenticated website gateway and shared history cache/cooldown; it
introduces no backend/provider endpoint or credential field. Public versioned
API keys, per-user entitlement/metering and delivery guarantees stay unavailable.

The builder accepts only five existing research chains and complete token/pool
addresses, constructs only /api/radar/history, preserves Solana case and canonical
EVM identity, and shows a local request preview. Browser output is an allowlist
of normalized saved source/time/liquidity/volume/holder fields. Zero is preserved;
unavailable remains null. Holder clocks are separate. Diagnostics, raw error bodies
and unknown fields are dropped. Requested scope is not independent identity proof.
No transaction or PVI authority is issued. Editing clears prior output and aborts
stale requests. One in-flight GET, 8-second timeout, 128KiB/24-row preview and
Retry-After cooldown have no automatic retry/fallback/market refresh.

Local full147 Node tests PASS, including actual authenticated gateway -> isolated
saved fixture -> response projection, anonymous/method denial, bounded malformed
response, exact chain/pool distinction, unknown/zero and arbitrary-field removal.
Dedicated browser CI exercises all7 requested widths, actual layout geometry,
keyboard submit, exact Research-workbench link handoff, output clearing and429
cooldown with external traffic blocked. It captures successful and held review-page
screenshots with a synthetic-evidence banner. Browser evidence must be inspected
at the exact commit; local syntax/Node tests alone are not browser acceptance.

Inventory is10/14 review interface representation, target13/14 NOT met. Missing
complete dedicated holder distribution/growth, liquidity depth/flows, risk findings
and future trading/token workspace remain honestly uncounted. No genuine hosted
scanner/holder/buyer/Wallet DNA/security/PVI/alert/commercial launch gate is closed.
Stripe remains disconnected pending trusted per-user auth and isolated durable
hosting/genuine sandbox lifecycle; no keys, checkout or payments used here.

Bot priority was attempted first: default non-Alchemy HTTP transport is now held
until runtime authority binding, in addition to the Alchemy pause. Full custom
caller/fork transport coverage and approved durable isolated authority/external
witness store remain open; see private bot PR22. No RPC, provider request,
production DB/config mutation, restart, merge/deploy, signing/trading, payment,
external message or schedule change occurred. Existing hosted CAKE acceptance is
retained and not repeated. Public/full platform launch remains NO_GO.
