'use strict';
// Public Cloudflare Web Analytics site identifier from production 1bb90c2.
// Keep this out of authenticated previews and off every interactive research page.
function homepageAnalytics(html) {
 const policy="connect-src 'self'; form-action 'none'";
 if(!html.includes(policy)||!html.includes('</head>')) throw Error('Missing homepage policy');
 return html.replace(policy,"connect-src 'self' https://cloudflareinsights.com/cdn-cgi/rum; form-action 'none'")
  .replace('</head>',`<script id="homepage-analytics" type="module">
if (location.origin === 'https://aimemeradar.com' &&
    ['/', '/index.html'].includes(location.pathname) &&
    !location.search && !location.hash && !location.username && !location.password &&
    navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1' &&
    !/[?#]/.test(document.referrer)) {
 const beacon = document.createElement('script');
 beacon.async = true;
 beacon.fetchPriority = 'low';
 beacon.referrerPolicy = 'no-referrer';
 beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
 beacon.setAttribute('data-cf-beacon', '{"token":"f3976b86ec3249bc81044f8233b8fea9","spa":false}');
 document.head.appendChild(beacon);
}
</script></head>`);
}
module.exports={homepageAnalytics};
