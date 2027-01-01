// Dedicated Cloudflare Access review host only. No scanner Worker or billing bindings.
const site='https://research-review.aimemeradar.com';
const gateway='https://ai-meme-radar-research-gateway-test.onrender.com';
export async function forward(req,send=fetch){
 const url=new URL(req.url),token=req.headers.get('Cf-Access-Jwt-Assertion');
 const deny=()=>new Response(null,{status:403,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 if(url.origin!==site||!token||token.length>8192||!['GET','POST'].includes(req.method)||
    url.pathname.startsWith('/api/billing/')||url.pathname.includes('%')||url.pathname.includes('//'))return deny();
 const headers=new Headers({'Cf-Access-Jwt-Assertion':token});
 const post=req.method==='POST';
 if(post){
  if(req.headers.get('Origin')!==site||req.headers.get('Sec-Fetch-Site')!=='same-origin'||
     !['/api/radar/intelligence','/api/radar/token-scan','/api/radar/rules/evaluate'].includes(url.pathname)||
     req.headers.get('content-type')!=='application/json')return deny();
  headers.set('Origin',gateway);
  headers.set('Sec-Fetch-Site','same-origin');
  headers.set('Content-Type','application/json');
 }
 for(const key of ['X-Radar-Scan','X-Radar-Research-Preview','X-Radar-Research','X-Radar-Public-Market']){
  if(req.headers.get(key)==='1')headers.set(key,'1');
 }
 try{
  const result=await send(gateway+(url.pathname==='/'?'/platform/':url.pathname)+url.search,
   {method:req.method,headers,body:post?req.body:undefined,redirect:'manual',cache:'no-store'});
  if(result.redirected||result.status>=300&&result.status<400)return deny();
  const out=new Headers({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'});
  for(const name of ['Content-Type','Content-Security-Policy','X-Content-Type-Options','X-Frame-Options','Retry-After','X-Radar-Gateway-Revision']){
   if(result.headers.has(name))out.set(name,result.headers.get(name));
  }
  return new Response(result.body,{headers:out,status:result.status});
 }catch{return deny();}
}
export default {fetch:req=>forward(req)};
