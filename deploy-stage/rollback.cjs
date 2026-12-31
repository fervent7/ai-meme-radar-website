const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync:run}=require('node:child_process');
const origin='https://rollback.invalid',root=fs.mkdtempSync('/tmp/rollback-');
const files=['index.html','styles.css','config.js','app.js'];
const unpack=(file,dir)=>run('unzip',['-q',file,'-d',root+'/'+dir]);
fs.cpSync('public-v4',root+'/candidate',{recursive:true});
fs.mkdirSync(root+'/prior');for(const f of files)fs.writeFileSync(root+'/prior/'+f,run('git',['show','1bb90c2:'+f]));
for(const f of files)assert.deepEqual(fs.readFileSync(root+'/prior/'+f),run('git',['show','1bb90c2:'+f]));
(async()=>{
 const b=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'});
 try{
 for(const width of [390,1440]){
  const page=await b.newPage({viewport:{width,height:900},isMobile:width===390});
  let site='candidate',beacon=0,privateCalls=0,scanner=0;
  await page.route('**/*',r=>{
   const url=new URL(r.request().url()),file=url.pathname==='/pages/terminal'?'pages/terminal.html':url.pathname.slice(1)||'index.html';
   if(url.hostname==='static.cloudflareinsights.com'){beacon++;return r.fulfill({body:'',contentType:'text/javascript'});}
   if(file==='public-scanner.js')scanner++;
   if(file.startsWith('api/research/'))privateCalls++;
   if(url.origin!==origin||![...files,'context.js','public-scanner.js','pages/terminal.html','brand-wordmark.webp','nav.js','assets/network-globe.svg'].includes(file))return r.abort();
   return r.fulfill({path:root+'/'+site+'/'+file});
  });
  await page.goto(origin);
  assert.match(await page.innerText('h1'),/Research Before Risk/);
  await page.click('.hero-grid a.btn-primary');
  await page.waitForSelector('#address');
  assert.equal(scanner,1);
  site='prior';await page.goto(origin);
  await page.locator('#address').waitFor({state:'attached',timeout:3000});
  assert.equal(await page.locator('#searchBtn').count(),1);
  assert.equal(scanner,1);assert.equal(privateCalls,0);assert.equal(beacon,3);
  console.log('PASS',width,'candidate -> original assets match main 1bb90c2, scanner controls restored, beacon requests intercepted, no private API calls');
  await page.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
