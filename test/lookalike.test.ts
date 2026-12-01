import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHost } from '../src/main/security/lookalike';

const danger = ['paypa1.com', 'paypa1-secure-login.com', 'gooogle.com', 'micr0soft.com', 'rnicrosoft.com',
  'paypal.com.account-verify.io', 'secure-paypal.com', 'xn--pypal-4ve.com', 'arnazon.com', 'login.microsoft-support.xyz',
  'linkedln.com', 'coinbase-wallet.net', 'bankofamerika.com'];
const safe = ['paypal.com', 'www.google.com', 'github.com', 'gitlab.com', 'en.wikipedia.org', 'news.ycombinator.com',
  'mail.google.com', 'login.microsoftonline.com', 'bbc.co.uk', 'example.com', 'localhost', 'docs.github.com', 'amazon.co.uk',
  'apple.com', 'stackoverflow.com', 'reddit.com', 'youtube.com', 'notion.so', 'slack.com', 'chase.com'];

for (const h of danger) test(`flags ${h}`, () => assert.equal(analyzeHost(h).level, 'danger', JSON.stringify(analyzeHost(h))));
for (const h of safe) test(`allows ${h}`, () => assert.equal(analyzeHost(h).level, 'safe', JSON.stringify(analyzeHost(h))));
test('raw public IP is caution', () => assert.equal(analyzeHost('203.0.113.9').level, 'caution'));
test('punycode is decoded for display', () => assert.match(analyzeHost('xn--pypal-4ve.com').displayHost, /pаypal|pypal/));
