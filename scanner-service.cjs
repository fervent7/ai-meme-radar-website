'use strict';
// Dedicated reverse-proxy target. Only package the scanner modules and this entry point.
const http=require('node:http');
const {scannerMarketOnly}=require('./scanner-market-only.cjs');

function service(env,request=fetch){
 const {RADAR_SCANNER_ORIGIN:origin,RADAR_SCANNER_ENDPOINT:endpoint,RADAR_SCANNER_KEY:key}=env;
 if(env.RADAR_SCANNER_ENABLED!=='1'||!origin||!endpoint||!key||
    !/^[A-Za-z0-9_-]{32,128}$/.test(key)||Object.keys(env).some(k=>
     (k.startsWith('RADAR_')&&!['RADAR_SCANNER_ENABLED','RADAR_SCANNER_ORIGIN','RADAR_SCANNER_ENDPOINT','RADAR_SCANNER_KEY'].includes(k))||
     /^(STRIPE_|BIRDEYE_|MORALIS_|BITQUERY_|TELEGRAM_|PGPASSWORD$|PGUSER$|SUPABASE_|HELIUS_|ALCHEMY_|DRPC_)|(^|_)(DATABASE_URL|RPC_URL|PRIVATE_KEY|WEBHOOK_SECRET|BOT_TOKEN)$/.test(k)))
  throw Error('DEDICATED_SCANNER_ENV_REQUIRED');
 const handle=scannerMarketOnly({origin,endpoint,key,request});
 const server=http.createServer({maxHeaderSize:8192,headersTimeout:10000,requestTimeout:30000},(req,res)=>{
  if(req.headersDistinct.host?.length!==1||req.headersDistinct.origin?.length>1||
     req.headersDistinct['x-radar-public-market']?.length>1){
   res.writeHead(400,{'Cache-Control':'no-store','Connection':'close'});res.end();return;
  }
  handle(req,res).catch(()=>res.destroy());
 });
 server.maxRequestsPerSocket=50;
 server.setTimeout(35000,socket=>socket.destroy());
 return server;
}
module.exports={service};
if(require.main===module){
 const port=Number(process.env.PORT);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT_REQUIRED');
 const server=service(process.env);
 process.once('SIGTERM',()=>server.close());
 server.listen(port,'0.0.0.0');
}
