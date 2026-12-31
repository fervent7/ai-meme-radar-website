import {serve} from '../scanner-edge.mjs';
export default {async fetch(request,{ASSETS,...env}){
 const u=new URL(request.url);
 const reject=()=>new Response('Not found',{status:404,headers:{'X-Robots-Tag':'noindex','Cache-Control':'no-store'}});
 if(!['aimemeradar.com','www.aimemeradar.com'].includes(u.host)||!['GET','HEAD'].includes(request.method))return reject();
 if(u.pathname.startsWith('/api/'))return u.origin==='https://aimemeradar.com'?serve(request,env):reject();
 if(!/^\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]*$/.test(u.pathname))return reject();
 if(u.origin!=='https://aimemeradar.com')return Response.redirect('https://aimemeradar.com'+u.pathname,302);
 const asset=await ASSETS.fetch(new Request(u.origin+u.pathname,{method:request.method}));
 if(asset.status===404)return reject();
 return asset;
}};
