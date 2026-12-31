import {serve} from '../scanner-edge.mjs';
export default {async fetch(request,{ASSETS,...env}){
 const u=new URL(request.url);
 const reject=()=>new Response('Not found',{status:404,headers:{'X-Robots-Tag':'noindex','Cache-Control':'no-store'}});
 if(!['www.aimemeradar.com'].includes(u.host)||!['GET','HEAD'].includes(request.method))return reject();
 if(u.pathname.startsWith('/api/'))return u.origin==='https://www.aimemeradar.com'?serve(request,env):reject();
 if(!/^\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]*$/.test(u.pathname))return reject();
 if(u.origin!=='https://www.aimemeradar.com')return Response.redirect('https://www.aimemeradar.com'+u.pathname,302);
 // Cloudflare asset bindings may resolve HTML internally instead of redirecting.
 if(u.pathname==='/index.html')return Response.redirect(u.origin+'/',308);
 if(/^\/pages\/(automation|company|concentration|developers|intelligence|liquidity|methods|pricing|research|terminal|token-risk)\.html$/.test(u.pathname))
   return Response.redirect(u.origin+u.pathname.slice(0,-5),308);
 const asset=await ASSETS.fetch(new Request(u.origin+u.pathname,{method:request.method}));
 if(asset.status===404)return reject();
 return asset;
}};
