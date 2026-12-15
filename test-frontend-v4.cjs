'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { testServer } = require('./website-test-server.cjs');

const prefix = '/frontend-v4-review';
const expectedWorkspaces = {
  terminal: '/research.html',
  wallet: '/research.html#view-wallet-dna',
  holders: '/research.html#view-holders',
  liquidity: '/research.html#view-liquidity',
  risk: '/research.html#view-risk',
  passport: '/research.html#view-passport',
  alerts: '/automation.html'
};
const otherPages = ['account', 'automation', 'monitor', 'pvi', 'api-access', 'company', 'developers', 'intelligence', 'pricing', 'roadmap'];

test('V4 serves authenticated pages and assets with links to existing research views', async t => {
  let upstreamRequests = 0;
  const server = testServer({
    password: 'v4-test-password',
    radarKey: 'v4-test-separate-key',
    revision: 'a'.repeat(40),
    request() {
      upstreamRequests++;
      throw new Error('No upstream lookup expected for preview navigation');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const auth = { authorization: 'Basic ' + Buffer.from('reviewer:v4-test-password').toString('base64') };
  const get = path => fetch(origin + path, { headers: auth });
  const unauthenticated = await fetch(origin + prefix + '/pages/wallet.html');
  assert.equal(unauthenticated.status, 401);
  const manifestPath = '/release-manifest.json';
  assert.equal((await fetch(origin + manifestPath)).status, 401);
  const manifest = await get(manifestPath);
  assert.equal(manifest.status, 200);
  assert.equal(manifest.headers.get('cache-control'), 'no-store');
  assert.match(manifest.headers.get('x-robots-tag'), /noindex/);
  const release = await manifest.json();
  assert.equal(release.profile, 'AUTHENTICATED_GATEWAY_TEST');
  assert.equal(release.source_revision, 'a'.repeat(40));
  const filePaths = Object.keys(release.files).sort();
  assert.deepEqual(filePaths, [
    '/automation.js', '/cached-history.js', prefix + '/css/styles.css',
    prefix + '/pages/automation.html', prefix + '/pages/holders.html',
    prefix + '/pages/monitor.html', prefix + '/pages/pvi.html', prefix + '/pages/terminal.html', prefix + '/pages/wallet.html', '/saved-history-search.js', '/wallet-network.js'
  ]);
  for (const asset of filePaths) {
    const response = await get(asset);
    assert.equal(response.status, 200);
    const hash = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
    assert.equal(release.files[asset], hash);
  }
  const head = await fetch(origin + manifestPath, { method: 'HEAD', headers: auth });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await get(manifestPath + '?path=wallet.html')).status, 400);
  assert.equal((await fetch(origin + manifestPath, { method: 'POST', headers: auth })).status, 405);
  const redirect = await fetch(origin + prefix, { redirect: 'manual', headers: auth });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), prefix + '/');
  const health = await get('/healthz');
  assert.equal((await health.json()).revision, 'a'.repeat(40));
  for (const blocked of ['/AI_Meme_Radar_Frontend_V4.zip', prefix + '/BACKEND_INTEGRATION.md', prefix + '/assets/logo.svg']) {
    assert.equal((await get(blocked)).status, 404, blocked);
  }

  const researchResponse = await get('/research.html');
  assert.equal(researchResponse.status, 200);
  const research = await researchResponse.text();
  assert.equal((await get('/automation.html')).status, 200);
  const pages = [prefix + '/', ...[...Object.keys(expectedWorkspaces), ...otherPages].map(name => `${prefix}/pages/${name}.html`)];
  const documents = new Map();
  for (const path of pages) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    assert.doesNotMatch(response.headers.get('content-security-policy'), /unsafe-inline/);
    const html = await response.text();
    assert.match(html, /src="\/brand-wordmark\.webp"/);
    assert.doesNotMatch(html, /\s(?:on[a-z]+|style)="/i, path);
    documents.set(path, html);
  }

  for (const [page, destination] of Object.entries(expectedWorkspaces)) {
    const html = documents.get(`${prefix}/pages/${page}.html`);
    assert.ok(html.includes(`href="${destination}"`), page);
    const view = destination.split('#view-')[1];
    if (view) assert.ok(research.includes(`data-view="${view}"`), destination);
    if (page === 'wallet' || page === 'holders') {
      assert.ok(html.includes('data-research-scope="' + (page === 'wallet' ? 'wallet-dna' : 'holders') + '"'));
      assert.ok(html.includes('action="' + page + '.html" method="get"'));
      assert.match(html, /name="source" value="saved"/);
      assert.match(html, /id="network" name="chain"/);
      assert.match(html, /id="address" name="address"/);
      for (const asset of ['config.js', 'unified-search.js', page === 'wallet' ? 'wallet-network.js' : 'saved-holder-workspace.js', 'cached-history.js', 'saved-history-search.js']) {
        assert.ok(html.includes(`src="/${asset}"`), asset);
      }
    } else if (['liquidity', 'risk', 'passport'].includes(page)) {
      assert.ok(html.includes('data-research-scope="' + page + '"'));
      assert.ok(html.includes('action="' + page + '.html" method="get"'));
      assert.match(html, /name="source" value="saved"/);
      assert.match(html, /id="savedHistorySearch"/);
      assert.match(html, /src="\/saved-history-search\.js"/);
      assert.match(html, /<details class="v4-fictional-demo">/);
    } else if (destination.startsWith('/research.html')) {
      assert.ok(html.includes(`id="savedHistoryForm" action="${destination}" method="get"`), page);
      assert.match(html, /name="source" value="saved"/);
      assert.match(html, /id="network" name="chain"/);
      assert.match(html, /id="address" name="address"/);
      assert.match(html, /id="savedHistoryResults"/);
      assert.match(html, /src="\/saved-history-search\.js"/);
    }
  }

  const terminal = documents.get(prefix + '/pages/terminal.html');
  const terminalForm = terminal.match(/<form\b[^>]*id="savedHistoryForm"[^>]*>[\s\S]*?<\/form>/)[0];
  assert.match(terminalForm, /type="hidden" id="network" name="chain"/);
  assert.doesNotMatch(terminalForm, /<select\b/);
  assert.equal(terminalForm.match(/<input\b(?![^>]*type="hidden")[^>]*>/g).length, 1);
  assert.match(terminal, /id="savedHistoryResults"[^>]*data-research-scope="terminal"/);

  const automation = documents.get(prefix + '/pages/automation.html');
  assert.match(automation, /<form id="ruleForm">/);
  assert.match(automation, /id="evaluateRule"[^>]+disabled/);
  assert.match(automation, /src="\/config\.js"/);
  assert.match(automation, /src="\/automation\.js"/);
  assert.doesNotMatch(automation, /href="\/automation\.html"/);

  for (const page of ['monitor', 'pvi']) {
    const html = documents.get(prefix + '/pages/' + page + '.html');
    assert.ok(html.includes('data-research-scope="' + page + '"'));
    assert.ok(html.includes('action="' + page + '.html" method="get"'));
    assert.match(html, /src="\/saved-history-search\.js"/);
    assert.match(html, /name="source" value="saved"/);
  }

  const resources = new Set();
  for (const [path, html] of documents) {
    for (const [, reference] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
      const url = new URL(reference, origin + path);
      if (url.origin === origin) resources.add(url.pathname);
    }
  }
  for (const path of resources) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    if (path.endsWith('.svg')) assert.equal(response.headers.get('content-type'), 'image/svg+xml');
  }
  assert.equal(upstreamRequests, 0);
});

test('saved research form normalizes its token and blocks mismatched address types', () => {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const { runInNewContext } = require('node:vm');
  const code = readFileSync(join(__dirname, 'frontend-v4-review/js/workspace.js'), 'utf8');
  const sol = 'So11111111111111111111111111111111111111112';
  const evm = '0x' + 'a'.repeat(40);
  for (const [chain, value, blocked] of [
    ['', sol, false], ['', evm, false], ['solana', sol, false], ['base', evm, false],
    ['solana', evm, true], ['bsc', sol, true], ['', 'bad', true]
  ]) {
    let submit;
    let focused = false;
    let cancelled = false;
    const elements = {
      lookup: { addEventListener(event, callback) { assert.equal(event, 'submit'); submit = callback; } },
      chain: { value: chain },
      token: { value: ' ' + value + ' ', focus() { focused = true; } },
      status: { textContent: '' }
    };
    const document = { currentScript: { dataset: { module: 'terminal' } }, getElementById: id => elements[id] };
    runInNewContext(code, { document });
    submit({ preventDefault() { cancelled = true; } });
    assert.equal(elements.token.value, value);
    assert.equal(cancelled, blocked);
    assert.equal(focused, blocked);
    if (blocked) assert.match(elements.status.textContent, /invalid/);
  }
});

test('Wallet DNA renders only the authenticated saved transfer scope on explicit load', async t => {
  const { readFileSync } = require('node:fs');
  const { runInNewContext } = require('node:vm');
  const fixture = require('./test-fixtures/wallet_relationships_gateway_v1.json');
  const calls = [];
  const server = testServer({
    password: 'v4-test-password',
    radarKey: 'v4-test-separate-key',
    request(url) { calls.push(url.pathname); return Response.json(fixture); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  function element(tag) {
    const attributes = new Map();
    return {
      tag, children: [],
      get childElementCount() { return this.children.length; },
      setAttribute(name, value) { attributes.set(name, value); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      after() {},
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      addEventListener(_event, listener) { this.activate = listener; }
    };
  }
  let corrupt = false;
  const graphCalls = [];
  const window = {
    RADAR_CACHED_HISTORY_ENABLED: true,
    RadarWalletNetwork: { mount(_container, records) { graphCalls.push(records); } }
  };
  runInNewContext(readFileSync(require.resolve('./cached-history.js'), 'utf8'), {
    window, document: { createElement: element }, URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      const result = await fetch(origin + url, {
        ...options,
        headers: { authorization: 'Basic ' + Buffer.from('reviewer:v4-test-password').toString('base64') }
      });
      if (!corrupt) return result;
      const body = await result.json();
      const edge = body.wallet_relationships.relationships[0];
      edge.source_owner = 'javascript:alert(1)';
      edge.evidence[0].signature = 'https://other.invalid';
      return Response.json(body);
    }
  });
  const card = element('article');
  card.dataset = { chain: fixture.chain, token: fixture.token_address, pool: fixture.pool_address };
  window.RadarCachedHistory.mount(card, { auto: true, walletOnly: true });
  assert.deepEqual(calls, []);
  assert.equal(card.children[0].children.length, 1);
  const [button, status, panel] = card.children[0].children[0].children;
  await button.activate();
  assert.deepEqual(calls, ['/api/research/onchain-history']);
  assert.match(status.textContent, /loaded/);
  assert.ok(panel.children.some(node => node.className === 'wallet-relationships'));
  assert.ok(panel.children.every(node => node.getAttribute('data-research-views') === 'wallet-dna'));
  assert.equal(graphCalls.length, 1);
  assert.ok(graphCalls[0].length > 0);
  const links = node => [ ...(node.tag === 'a' ? [node.href] : []), ...node.children.flatMap(links) ];
  const accepted = links(panel);
  assert.ok(accepted.some(url => url.startsWith('https://explorer.solana.com/tx/')));
  assert.ok(accepted.some(url => url.startsWith('https://explorer.solana.com/address/')));
  assert.ok(accepted.every(url => /^https:\/\/explorer[.]solana[.]com\/(tx|address)\/[1-9A-HJ-NP-Za-km-z]+$/.test(url)));
  corrupt = true;
  await button.activate();
  const after = links(panel);
  assert.ok(after.length < accepted.length);
  assert.ok(after.every(url => accepted.includes(url)));
});

test('V4 holders loads only exact saved pool observations and lets the reader inspect a point', async t => {
  const { readFileSync } = require('node:fs');
  const { runInNewContext } = require('node:vm');
  const chain = 'solana';
  const address = '22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh';
  const pool = 'DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC';
  const times = ['2026-11-12T18:10:46Z', '2026-11-12T18:14:06Z', '2026-11-12T18:37:48Z'];
  const observations = times.map((time, index) => ({
    chain, contract_address: address, pool_address: pool, observed_at_utc: time,
    holder_count: index === 2 ? 80 : 75, holder_status: 'VERIFIED',
    holder_source: 'Helius getTokenAccounts', holder_observed_at_utc: index < 2 ? times[0] : time,
    address_identity_version: 2, source: 'DexScreener token-pairs API', liquidity_usd: 1000
  }));
  const upstream = [];
  const server = testServer({
    password: 'v4-holder-password', radarKey: 'separate-holder-key', historyCacheMs: 0,
    request(url) {
      upstream.push(url.pathname);
      return Response.json({ chain, contract_address: address, pools: [{ pool_address: pool, observations }] });
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const requests = [];
  const nodes = {};
  const document = { getElementById: id => nodes[id], createElement: element, createElementNS: (_, tag) => element(tag) };
  function element(tag) {
    const attributes = new Map(), listeners = new Map();
    let value;
    return {
      tag, ownerDocument: document, dataset: {}, children: [], textContent: '',
      get value() { return value ?? this.children[0]?.value ?? ''; },
      set value(next) { value = next; },
      get childElementCount() { return this.children.length; },
      setAttribute(name, value) { attributes.set(name, value); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      append(...children) { this.children.push(...children); },
      prepend(child) { this.children.unshift(child); },
      replaceChildren(...children) { this.children = children; },
      addEventListener(event, listener) { listeners.set(event, listener); },
      click() { return listeners.get('click')?.(); },
      querySelector() { return null; }
    };
  }
  function find(node, predicate) {
    if (predicate(node)) return node;
    for (const child of node.children) {
      const match = find(child, predicate);
      if (match) return match;
    }
  }
  for (const id of ['savedHistorySearch', 'savedHistoryStatus', 'savedHistoryResults', 'address', 'network']) {
    nodes[id] = element('div');
  }
  nodes.savedHistoryResults.dataset.researchScope = 'holders';
  const query = '?' + new URLSearchParams({ source: 'saved', chain, address });
  const window = { document, RADAR_CACHED_HISTORY_ENABLED: true, location: { search: query } };
  const ctx = {
    window, document, URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: (url, options) => {
      requests.push(url);
      return fetch(origin + url, {
        ...options,
        headers: { authorization: 'Basic ' + Buffer.from('reviewer:v4-holder-password').toString('base64') }
      });
    }
  };
  for (const file of ['unified-search.js', 'saved-holder-workspace.js', 'cached-history.js', 'saved-history-search.js']) {
    runInNewContext(readFileSync(require.resolve('./' + file), 'utf8'), ctx);
  }
  const host = nodes.savedHistoryResults;
  let chart;
  for (let attempt = 0; attempt < 50 && !chart; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    chart = find(host, node => node.tag === 'svg');
  }
  assert.ok(chart, nodes.savedHistoryStatus.textContent);
  assert.equal(chart.children.filter(node => node.tag === 'circle').length, 2);
  assert.deepEqual(requests.map(url => new URL(url, origin).pathname), ['/api/radar/history-pools', '/api/radar/history']);
  assert.equal(new URL(requests[1], origin).searchParams.get('pool'), pool);
  assert.equal(upstream.length, 2);
  assert.equal(find(host, node => node.textContent === 'Load finalized on-chain evidence'), undefined);
  const latest = find(host, node => node.tag === 'button' && node.textContent === times[2]);
  assert.ok(latest);
  latest.click();
  const detail = find(host, node => node.className === 'holder-point-detail');
  assert.match(detail.textContent, /80 owner addresses · Helius getTokenAccounts/);
});

test('Wallet DNA exact address entry uses saved evidence without pool discovery', () => {
  const { readFileSync } = require('node:fs');
  const vm = require('node:vm');
  const chain = 'solana';
  const address = '22oDtUuTerJC5sbiYD8UQngsJaGe9pgiMxX3RA3mjJCh';
  const pool = 'DH2nkUP6GA85ydDjo8Rz7smVcUkq841frwmNwfVCRBhC';
  for (const [requestedPool, valid] of [[pool, true], ['invalid', false]]) {
    const element = () => ({
      dataset: {}, children: [], textContent: '',
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; }
    });
    const nodes = Object.fromEntries(['savedHistorySearch', 'savedHistoryStatus', 'savedHistoryResults',
      'address', 'network', 'walletPool'].map(id => [id, element()]));
    nodes.savedHistoryResults.dataset.researchScope = 'wallet-dna';
    const calls = [];
    const window = {
      document: { getElementById: id => nodes[id], createElement: element },
      RADAR_CACHED_HISTORY_ENABLED: true,
      RadarCachedHistory: { mount(card, options) { calls.push([card.dataset, options.walletOnly]); } },
      location: { search: '?' + new URLSearchParams({ source: 'saved', chain, address, pool: requestedPool }) }
    };
    const ctx = { window, URLSearchParams, fetch() { assert.fail('Exact saved wallet lookup must not discover pools'); } };
    for (const file of ['unified-search.js', 'saved-history-search.js']) {
      vm.runInNewContext(readFileSync(require.resolve('./' + file), 'utf8'), ctx);
    }
    assert.equal(nodes.walletPool.value, requestedPool);
    if (valid) assert.deepEqual(calls, [[{ chain, token: address, pool }, true]]);
    else assert.deepEqual(calls, []);
  }
});
