# Read-only connectivity candidate — 29 November 2026

Parent: c61744ceb2b8f5a74689158bfd4bcc97a3c97d60, PR3 review/verified-research-terminal.
No deployment or Render configuration change was made by this run.

## Actual access evidence

Owner deployed the STATIC ai-meme-radar-website-test at c61744c, 10:12:39 Spain.
Four bounded HTTP diagnostics at 11:21–11:23 UTC are retained under evidence/2026-11-29-access.
Homepage 200 (6.218s), config.js 200 (4.875s), same-origin
/api/radar/history 404 (6.387s), separate unauthenticated verify-test
/api/research/snapshot timed out without a response (13.271s).
The deployed config points to production Radar. No production status endpoint was called.
A timeout is not evidence of 429, a missing key or a provider billing block.

Verified earliest website integration boundary: static hosting does not execute the Node
authenticated gateway. Changing a BSC RPC secret cannot correct that 404.

## Implemented and locally tested

Same-origin GET /api/radar/snapshot, fixed verify-test upstream, website Basic auth
before any backend request, server-only backend key, redirect rejection, bounded body
and deadline, shared concurrent request and three-second cache. Retry-After cooldown
does not create automatic retries. Cached age is recomputed from the original timestamp.
Invalid/future dates, expired snapshots, malformed/oversized evidence are withheld.
Token metadata never becomes verified holder, liquidity, security or trading clearance.
The static homepage makes zero automatic Radar calls; Node configuration explicitly
enables the cached route. The homepage no longer calls scanning /api/status.

103 Node tests passed locally. New fixtures are regression tests, not genuine scanner
acceptance. Browser fixture now uses the cached route and rejects /api/status calls.
Local screenshots NOT_RUN: Chromium executable unavailable. CI browser evidence pending.
Existing official assets and all six navigation groups are preserved. Interface inventory
remains 7/14; this fixes connectivity plumbing, not genuine intelligence readiness.

## Proposed test resource — owner approval required

ai-meme-radar-research-gateway-test is a PROPOSED new Node web service, not an existing
verified service. Do not change either production service or the working static preview.
Only proceed if a free service is available; no paid upgrade is authorized.

After owner approval, Android Render steps:
1. New → Web Service → existing website repository; select this review branch and the
   reviewed candidate commit. Disable auto deploy; verify exact commit before deployment.
2. Runtime Node; build npm ci; start npm start; health path /healthz.
3. Server environment only: RADAR_WEBSITE_TEST_PASSWORD (distinct website password)
   and RADAR_TEST_ACCESS_KEY (existing verify-test access key). Never put either in
   config.js, a URL, GitHub source or ChatGPT. Do not change the Radar service key.
4. Open generated service URL in Chrome. Sign in as reviewer with the website password.
5. Check /healthz reports the pinned revision; homepage must show either original scan
   time or an explicit EMPTY/STALE/AUTH/TIMEOUT state. Open an exact-token research result
   and its saved evidence. Send back URL, revision and a redacted status screenshot;
   never passwords or keys.

No such service has been created. No owner RPC setup is required by the known static
404. Backend availability/auth/route deployment still need genuine hosted verification;
a functioning gateway does not create missing scanner, holder or security observations.
Rollback: stop/remove only the newly approved test resource or redeploy its previously
reviewed commit. Existing static c61744c (previous 7e7d741) and production remain unchanged.

## Release decision

Full research product and private autonomous bot NOT_READY. December1 is a target,
not acceptance. Functional hosted auth, genuine research/source freshness and remaining
critical intelligence evidence must pass before proposing a research release. An initial
informational release would be narrower and requires separate owner approval.
