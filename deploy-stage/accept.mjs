import {chromium} from 'playwright-core';
import fs from 'node:fs';
import {serve} from '../scanner-edge.mjs';
import {setTimeout as delay} from 'node:timers/promises';
const env=JSON.parse(fs.readFileSync('wrangler.stage.jsonc')).vars;
env.RADAR_SCANNER_KEY=process.env.RADAR_SCANNER_KEY;
delete process.env.RADAR_SCANNER_KEY;
const origin=env.RADAR_SCANNER_ORIGIN;
const targets={
 solana:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
 base:'0x532f27101965dd16442e59d40670faf5ebb142e4',
 ethereum:'0x95ad61b0a150d79219dcf64e1e6cc01f0b64c4ce',
 bsc:'0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c'
};
const api=(address)=>origin+'/api/public/market?chain=auto&address='+address;
const headers={'X-Radar-Public-Market':'1'};
const probe=a=>serve(new Request(api(a),{headers}),env);
function requirePass(ok){if(!ok)throw Error('gate');}
let browser;
try{
 requirePass(env.RADAR_SCANNER_ENDPOINT==='https://radar-market-staging.onrender.com/api/research/public-market');
 const url=env.RADAR_SCANNER_ENDPOINT+'?chain=auto&address='+targets.solana;
 let unauth;
 for(const wait of [0,15000,30000]){
 await delay(wait);
 unauth=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(90000)});
 console.log('::notice::Anonymous backend HTTP '+unauth.status);
 await unauth.body?.cancel();
 if(![502,503,504].includes(unauth.status))break;
 }
 requirePass(unauth.status===401);
 browser=await chromium.launch({channel:'chrome',env:{HOME:process.env.HOME,PATH:process.env.PATH}});
 let first=true;
 for(const [chain,address] of Object.entries(targets)){
  if(!first)await delay(32000);
  for(const width of [1440,390]){
   const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390});
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname.startsWith('/assets/')||['/', '/context.js','/styles.css','/public-scanner.js','/pages/terminal.html','/nav.js','/brand-wordmark.webp'].includes(u.pathname))
     return route.fulfill({path:'public-v4'+(u.pathname==='/'?'/index.html':u.pathname)});
    if(u.href!==api(address))return route.abort();
    const res=await serve(new Request(u,{headers:route.request().headers()}),env);
    const body=await res.text();
    console.log('::notice::'+chain+' '+width+' adapter HTTP '+res.status);
    if(body.includes(env.RADAR_SCANNER_KEY)||body.includes('onrender.com'))return route.abort();
    return route.fulfill({body,status:res.status,headers:Object.fromEntries(res.headers)});
   });
   const errors=[];
   page.on('pageerror',err=>errors.push(err.name));
   await page.goto(origin+'/pages/terminal.html');
   await page.fill('#scan [name=address]',address);
   await page.click('#scan button');
   await page.waitForSelector('#result:visible',{timeout:28000});
   requirePass((await page.innerText('#identity')).startsWith(chain+' · Token '));
   requirePass(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   console.log('::notice::Rendered '+chain+' '+width+' '+(await page.innerText('#source')).match(/20[0-9T:.Z-]+/)?.[0]);
   if(chain==='solana'&&width===390){
    const before=await page.innerText('#source');
    const renewed=await page.waitForResponse(r=>r.url()===api(address),{timeout:95000});
    const observation=await renewed.json();
    requirePass(observation.response_mode==='UPSTREAM'&&Date.parse(observation.observed_at_utc)>Date.parse(before.match(/20[0-9T:.Z-]+/)[0]));
    const iso=new Date(observation.observed_at_utc).toISOString();
    await page.locator('#source').filter({hasText:iso}).waitFor({timeout:4000});
    console.log('::notice::Mobile automatic refresh from upstream '+iso);
   }
   await page.click('#recent');
   requirePass(await page.locator('#records details').count()>0);
   requirePass(errors.length===0);
   await page.close();
   if(first){
    first=false;
    const r=await probe(targets.base);
    console.log('::notice::Independent admission HTTP '+r.status);
    requirePass(r.status===429&&Number(r.headers.get('retry-after'))>0);
   }
  }
 }
}catch{console.log('::error::Live scanner acceptance held');process.exitCode=1;}
finally{await browser?.close();}
