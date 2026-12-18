'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { build, FILES, informationalHome } = require('./build-informational-release.cjs');

test('public package includes its working assets and excludes hosted clients', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-info-'));
  const output = path.join(root, 'candidate');
  try {
    const manifest = build(output, { revision: 'a'.repeat(40) });
    const read = name => fs.readFileSync(path.join(output, name), 'utf8');
    assert.match(read('index.html'), /Compare holder observations/);
    assert.doesNotMatch(read('index.html'), /id="refresh"|src="app.js"|ai-meme-radar\/actions/);
    assert.match(read('research.html'), /id="public-comparison"/);
    assert.match(read('developers.html'), /radar\.local-holder-comparison\.v1/);
    assert.match(read('community.html'), /Registration is currently closed/);
    const sitemap = read('sitemap.xml');
    const pages = FILES.filter(name => name.endsWith('.html'));
    for (const page of pages) {
      const url = 'https://aimemeradar.com/' + (page === 'index.html' ? '' : page);
      assert.ok(sitemap.includes('<loc>' + url + '</loc>'));
      assert.ok(read(page).includes('<link rel="canonical" href="' + url + '">'));
      assert.match(read(page), /property="og:description"/);
      assert.equal((read(page).match(/name="description"/g) || []).length, 1);
    }
    assert.equal((sitemap.match(/<loc>/g) || []).length, pages.length);
    assert.doesNotMatch(sitemap, /\/api\/|frontend-v4-review|onrender|github/);
    assert.match(read('robots.txt'), /Disallow: \/api\//);
    assert.match(read('robots.txt'), /Disallow: \/frontend-v4-review\//);

    assert.doesNotMatch(read('products.html'), /Check sandbox account/);
    assert.doesNotMatch(read('automation.html'), /id="ruleForm"/);
    assert.ok(!FILES.some(name => /^(app|config|account-review|automation|developer-portal)\.js$|server|test-|\.py$|^evidence/.test(name)));
    assert.equal(manifest.live_radar_connection, false);
    assert.equal(manifest.early_access_registration, false);
    assert.equal(manifest.private_bot_included, false);
    assert.deepEqual(Object.keys(manifest.files), FILES);
    for (const name of FILES) {
      const bytes = fs.readFileSync(path.join(output, name));
      assert.equal(manifest.files[name], crypto.createHash('sha256').update(bytes).digest('hex'));
    }
    assert.throws(() => build(output), { code: 'EEXIST' });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('unexpected home structure fails closed', () => {
  assert.throws(() => informationalHome('<body>different structure</body>'), /PUBLIC_RELEASE_BOUNDARY_NOT_FOUND/);
});
