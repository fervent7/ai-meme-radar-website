'use strict';
// Bounded authenticated smoke test on a single explicitly selected TEST release.
// Loopback paths are fixed. No provider, scanner, trading or credential logging.
const {finalizedSummary}=require('./holder-distribution.js');
const address='22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh';
const pool='DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC';
async function verify(port,password){
 const query=new URLSearchParams({chain:'solana',address,pool});
 const headers={Authorization:'Basic '+Buffer.from('reviewer:'+password).toString('base64')};
 const get=(path,auth=true)=>fetch('http://127.0.0.1:'+port+path,
  {headers:auth?headers:{},redirect:'error',signal:AbortSignal.timeout(16000)});
 const path='/api/radar/onchain-history?'+query;
 const denied=await get(path,false);
 await denied.body?.cancel();
 if(denied.status!==401)throw Error('AUTH');
 const pages=[];
 for(const page of ['holders','passport','wallet','terminal']){
  const html=await (await get('/frontend-v4-review/pages/'+page+'.html')).text();
  if(html.includes('src="/holder-distribution.js"')&&html.includes('src="/cached-history.js"'))pages.push(page);
 }
 let response=await get(path);
 if(response.status===504&&!response.headers.has('retry-after')){
  await response.body?.cancel();response=await get(path);
 }
 const history=await response.json();
 const s=history.status==='READY'?finalizedSummary(history.holders):null;
 const index=await (await get('/api/radar/history-pools?'+new URLSearchParams({chain:'solana',address}))).json();
 const selected=index.pools?.find(p=>p.pool_address===pool);
 const market=await (await get('/api/radar/history?'+query)).json();
 return {denied:denied.status,pages:pages.length,http:response.status,origin:history.diagnostic?.origin,
  revision:history.diagnostic?.backend_revision,status:history.status,index:index.status,pool:selected?.status,
  market:market.status,slots:history.holders?.map(r=>r.slot),slot:s?.slot,count:s?.count,
  baseline:s?.baseline,change:s?.delta,growth:s?.growth,owners:s?.owners,top:s?.top,poolShare:s?.pool,
  ordinary:s?.ordinary,unknown:s?.unknown};
}
function run(server,env){
 if(!['ai-meme-radar-website-review-test','ai-meme-radar-research-gateway-test'].includes(env.RENDER_SERVICE_NAME)
    ||!/^[a-f0-9]{40}$/.test(env.RENDER_GIT_COMMIT||'')||env.RENDER_GIT_COMMIT!==env.HOLDER_ACCEPTANCE_REVISION
    ||!(Number(env.HOLDER_ACCEPTANCE_UNTIL)>Date.now()/1000&&Number(env.HOLDER_ACCEPTANCE_UNTIL)<=Date.now()/1000+1800))return;
 if(env.RENDER_SERVICE_NAME==="ai-meme-radar-research-gateway-test")
  require("./desktop-acceptance.cjs").desktop({address,pool,password:env.RADAR_WEBSITE_TEST_PASSWORD,revision:env.RENDER_GIT_COMMIT,port:server.address().port}).catch(()=>console.warn("V4_DESKTOP held"));
 verify(server.address().port,env.RADAR_WEBSITE_TEST_PASSWORD)
  .then(result=>console.info('V4_HOLDER_ACCEPTANCE',JSON.stringify(result)))
  .catch(()=>console.warn('V4_HOLDER_ACCEPTANCE held'));
}
module.exports={run,verify};
