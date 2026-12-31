'use strict';
// Dedicated same-origin API adapter. No TEST server, private client, static files or billing.
const {createPublicMarketGateway}=require('./public-market-gateway.cjs');
function scannerMarketOnly({origin,endpoint,key,request=fetch}){
 const canonical=new URL(origin),engine=new URL(endpoint);
 const host=engine.hostname;
 if(!host.includes('.')||host.endsWith('.')||require('node:net').isIP(host)||host.startsWith('[')||
    /\.(internal|local|localhost|lan)$/.test(host))throw Error('INVALID_RELEASE_ORIGIN');
 const stage=['https://scanner-review.aimemeradar.com','https://www.aimemeradar.com'].includes(origin)&&
   endpoint==='https://radar-market-staging.onrender.com/api/research/public-market';
 if(canonical.origin!==origin||canonical.protocol!=='https:'||engine.port||engine.hostname===canonical.hostname||
    !stage&&/(^|[.-])(test|localhost|review|verify|staging)([.-]|$)/i.test(engine.hostname))throw Error('INVALID_RELEASE_ORIGIN');
 const gateway=createPublicMarketGateway({endpoint,key,request});
 return async(req,res)=>{
  function json(code,data,extra={}){
   res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex',
    ...(extra?.['Retry-After']?{'Retry-After':extra['Retry-After']}:{})});
   res.end(JSON.stringify(data));
  }
  if(req.headers.host!==canonical.host||(req.headers.origin&&req.headers.origin!==origin))return json(403,{status:'REJECTED'});
  if(typeof req.url!=='string'||req.url.length>512||req.url.includes('#')||req.url.split('?')[0]!=='/api/public/market')
   return json(404,{status:'NOT_FOUND'});
  if(req.method!=='GET')return json(405,{status:'METHOD_NOT_ALLOWED'});
  if(req.headers.authorization||req.headers['x-radar-test-key']||req.headers['x-radar-developer-key']||
     req.headers['x-radar-public-market-key']||req.headers['transfer-encoding']||Number(req.headers['content-length']||0))
   return json(400,{status:'INVALID_REQUEST'});
  try{return await gateway(req,res,new URL(req.url,origin),json);}
  catch{return json(503,{status:'UNAVAILABLE'});}
 };
}
module.exports={scannerMarketOnly};
