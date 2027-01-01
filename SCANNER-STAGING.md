# Public scanner route staging

This adapter is a release candidate. Keep the existing private TEST gateway behind its login. Do not mount that server for anonymous traffic.

Deploy only after approval and validation of the destination engine. The anonymous API artifact consists of `scanner-market-only.cjs`, `public-market-gateway.cjs`, and `unified-search.js`. It needs a Node runtime with native fetch. Mount the exported `scannerMarketOnly({origin,endpoint,key})` handler on exactly `GET /api/public/market` behind the same HTTPS host as the static assets. Preserve the requested host. The server-side endpoint must be the approved HTTPS engine's `/api/research/public-market` route. The dedicated key must never be embedded in the static site. Configure no research, payment, developer or trading credentials on this adapter. Do not publish the source directory.

Reject all other paths at the proxy. The handler itself rejects private paths, credential headers, foreign origins, unsupported methods and known TEST hostnames. An allowlisted destination and egress restrictions remain deployment responsibilities. The provider-facing service must enforce cross-worker admission using a private store. The TEST database is never a production dependency. Confirm anonymous access, denial of private paths, retry headers, restart limits, mobile layout and preservation of the historical dashboard and analytics before release.

Roll back by removing the new route and restoring the owner-approved static baseline. No scanner migration should delete historical research observations.
