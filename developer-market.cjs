'use strict';
// Isolated reviewer-only developer route. The existing public market gateway
// retains its own global provider budget and response validation.
const M=require('./unified-search.js');
function createDeveloperMarket({billing,gateway}){
 return async function(req,res,url,respond){
  const json=(code,data,headers)=>respond(code,data,{...headers,'Cache-Control':'private, no-store'});
  if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
  const chain=url.searchParams.get('chain'),address=url.searchParams.get('address');
  if(url.searchParams.size!==2||url.searchParams.getAll('chain').length!==1||
     url.searchParams.getAll('address').length!==1||!['solana','bsc','base','ethereum'].includes(chain)||
     !M.valid(chain,address))return json(400,{status:'INVALID_TARGET'});
  if(req.headers['x-radar-public-market']!=='1'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))
   return json(403,{status:'ORIGIN_REJECTED'});
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)throw Error('ORIGIN');}catch{return json(403,{status:'ORIGIN_REJECTED'});}}
  if(typeof billing?.admitDeveloperMarket!=='function'||typeof gateway!=='function')
   return json(503,{status:'DEVELOPER_MARKET_DISABLED',test_mode:true});
  // Charge before releasing any provider callback. Retries and cache hits still
  // consume the developer request quota; no refund on upstream failure.
  let admission;
  try{admission=await billing.admitDeveloperMarket(req.headers['x-radar-developer-key']);}
  catch{return json(503,{status:'DEVELOPER_QUOTA_UNAVAILABLE',test_mode:true});}
  const status=admission?.status;
  if(status!=='ADMITTED'){
   const code={KEY_REQUIRED:401,ENTITLEMENT_REQUIRED:403,RETRY_LATER:429,DEVELOPER_FIXTURE_DISABLED:503}[status]??503;
   const retry=code===429&&Number.isSafeInteger(admission.retry_after)&&admission.retry_after>0?{'Retry-After':String(admission.retry_after)}:undefined;
   return json(code,{status:code===503?'DEVELOPER_MARKET_DISABLED':status,test_mode:true},retry);
  }
  if(!Number.isSafeInteger(admission.remaining)||admission.remaining<0)return json(503,{status:'DEVELOPER_QUOTA_UNAVAILABLE',test_mode:true});
  return gateway(req,res,url,(code,data,headers)=>json(code,{...data,test_mode:true,developer_scope:'REVIEWER_TEST_MARKET_ONLY'},
    {...headers,'X-Radar-Developer-Quota-Remaining':String(admission.remaining)}));
 };
}
module.exports={createDeveloperMarket};
