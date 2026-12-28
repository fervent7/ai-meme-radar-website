'use strict';

const {validateSnapshot,ownerAddress,classifyDistribution}=require('./holder-distribution.js');
const {projectRelationships} = require('./wallet-relationships.cjs');
const {projectSwapAttribution} = require('./swap-attribution.cjs');

const HISTORY_URL = 'https://ai-meme-radar-verify-test.onrender.com/api/research/risk-history';
const ONCHAIN_URL = new URL('/api/research/onchain-history', HISTORY_URL);
const CHAINS = new Set(require('./unified-search.js').CHAINS);
const MAX_BYTES = 1024 * 1024;

function validAddress(chain, value) {
  return typeof value === 'string' && (chain === 'solana'
    ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
    : /^0x[a-fA-F0-9]{40}$/).test(value);
}

function readTarget(params) {
  const chain = params.get('chain');
  const address = params.get('address');
  const pool = params.get('pool');
  if (params.size !== 3 || !CHAINS.has(chain) ||
      !validAddress(chain, address) || !validAddress(chain, pool)) return null;
  return { chain, address, pool };
}

function matches(chain, actual, expected) {
  if (!validAddress(chain, actual)) return false;
  return chain === 'solana' ? actual === expected : actual.toLowerCase() === expected.toLowerCase();
}

function timestamp(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!match || !Number.isFinite(Date.parse(value))) return null;
  // Date.parse can silently normalize a nonexistent calendar date.
  const day = new Date(match[1] + 'T00:00:00Z');
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === match[1]
    ? value : null;
}

function instantKey(value) {
  const fraction = /\.(\d+)(?:Z|[+-]\d\d:\d\d)$/.exec(value)?.[1] ?? '';
  return Date.parse(value) + ':' + fraction.padEnd(6, '0').slice(3, 6);
}

function compareInstants(left, right) {
  return Date.parse(left) - Date.parse(right) ||
    instantKey(left).localeCompare(instantKey(right));
}

function marketNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function coverageHold(value, {chain,address,pool}, observationCount) {
  if (value === undefined) return null; // Legacy backend: own row validation still applies.
  const id = value?.identity;
  const valid = value && !Array.isArray(value) && value.schema_version === 1 &&
    value.scope === 'RESEARCH_ONLY' && value.input_basis === 'SAVED_HISTORY' &&
    value.transaction_authorized === false && value.current_security_clearance === false &&
    id?.chain === chain && matches(chain,id.token_address,address) && matches(chain,id.pool_address,pool);
  if (!valid) return {status:'EVIDENCE_HELD',reason:'COVERAGE_INVALID',observations:[]};
  const reason = value.evidence_reason;
  if (reason === 'FUTURE_MARKET_OBSERVATION' && observationCount === 0)
    return {status:'EVIDENCE_HELD',reason,observations:[]};
  if (reason === undefined && value.status === 'UNAVAILABLE' &&
      value.reason === 'CHAIN_COVERAGE_UNSUPPORTED' &&
      value.metrics && !Array.isArray(value.metrics) &&
      typeof value.metrics === 'object' && Object.keys(value.metrics).length === 0) {
    // Keep independently validated saved rows available for broader discovery chains.
    return null;
  }
  if (value.status !== undefined || (reason !== undefined && reason !== 'NO_CACHED_OBSERVATIONS') ||
      (reason === 'NO_CACHED_OBSERVATIONS' && observationCount !== 0)) {
    return {status:'EVIDENCE_HELD',reason:'SAVED_EVIDENCE_NOT_VALIDATED',observations:[]};
  }
  return null;
}

function reportedLiquidityWindow(observations) {
  const samples = [];
  for (const row of observations) { // Most recent first; stop at any evidence gap.
    if (Date.parse(row.observed_at_utc) > Date.now() ||
        row.market_source !== 'DexScreener token-pairs API' ||
        !Number.isFinite(row.liquidity_usd) || row.liquidity_usd < 0 || row.liquidity_usd > 1e18) break;
    samples.push(row);
  }
  if (samples.length < 2) return null;
  const first = samples.at(-1), latest = samples[0];
  const change = latest.liquidity_usd - first.liquidity_usd;
  const percent = first.liquidity_usd > 0 ? 100 * (change / first.liquidity_usd) : null;
  const sample = row => ({liquidity_usd:row.liquidity_usd, observed_at_utc:row.observed_at_utc});
  return {verification:'REPORTED', historical_only:true, source:'DexScreener token-pairs API',
    observations:samples.length, first:sample(first), latest:sample(latest), change_usd:change,
    change_pct:Number.isFinite(percent) ? percent : null,
    direction:change < 0 ? 'DECREASED' : change > 0 ? 'INCREASED' : 'UNCHANGED',
    security_inference:'NOT_ESTABLISHED'};
}

const COVERAGE_METRICS = ['liquidity_usd','volume_5m_usd','buys_5m','sells_5m','holder_count','unique_buyers_5m','holder_growth_pct'];
function projectCoverage(value, target) {
  const missing = {status:'UNAVAILABLE',metrics:[],pvi_issuance_status:'NOT_ISSUED',revocation_status:'NOT_CHECKED'};
  if (!value) return missing; // Legacy hosted history remains usable, never upgraded to a passport.
  if (coverageHold(value,target,0) || value.pvi_issuance_status !== 'NOT_ISSUED' ||
      value.revocation_status !== 'NOT_CHECKED' || value.freshness_basis !== 'SOURCE_OBSERVATION_TIME_NOT_PVI_EXPIRY' ||
      !timestamp(value.evaluated_at_utc) || Date.parse(value.evaluated_at_utc)>Date.now() ||
      !Number.isSafeInteger(value.max_age_seconds) || value.max_age_seconds<1 || value.max_age_seconds>86400 ||
      !value.metrics || Object.keys(value.metrics).length!==COVERAGE_METRICS.length) return missing;
  const metrics = [];
  for (const name of COVERAGE_METRICS) {
    const row=value.metrics[name];
    if (!row || !['VERIFIED','REPORTED','UNAVAILABLE'].includes(row.verification)) return missing;
    const observed=timestamp(row.observed_at_utc),until=timestamp(row.fresh_until_utc);
    const source=['DexScreener token-pairs API','Helius getTokenAccounts'].includes(row.source) ? row.source : null;
    const usable=source && observed && until && Date.parse(observed)<=Date.parse(value.evaluated_at_utc) &&
      Date.parse(until)===Date.parse(observed)+value.max_age_seconds*1000 && Date.parse(until)>Date.now() &&
      row.freshness==='WITHIN_BOUND' && row.reason==='EVIDENCE_ACCEPTED' &&
      row.verification!=='UNAVAILABLE' && Number.isFinite(row.value) &&
      (name==='holder_growth_pct' || row.value>=0) &&
      (!['buys_5m','sells_5m','holder_count','unique_buyers_5m'].includes(name)||Number.isSafeInteger(row.value)) &&
      (!['holder_count','holder_growth_pct','unique_buyers_5m'].includes(name)||row.verification==='VERIFIED');
    const expired=until && Date.parse(until)<=Date.now();
    metrics.push({name,verification:usable?row.verification:'UNAVAILABLE',value:usable?row.value:null,
      source,observed_at_utc:observed,fresh_until_utc:until && observed && Date.parse(until)===Date.parse(observed)+value.max_age_seconds*1000?until:null,
      freshness:usable?'WITHIN_BOUND':expired?'STALE':'UNAVAILABLE'});
  }
  return {...missing,status:'SAVED_SOURCE_INVENTORY',evaluated_at_utc:value.evaluated_at_utc,metrics};
}

function projectHistory(data, { chain, address, pool }) {
  if (data?.chain !== chain || !matches(chain, data.contract_address, address) ||
      !Array.isArray(data.pools) || data.pools.length > 200) throw Error('Invalid history');
  if (data.storage_error) throw Error('Storage unavailable');
  const matching = data.pools.filter(item => matches(chain, item?.pool_address, pool));
  if (!matching.length) return { status: 'EMPTY', observations: [], holder_trend: null };
  if (matching.length !== 1 || !Array.isArray(matching[0].observations) ||
      matching[0].observations.length > 24) throw Error('Invalid pool history');
  const held = coverageHold(matching[0].evidence_coverage,{chain,address,pool},matching[0].observations.length);
  if (held) return held;

  const observations = [];
  const holderCounts = new Map();
  const marketTimes = new Map();
  for (const row of matching[0].observations) {
    if (row?.chain !== chain || !matches(chain, row.contract_address, address) ||
        !matches(chain, row.pool_address, pool)) throw Error('Observation identity mismatch');
    const observed = timestamp(row.observed_at_utc);
    if (!observed) throw Error('Invalid market timestamp');
    if (Date.parse(observed) > Date.now())
      return {status:'EVIDENCE_HELD',reason:'FUTURE_MARKET_OBSERVATION',observations:[]};
    const marketTime = instantKey(observed);
    const holderTime = timestamp(row.holder_observed_at_utc);
    const verified = chain === 'solana' && row.address_identity_version === 2 &&
      row.holder_status === 'VERIFIED' && row.holder_source === 'Helius getTokenAccounts' &&
      holderTime && Number.isSafeInteger(row.holder_count) && row.holder_count >= 0;
    if(verified){
      const micros=value=>{const [ms,sub]=instantKey(value).split(':');return BigInt(ms)*1000n+BigInt(sub);};
      if(micros(holderTime)-micros(observed)>300000000n)
        return {status:'EVIDENCE_HELD',reason:'HOLDER_TIME_AFTER_RECORD_TOLERANCE',observations:[]};
    }
    const count = verified ? row.holder_count : null;
    if (verified) {
      const key = instantKey(holderTime);
      if (holderCounts.has(key) && holderCounts.get(key).count !== count) throw Error('Conflicting holder evidence');
      holderCounts.set(key, { count, observed_at_utc: holderTime });
    }
    const marketSource = row.source === 'DexScreener token-pairs API' ? row.source : null;
    const observation = {
      observed_at_utc: observed,
      market_source: marketSource,
      liquidity_usd: marketSource ? marketNumber(row.liquidity_usd) : null,
      volume_5m_usd: marketSource ? marketNumber(row.volume_5m_usd) : null,
      holder_count: count,
      holder_observed_at_utc: verified ? holderTime : null
    };
    for(const key of ['buys_5m','sells_5m']){
      if(marketSource&&Number.isSafeInteger(row[key])&&row[key]>=0)observation[key]=row[key];
    }
    const evidence = JSON.stringify([
      observation.market_source, observation.liquidity_usd, observation.volume_5m_usd, observation.buys_5m, observation.sells_5m,
      observation.holder_count, verified ? instantKey(holderTime) : null
    ]);
    if (marketTimes.has(marketTime)) {
      if (marketTimes.get(marketTime) !== evidence) throw Error('Conflicting market evidence');
      continue;
    }
    marketTimes.set(marketTime, evidence);
    observations.push(observation);
  }

  const samples = [...holderCounts.values()].sort((left, right) =>
    compareInstants(left.observed_at_utc, right.observed_at_utc));
  const first = samples[0];
  const latest = samples.at(-1);
  const change = samples.length >= 2 ? latest.count - first.count : null;
  const holderTrend = change === null ? null : {
    status: change === 0 ? 'UNCHANGED' : change > 0 ? 'INCREASING' : 'DECLINING',
    verified_observations: samples.length,
    first, latest, growth_pct: first.count > 0 ? (change / first.count) * 100 : null
  };

  observations.sort((left, right) => compareInstants(right.observed_at_utc, left.observed_at_utc));
  return {
    status: observations.length ? 'READY' : 'EMPTY',
    observations, reported_liquidity_window: reportedLiquidityWindow(observations),
    evidence_inventory: projectCoverage(matching[0].evidence_coverage,{chain,address,pool}),
    holder_trend: holderTrend, latest_holder_observation: latest ?? null
  };
}

async function readBounded(response) {
  if (!response.body) throw Error('Missing history');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw Error('History too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)));
}

function projectOnchain(data, target) {
  if (data?.chain !== 'solana' || data.token_address !== target.address ||
      data.pool_address !== target.pool) throw Error('Invalid on-chain history identity');

  function projectRows(rows, kind, pool, project, blockTime = value => timestamp(value?.block_time_utc)) {
    if (!Array.isArray(rows) || rows.length > 24) throw Error('Invalid on-chain history');
    return rows.map(row => {
      if (row?.kind !== kind || row.chain !== 'solana' || row.token_address !== target.address ||
          row.pool_address !== pool || !timestamp(row.observed_at_utc) ||
          !['VERIFIED', 'UNAVAILABLE', 'ERROR'].includes(row.verification)) {
        throw Error('Invalid on-chain observation');
      }
      const observed = { observed_at_utc: row.observed_at_utc, verification: row.verification };
      if (row.verification !== 'VERIFIED') {
        const knownTransferReason = kind === 'token_transfers' &&
          ['BLOCK_TIME_UNAVAILABLE', 'TRANSFER_PAYLOAD_UNAVAILABLE'].includes(row.reason);
        const knownReserveReason = kind === 'pool_reserves' && row.reason === 'RESERVE_AMOUNT_UNAVAILABLE';
        if (row.verification === 'UNAVAILABLE' && (knownTransferReason || knownReserveReason)) {
          observed.reason = row.reason;
        }
        return observed;
      }
      const source = new URL(row.source);
      const chainTime = blockTime(row.payload);
      if (source.protocol !== 'https:' || source.username || source.password ||
          !Number.isSafeInteger(row.payload?.slot) || row.payload.slot < 1 ||
          !chainTime || Date.parse(chainTime)-Date.parse(row.observed_at_utc)>300000) {
        // Original clock consistency only; never refresh or authenticate evidence.
        throw Error('Invalid on-chain provenance');
      }
      return { ...observed, source: source.origin, slot: row.payload.slot,
        block_time_utc: chainTime, ...project(row.payload, row.reference) };
    });
  }

  const raw = value => {
    if (typeof value !== 'string' || !/^\d{1,20}$/.test(value) ||
        BigInt(value) > 0xffffffffffffffffn) throw Error('Invalid raw amount');
    return value;
  };
  const holders = projectRows(data.holder_observations, 'holder_distribution', null, (value, ref) => {
    if (!Number.isSafeInteger(value.holder_count) || value.holder_count < 0 ||
        value.method_version !== 'top-10-positive-owner-balances-v1' || ref !== String(value.slot)) {
      throw Error('Invalid holder evidence');
    }
    const supply = BigInt(raw(value.total_supply_raw));
    const top = BigInt(raw(value.top_10_balance_raw));
    if (supply <= 0n || top > supply) throw Error('Invalid holder concentration');
    const comparison=value.snapshot_comparison;
    if(comparison!==undefined && (!Number.isSafeInteger(comparison?.baseline_slot) ||
        comparison.baseline_slot<1 || comparison.baseline_slot>=value.slot ||
        !Number.isSafeInteger(comparison.baseline_holders) || comparison.baseline_holders<0 ||
        comparison.net_growth!==value.holder_count-comparison.baseline_holders ||
        !ownerAddress(comparison.blockhash))) {
      throw Error('Invalid snapshot comparison');
    }
    const distribution=classifyDistribution(validateSnapshot(value.owner_balance_snapshot,value.total_supply_raw,value.holder_count,value.top_10_balance_raw),value.owner_intelligence,value.slot);
    const scale=value.verified_scale;
    if(scale?.source==='CPMM_STATE_AND_SPL_VAULT'&&scale.slot===value.slot&&scale.mint===target.address&&
       Number.isInteger(scale.decimals)&&scale.decimals>=0&&scale.decimals<=255&&ownerAddress(scale.pool)&&
       distribution.owners?.some(o=>o.kind==='liquidity_pool'&&o.references.includes(scale.pool)&&
         o.accounts.some(a=>a.account===scale.vault&&a.balance_raw===o.balance_raw))){
      distribution.mint_decimals=scale.decimals;
    }
    const facts=value.mint_facts;
    if(distribution.status==='SAVED_RECONCILED'&&facts?.source==='FINALIZED_SPL_MINT'&&
       facts.slot===value.slot&&facts.mint===target.address&&facts.supply_raw===value.total_supply_raw&&
       Number.isInteger(facts.decimals)&&facts.decimals>=0&&facts.decimals<=255){
      if(distribution.mint_decimals!==undefined&&distribution.mint_decimals!==facts.decimals)
        throw Error('Conflicting mint precision');
      distribution.mint_decimals=facts.decimals;
      distribution.precision_source='FINALIZED_SPL_MINT';
      distribution.authorities={};
      for(const field of ['mintAuthority','freezeAuthority']){
        if(Object.hasOwn(facts,field)&&(facts[field]===null||ownerAddress(facts[field])))
          distribution.authorities[field]=facts[field];
      }
    }
    return { ...(comparison ? {comparison:{baseline_slot:comparison.baseline_slot,
      net_growth:comparison.net_growth}} : {}), holder_count: value.holder_count, method_version: value.method_version,
      owner_distribution:distribution,
      supply_basis: 'total_mint_supply',
      concentration_pct: Number((top * 10000n + supply / 2n) / supply) / 100 };
  });
  if (target.pool === undefined) return {status: holders.length?'READY':'EMPTY',
    chain:'solana',token_address:target.address,holders};
  const swaps = projectRows(data.swaps, 'pool_swaps', target.pool, (value, ref) => {
    if (!['BUY', 'SELL'].includes(value.direction) || typeof ref !== 'string' ||
        !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(ref)) throw Error('Invalid swap evidence');
    let flow=null;
    if (['input_mint','output_mint','input_amount_raw','output_amount_raw','vault_balance_history'].some(k=>Object.hasOwn(value,k))) {
      try {
        const {input_mint,output_mint,vault_balance_history}=value;
        const input=BigInt(raw(value.input_amount_raw)),output=BigInt(raw(value.output_amount_raw));
        if(!ownerAddress(input_mint)||!ownerAddress(output_mint)||input_mint===output_mint||
          (value.direction==='SELL'?input_mint:output_mint)!==target.address||input<=0n||output<=0n||
          !Array.isArray(vault_balance_history)||vault_balance_history.length!==2)throw Error('Invalid swap flow');
        const [a,b]=vault_balance_history;
        if(!ownerAddress(a.address)||!ownerAddress(b.address)||a.address===b.address||a.mint!==input_mint||b.mint!==output_mint||
          BigInt(raw(a.after_raw))-BigInt(raw(a.before_raw))!==input||BigInt(raw(b.before_raw))-BigInt(raw(b.after_raw))!==output)throw Error('Invalid swap vault delta');
        flow={input_mint,output_mint,input_amount_raw:String(input),output_amount_raw:String(output),
          input_vault:a.address,output_vault:b.address};
      }catch{flow=null;}
    }
    return { direction: value.direction, signature: ref, organic: 'UNVERIFIED',flow,
      initiating_signer:value.initiating_signer??null,outer_index:value.outer_index??null,
      inner_index:value.inner_index??null };
  });
  const reserves = projectRows(data.reserves, 'pool_reserves', target.pool, (value, ref) => {
    if (value.protocol !== 'raydium-cpmm' || ref !== String(value.slot) ||
        !Array.isArray(value.vaults) || value.vaults.length !== 2 ||
        new Set(value.vaults.map(vault => vault.mint)).size !== 2 ||
        !value.vaults.some(vault => vault.mint === target.address)) throw Error('Invalid pool reserves');
    if ((value.configuration !== undefined && !ownerAddress(value.configuration)) ||
        value.vaults.some(v => v.address !== undefined && !ownerAddress(v.address)) ||
        (value.vaults[0].address !== undefined && value.vaults[0].address === value.vaults[1].address)) throw Error('Invalid reserve anchor');
    return { protocol:value.protocol, configuration:value.configuration??null, vaults: value.vaults.map(vault => {
      if (!validAddress('solana', vault.mint) || !Number.isInteger(vault.decimals) ||
          vault.decimals < 0 || vault.decimals > 255) throw Error('Invalid vault evidence');
      const reserve = raw(vault.reserve_raw);
      const balance = Object.hasOwn(vault, 'balance_raw') ? raw(vault.balance_raw) : null;
      if (balance !== null && BigInt(reserve) > BigInt(balance)) throw Error('Invalid reserve accounting');
      return { address:vault.address??null, mint:vault.mint, reserve_raw:reserve,
        balance_raw:balance, decimals:vault.decimals };
    }) };
  });
  const scope = 'STORED_MINT_RECORDS_NOT_POOL_ATTRIBUTED';
  let transfers = [];
  if (data.token_transfers !== undefined) {
    const coverage = data.token_transfer_coverage;
    if (coverage?.scope !== scope || coverage.complete_history !== false ||
        !Number.isSafeInteger(coverage.record_limit) || coverage.record_limit < 1 || coverage.record_limit > 256 ||
        !Array.isArray(data.token_transfers) || data.token_transfers.length > coverage.record_limit) {
      throw Error('Invalid stored transfer coverage');
    }
    transfers = projectRows(data.token_transfers, 'token_transfers', null, (value, ref) => {
      if (typeof ref !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(ref) ||
          !Array.isArray(value.transfers) || value.transfers.length > 128) throw Error('Invalid transfer evidence');
      const seen = new Set();
      const movements = value.transfers.map(item => {
        if (!Number.isSafeInteger(item.outer_index) || item.outer_index < 0 ||
            !(item.inner_index === null || Number.isSafeInteger(item.inner_index) && item.inner_index >= 0) ||
            !['source_account','destination_account','source_owner','destination_owner'].every(k=>validAddress('solana',item[k]))) {
          throw Error('Invalid transfer movement');
        }
        const key = item.outer_index + ':' + (item.inner_index ?? -1);
        if (seen.has(key)) throw Error('Duplicate transfer movement');
        seen.add(key);
        return {outer_index:item.outer_index,inner_index:item.inner_index,
          source_account:item.source_account,destination_account:item.destination_account,
          source_owner:item.source_owner,destination_owner:item.destination_owner,
          amount_raw:raw(item.amount_raw)};
      });
      return {signature:ref,movements,scope,complete_history:false};
    }, value => Number.isSafeInteger(value?.block_time_unix) && value.block_time_unix > 0 &&
      value.block_time_unix < 253402300800 ? new Date(value.block_time_unix * 1000).toISOString() : null);
  }
  const attribution=projectSwapAttribution(swaps,data.swap_attribution_coverage,target);
  return { status: holders.length || swaps.length || reserves.length || transfers.length ? 'READY' : 'EMPTY',
    reserve_scope:{chain:target.chain,token_address:target.address,pool_address:target.pool,synthetic_example:data.fixture_scope==='SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_OBSERVATION'},
    holders, swaps:attribution.status==='EVIDENCE_HELD'?swaps.map(row=>({
      verification:'UNAVAILABLE',observed_at_utc:row.observed_at_utc})):swaps, reserves, transfers,
    swap_attribution:{...attribution,synthetic_example:data.fixture_scope==='SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_OBSERVATION'},
    wallet_relationships: {...projectRelationships(data.wallet_relationships,transfers,target),
      synthetic_example:data.fixture_scope==='SYNTHETIC_CONTRACT_ONLY_NOT_CHAIN_OBSERVATION'} };
}

async function loadHistory(target, key, request = fetch, onchain = false, index = false) {
  const mintOnly = onchain && target.pool === undefined;
  const upstream = new URL(mintOnly ? new URL('/api/research/holder-history', HISTORY_URL) : onchain ? ONCHAIN_URL : HISTORY_URL);
  upstream.search = new URLSearchParams(mintOnly ? {address:target.address} : onchain ? { address: target.address, pool: target.pool }
    : { chain: target.chain, address: target.address });
  // Allow the isolated saved journal time to answer during Radar startup.
  const signal = AbortSignal.timeout(index ? 16000 : onchain ? 12000 : 6500);
  try {
    const response = await request(upstream, {
      headers: { Accept: 'application/json', 'X-Radar-Test-Key': key },
      redirect: 'manual',
      signal
    });
    const diagnostic={origin:response.headers.get('X-Radar-History-Hop')||'UNATTRIBUTED',
      request_id:response.headers.get('X-Radar-Request-Id')||null,
      backend_revision:response.headers.get('X-Radar-Backend-Revision')||'UNREPORTED',upstream_http_status:response.status};
    if (!response.ok) {
      if(response.status===503){
        try{
          const failure=await readBounded(response);
          if(failure?.status==='SAVED_HISTORY_UNAVAILABLE'&&diagnostic.origin==='RADAR_APPLICATION')return {status:'SAVED_HISTORY_UNAVAILABLE',observations:[],diagnostic};
          if(onchain&&diagnostic.origin==='RADAR_APPLICATION'&&['ONCHAIN_JOURNAL_NOT_CONFIGURED','ONCHAIN_JOURNAL_UNAVAILABLE'].includes(failure?.status))return {status:failure.status,observations:[],diagnostic};
        }catch{/* Unknown/malformed body remains generic unavailable; never expose storage detail. */}
        return {status:'UNAVAILABLE',observations:[],diagnostic};
      }
      await response.body?.cancel();
      if (response.status === 401 || response.status === 403) {
        return { status: 'BACKEND_AUTH_REQUIRED', observations: [], diagnostic };
      }
      if (response.status === 504 && !response.headers.has('Retry-After')) {
        return { status: 'BACKEND_TIMEOUT', observations: [], diagnostic };
      }
      if (response.status === 429 || response.status === 504) {
        const header = response.headers.get('Retry-After') ?? '';
        const seconds = /^\d+$/.test(header) ? Number(header)
          : Math.ceil((Date.parse(header) - Date.now()) / 1000);
        const retryAfter = Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 30;
        const status = response.status === 504 ? 'BACKEND_TIMEOUT' : 'RETRY_LATER';
        return { status, observations: [], retry_after_seconds: retryAfter, diagnostic };
      }
      return { status: 'UNAVAILABLE', observations: [], diagnostic };
    }
    const data = await readBounded(response);
    if(index){
      if(data?.chain!==target.chain||!matches(target.chain,data.contract_address,target.address)||!Array.isArray(data.pools)||data.pools.length>200||data.storage_error)throw Error('Invalid pool index');
      const pools=[],seen=new Set();
      for(const entry of data.pools){
        if(!validAddress(target.chain,entry?.pool_address))throw Error('Invalid pool identity');
        const canonical=target.chain==='solana'?entry.pool_address:entry.pool_address.toLowerCase();
        if(seen.has(canonical))throw Error('Duplicate pool identity');seen.add(canonical);
        const history=projectHistory(data,{...target,pool:entry.pool_address});
        pools.push({pool_address:entry.pool_address,status:history.status,returned_observations:history.observations.length,
          latest_observed_at_utc:history.observations[0]?.observed_at_utc||null,
          liquidity_usd:history.observations[0]?.liquidity_usd??null,
          liquidity_source:history.observations[0]?.market_source==='DexScreener token-pairs API'?'HISTORICAL_DEXSCREENER_REPORTED':'UNAVAILABLE'});
      }
      pools.sort((a,b)=>(b.latest_observed_at_utc||'').localeCompare(a.latest_observed_at_utc||'')||a.pool_address.localeCompare(b.pool_address));
      return {status:pools.length?'READY':'EMPTY',chain:target.chain,token_address:target.address,pools,diagnostic};
    }
    return {...(onchain ? projectOnchain(data, target) : projectHistory(data, target)),diagnostic};
  } catch (error) {
    if (signal.aborted || error?.name === 'TimeoutError') {
      return { status: 'BACKEND_TIMEOUT', observations: [] };
    }
    throw error;
  }
}

function readAsset(params){
 if(params.size!==2||!CHAINS.has(params.get('chain'))||!validAddress(params.get('chain'),params.get('address')))return null;
 return {chain:params.get('chain'),address:params.get('address')};
}
async function loadSavedTargets(address,key,request=fetch){
 const upstream=new URL('/api/research/saved-targets',HISTORY_URL);upstream.search=new URLSearchParams({address});
 const signal=AbortSignal.timeout(16000);
 try{
  const response=await request(upstream,{headers:{Accept:'application/json','X-Radar-Test-Key':key},redirect:'manual',signal});
  if(!response.ok){
   await response.body?.cancel();
   if(response.status===504&&!response.headers.has('Retry-After'))return {status:'BACKEND_TIMEOUT'};
   if(response.status===429||response.status===504){const raw=response.headers.get('Retry-After')||'';const seconds=/^\d+$/.test(raw)?Number(raw):Math.ceil((Date.parse(raw)-Date.now())/1000);return {status:'RETRY_LATER',retry_after_seconds:Number.isSafeInteger(seconds)&&seconds>0?seconds:30};}
   return {status:[401,403].includes(response.status)?'BACKEND_AUTH_REQUIRED':response.status===404?'BACKEND_ROUTE_UNAVAILABLE':'UNAVAILABLE'};
  }
  const data=await readBounded(response);
  if(!['READY','EMPTY'].includes(data?.status)||data.scope!=='SAVED_CANDIDATE_METADATA_ONLY'||data.asset_address!==address||data.security_clearance!==false||data.transaction_authorized!==false||!Array.isArray(data.targets)||data.targets.length>200)throw Error('Invalid saved targets');
  const model=require('./unified-search.js');model.merge(address,[],data.targets);
  if((data.status==='EMPTY')!==(data.targets.length===0))throw Error('Contradictory empty state');
  return {status:data.status,asset_address:address,targets:data.targets.map(x=>{
    const usable=x.status==='SAVED'&&timestamp(x.latest_observed_at_utc)&&Date.parse(x.latest_observed_at_utc)<=Date.now();
    return {chain:x.chain,asset_address:x.asset_address,pool_address:x.pool_address,status:usable?'SAVED':'EVIDENCE_HELD',
      returned_observations:usable&&Number.isSafeInteger(x.returned_observations)&&x.returned_observations>=0&&x.returned_observations<=24?x.returned_observations:0,
      liquidity_usd:usable?model.amount(x.liquidity_usd):null,
      liquidity_source:usable&&x.liquidity_source==='HISTORICAL_DEXSCREENER_REPORTED'?x.liquidity_source:'UNAVAILABLE',
      latest_observed_at_utc:usable?timestamp(x.latest_observed_at_utc):null,
      first_observed_at_utc:usable&&timestamp(x.first_observed_at_utc)&&Date.parse(x.first_observed_at_utc)<=Date.parse(x.latest_observed_at_utc)?x.first_observed_at_utc:null,
      window_basis:x.window_basis==='RETURNED_CACHE_WINDOW_NOT_TOTAL_DATABASE_HISTORY'?x.window_basis:null};
  })};
 }catch{return {status:signal.aborted?'BACKEND_TIMEOUT':'UNAVAILABLE'};}
}
module.exports = { readTarget, readAsset, loadHistory, loadSavedTargets };

