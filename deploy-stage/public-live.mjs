import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const origin='https://www.aimemeradar.com';
const targets={
 solana:'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
 base:'0x940181a94a35a4569e4529a3cdfb74e38fd98631',
 ethereum:'0x6982508145454ce325ddbe47a25d4ec3d2311933',
 bsc:'0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82'
};
const browser=await chromium.launch({channel:'chrome'});
try{
 let n=0;
 for(const [chain,address] of Object.entries(targets)){
  if(n)await new Promise(resolve=>setTimeout(resolve,33000));
  const width=n++%2?390:1440;
  const page=await browser.newPage({viewport:{width,height:890},isMobile:width===390,hasTouch:width===390});
  let beacon=false;
  await page.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.hostname==='static.cloudflareinsights.com')beacon=true;
   return url.origin===origin?r.continue():r.abort();
  });
  const result=await page.goto(origin,{waitUntil:'domcontentloaded'});
  assert.equal(result.status(),200);
  assert.match(await page.innerText('h1'),/Research Before Risk/);
  await page.click('.hero-grid a.btn-primary');
  await page.waitForURL(origin+'/pages/terminal');
  assert.equal(await page.locator('#address:visible').count(),1);
  assert.equal(await page.locator('select:visible').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(beacon);
  console.log('::notice::Live V4 homepage to terminal passed '+width+'px. Beacon requested and intercepted to avoid artificial page views.');
  await page.fill('#address',address);
  const pending=page.waitForResponse(r=>r.url().startsWith(origin+'/api/public/market?'),{timeout:65000});
  await page.click('#scan button');
  const response=await pending;
  console.log('::notice::Public market '+chain+' HTTP '+response.status());
  assert.equal(response.status(),200);
  const data=await response.json();
  assert.ok(chain==='solana'?data.identity.token===address:data.identity.token.toLowerCase()===address.toLowerCase());
  assert.ok(!/onrender\.com|RADAR_SCANNER_KEY|supabase\.co/i.test(JSON.stringify(data)));
  await page.waitForSelector('#result:visible');
  assert.ok((await page.innerText('#identity')).startsWith(chain+' · Token '));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  console.log('::notice::Rendered '+chain+' '+width+' '+data.observed_at_utc);
  await page.close();
 }
}finally{await browser.close()}
