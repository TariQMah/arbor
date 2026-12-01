import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateMode, statusText, type UpdateStatus } from '../src/shared/update';

test('win32 installer (NSIS) updates in place', () => assert.equal(updateMode('win32', {}, { nsis: true }), 'install'));
test('win32 portable zip (Scoop) only notifies', () => assert.equal(updateMode('win32', {}), 'notify'));
test('linux AppImage updates in place', () => assert.equal(updateMode('linux', { APPIMAGE: '/home/u/Arbor.AppImage' }), 'install'));
test('linux without APPIMAGE only notifies', () => assert.equal(updateMode('linux', {}), 'notify'));
test('darwin only notifies (unsigned builds)', () => assert.equal(updateMode('darwin', {}), 'notify'));

test('statusText covers every state', () => {
  const m = 'install' as const;
  const cases: [UpdateStatus, string][] = [
    [{ state: 'disabled', mode: m, reason: 'Updates are disabled in development builds' }, 'Updates are disabled in development builds'],
    [{ state: 'disabled', mode: m }, 'Updates are disabled'],
    [{ state: 'idle', mode: m }, 'Updates have not been checked yet'],
    [{ state: 'checking', mode: m }, 'Checking for updates…'],
    [{ state: 'available', mode: 'notify', version: '0.5.0' }, 'Arbor v0.5.0 is available'],
    [{ state: 'available', mode: 'notify' }, 'An Arbor update is available'],
    [{ state: 'downloading', mode: m, version: '0.5.0', percent: 42.6 }, 'Downloading update… 43%'],
    [{ state: 'downloading', mode: m }, 'Downloading update… 0%'],
    [{ state: 'ready', mode: m, version: '0.5.0' }, 'Update v0.5.0 downloaded — restart to finish'],
    [{ state: 'ready', mode: m }, 'Update downloaded — restart to finish'],
    [{ state: 'up-to-date', mode: m }, "You're up to date"],
    [{ state: 'error', mode: m, error: 'could not reach the update server' }, 'Update failed: could not reach the update server'],
    [{ state: 'error', mode: m }, 'Update failed: unknown error'],
  ];
  for (const [status, text] of cases) assert.equal(statusText(status), text);
});
