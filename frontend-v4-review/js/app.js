// AI Meme Radar — Frontend Data & Interactive Telemetry
// Ready to connect directly to Codex REST / WebSocket endpoints

const RADAR_CONFIG = {
  useMockFallback: false
};

const SAMPLE_ASSETS = [
  {
    id: 'aether-sol',
    symbol: 'AETHER',
    name: 'Aether Compute Protocol',
    contract: '7xK9vB2nL8pQ4wR1mP4q',
    chain: 'SOL',
    clusterPct: '6.2%',
    clusterNote: 'Independent Funders',
    liquidity: '$1.42M (Locked 180d)',
    retention: '78.4%',
    pviScore: '89 / 100',
    completeness: '98%',
    status: 'VERIFIED',
    badgeLabel: 'ORGANIC / VERIFIED',
    badgeClass: 'badge-emerald',
    timeline: [
      { ts: '2026-12-12 14:02 UTC', detail: 'Contract deployed; mint and freeze authorities permanently revoked.' },
      { ts: '2026-12-12 14:16 UTC', detail: '$850K initial Raydium liquidity seeded and verified in time-locked escrow.' },
      { ts: '2026-12-12 18:30 UTC', detail: 'Wallet DNA scan: 1,420 distinct funding sources; top-10 cluster under 7%.' }
    ]
  },
  {
    id: 'nexus-base',
    symbol: 'NXS',
    name: 'Nexus Liquidity Layer',
    contract: '0x4a8F71c09D2e8B3a91cE',
    chain: 'BASE',
    clusterPct: '41.8%',
    clusterNote: '14 Coordinated Wallets',
    liquidity: '$610K (Unlocked)',
    retention: '34.1%',
    pviScore: '46 / 100',
    completeness: '94%',
    status: 'ELEVATED',
    badgeLabel: 'CLUSTER WARNING',
    badgeClass: 'badge-amber',
    timeline: [
      { ts: '2026-12-12 11:10 UTC', detail: 'ERC-20 contract source verified on BaseScan.' },
      { ts: '2026-12-12 11:12 UTC', detail: 'Wallet DNA flagged 14 wallets funded from identical bridge hop within 90s.' },
      { ts: '2026-12-12 13:45 UTC', detail: 'Coordinated cluster controls 41.8% of circulating supply across split addresses.' }
    ]
  },
  {
    id: 'vortex-eth',
    symbol: 'VRTX',
    name: 'Vortex Bridge Credit',
    contract: '0x91bC88e12A4f7C0930fA',
    chain: 'ETH',
    clusterPct: '63.5%',
    clusterNote: 'Single Funder Tree',
    liquidity: '$190K (-68% 1h)',
    retention: '19.0%',
    pviScore: '18 / 100',
    completeness: '89%',
    status: 'CRITICAL',
    badgeLabel: 'LP DRAIN ALERT',
    badgeClass: 'badge-crimson',
    timeline: [
      { ts: '2026-12-12 09:00 UTC', detail: 'Contract deployed with mutable transfer fee parameter.' },
      { ts: '2026-12-12 10:11 UTC', detail: 'Rapid LP withdrawal detected: $410K removed by deployer-affiliated address.' },
      { ts: '2026-12-12 10:12 UTC', detail: 'Liquidity Intelligence isolated abnormal outflow path for researcher review.' }
    ]
  },
  {
    id: 'kinetix-bnb',
    symbol: 'KNTX',
    name: 'Kinetix Data Oracle',
    contract: '0x72dE54b90C1a3E7788b1',
    chain: 'BNB',
    clusterPct: '9.4%',
    clusterNote: 'Organic Distribution',
    liquidity: '$980K (Locked 365d)',
    retention: '71.2%',
    pviScore: '84 / 100',
    completeness: '96%',
    status: 'VERIFIED',
    badgeLabel: 'ORGANIC / VERIFIED',
    badgeClass: 'badge-emerald',
    timeline: [
      { ts: '2026-12-12 06:20 UTC', detail: 'Contract ownership renounced following PancakeSwap V3 LP initialization.' },
      { ts: '2026-12-12 15:05 UTC', detail: 'Holder Intelligence verified 2,890 active repeat holders with low churn.' }
    ]
  }
];

let selectedChain = 'ALL';
let selectedRisk = 'ALL';

function toggleMobileNav() {
  const nav = document.getElementById('mainNav');
  if (nav) { const open=nav.classList.toggle('open'); document.querySelector('.mobile-toggle')?.setAttribute('aria-expanded',String(open)); }
}

function setChain(chain, btn) {
  selectedChain = chain;
  document.querySelectorAll('#chainChips .chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  renderRadarTable();
}

function setRisk(risk, btn) {
  selectedRisk = risk;
  document.querySelectorAll('#riskChips .chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  renderRadarTable();
}

function renderRadarTable() {
  const tbody = document.getElementById('radarRows');
  if (!tbody) return;
  if (!document.getElementById('demoMode')?.checked) {
    tbody.replaceChildren();
    if(window.renderCachedDiscovery)window.renderCachedDiscovery(tbody,selectedChain,selectedRisk);
    else {const cell=tbody.insertRow().insertCell();cell.colSpan=8;cell.textContent='Discovery unavailable. Research an address above.';}
    return;
  }
  const query = (document.getElementById('assetSearch')?.value || '').toLowerCase();

  const rows = SAMPLE_ASSETS.filter(a => {
    const okChain = selectedChain === 'ALL' || a.chain === selectedChain;
    const okRisk = selectedRisk === 'ALL' || a.status === selectedRisk;
    const okQuery = !query || a.symbol.toLowerCase().includes(query) || a.name.toLowerCase().includes(query) || a.contract.toLowerCase().includes(query);
    return okChain && okRisk && okQuery;
  });

  tbody.innerHTML = rows.map(a => `
    <tr>
      <td>
        <div class="v4-inline-17">${a.symbol} <span class="v4-inline-18">— ${a.name}</span></div>
        <div class="v4-inline-19 mono">${a.contract}</div>
      </td>
      <td><span class="badge badge-cyan">${a.chain}</span></td>
      <td>
        <div class="v4-inline-20 mono">${a.clusterPct}</div>
        <div class="v4-inline-21">${a.clusterNote}</div>
      </td>
      <td class="v4-inline-22 mono">${a.liquidity}</td>
      <td class="mono">${a.retention}</td>
      <td class="v4-inline-23 mono">${a.pviScore}</td>
      <td><span class="badge ${a.badgeClass}">EXAMPLE: ${a.badgeLabel}</span></td>
      <td><button class="chip" data-v4-asset="${a.id}">Token Passport →</button></td>
    </tr>
  `).join('');
}

function inspectAsset(id) {
  const asset = SAMPLE_ASSETS.find(x => x.id === id);
  if (!asset) return;
  document.getElementById('passportTitle').textContent = `${asset.symbol} (${asset.chain}) — Fictional example passport`;
  document.getElementById('passportContent').innerHTML = `
    <div class="v4-inline-24">
      <span class="badge ${asset.badgeClass}">EXAMPLE: ${asset.badgeLabel}</span>
      <span class="badge badge-cyan">PVI INDEX: ${asset.pviScore}</span>
      <span class="badge badge-cyan">DATA COVERAGE: ${asset.completeness}</span>
    </div>
    <div class="card">
      <div class="card-tag">CONTRACT &amp; TELEMETRY SUMMARY</div>
      <p class="v4-inline-25 mono">${asset.contract}</p>
      <p><strong>Wallet DNA Cluster Share:</strong> ${asset.clusterPct} (${asset.clusterNote})</p>
      <p><strong>Liquidity Reserve State:</strong> ${asset.liquidity}</p>
      <p><strong>30-Day Holder Retention:</strong> ${asset.retention}</p>
    </div>
    <div class="card">
      <div class="card-tag">FICTIONAL EXAMPLE TIMELINE</div>
      <div class="v4-inline-26">
        ${asset.timeline.map(ev => `
          <div class="timeline-entry">
            <div class="v4-inline-27 mono">${ev.ts}</div>
            <div class="v4-inline-28">${ev.detail}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
  document.getElementById('passportOverlay').classList.add('open');
}

function closePassport() {
  const el = document.getElementById('passportOverlay');
  if (el) el.classList.remove('open');
}

// Background ambient node mesh
(function initMesh() {
  const canvas = document.getElementById('bgMeshCanvas');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w, h;
  const pts = [];
  function resize() {
    w = canvas.width = canvas.offsetWidth;
    h = canvas.height = canvas.offsetHeight;
  }
  window.addEventListener('resize', resize);
  resize();
  for (let i = 0; i < 40; i++) {
    pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3 });
  }
  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
      ctx.fillStyle = 'rgba(0, 229, 255, 0.5)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2); ctx.fill();
      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 130) {
          ctx.strokeStyle = `rgba(0, 229, 255, ${(1 - d / 130) * 0.2})`;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
    }
    requestAnimationFrame(tick);
  }
  tick();
})();

document.addEventListener('DOMContentLoaded', renderRadarTable);

document.addEventListener("DOMContentLoaded",()=>{document.getElementById("demoMode")?.addEventListener("change",()=>{closePassport();renderRadarTable()});document.addEventListener("keydown",e=>{if(e.key==="Escape"){closePassport();document.getElementById("mainNav")?.classList.remove("open");document.querySelector(".mobile-toggle")?.setAttribute("aria-expanded","false")}})});

// Keep V4 interactions compatible with the existing gateway content security policy.
document.querySelectorAll('[data-v4-action]').forEach(control => {
  const action = control.dataset.v4Action;
  if (action === 'search') {
    control.addEventListener('input', renderRadarTable);
    return;
  }
  control.addEventListener('click', event => {
    if (action === 'menu') toggleMobileNav();
    if (action === 'close-passport' || (action === 'passport-backdrop' && event.target === control)) {
      closePassport();
    }
    if (action.startsWith('chain-')) setChain(action.slice(6), control);
    if (action.startsWith('risk-')) setRisk(action.slice(5), control);
  });
});

document.getElementById('radarRows')?.addEventListener('click', event => {
  const button = event.target.closest('button[data-v4-asset]');
  if (button && document.getElementById('demoMode')?.checked) inspectAsset(button.dataset.v4Asset);
});

// Authenticated TEST only. A feed outage never cancels a server-side observation.
(()=>{
 if(document.documentElement.dataset.review!=='authenticated')return;
 const notice=document.querySelector('.preview-notice');
 if(!notice)return;
 const path=location.pathname,home=/\/frontend-v4-review\/(index\.html)?$/.test(path);
 const monitor=path.endsWith('/monitor.html'),terminal=path.endsWith('/terminal.html');
 const k='radar.review.target.v1';
 const remember=record=>{
  try{
   if(!record)sessionStorage.removeItem(k);
   else sessionStorage.setItem(k,JSON.stringify({...record,at:Date.now()}));
  }catch{}
 };
 const target=()=>{
  try{
   const t=JSON.parse(sessionStorage.getItem(k)),age=Date.now()-t.at;
   if(Number.isSafeInteger(t.at)&&age>=0&&age<900000&&['base','ethereum','solana','bsc'].includes(t.chain)&&
    window.RadarUnifiedSearch?.valid(t.chain,t.address)&&window.RadarUnifiedSearch.valid(t.chain,t.pool))return t;
  }catch{}
 };
 window.RadarReviewScope={remember,target};
 if(!home&&!monitor&&!terminal)return;
 const label=document.createElement('span'),retry=document.createElement('button');
 label.setAttribute('role','status');retry.type='button';retry.className='btn';retry.textContent='Retry feed';
 notice.replaceChildren(label,' ',retry);
 let checking=false,stamp='',state='',lastCheck=0;
 function display(connected,message){
  state=connected?'ready':'offline';
  label.textContent=connected?message:'Standby — Live Feed Disconnected'+(stamp?' · Last discovery '+stamp:'');
  retry.hidden=connected;
  retry.disabled=checking||!navigator.onLine;
 }
 function snapshot(data){
  if(!navigator.onLine||!['READY','EMPTY','STALE'].includes(data?.status))return display(false);
  const seen=Date.parse(data.scan_completed_at_utc);
  stamp=Number.isFinite(seen)&&seen<=Date.now()?new Date(seen).toISOString():'';
  const fresh=data.status==='READY'&&stamp&&Date.parse(data.expires_at_utc)>Date.now();
  display(true,fresh?'Discovery connected · Unverified leads · '+stamp:
   data.status==='EMPTY'?'Discovery connected · No cached candidates':'Discovery connected · Historical metadata only'+(stamp?' · '+stamp:''));
 }
 async function check(){
  if(checking||document.hidden||!navigator.onLine||Date.now()-lastCheck<1500)return;
  checking=true;retry.disabled=true;lastCheck=Date.now();
  try{
   const response=await fetch('/api/radar/snapshot',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(12500)});
   if(!response.ok)throw Error();
   snapshot(await response.json());
  }catch{display(false);}
  finally{checking=false;retry.disabled=!navigator.onLine;}
 }
 window.RadarFeed={snapshot,disconnect:()=>display(false)};
 retry.onclick=()=>terminal&&window.RadarRefreshDiscovery?window.RadarRefreshDiscovery():check();
 window.addEventListener('offline',()=>display(false));
 let recover;
 function resume(){
  clearTimeout(recover);
  if(!navigator.onLine||document.hidden||state!=='offline')return;
  recover=setTimeout(()=>{if(navigator.onLine&&!document.hidden&&state==='offline'&&!checking){retry.disabled=false; retry.click();}},Math.max(0,lastCheck+1510-Date.now()));
 }
 window.addEventListener('online',resume);
 document.addEventListener('visibilitychange',resume);
 if(!navigator.onLine)display(false);
 else{
  label.textContent='Authenticated TEST · Checking discovery…';retry.hidden=true;
  if(!terminal)check();
 }
})();
