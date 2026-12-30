// Optional same-origin Worker entry point. The market backend owns durable admission.
import scanner from './scanner-market-only.cjs';
function fail(code){
 return Response.json({status:'SCANNER_UNAVAILABLE'},{status:code,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
}
export async function serve(request,env,upstream=fetch){
 try{
  const url=new URL(request.url);
  if(url.pathname!=='/api/public/market')return fail(404);
  if(request.method!=='GET')return fail(405);
  if(env.RADAR_SCANNER_ENABLED!=='1'||url.origin!==env.RADAR_SCANNER_ORIGIN||
     !/^[A-Za-z0-9_-]{32,128}$/.test(env.RADAR_SCANNER_KEY||'')||
     Object.keys(env).some(k=>!['RADAR_SCANNER_ENABLED','RADAR_SCANNER_ORIGIN','RADAR_SCANNER_ENDPOINT','RADAR_SCANNER_KEY'].includes(k)))return fail(503);
  // Never reuse an in-flight fetch across Worker request contexts.
  // workerd supports manual redirects only. Never forward the key to a second URL.
  const read=async(url,options)=>{
   const response=await upstream(url,{...options,redirect:'manual'});
   if(response.redirected||(response.status>=300&&response.status<400)){
    await response.body?.cancel();
    throw Error('MARKET_REDIRECT');
   }
   return response;
  };
  const handle=scanner.scannerMarketOnly({origin:url.origin,endpoint:env.RADAR_SCANNER_ENDPOINT,key:env.RADAR_SCANNER_KEY,request:read});
  const headers=Object.fromEntries(request.headers);
  headers.host=url.host;
  let init,response;
  await handle({method:request.method,url:url.pathname+url.search,headers},{
   writeHead(status,headers){init={status,headers};},
   end(data){response=new Response(data,init);}
  });
  return response||fail(503);
 }catch{return fail(503);}
}
export default {fetch(request,env){return serve(request,env);}};
