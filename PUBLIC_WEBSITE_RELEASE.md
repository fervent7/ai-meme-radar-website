# Public research preview

The public static package gives visitors a free holder comparison worksheet, developer documentation for its local JSON record, and direct links to the official community channels. Visitors supply two complete observations with the same chain, token, source and counting method. The worksheet preserves their original UTC timestamps and labels every record as user-supplied and unverified. It makes no provider request.

The preview shows live lookup, saved Radar history, Wallet DNA, wallet monitoring, hosted risk and liquidity analysis, Passport issuance, automation and paid access as in development or unavailable. The Passport example stays explicitly synthetic. Telegram is the contact and feedback path and X is the announcement path. Early-access registration stays closed. There is no signup, checkout, payment collection or connection to the independent Personal BSC Auto-Trader.

## Visual review

The homepage network graphic and product demonstrations are original inline SVG in `index.html`. The radar sweeps once for four seconds and remains static with reduced motion. The common footer on all eleven routes uses the existing `brand-wordmark.webp` and responsive styles in `styles.css`. The public comparison chart in `build-informational-release.cjs` and `public-evidence-comparison.js` draws only from the visitor's valid worksheet inputs.

The visual artifact contains separate hero, demonstrations, footer and worksheet chart screenshots at 360, 390, 768, 1024 and 1440 pixels. These are review-build captures. Verify the pinned build on the physical Android browser after test deployment approval.

## Review and approval

1. Open the website review commit's **Website research evidence tests** workflow from its Checks page. Match the full source SHA in `release-manifest.json`. Use the `informational-release-candidate` and `responsive-design-review` artifacts for the package, route and interaction report, and screenshots. The browser run covers desktop and Android touch emulation.
2. Ask for approval to preview that exact SHA on the existing Render test static service `ai-meme-radar-website-test`. In Render, check the test service name, repository, branch and disabled auto-deploy. Record its prior settings and deployed SHA before any changes. For this preview, the build command is `GITHUB_SHA="$RENDER_GIT_COMMIT" node build-informational-release.cjs release-candidate` and the publish directory is `release-candidate`. The output directory must be new. Use **Manual Deploy → Deploy a specific commit** and use the exact approved SHA.
3. On the rendered preview, test Home → Compare holder observations → Developer documentation → Feedback on desktop and a physical Android device. Submit equal and changed counts with two distinct times, then edit the inputs to confirm the old output clears. Check Telegram opens the intended community and X opens the intended profile, without sending a message. Confirm no request to a provider, Radar or Stripe, no checkout and no registration form. Check the asset manifest, redirect behavior and security headers.
4. Production approval is separate. Before asking for it, record the exact currently deployed source SHA, static artifact or rollback deployment, and live build and publish settings for `ai-meme-radar-website`. Confirm that the service owns `aimemeradar.com` and that the rollback deployment is selectable. An older review commit is insufficient evidence of the current production rollback point.

## Rollback

If an approved release fails its domain, route, privacy or service availability checks, restore the previous build and publish settings and select the previously recorded successful website deployment in Render. If that rollback entry is unavailable, restore the retained static artifact or use the verified previous SHA with its original build settings. Verify the public domain and core routes again. Website preview, release and rollback require no engine or bot restart, database change or payment configuration.
