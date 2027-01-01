'use strict';
// Deferred until parsing is complete so the Cloudflare-injected script is visible.
(()=>{
 const script=document.currentScript;
 if(location.origin!=='https://www.aimemeradar.com'||!script)return;
 const url=script.dataset.source;
 if(url!=='https://static.cloudflareinsights.com/beacon.min.js')return;
 if(Array.from(document.scripts).some(s=>s.src===url||s.src.startsWith(url+'/')||s.src.startsWith(url+'?')))return;
 const token=script.dataset.site;
 if(!/^[a-f0-9]{32}$/.test(token))return;
 const fallback=document.createElement('script');
 fallback.src=url;
 fallback.dataset.cfBeacon=JSON.stringify({token});
 document.head.append(fallback);
})();
