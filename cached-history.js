(() => {
  'use strict';
  const supportedChains = new Set(window.RadarUnifiedSearch?.CHAINS||['solana', 'bsc', 'base', 'ethereum']);
  const create = (tag, value) => {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    return element;
  };

  function formatUsd(value) {
    if (value === null) return 'Unavailable';
    if (value > 0 && value < 0.01) return 'Less than $0.01';
    return '$' + value.toLocaleString();
  }

  function observationExplorer(observations) {
    const section=create('section');section.className='saved-observation-explorer';
    section.setAttribute('aria-label','Inspect original saved observations');
    const samples=observations.slice().reverse();
    section.append(create('h6','Inspect a saved observation'),create('p','Move through this returned historical window. Selection performs no provider request and does not refresh evidence.'));
    const slider=create('input');slider.type='range';slider.min='0';slider.max=String(samples.length-1);slider.step='1';slider.value=slider.max;
    slider.setAttribute('aria-label','Saved observation');slider.disabled=samples.length<2;
    const previous=create('button','Previous observation'),next=create('button','Next observation');
    previous.type=next.type='button';const controls=create('div');controls.className='saved-window-controls';controls.append(previous,next);
    const position=create('p'),detail=create('dl');position.setAttribute('role','status');position.setAttribute('aria-live','polite');
    function show(){
      const index=Number(slider.value),row=samples[index];if(!row)return;
      previous.disabled=index===0;next.disabled=index===samples.length-1;
      position.textContent='Observation '+(index+1)+' of '+samples.length+' · '+row.observed_at_utc;
      slider.setAttribute('aria-valuetext',position.textContent);detail.replaceChildren();
      const money=value=>Number.isFinite(value)&&value>=0?formatUsd(value):'Unavailable';
      const holders=Number.isSafeInteger(row.holder_count)&&row.holder_count>=0?String(row.holder_count):'Unavailable';
      for(const [label,value]of [['Historical market observation',row.observed_at_utc],['Market source',row.market_source||'Unavailable'],
        ['Reported liquidity',money(row.liquidity_usd)],['Reported five-minute volume',money(row.volume_5m_usd)],
        ['Saved verified holder count',holders],['Original holder lookup time',row.holder_observed_at_utc||'Unavailable']]){
        detail.append(create('dt',label),create('dd',value));
      }
    }
    slider.addEventListener('input',show);
    previous.addEventListener('click',()=>{slider.value=String(Math.max(0,Number(slider.value)-1));show();});
    next.addEventListener('click',()=>{slider.value=String(Math.min(samples.length-1,Number(slider.value)+1));show();});
    section.append(slider,controls,position,detail,create('p','Historical research only. Missing values remain unavailable. Buyer growth, current security and trade permission are not established.'));
    show();return section;
  }

  function coverage(history, identity) {
    const section = create('section');
    section.className = 'evidence-coverage';
    section.setAttribute('aria-label', 'Saved evidence coverage');
    section.append(create('h5', 'Evidence coverage'), create('p',
      'Saved observations, not a current security clearance. Loading history does not refresh its original timestamps.'));
    const grid = create('div');
    grid.className = 'evidence-coverage-grid';
    const holder = history.latest_holder_observation;
    const liquidity = history.observations.find(row => row.liquidity_usd !== null);
    const rows = [
      ['Holder evidence', holder ? 'Verified saved count' : 'Unavailable',
        holder ? holder.count + ' owner addresses · ' + holder.observed_at_utc + ' · Helius getTokenAccounts'
          : 'No verified holder observation supplied.'],
      ['Liquidity evidence', liquidity ? 'Reported saved value' : 'Unavailable',
        liquidity ? formatUsd(liquidity.liquidity_usd) + ' · ' + liquidity.observed_at_utc + ' · ' + liquidity.market_source
          : 'No attributed liquidity observation supplied.'],
      ['Buyer verification', 'Unverified', 'Unique buyer-wallet growth is not established by this saved history.'],
      ['Security checks', 'Unavailable', 'Contract restrictions and sequential sellability proof are not supplied by this history.']
    ];
    for (const [label, state, detail] of rows) {
      const card = create('article');
      if(label==='Holder evidence')card.className='market-holder-card';
      card.append(create('h6', label), create('strong', state), create('p', detail));
      grid.append(card);
    }
    const audit = create('details');
    audit.className = 'saved-evidence-identity';
    audit.append(create('summary', 'Research identity and saved window'));
    const fields = create('dl');
    const observations = history.observations;
    for (const [label, value] of [
      ['Chain', identity.chain], ['Token address', identity.token], ['Pool address', identity.pool],
      ['Distinct saved market observations', String(observations.length)],
      ['First market observation', observations.at(-1).observed_at_utc],
      ['Last market observation', observations[0].observed_at_utc]
    ]) fields.append(create('dt', label), create('dd', value));
    audit.append(fields, create('p', 'Market observation times are distinct from holder lookup times. This saved window is not a live price, holder-growth, or security guarantee.'));
    if(['solana','bsc','base','ethereum'].includes(identity.chain)){
      const link=create('a','Preview conditions for this exact saved target');link.className='outline';
      link.href='automation.html?'+new URLSearchParams({chain:identity.chain,address:identity.token,pool:identity.pool});audit.append(link);
    }
    section.append(grid, audit, liquidityMovement(history.reported_liquidity_window), observationExplorer(observations), selectedPassport(history, identity));
    return section;
  }

  function liquidityMovement(comparison) {
    const movement = create('aside');
    movement.className = 'saved-liquidity-movement';
    movement.append(create('h6','Saved liquidity movement'));
    if (comparison) {
      movement.setAttribute('data-direction', comparison.direction);
      const percent = comparison.change_pct === null ? 'Percentage unavailable' :
        Number(comparison.change_pct.toFixed(2)) + '%';
      movement.append(create('strong', 'Reported ' + comparison.direction.toLowerCase() + ' · ' + percent),
        create('p', formatUsd(comparison.first.liquidity_usd) + ' → ' + formatUsd(comparison.latest.liquidity_usd) +
          ' · ' + comparison.observations + ' saved market observations'),
        create('p', comparison.first.observed_at_utc + ' → ' + comparison.latest.observed_at_utc + ' · ' + comparison.source));
    } else {
      movement.append(create('strong','Comparison unavailable'),
        create('p','At least two consecutive same-source liquidity observations are required. Missing values and source changes break the comparison.'));
    }
    movement.append(create('p','Historical reported values only. A change does not establish current reserves, a liquidity drain, coordinated selling or sellability.'));
    return movement;
  }

  function selectedPassport(history, identity, {pvi=false,report=null} = {}) {
    const section=create('section');section.className='selected-passport';
    section.setAttribute('data-research-views','passport');
    section.setAttribute('aria-label',pvi?'Selected PVI evidence inputs':'Selected token passport evidence');
    section.append(create('h5',pvi?'Proof of Verified Interest · saved inputs':'Living Token Passport · saved evidence dossier'),
      create('strong','INCOMPLETE · PVI NOT ISSUED'),
      create('p',identity.chain+' · Token '+identity.token+' · Pool '+identity.pool),
      create('p','Original saved records for this exact selection. Research freshness deadlines are not PVI expiry. Independent attestation, trusted revocation checks and current security clearance are unavailable. No trading permission.'));
    const observations=history.observations;
    const inventory=history.evidence_inventory;
    const sourceDetails=create('div');sourceDetails.className='passport-reading';
    sourceDetails.setAttribute('role','status');sourceDetails.setAttribute('aria-live','polite');
    const choices=create('div');choices.className='saved-window-controls passport-metrics';
    const labels={liquidity_usd:'Reported liquidity',volume_5m_usd:'Five-minute volume',buys_5m:'Buy count',sells_5m:'Sell count',holder_count:'Holder count',unique_buyers_5m:'Unique buyer wallets',holder_growth_pct:'Holder growth'};
    const available=inventory?.status==='SAVED_SOURCE_INVENTORY';
    const metrics=available?inventory.metrics:Object.keys(labels).map(name=>({name,verification:'UNAVAILABLE',freshness:'UNAVAILABLE',value:null}));
    const audit=create('details');audit.className='passport-technical';
    audit.append(create('summary','Technical evidence and original source times'),create('p',available?
      'Backend evidence assessment: '+inventory.evaluated_at_utc:'Source validity assessment unavailable from this backend revision. Historical values below do not establish current evidence or an issued passport.'));
    const technical=create('div');audit.append(technical);
    const buttons=[];
    let active=0,ledger=null,chainEvidence=null;
    function inspect(index){
      active=index;
      const row=metrics[index],name=row.name;
      const expired=row.fresh_until_utc && Date.parse(row.fresh_until_utc)<=Date.now();
      const verification=expired?'UNAVAILABLE':row.verification, freshness=expired?'STALE':row.freshness;
      for(const [i,item] of buttons.entries())item.setAttribute('aria-pressed',String(i===index));
      sourceDetails.replaceChildren(create('h6',labels[name]),create('p','Current assessment · Evidence state: '+verification+(verification===freshness?'':' · '+freshness)),
        create('p','Value at that assessment: '+(expired||row.value==null?'Unavailable':String(row.value))));
      technical.replaceChildren(create('p','Source: '+(row.source||'Unavailable')),
        create('p','Original source time: '+(row.observed_at_utc||'Unavailable')),
        create('p','Research freshness deadline: '+(row.fresh_until_utc||'Unavailable')));
      let hasMovement=false;
      if(name==='liquidity_usd'){
        const s=chainEvidence?.observedSample;
        if(s&&ledger&&identity.chain==='solana'&&s.address===identity.token&&s.pool===identity.pool&&
           s.slot===ledger.slot&&s.supply===ledger.supply){
          for(const e of s.events||[]){
            if(e.vaults?.length!==2||!e.vaults.every(v=>v.before_raw!==undefined&&v.after_raw!==undefined))continue;
            hasMovement=true;
            sourceDetails.append(create('strong','Historical vault evidence · '+e.kind+' · Slot '+e.slot),
             create('p',e.observed+' · '+e.signature));
            for(const v of e.vaults)sourceDetails.append(create('p',v.mint+' · '+v.before_raw+' → '+v.after_raw+' raw units'));
          }
          if(hasMovement)sourceDetails.append(create('p','Partial transaction coverage. Vault balances and reported USD valuations are separate measurements.'));
        }
      }
      if(name==='holder_count'||name==='holder_growth_pct'){
        if(!ledger){sourceDetails.append(create('p','No reconciled finalized snapshot loaded.'));return;}
        const s=ledger;
        sourceDetails.append(create('strong','Historical · VERIFIED · '+(name==='holder_count'?s.count+' positive owners':
          s.growth==null?'Growth unavailable':(s.delta>0?'+':'')+s.delta+(Math.abs(s.delta)===1?' owner (':' owners (')+s.growth+')')),
          create('p','Finalized slot '+s.slot+' · '+s.blockTime+' · Provider '+s.source),
          create('p',s.baseline==null?'Baseline unavailable':'Baseline '+s.baseline+' owners at slot '+s.baselineSlot+' → '+s.count+' owners. Net snapshot change, outside the current assessment.'));
      }else if(name==='unique_buyers_5m'){
        const sample=chainEvidence?.observedSample;
        if(sample&&ledger&&sample.address===identity.token&&sample.pool===identity.pool&&
           ledger.slot===sample.slot&&ledger.supply===sample.supply){
          if(sample.window){
            const w=sample.window,b=w.buyers;
            sourceDetails.append(create('strong','Historical pool and vault evidence · '+b.current+' distinct buyers'),
              create('p',w.start+' to '+w.end+' · Two closed five-minute intervals · '+b.previous+' → '+b.current+
              ' · Growth '+(b.growth_pct===null?'undefined':b.growth_pct.toFixed(2)+'%')+' · Returning '+b.returning+
              ' · New to interval '+b.new_to_window+' · Distinct sellers '+w.sellers.current+' · Organic activity unverified.'));
            return;
          }
          sourceDetails.append(create('p','Partial transaction sample · '+sample.buyers+' distinct buying owners · '+
            sample.sellers+' distinct selling owners · '+sample.matched+' matched swaps · '+sample.unresolved+
            ' unresolved · Finalized anchor '+sample.slot+'. These are sample counts only.'));
        }
        const model=chainEvidence?.swap_attribution;
        const buys=model?.status==='HISTORICAL_OBSERVED_SIGNERS'?model.records.filter(x=>x.direction==='BUY'&&x.flow):[];
        if(buys.length)sourceDetails.append(create('p',new Set(buys.map(x=>x.initiating_signer)).size+' historical BUY signers in incomplete saved swaps.'));
        sourceDetails.append(create('p','Verified five-minute buyer coverage and buyer growth unavailable. Trade counts cannot identify distinct wallets.'));
      }else{
        const proof=chainEvidence?.observedSample;
        const side=name==='buys_5m'?'buyers':name==='sells_5m'?'sellers':null;
        if(side&&identity.chain==='solana'&&proof?.window?.[side]&&ledger&&
           proof.address===identity.token&&proof.pool===identity.pool&&proof.slot===ledger.slot&&proof.supply===ledger.supply){
          const w=proof.window,a=w[side];
          sourceDetails.append(create('strong','Historical finalized swaps · '+a.transactions+' transactions · '+a.current+' distinct '+side),
            create('p','Five minutes ending '+w.end+' · Prior interval '+a.previous+' distinct '+side+
              ' · Returning '+a.returning+' · Repeat '+a.repeated+' · Pool and both vaults · Slot '+ledger.slot));
        }
        if(report&&report.identity.chain===identity.chain&&report.identity.token===identity.token&&report.identity.pool===identity.pool&&Number.isFinite(report.market[name])){
          const stamp=Date.parse(report.observed_at_utc);
          const fresh=Date.now()>=stamp&&Date.now()-stamp<120000;
          sourceDetails.append(create('strong',(fresh?'Provider report':'Historical provider report')+' · '+(name.endsWith('_usd')?formatUsd(report.market[name]):String(report.market[name]))),
           create('p',report.source+' · '+report.observed_at_utc+' · Not a verified blockchain measurement.'));
          if(name==='liquidity_usd')sourceDetails.append(create('p','Reported liquidity changes cannot classify deposits or withdrawals.'));
          return;
        }
        const sample=observations.find(x=>x.market_source==='DexScreener token-pairs API'&&Number.isFinite(x[name]));
        sourceDetails.append(create('strong',sample?'Historical · REPORTED · '+(name.endsWith('_usd')?formatUsd(sample[name]):String(sample[name])):'Historical value unavailable'));
        if(sample)sourceDetails.append(create('p',sample.observed_at_utc+' · '+sample.market_source));
        if(name==='liquidity_usd'&&!hasMovement)sourceDetails.append(create('p','Classified liquidity events · Unverified. Reported USD changes do not establish deposits or withdrawals.'));
      }
    }
    for(const [i,row] of metrics.entries()){
      const button=create('button',labels[row.name]);button.type='button';button.setAttribute('data-metric',row.name);
      buttons.push(button);button.addEventListener('click',()=>inspect(i));choices.append(button);
    }
    section.append(choices,sourceDetails,audit);
    if(available){
      const expire=()=>{
        if(!section.isConnected)return;
        inspect(active);schedule();
      };
      function schedule(){
        const now=Date.now(),deadlines=metrics.map(m=>Date.parse(m.fresh_until_utc)).filter(t=>t>now);
        if(deadlines.length)setTimeout(expire,Math.min(...deadlines)-now+1);
      }
      schedule();
    }
    if(report){
      const remaining=Date.parse(report.observed_at_utc)+120000-Date.now();
      if(remaining>0)setTimeout(()=>{if(section.isConnected)inspect(active);},remaining+1);
    }
    section.bindEvidence=(summary,chain)=>{ledger=summary;chainEvidence=chain;inspect(active);};
    inspect(0);
    if(!observations.length){
      section.append(create('p','No saved market observations are available for this exact pool. On-chain evidence is assessed independently.'));
      return section;
    }
    const label=create('label','Original saved evidence timeline');
    const select=create('select');select.setAttribute('aria-label','Passport saved observation');
    const samples=observations.slice().reverse(),detail=create('dl');
    for(let i=0;i<samples.length;i++){const option=create('option',samples[i].observed_at_utc);option.value=String(i);select.append(option);}
    select.value=String(samples.length-1);
    const show=()=>{const row=samples[Number(select.value)];if(!row)return;detail.replaceChildren();
      for(const [key,value]of [['Market observation',row.observed_at_utc],['Market source',row.market_source||'Unavailable'],
        ['Historical reported liquidity',formatUsd(row.liquidity_usd)],['Historical five-minute volume',formatUsd(row.volume_5m_usd)],
        ['Saved holder lookup',row.holder_observed_at_utc||'Unavailable']])detail.append(create('dt',key),create('dd',value));};
    select.addEventListener('change',show);label.append(select);section.append(label,detail,
      create('p','Returned cache window only; not total token or pool history. Inspecting this timeline makes no new provider request.'));
    show();return section;
  }

  function savedMarketRows(history) {
    const rows = create('ul');
    rows.setAttribute('data-research-views','overview liquidity');
    rows.className = 'saved-market-rows';
    const maxLiquidity = Math.max(0, ...history.observations.map(row => row.liquidity_usd ?? 0));
    for (const observation of history.observations) {
      const liquidity = formatUsd(observation.liquidity_usd);
      const volume = formatUsd(observation.volume_5m_usd);
      const row = create('li', observation.observed_at_utc + ' · Liquidity ' + liquidity +
        ' · 5m volume ' + volume + ' · ' + (observation.market_source ?? 'Source unavailable'));
      if (maxLiquidity > 0 && observation.liquidity_usd !== null) {
        const bar = create('meter');
        bar.setAttribute('min', '0');
        bar.setAttribute('max', String(maxLiquidity));
        bar.setAttribute('value', String(observation.liquidity_usd));
        bar.setAttribute('aria-hidden', 'true');
        row.append(bar);
      }
      rows.append(row);
    }
    const marketHeading = maxLiquidity > 0
      ? 'Saved market observations · bars show relative liquidity'
      : 'Saved market observations';
    return [create('h5', marketHeading), rows];
  }

  function render(panel, history, identity) {
    const holder = history.latest_holder_observation;
    const trend = history.holder_trend;
    const metrics = create('ul');
    metrics.className='market-holder-metrics';
    metrics.setAttribute('data-research-views','holders');
    metrics.append(create('li', holder
      ? 'Verified holder owner addresses: ' + holder.count + ' · ' + holder.observed_at_utc + ' · Helius getTokenAccounts'
      : 'Verified holder count: Unavailable'));
    const growth = trend && trend.growth_pct !== null ? ' (' + Number(trend.growth_pct.toFixed(2)) + '%)' : '';
    const label = trend ? 'Verified holder trend: ' + trend.status + ' · ' + trend.first.count + ' → ' + trend.latest.count + growth
      : 'Verified holder trend: Insufficient saved evidence';
    metrics.append(create('li', label), create('li', 'Buyer growth: Unverified'));
    if (trend) {
      metrics.append(create('li', 'Holder observations: ' + trend.first.observed_at_utc +
        ' → ' + trend.latest.observed_at_utc));
    }
    panel.replaceChildren(metrics, ...savedMarketRows(history), coverage(history, identity));
    if(window.RadarSavedRiskInspector)window.RadarSavedRiskInspector.mount(panel,history,identity);
    if(window.RadarHolderHistory)window.RadarHolderHistory.mount(panel,trend);
    if(window.RadarSavedHolderWorkspace)window.RadarSavedHolderWorkspace.mount(panel,history,identity);
    if(window.RadarSavedWorkbench)window.RadarSavedWorkbench.mount(panel,history.observations,identity);
  }

  function solanaReference(kind, value) {
    const formats = {
      transaction: /^[1-9A-HJ-NP-Za-km-z]{64,88}$/,
      address: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
    };
    if (typeof value !== 'string' || value.trim() !== value || !formats[kind]?.test(value)) {
      return create('code', value);
    }
    const container = create('div');
    container.className = 'solana-reference';
    const link = create('a', 'View ' + kind + ' on Solana Explorer (external ↗)');
    link.href = 'https://explorer.solana.com/' + (kind === 'transaction' ? 'tx/' : 'address/') + value;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const copy = create('button', kind === 'transaction' ? 'Copy transaction signature' : 'Copy address');
    copy.type = 'button';
    const status = create('span');
    status.setAttribute('role', 'status');
    copy.addEventListener('click', async () => {
      copy.disabled = true;
      try {
        await window.navigator.clipboard.writeText(value);
        status.textContent = kind === 'transaction' ? 'Transaction signature copied.' : 'Address copied.';
      } catch {
        status.textContent = kind === 'transaction'
          ? 'Copy unavailable. Select and copy the full signature above.'
          : 'Copy unavailable. Select and copy the full address above.';
      } finally {
        copy.disabled = false;
      }
    });
    container.append(create('code', value), link, copy, status);
    return container;
  }

  function storedTransfer(sample) {
    const details = create('details');
    details.className = 'stored-transfer';
    const count = sample.movements.length;
    details.append(create('summary','Saved transaction · ' + count + ' decoded transfer' + (count === 1 ? '' : 's')),
      create('p','Slot ' + sample.slot + ' · Block ' + sample.block_time_utc +
        ' · Recorded ' + sample.observed_at_utc + ' · ' + sample.source),
      solanaReference('transaction', sample.signature));
    if (!count) details.append(create('p','No target-token transfers decoded in this saved transaction. This does not establish mint-wide absence of activity.'));
    for (const [index,move] of sample.movements.entries()) {
      const item = create('article');
      item.append(create('h6','Transfer ' + (index + 1)));
      const fields = create('dl');
      for (const [label,value] of [
        ['Raw amount (base units; decimals unavailable)',move.amount_raw],
        ['Source owner',move.source_owner],['Destination owner',move.destination_owner],
        ['Source token account',move.source_account],['Destination token account',move.destination_account],
        ['Instruction index',String(move.outer_index) + (move.inner_index === null ? ' (outer)' : ' / ' + move.inner_index)]
      ]) {
        const description = create('dd');
        if (/owner$|account$/.test(label)) description.append(solanaReference('address', value));
        else description.textContent = value;
        fields.append(create('dt', label), description);
      }
      item.append(fields);details.append(item);
    }
    return details;
  }

  function walletRelationships(graph,holders) {
    const section=create('section');section.className='wallet-relationships';
    section.setAttribute('data-research-views','wallet-dna');
    section.setAttribute('aria-label','Wallet DNA saved transfer relationships');
    if (graph?.synthetic_example === true) section.append(create('strong','Synthetic contract test data · not a chain observation'));
    section.append(create('h5','Wallet DNA · saved transfer relationships'),
      create('p','Historical mint-scoped transfer links, not people or proof of common ownership, coordination or fraud. Incomplete coverage; loading this view does not refresh the evidence.'));
    if (!graph || !['HISTORICAL_OBSERVED_RELATIONSHIPS','NO_ATTRIBUTABLE_RELATIONSHIPS'].includes(graph.status)) {
      const reasons={OBSERVATION_PRECEDES_BLOCK_TIME:'The original recording time conflicts with the claimed chain time.',
        TRANSACTION_CHAIN_POINT_CONFLICT:'A saved transaction has conflicting chain locations.',
        SLOT_BLOCK_TIME_CONFLICT:'Saved records disagree on the block time for one slot.',
        CONFLICTING_TRANSFER_INSTRUCTION:'Saved records disagree on a transfer instruction.',
        TRANSACTION_TRANSFER_SET_CONFLICT:'Saved records disagree on which transfers belong to the same transaction.',
        TRANSACTION_TRANSFER_OWNER_CONFLICT:'Saved transfers assign conflicting owners to one token account in the same transaction.',
        TRANSFER_MOVEMENT_BUDGET:'The saved transfer set exceeds the supported evidence limit.',
        WRONG_TRANSFER_SCOPE:'Saved transfer records do not match the selected research scope.',
        NO_VERIFIED_TRANSFER_RECORDS:'No verified saved transfer record is available for this token. Wallet activity is unknown, not zero.'};
      section.append(create('strong','Relationship evidence unavailable'),
        create('p',reasons[graph?.withholding_reason]||'The backend has not supplied a validated relationship projection for this saved window.'));
      return section;
    }
    if (!graph.relationships.length) section.append(create('strong','No attributable links in the supplied saved records. This does not establish absence of wallet activity.'));
    if (Number.isSafeInteger(graph.linked_owner_address_count)) section.append(
      create('p',graph.linked_owner_address_count+' linked owner addresses in saved evidence. Addresses may include contracts; this is not a count of people.'));
    if (graph.coverage) {
      const window=graph.coverage;
      section.append(create('p','Saved window: '+window.input_records+' input records · '+
        window.withheld_records+' withheld · '+window.unique_transactions+' distinct transactions.'),
        create('p',window.first_block_time_unix===null?'Original chain-time window unavailable.':
          'Original block times: '+new Date(window.first_block_time_unix*1000).toISOString()+
          ' → '+new Date(window.last_block_time_unix*1000).toISOString()));
    }
    const controls=create('div');controls.className='wallet-filter';
    const label=create('label','Filter owner address in this saved window');
    const query=create('input');query.type='search';query.value='';query.maxLength=44;
    query.autocomplete='off';query.spellcheck=false;label.append(query);
    const directionLabel=create('label','Owner address appears as');
    const direction=create('select');
    direction.setAttribute('aria-label','Owner address appears as');
    for (const [value,text] of [['either','Sender or recipient'],['sender','Sender'],['recipient','Recipient']]) {
      const option=create('option',text);option.value=value;direction.append(option);
    }
    directionLabel.append(direction);
    const clear=create('button','Show all saved links');clear.type='button';
    const count=create('p');count.setAttribute('role','status');count.setAttribute('aria-live','polite');
    const cards=[];let network=null;
    function filterLinks() {
      const text=query.value.trim();let visible=0;
      for (const [edge,item] of cards) {
        const sender=direction.value!=='recipient'&&edge.source_owner.includes(text);
        const recipient=direction.value!=='sender'&&edge.destination_owner.includes(text);
        item.hidden=!!text&&!sender&&!recipient;
        if (!item.hidden) visible++;
      }
      count.textContent=visible+' of '+cards.length+' saved links shown. Solana addresses are case-sensitive; coverage remains incomplete.';
      if(network)network.update(cards.map(([edge,item],index)=>({edge,item,index})).filter(row=>!row.item.hidden));
    }
    query.addEventListener('input',filterLinks);
    direction.addEventListener('change',filterLinks);
    clear.addEventListener('click',()=>{query.value='';direction.value='either';filterLinks();});
    if (graph.relationships.length) { controls.append(label,directionLabel,clear,count);section.append(controls); }
    for (const edge of graph.relationships) {
      const item=create('article');item.className='wallet-relationship-edge';cards.push([edge,item]);const owners=create('dl');
      for (const [label,value] of [['From owner address',edge.source_owner],['To owner address',edge.destination_owner],
        ['Transferred base units (decimals unavailable)',edge.amount_raw],
        ['Wallet share of total token supply', window.RadarHolderDistribution?.walletShares?.(holders,edge) || 'Unavailable for both owners. Requires verified owner balances and mint supply from the same finalized slot.'],
        ['Distinct saved instructions',String(edge.transfer_count)]]) {
        const description = create('dd');
        if (label.endsWith('owner address')) description.append(solanaReference('address', value));
        else description.textContent = value;
        owners.append(create('dt', label), description);
      }
      const evidence=create('details');
      evidence.className='wallet-original-evidence';
      evidence.append(create('summary','Inspect original transaction evidence'));
      for (const proof of edge.evidence) {
        evidence.append(create('p','Slot '+proof.slot+' · Block '+proof.block_time_utc+' · Recorded '+proof.observed_at_utc+' · '+proof.source),
          solanaReference('transaction', proof.signature));
      }
      item.append(owners);
      if(edge.observed_window){
        const window=edge.observed_window;
        item.append(create('p','Saved pair window: '+new Date(window.first_block_time_unix*1000).toISOString()+
          ' → '+new Date(window.last_block_time_unix*1000).toISOString()+' · '+window.distinct_transactions+
          ' distinct transactions. This does not refresh the evidence.'));
      } else item.append(create('p','Saved pair window unavailable for these legacy records. Inspect the original evidence below.'));
      item.append(evidence);section.append(item);
      const jump=create('div');jump.className='wallet-filter';
      for (const [name,address,value] of [['Filter this sender',edge.source_owner,'sender'],['Filter this recipient',edge.destination_owner,'recipient']]) {
        const button=create('button',name);button.type='button';
        button.addEventListener('click',()=>{query.value=address;direction.value=value;filterLinks();query.focus();});
        jump.append(button);
      }
      item.append(jump);
    }
    if(graph.relationships.length&&window.RadarWalletNetwork){
      const host=create('div');controls.after(host);
      network=window.RadarWalletNetwork.mount(host,cards.map(([edge],index)=>({edge,index})),{
        synthetic:graph.synthetic_example===true,
        onOwner(address){query.value=address;direction.value='either';filterLinks();query.focus();},
        onEvidence(index){const item=cards[index][1];item.querySelector('details').open=true;item.tabIndex=-1;item.focus({preventScroll:true});item.scrollIntoView({block:'start'});}
      });
    }
    filterLinks();
    return section;
  }


  function swapAttribution(model) {
    const section=create('section');section.className='saved-swap-signers';
    section.setAttribute('data-research-views','wallet-dna liquidity risk');
    section.setAttribute('aria-label','Saved exact-pool swap signers');
    section.append(create('h5','Saved exact-pool swap signers'),
      create('p','Historical decoded initiating signers, not distinct people or beneficial owners. This returned window is incomplete. Buyer growth and organic activity remain unverified.'));
    if(model?.synthetic_example===true)section.append(create('strong','Synthetic contract test data · not a chain observation'));
    if(model?.status!=='HISTORICAL_OBSERVED_SIGNERS'){
      const reasons={SWAP_CHAIN_POINT_CONFLICT:'Conflicting block times for the same slot.',
        SWAP_RECORD_CONFLICT:'Conflicting records for the same transaction.',
        SWAP_SIGNER_OR_INSTRUCTION_INVALID:'Signer or instruction attribution could not be validated.',
        ATTRIBUTION_SCOPE_OR_BUDGET_INVALID:'Saved scope or record limit could not be validated.'};
      section.append(create('strong',model?.status==='EVIDENCE_HELD'?'Evidence withheld':'Attribution unavailable'),
        create('p',reasons[model?.withholding_reason]||'No attributable saved swap signers supplied by this backend. This does not establish zero market activity.'));
      return section;
    }
    section.append(create('p',model.observed_signer_count+' initiating signer addresses in '+model.records.length+' distinct saved transactions. No full-market buyer count is established.'));
    const buys=model.records.filter(row=>row.direction==='BUY'&&row.flow);
    if(buys.length)section.append(create('p',new Set(buys.map(row=>row.initiating_signer)).size+
      ' distinct BUY signers across '+buys.length+' saved buys with reconciled vault movements. Swaps do not establish LP deposits or withdrawals.'));
    const flowSummary=create('p');flowSummary.setAttribute('role','status');section.append(flowSummary);
    const flowScroll=create('div');flowScroll.className='evidence-table-scroll';flowScroll.tabIndex=0;flowScroll.setAttribute('role','region');flowScroll.setAttribute('aria-label','Scrollable saved swap vault movements');
    const flowTable=create('table');flowTable.className='saved-evidence-table';const flowHead=create('thead'),flowHeader=create('tr'),flowBody=create('tbody');
    for(const text of ['Mint','Gross inflow (raw)','Gross outflow (raw)','Net movement (raw)']){const th=create('th',text);th.scope='col';flowHeader.append(th);}flowHead.append(flowHeader);flowTable.append(create('caption','Observed vault movements by mint'),flowHead,flowBody);flowScroll.append(flowTable);section.append(flowScroll);
    const label=create('label','Filter saved swaps by initiating signer'),select=create('select');
    select.setAttribute('aria-label','Saved swap signer');
    const all=create('option','All saved signers');all.value='';select.append(all);select.value='';
    for(const signer of [...new Set(model.records.map(x=>x.initiating_signer))]){
      const option=create('option',signer);option.value=signer;select.append(option);
    }
    label.append(select);section.append(label);const directionLabel=create('label','Filter saved swaps by direction'),direction=create('select');
    direction.setAttribute('aria-label','Saved swap direction');for(const [value,name]of [['','All directions'],['BUY','Buy'],['SELL','Sell']]){const option=create('option',name);option.value=value;direction.append(option);}directionLabel.append(direction);section.append(directionLabel);const entries=[];
    for(const row of model.records){
      const detail=create('details');detail.append(create('summary','Inspect saved '+row.direction+' swap'));
      const proof=create('dl');
      for(const [name,value]of [['Initiating signer',row.initiating_signer],['Transaction signature',row.signature],
        ['Slot',String(row.slot)],['Original block time',row.block_time_utc],['Original recording time',row.observed_at_utc],
        ['Source origin',row.source],['Pool instruction',String(row.outer_index)+' / '+(row.inner_index===null?'outer':row.inner_index)]]){
        proof.append(create('dt',name),create('dd',value));
      }
      if(row.flow){const f=row.flow;for(const [name,value]of [['Pool inflow mint',f.input_mint],['Pool inflow raw units',f.input_amount_raw],['Inflow vault',f.input_vault],['Pool outflow mint',f.output_mint],['Pool outflow raw units',f.output_amount_raw],['Outflow vault',f.output_vault]])proof.append(create('dt',name),create('dd',value));}
      else proof.append(create('dt','Swap amounts'),create('dd','Unavailable — no reconciled vault delta evidence'));
      detail.append(proof,create('p','Saved producer assertion only. This record does not establish current holdings, common ownership, coordinated activity, security clearance or trade permission.'));
      entries.push([row,detail]);section.append(detail);
    }
    const status=create('p');status.setAttribute('role','status');
    const filter=()=>{let visible=0,covered=0;const totals=new Map();for(const [row,detail]of entries){detail.hidden=(!!select.value&&row.initiating_signer!==select.value)||(!!direction.value&&row.direction!==direction.value);if(!detail.hidden){visible++;if(row.flow){covered++;const f=row.flow;for(const [mint,side,amount]of [[f.input_mint,0,BigInt(f.input_amount_raw)],[f.output_mint,1,BigInt(f.output_amount_raw)]]){const total=totals.get(mint)||[0n,0n];total[side]+=amount;totals.set(mint,total);}}}}
      flowSummary.textContent=covered?'Net observed swap vault movement (raw units, '+covered+' of '+visible+' returned records). Incomplete saved sample; not total pool flows, deposits, withdrawals or depth.':'Swap vault movement unavailable for the selected records; missing is not zero.';
      flowBody.replaceChildren();flowScroll.hidden=!covered;for(const [mint,[incoming,outgoing]]of totals){const net=incoming-outgoing,row=create('tr');for(const value of [mint,String(incoming),String(outgoing),(net>0n?'+':'')+String(net)])row.append(create('td',value));flowBody.append(row);}
      status.textContent='Showing '+visible+' of '+entries.length+' saved swaps. Filtering makes no provider request.';};
    select.addEventListener('change',filter);direction.addEventListener('change',filter);section.append(status);filter();return section;
  }

  function renderOnchain(panel, history) {
    panel.append(walletRelationships(history.wallet_relationships,history.holders));
    const evidenceSections = [
      ['Holder distribution', history.holders, sample => sample.holder_count +
        ' positive-balance owner addresses · Top 10 share of total mint supply ' + sample.concentration_pct +
        '% · Legacy method v1; infrastructure owners are not excluded' +
        (sample.comparison ? ' · Net change since slot '+sample.comparison.baseline_slot+' · '+sample.comparison.net_growth+' owner addresses' : '')],
      ['Classified swaps', history.swaps, sample => sample.direction +
        ' · Organic activity unverified · Transaction ' + sample.signature],
      ['Pool reserve history', history.reserves, sample => sample.vaults.map(vault => {
        const digits = vault.reserve_raw.padStart(vault.decimals + 1, '0');
        const amount = vault.decimals ? digits.slice(0, -vault.decimals) + '.' + digits.slice(-vault.decimals) : digits;
        return amount + ' · Mint ' + vault.mint;
      }).join(' | ')],
      ['Recorded token transfers (mint scope)', history.transfers ?? [], null]
    ];
    for (const [label, rows, describe] of evidenceSections) {
      const list = create('ul');
      list.className = 'saved-market-rows';
      for (const sample of rows) {
        if (label === 'Recorded token transfers (mint scope)' && sample.verification === 'VERIFIED') {
          const row = create('li');row.append(storedTransfer(sample));list.append(row);continue;
        }
        const unavailable = sample.reason === 'TRANSFER_PAYLOAD_UNAVAILABLE'
          ? 'Transfer withheld because the saved record could not be validated. Recorded '
          : sample.reason === 'BLOCK_TIME_UNAVAILABLE'
            ? 'Transfer withheld because its original block time is unavailable. Recorded '
            : 'Unavailable · ';
        list.append(create('li', sample.verification === 'VERIFIED'
          ? describe(sample) + ' · Slot ' + sample.slot + ' · Block ' + sample.block_time_utc +
            ' · Recorded ' + sample.observed_at_utc + ' · ' + sample.source
          : (sample.verification === 'ERROR' ? 'Error · Observation could not be verified · ' : unavailable) + sample.observed_at_utc));
      }
      const heading=create('h5',label),content=rows.length?list:create('p','Unavailable');
      const view=label==='Holder distribution'?'holders':label==='Pool reserve history'?'liquidity':label==='Classified swaps'?'liquidity risk':'wallet-dna';
      heading.setAttribute('data-research-views',view);content.setAttribute('data-research-views',view);
      panel.append(heading,content);
      if (label === 'Recorded token transfers (mint scope)') {
        const note = create('p','Stored records for this mint only; not attributed to the selected pool. History coverage is incomplete. Owner addresses are not people; common ownership and coordinated activity are not established.');
        note.className = 'research-warning';
        note.setAttribute('data-research-views','wallet-dna');
        panel.append(note);
      }
    }
    if(window.RadarReserveHistory)window.RadarReserveHistory.mount(panel,history);
    if(window.RadarHolderDistribution)window.RadarHolderDistribution.mount(panel,history);
    panel.append(swapAttribution(history.swap_attribution));
  }

  function mount(card, {auto=false, walletOnly=false, holdersOnly=false, savedView} = {}) {
    const { chain, pool, token } = card.dataset;
    if (!window.RADAR_CACHED_HISTORY_ENABLED || !supportedChains.has(chain) || !pool || !token) return;
    const wrapper = create('section');
    wrapper.className = 'cached-research';
    const button = create('button', 'Load saved research history');
    button.type = 'button';
    button.className = 'outline';
    const status = create('p');
    status.setAttribute('role', 'status');
    const panel = create('div');
    const query = new URLSearchParams({ chain, address: token, pool });
    if (!walletOnly) wrapper.append(button, status, panel);
    card.append(wrapper);
    if (walletOnly && chain !== 'solana') {
      wrapper.append(create('p', 'Saved Wallet DNA evidence is available for supported Solana records only.'));
      return;
    }
    const holderView=holdersOnly||savedView==='passport'||savedView==='risk';
    const terminal=window.location?.pathname?.endsWith('/frontend-v4-review/pages/terminal.html');
    let finalized=null;
    if (savedView === 'passport') {
      panel.append(selectedPassport({observations:[]}, { chain, token, pool }));
    }
    function bindPassport(){
      const evidence=(chain==='solana'&&window.RadarMintHistory?.(token))||finalized;
      const summary=evidence&&window.RadarHolderDistribution?.finalizedSummary(evidence.holders);
      for(const field of panel.querySelectorAll?.('.market-holder-metrics li:nth-child(-n+2), .market-holder-card')||[])field.hidden=!!summary;
      const passport=panel.querySelector?.('.selected-passport');
      const risk=panel.querySelector?.('.saved-risk-inspector');
      if(!window.RadarHolderDistribution?.summaryPanel||savedView==='pvi')return;
      passport?.bindEvidence?.(summary,finalized);
      for(const target of [passport,risk]){
        if(!target)continue;
        target.querySelector('.passport-context')?.remove();
        const context=create('div');context.className='passport-context';
        if(summary){
          const metrics=window.RadarHolderDistribution.summaryPanel(evidence);
          metrics.removeAttribute('data-research-views');
          context.append(metrics);
        }
        const graph=finalized?.wallet_relationships;
        const links=graph?.status==='HISTORICAL_OBSERVED_RELATIONSHIPS'?graph.relationships:[];
        const dna=create('details');dna.className='passport-dna';
        dna.append(create('summary','Wallet DNA · '+(links.length?links.length+' historical transfer relationships':'No verified links loaded')));
        if(graph?.synthetic_example)dna.append(create('strong','Synthetic contract example'));
        for(const edge of links){
          dna.append(create('p',edge.source_owner+' → '+edge.destination_owner),
            create('p',window.RadarHolderDistribution.walletShares(evidence?.holders,edge)||'Snapshot shares unavailable'));
        }
        dna.append(create('p','Transfers do not prove common control. Token security and sellability remain unverified.'));
        context.append(dna);
        if(target===risk)target.prepend(context);
        else target.querySelector('.passport-reading').after(context);
      }
      if(passport&&summary&&savedView==='passport')onchainPanel?.querySelector('.finalized-holders')?.remove();
    }
    // Clear invalid/absent market observations without discarding separately
    // validated on-chain evidence. Auth failures still clear the entire panel.
    function clearMarketHistory(){
      if(savedView==='passport'){
        panel.replaceChildren(selectedPassport({observations:[]}, {chain,token,pool}));
        bindPassport();
      }else panel.replaceChildren();
    }
    if(chain==='solana'&&window.RadarMintHistory&&!window.RadarMintHistory(token)){
      window.addEventListener?.('radar:mint-loaded',event=>{
        if(card.isConnected&&event.detail===token)bindPassport();
      },{once:true});
    }
    let onchainPanel;
    if (chain === 'solana' && (holderView || !savedView || savedView === 'liquidity')) {
      const evidence = create('section');
      const onchainButton = create('button', savedView === 'liquidity' ? 'Load saved on-chain reserves' : 'Load finalized on-chain evidence');
      onchainButton.type = 'button';
      onchainButton.className = 'outline';
      const onchainStatus = create('p');
      onchainStatus.setAttribute('role', 'status');
      onchainPanel = create('div');
      let onchainRetryAt = 0;
      function onchainMessage(message) {
        onchainStatus.textContent = message + (onchainPanel.childElementCount
          ? ' Showing previously loaded saved evidence; refresh not confirmed.' : '');
      }
      function showOnchainCooldown() {
        const seconds = Math.ceil((onchainRetryAt - Date.now()) / 1000);
        onchainMessage('On-chain history service is busy. Try again in ' +
          seconds + (seconds === 1 ? ' second.' : ' seconds.'));
      }
      evidence.append(onchainButton, onchainStatus, onchainPanel);
      if(holdersOnly)wrapper.prepend(evidence);
      else wrapper.append(evidence);
      onchainButton.addEventListener('click', async () => {
        if (onchainButton.disabled) return;
        if (Date.now() < onchainRetryAt) {
          showOnchainCooldown();
          return;
        }
        onchainButton.classList?.remove('passport-chain-loader');
        onchainButton.disabled = true;
        onchainStatus.className = '';
        onchainStatus.setAttribute('role','status');
        onchainPanel.setAttribute('aria-busy', 'true');
        onchainMessage('Loading saved on-chain evidence…');
        const slowTimer = setTimeout(() => {
          onchainMessage('Still waiting for Radar TEST to respond. This reads saved evidence only.');
        }, 4000);
        const controller = new AbortController();
        const signal = controller.signal;
        const allowRetry=walletOnly||holderView||terminal;
        const timeoutMs = allowRetry ? 28500 : 14500;
        const deadline = Date.now() + timeoutMs;
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const loadSavedEvidence = () => fetch('/api/radar/onchain-history?' + query, {
          credentials: 'same-origin', cache: 'no-store', signal
        });
        try {
          let response = await loadSavedEvidence();
          clearTimeout(slowTimer);
          // Leave at least four seconds for the retry after its backoff.
          if (allowRetry && response.status === 504 && !response.headers.has('Retry-After') &&
              deadline - Date.now() >= 5500) {
            await response.body?.cancel();
            onchainMessage('Radar took too long to respond. Retrying saved history once…');
            await new Promise(resolve => setTimeout(resolve, 1500));
            if (signal.aborted) throw signal.reason;
            response = await loadSavedEvidence();
          }
          if (response.status === 401 || response.status === 403) {
            finalized=null;bindPassport();onchainPanel.replaceChildren();
            onchainStatus.textContent = 'Reload the page to sign in to the test environment.';
            return;
          }
          if (response.status === 429 || (response.status === 504 && response.headers.has('Retry-After'))) {
            const rawRetry = response.headers.get('Retry-After') || '';
            const delay = /^\d+$/.test(rawRetry) ? Number(rawRetry) : Math.ceil((Date.parse(rawRetry) - Date.now()) / 1000);
            onchainRetryAt = Date.now() + (Number.isSafeInteger(delay) && delay > 0 ? delay : 30) * 1000;
            showOnchainCooldown();
            return;
          }
          if (response.status === 504) {
            onchainMessage('Radar timed out while loading saved evidence. Try again when the service is ready.');
            return;
          }
          if (response.status === 503) {
            const failure = await response.json().catch(() => null);
            if (failure?.status === 'BACKEND_AUTH_REQUIRED') {
              finalized=null;bindPassport();onchainPanel.replaceChildren();
              onchainStatus.textContent = 'The test website could not authenticate to the Radar backend.';
              return;
            }
            if (['ONCHAIN_JOURNAL_NOT_CONFIGURED','ONCHAIN_JOURNAL_UNAVAILABLE'].includes(failure?.status)) {
              finalized=null;bindPassport();onchainPanel.replaceChildren();
              onchainStatus.className = 'history-held';
              onchainStatus.setAttribute('role','alert');
              const problem = failure.status === 'ONCHAIN_JOURNAL_NOT_CONFIGURED'
                ? 'Saved on-chain evidence storage is not configured in Radar TEST.'
                : 'Radar could not read its saved on-chain evidence storage.';
              onchainStatus.textContent = problem + ' No fresh scan was started. Previously loaded evidence is withheld.';
              return;
            }
          }
          if (!response.ok) throw Error('On-chain history unavailable');
          const data = await response.json();
          if (data.status !== 'READY' && data.status !== 'EMPTY') {
            throw Error('On-chain history unavailable');
          }
          if (data.status === 'EMPTY') {
            finalized=null;bindPassport();onchainPanel.replaceChildren();
            onchainStatus.textContent = 'No saved on-chain evidence for this token and pool.';
            return;
          }
          // Build off-panel: malformed/partial rendering must not destroy the
          // previously loaded evidence or replace it with a partial new result.
          const nextPanel = create('div');
          if(savedView==='risk'){
            nextPanel.append(swapAttribution(data.swap_attribution));
          }else if(holderView){
            if(!window.RadarHolderDistribution)throw Error('Missing distribution module');
            if(holdersOnly||!panel.querySelector('.selected-passport'))nextPanel.append(window.RadarHolderDistribution.summaryPanel(data));
            window.RadarHolderDistribution.mount(nextPanel,data);
          }else if (savedView === 'liquidity') {
            if (!window.RadarReserveHistory) throw Error('Reserve workspace unavailable');
            window.RadarReserveHistory.mount(nextPanel, data);
            nextPanel.append(swapAttribution(data.swap_attribution));
          } else {
            if(terminal&&window.RadarHolderDistribution)nextPanel.append(window.RadarHolderDistribution.summaryPanel(data));
            renderOnchain(nextPanel, data);
            if(walletOnly&&window.RadarHolderDistribution){
              const ownership=create('section');
              ownership.setAttribute('data-research-views','wallet-dna');
              ownership.append(window.RadarHolderDistribution.summaryPanel(data));
              window.RadarHolderDistribution.mount(ownership,data);
              nextPanel.append(ownership);
            }
          }
          const evidence = [...nextPanel.children].filter(element =>
            !walletOnly || element.getAttribute('data-research-views') === 'wallet-dna');
          onchainPanel.replaceChildren(...evidence);
          finalized=data;bindPassport();
          const observations = holderView ? data.holders : walletOnly
            ? [...(data.transfers??[]),...data.holders]
            : savedView === 'liquidity' ? [].concat(data.reserves, data.swaps)
            : [].concat(data.holders, data.swaps, data.reserves, data.transfers ?? []);
          const hasVerified = observations.some(row => row.verification === 'VERIFIED');
          const hasErrors = observations.some(row => row.verification === 'ERROR');
          const hasUnavailable = observations.some(row => row.verification === 'UNAVAILABLE');
          onchainStatus.textContent = hasVerified
            ? (hasErrors || hasUnavailable
              ? 'Saved on-chain evidence partially loaded. Some observations are unavailable or have errors.'
              : 'Saved on-chain evidence loaded.')
            : (hasErrors ? 'Saved observations include errors and could not be verified.'
              : 'Saved observations are unavailable or could not be verified.');
        } catch {
          onchainMessage(signal.aborted ? 'On-chain history request timed out. Try again.'
            : 'Saved on-chain evidence is unavailable. Try again later.');
        } finally {
          clearTimeout(slowTimer);
          clearTimeout(timer);
          onchainPanel.setAttribute('aria-busy', 'false');
          onchainButton.disabled = false;
        }
      });
      if((savedView==='passport'||(auto&&(holderView||terminal)))&&window.RadarHolderDistribution)onchainButton.click();
      if((auto||card.classList?.contains('selected-evidence-context'))&&!savedView&&!walletOnly&&!holdersOnly&&!terminal&&window.RadarHolderDistribution){
        onchainButton.classList?.add('passport-chain-loader');
        const workspace=window.RadarResearchWorkspace;
        if(workspace?.requestSavedOnchain){
          workspace.requestSavedOnchain(workspace.viewFromHash(window.location?.hash),card);
        }else if(['#view-passport','#view-risk'].includes(window.location?.hash))onchainButton.click();
      }
    }

    if (walletOnly) return;

    let retryAt = 0, historyOrigin = '', requestId = '';
    function showCooldown() {
      const seconds = Math.ceil((retryAt - Date.now()) / 1000);
      status.textContent = 'History service is busy. Try again in ' + seconds + (seconds === 1 ? ' second.' : ' seconds.');
      if(historyOrigin)status.textContent+=' Source: '+historyOrigin+'.';
      if(requestId)status.textContent+=' Request: '+requestId+'.';
      if (panel.childElementCount) status.textContent += ' Showing the last saved observations loaded.';
    }

    button.addEventListener('click', async () => {
      if (button.disabled) return;
      if (Date.now() < retryAt) {
        showCooldown();
        return;
      }
      button.disabled = true;
      status.className = '';
      status.setAttribute('role', 'status');
      status.textContent = 'Loading saved observations…';
      if (panel.childElementCount) status.textContent += ' Showing the last saved observations loaded.';
      const controller = new AbortController();
      const signal = controller.signal;
      const timer = setTimeout(() => controller.abort(), 8500);
      try {
        const response = await fetch('/api/radar/history?' + query, {
          credentials: 'same-origin', cache: 'no-store', signal
        });
        if (response.status === 401 || response.status === 403) {
          panel.replaceChildren();
          status.textContent = 'Reload the page to sign in to the test environment.';
          return;
        }
        if (response.status === 429) {
          const failure=await response.json?.().catch(()=>null);
          const rawRetry=response.headers.get('Retry-After')||'';
          const delay = /^\d+$/.test(rawRetry)?Number(rawRetry):Math.ceil((Date.parse(rawRetry)-Date.now())/1000);
          const origins={GATEWAY_COOLDOWN:'gateway cooldown',UPSTREAM_UNATTRIBUTED:'upstream layer unconfirmed',RADAR_APPLICATION:'Radar application'};
          const id=failure?.diagnostic?.request_id;
          historyOrigin=origins[failure?.diagnostic?.origin]||'response origin unconfirmed';
          requestId=typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)?id:'';
          retryAt = Date.now() + (Number.isSafeInteger(delay) && delay > 0 ? delay : 30) * 1000;
          showCooldown();
          return;
        }
        if (response.status === 504) {
          status.textContent = 'Radar history request timed out. Try again.';
          if (panel.childElementCount) status.textContent += ' Showing the last saved observations loaded.';
          return;
        }
        if (response.status === 503) {
          const failure = await response.json().catch(() => null);
          if(failure?.status==='SAVED_HISTORY_UNAVAILABLE'){
            clearMarketHistory();status.className='history-held';status.setAttribute('role','alert');
            status.textContent='Saved history could not be restored. Previously displayed observations are withheld. Retry saved history later; no market refresh was started.';
            return;
          }
          if (failure?.status === 'EVIDENCE_HELD') {
            clearMarketHistory();
            status.className = 'history-held';
            status.setAttribute('role', 'alert');
            status.textContent = failure.reason === 'HOLDER_TIME_AFTER_RECORD_TOLERANCE'
              ? 'Saved holder evidence is withheld because its lookup time is inconsistent with the original saved record. No verified result is available. Try again later.'
              : failure.reason === 'FUTURE_MARKET_OBSERVATION'
                ? 'Saved evidence is withheld because a market observation is dated after the current time. No observations from this pool are displayed.'
                : 'Saved evidence is withheld because its records conflict or cannot be validated. No verified result is available. Try again later.';
            return;
          }
          if (failure?.status === 'BACKEND_AUTH_REQUIRED') {
            panel.replaceChildren();
            status.textContent = 'The test website could not authenticate to the Radar backend.';
            return;
          }
        }
        if (!response.ok) throw Error('History unavailable');
        const history = await response.json();
        if (history.status === 'EMPTY') {
          clearMarketHistory();
          status.textContent = 'No saved observations for this pool. Chain: ' + chain +
            ' · Token: ' + token + ' · Pool: ' + pool +
            '. An indexed market listing does not establish saved research history.';
          return;
        }
        if (history.status !== 'READY') throw Error('History unavailable');
        const identity = { chain, token, pool };
        if (holdersOnly) {
          if (!window.RadarSavedHolderWorkspace) throw Error('Holder workspace unavailable');
          panel.replaceChildren();
          window.RadarSavedHolderWorkspace.mount(panel, history, identity);
        } else if (savedView === 'liquidity') {
          panel.replaceChildren(liquidityMovement(history.reported_liquidity_window), ...savedMarketRows(history));
        } else if (savedView === 'passport' || savedView === 'pvi') {
          panel.replaceChildren(selectedPassport(history, identity, {pvi:savedView === 'pvi'}));
        } else if (savedView === 'risk') {
          if (!window.RadarSavedRiskInspector) throw Error('Risk workspace unavailable');
          panel.replaceChildren();
          window.RadarSavedRiskInspector.mount(panel, history, identity);
        } else {
          render(panel, history, identity);
        }
        bindPassport();
        status.textContent = 'Saved observations loaded.';
      } catch {
        status.textContent = signal.aborted ? 'History request timed out. Try again.'
          : 'Saved history is unavailable. Try again later.';
        if (panel.childElementCount) status.textContent += ' Showing the last saved observations loaded.';
      } finally {
        clearTimeout(timer);
        button.disabled = false;
      }
    });
    if(auto)button.click();
  }

  window.RadarCachedHistory = { mount, demandPassport(identity,summary,report,pvi=false){
    const dossier=selectedPassport({observations:[]},identity,{report,pvi});
    dossier.bindEvidence(summary,null);
    return dossier;
  } };
})();
