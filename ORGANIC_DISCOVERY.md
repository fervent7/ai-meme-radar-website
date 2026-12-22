# AI Meme Radar organic discovery

AI Meme Radar is an independent multichain blockchain intelligence project. Public visitors can read the methodology and calculate changes from their own holder counts. Hosted verification, monitoring, automation, paid access and Passport issuance are outside the public preview. An isolated TEST observation supports a dated finding for one chain and pool. It does not establish public availability or coverage on other chains.

## Release boundaries

| Surface | Discovery policy |
|---|---|
| Approved public domain | Serve only the informational build from the canonical HTTPS origin. The sitemap lists the public pages. The root is canonical for index.html. |
| Static TEST | Build with `DISCOVERY_PROFILE=preview`. All HTML carries noindex and nofollow. robots.txt denies every crawler. No sitemap, ownership tags or IndexNow key is emitted. Keep private data outside this directory. |
| Authenticated review gateway | Require sign-in and send X-Robots-Tag noindex, nofollow. Anonymous robots.txt denies all crawling. The API and review assets stay protected. |
| Engine, accounts and trading | No public links, sitemap entries or discovery submissions. Keep access controls in place. Robots directives cannot protect secrets. |

The local and CI informational build generates a candidate for inspection. Render defaults to preview. A public release requires separate owner approval and an explicit `DISCOVERY_PROFILE=public` on the approved host. Publish from a clean output directory. Verify the SHA and manifest before rollout. Do not copy a public directory over TEST.

## Owner verification after approval

1. Confirm domain control, HTTPS and the preferred host. Check that alternate hosts and index.html resolve consistently to https://aimemeradar.com/ without redirect loops. Verify HTTP 200 on the final homepage, methods.html, research.html, developers.html, robots.txt, sitemap.xml and brand-icon-512.png. Confirm public HTML has no robots meta or response header that blocks indexing. TEST must remain excluded.
2. In [Google Search Console](https://search.google.com/search-console), check for an existing verified property before creating one. Prefer domain verification with the owner-supplied DNS TXT value. For a URL-prefix property the optional build variable `GOOGLE_SITE_VERIFICATION` takes the HTML tag content value only. Keep the chosen proof in place.
3. In [Bing Webmaster Tools](https://www.bing.com/webmasters/), import the verified Google property or use Bing's proof. `BING_SITE_VERIFICATION` takes the msvalidate.01 content value. Neither variable takes an account password or an entire HTML tag.
4. Submit https://aimemeradar.com/sitemap.xml once per verified property. Inspect the root, calculator, guide and schema pages. Compare the selected canonical with the declared URL and inspect actual rendered content. Check the [Schema.org validator](https://validator.schema.org/) and [Google Rich Results Test](https://search.google.com/test/rich-results). A valid graph does not guarantee a rich result.
5. Check the deployed robots rules and CDN/firewall against [OpenAI crawler guidance](https://platform.openai.com/docs/bots). OAI-SearchBot may read public content. This is separate from making a model-training preference. Avoid user-agent-only access exceptions. Check permitted crawler access in logs when available. Search inclusion and citations cannot be guaranteed.
6. For [IndexNow](https://www.indexnow.org/documentation), set a dedicated public verification key through `INDEXNOW_KEY` at build time. Confirm its generated root text file returns exactly the key with HTTP 200. Run `node indexnow-preview.cjs release-candidate methods.html developers.html` for the pages actually changed. This prints JSON locally. Review it against live canonical URLs before authorizing a submission to the IndexNow endpoint. No tool here submits URLs, sends credentials or pings unchanged pages.
7. Test a shared link preview and the keyboard path from skip link to guide and calculator. Check Android on a physical device. Use free PageSpeed Insights and Search Console field reports for real performance. Target p75 LCP at most 2.5 seconds, INP at most 200 ms and CLS at most 0.1. Local byte budgets and emulation do not establish field results.

## Editorial queue

Start with the six sections of methods.html. Publish a dedicated follow-up only when it answers a distinct question with reproducible evidence. Link each follow-up to the relevant method and developer schema. Add its canonical URL to the public build only after review.

| Search question | Evidence and format | Next reader action |
|---|---|---|
| How does Wallet DNA connect accounts? | Annotated transfer timeline showing account, owner, signer and unresolved attribution | Check owner changes at the transfer slot |
| Why can verified holder growth be negative? | Two complete snapshots, UTC times, source, denominator and zero-baseline behavior | Reproduce the calculation in the worksheet |
| Is the largest holder a pool? | Compare raw concentration and non-pool shares with vault proof and unknown owners retained | Inspect the exclusions |
| Did liquidity actually leave the pool? | Compare gross balances, fee-adjusted reserves, swap flows and LP mint or burn evidence | Check both vault deltas |
| Are wallets selling together? | Timeline of distinct senders, consolidations and independently verified sales with routing alternatives | Review evidence gaps before attributing intent |
| What does a token-risk assessment omit? | Dated authority, liquidity, buyer coverage and stale-data checklist by chain | Read the schema and limitations |

For each article, lead with a direct answer, name the author or responsible organization, give the observation time separately from the publication date and link primary public sources. Label synthetic examples beside their numbers. Keep unknown data unavailable. Avoid ownership accusations, safety guarantees, price targets, performance promises, automated token pages and undisclosed promotions. Never publish private research queries, customer data or TEST URLs.

After publication, adapt one verified finding into an explanatory community post and a short X summary linking back to the canonical page. External posts require approval. Retain the original evidence and append dated corrections. Refresh articles when methods or evidence change. Never reset dates for ranking.

## Measurement

Record a baseline after verification. Review sitemap processing, indexed canonical counts, non-brand queries, impressions, clicks and click-through rates weekly in the two webmaster consoles. Compare like-for-like 28-day periods. Track aggregate referral domains and published article URLs only where existing privacy-safe logs permit. Record observed AI citations with date and query separately from referral traffic. Treat missing data as unknown. Do not install tracking pixels or send wallet addresses to analytics.
