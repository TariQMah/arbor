import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyManifest, isExtensionAllowed } from '../src/shared/extension-risk';

const plainOf = (r: ReturnType<typeof classifyManifest>) => r.findings.map(f => f.plain);

test('Dark-Reader-like manifest is high with <all_urls> and high scripting', () => {
  const r = classifyManifest({
    permissions: ['alarms', 'contextMenus', 'storage', 'tabs', 'fontSettings', 'scripting'],
    host_permissions: ['*://*/*'],
  });
  assert.equal(r.level, 'high');
  assert.ok(r.findings.some(f => f.permission === '<all_urls>' && f.level === 'high' && f.plain === 'Read and change all your data on every website'));
  assert.ok(r.findings.some(f => f.permission === 'scripting' && f.level === 'high'));
  assert.ok(r.findings.some(f => f.permission === 'tabs' && f.level === 'medium'));
  assert.equal(r.findings[0].level, 'high');
});

test('scripting without broad host access is medium', () => {
  const r = classifyManifest({ permissions: ['scripting'], host_permissions: ['https://github.com/*'] });
  assert.equal(r.findings.find(f => f.permission === 'scripting')?.level, 'medium');
});

test('only storage is low with "Basic permissions only"', () => {
  const r = classifyManifest({ permissions: ['storage'] });
  assert.equal(r.level, 'low');
  assert.deepEqual(r.findings, [{ permission: 'basic', level: 'low', plain: 'Basic permissions only' }]);
});

test('specific hosts are medium and both hosts appear in the text', () => {
  const r = classifyManifest({ host_permissions: ['https://github.com/*', 'https://gitlab.com/*'] });
  assert.equal(r.level, 'medium');
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].plain, 'Read and change your data on https://github.com/*, https://gitlab.com/*');
});

test('more than three hosts are summarised with a count', () => {
  const r = classifyManifest({ host_permissions: ['https://a.com/*', 'https://b.com/*', 'https://c.com/*', 'https://d.com/*', 'https://e.com/*'] });
  assert.equal(r.findings[0].plain, 'Read and change your data on https://a.com/*, https://b.com/*, https://c.com/* and 2 more');
});

test('cookies is high', () => {
  const r = classifyManifest({ permissions: ['cookies'] });
  assert.equal(r.level, 'high');
  assert.deepEqual(plainOf(r), ['Read and change cookies, including login sessions']);
});

test('content script matching <all_urls> is high', () => {
  const r = classifyManifest({ content_scripts: [{ matches: ['<all_urls>'] }] });
  assert.equal(r.level, 'high');
  assert.equal(r.findings[0].permission, '<all_urls>');
});

test('<all_urls> in permissions and host_permissions yields one finding', () => {
  const r = classifyManifest({ permissions: ['<all_urls>'], host_permissions: ['<all_urls>'] });
  assert.equal(r.findings.filter(f => f.permission === '<all_urls>').length, 1);
  assert.equal(r.findings.length, 1);
});

test('unknown API permissions are not listed', () => {
  const r = classifyManifest({ permissions: ['alarms', 'idle', 'storage'] });
  assert.equal(r.level, 'low');
  assert.deepEqual(r.findings.map(f => f.permission), ['basic']);
});

test('optional_permissions are audited too', () => {
  assert.equal(classifyManifest({ optional_permissions: ['history'] }).level, 'high');
});

test('isExtensionAllowed: no policy allows everything', () => {
  assert.equal(isExtensionAllowed('abc', {}), true);
});

test('isExtensionAllowed: blocklist wins', () => {
  assert.equal(isExtensionAllowed('bad', { extensionBlocklist: ['bad'] }), false);
  assert.equal(isExtensionAllowed('ok', { extensionBlocklist: ['bad'] }), true);
});

test('isExtensionAllowed: non-empty allowlist only admits listed ids', () => {
  const p = { extensionAllowlist: ['good'] };
  assert.equal(isExtensionAllowed('good', p), true);
  assert.equal(isExtensionAllowed('other', p), false);
});

test('isExtensionAllowed: installs blocked admits only allowlisted ids', () => {
  assert.equal(isExtensionAllowed('x', { extensionInstallBlocked: true }), false);
  assert.equal(isExtensionAllowed('x', { extensionInstallBlocked: true, extensionAllowlist: ['x'] }), true);
});
