'use strict';

const assert = require('node:assert/strict');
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
  pvi: '/research.html#view-passport',
  monitor: '/research.html#view-wallet-dna',
  alerts: '/automation.html',
  automation: '/automation.html'
};
const otherPages = ['account', 'api-access', 'company', 'developers', 'intelligence', 'pricing', 'roadmap'];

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
    if (destination.startsWith('/research.html')) {
      assert.ok(html.includes(`id="lookup" action="${destination}" method="get"`), page);
      assert.match(html, /name="source" value="saved"/);
      assert.match(html, /id="chain" name="chain"/);
      assert.match(html, /id="token" name="address"/);
    }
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
