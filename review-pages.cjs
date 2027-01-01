'use strict';
const assert=require('node:assert/strict');
const views='index terminal holders wallet liquidity risk passport pvi monitor alerts automation account api-access company developers intelligence pricing roadmap'.split(' ');
const base='/frontend-v4-review/';
async function audit(server,password,browser,local=false){
 const origin='http://127.0.0.1:'+server.address().port;
 const paths=views.map(v=>base+(v==='index'?'index.html':'pages/'+v+'.html'));
 const assets=new Set(),visited=new Set();
 const errors=[];
 for(const width of [1440,768,390]){
  const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390,
   serviceWorkers:'block',httpCredentials:{origin,username:'reviewer',password}});
  try{
   const page=await ctx.newPage();
   page.on('pageerror',e=>errors.push([page.url().split('/').pop(),e.name]));
   await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/')&&u.pathname!=='/api/radar/snapshot')return r.abort();
    return r.continue();
   });
   for(const path of paths){
    const res=await page.goto(origin+path);
    assert.equal(res.status(),200,path);
    assert.match(res.headers()['x-robots-tag'],/noindex/);
    assert.match(res.headers()['cache-control'],/no-store/);
    const check=await page.evaluate(async()=>{
     await document.fonts.ready;
     await Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode().catch(()=>{});}));
     const urls=[...document.querySelectorAll('a[href],script[src],img[src],link[href]')].map(e=>new URL(e.src||e.href)).filter(u=>u.origin===location.origin);
     return {bad:[...document.images].filter(i=>!i.naturalWidth).length,
       overflow:document.documentElement.scrollWidth-innerWidth,paths:urls.map(u=>u.pathname),
       demos:document.querySelectorAll('#example:checked,#demoMode:checked').length,
       nav:document.querySelectorAll('#mainNav a').length};
    });
    if(local)console.log(width,path,check.overflow,check.bad);
    assert.ok(check.overflow<=1&&check.nav>=6&&!check.demos&&!check.bad,'layout '+width+' '+path);
    for(const p of check.paths){assets.add(p);visited.add(p);}
    if(width===390){
     const menu=page.locator('.mobile-toggle');
     await menu.click({timeout:4000});
     assert.equal(await menu.getAttribute('aria-expanded'),'true');
     assert.ok(await page.locator('#mainNav a').first().isVisible());
     await page.keyboard.press('Escape');
     assert.equal(await menu.getAttribute('aria-expanded'),'false');
    }
    if(local&&width!==768&&path.endsWith('index.html'))await page.screenshot({path:'../V4-comparison/integrated-'+width+'.png'});
   }
   if(local&&width===390){
    for(const path of [paths[0],paths[1],paths[8]]){
     await page.goto(origin+path);
     await ctx.setOffline(true);
     await page.locator('.preview-notice').filter({hasText:'Disconnected'}).waitFor({timeout:3500});
     await ctx.setOffline(false);
     await page.waitForTimeout(1700);
     if(await page.locator('.preview-notice button').isVisible())await page.locator('.preview-notice button').click();
     await page.locator('.preview-notice').filter({hasText:'Discovery connected'}).waitFor({timeout:5000});
    }
   }
   console.info('V4_REVIEW layout',width,paths.length,'errors',errors.length);
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);
 for(const p of paths)assert.ok(visited.has(p),'Missing link '+p);
 const auth='Basic '+Buffer.from('reviewer:'+password).toString('base64');
 for(const p of new Set([...paths,...assets])){
  assert.equal((await fetch(origin+p,{method:'HEAD',redirect:'manual'})).status,401,'private '+p);
  const a=await fetch(origin+p,{method:'HEAD',headers:{Authorization:auth},redirect:'manual'});
  assert.equal(a.status,200,p);
 }
 console.info('V4_REVIEW private pages',paths.length,'linked resources',assets.size,'verified');
}
module.exports={audit};
if(require.main===module)(async()=>{
 const {testServer}=require('./website-test-server.cjs');
 const server=testServer({dynamic:true,password:'fixture',radarKey:'backend',request:async()=>Response.json({status:'EMPTY',tokens:[],stale:false,scan_completed_at_utc:new Date().toISOString(),stale_after_seconds:60})});
 server.listen(0,'127.0.0.1');await require('node:events').once(server,'listening');
 const browser=await require('playwright-core').chromium.launch({executablePath:'/usr/bin/chromium'});
 try{await audit(server,'fixture',browser,true);}finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
