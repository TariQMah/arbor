import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accelFrom, isAllowedBinding, applyBinding, resolveKeymap, formatAccel, COMMANDS } from '../src/shared/accel';

const key = (code: string, k: string, mods: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) =>
  ({ code, key: k, ctrl: false, alt: false, shift: false, meta: false, ...mods });

test('accelFrom Ctrl+Shift+G', () => assert.equal(accelFrom(key('KeyG', 'G', { ctrl: true, shift: true })), 'Ctrl+Shift+G'));
test('accelFrom treats meta as Ctrl', () => assert.equal(accelFrom(key('KeyT', 't', { meta: true })), 'Ctrl+T'));
test('accelFrom Shift+Equal uses the physical key, not the produced "+"', () =>
  assert.equal(accelFrom(key('Equal', '+', { ctrl: true, shift: true })), 'Ctrl+Shift+='));
test('accelFrom modifier-only press is null', () => {
  assert.equal(accelFrom(key('ControlLeft', 'Control', { ctrl: true })), null);
  assert.equal(accelFrom(key('ShiftRight', 'Shift', { shift: true })), null);
});
test('accelFrom Backslash', () => assert.equal(accelFrom(key('Backslash', '\\', { ctrl: true })), 'Ctrl+\\'));
test('accelFrom arrows, digits and F-keys', () => {
  assert.equal(accelFrom(key('ArrowLeft', 'ArrowLeft', { alt: true })), 'Alt+ArrowLeft');
  assert.equal(accelFrom(key('Digit5', '5', { ctrl: true })), 'Ctrl+5');
  assert.equal(accelFrom(key('F12', 'F12')), 'F12');
});
test('accelFrom falls back to key when code is unknown', () => assert.equal(accelFrom(key('', 'x', { ctrl: true })), 'Ctrl+X'));

test('isAllowedBinding rejects Shift-only and bare keys', () => {
  assert.equal(isAllowedBinding('Shift+A'), false);
  assert.equal(isAllowedBinding('A'), false);
});
test('isAllowedBinding accepts F-keys and Alt/Ctrl combos', () => {
  assert.equal(isAllowedBinding('F5'), true);
  assert.equal(isAllowedBinding('Alt+X'), true);
  assert.equal(isAllowedBinding('Ctrl+Shift+G'), true);
});

test('applyBinding steals a binding from another command', () => {
  const r = applyBinding({}, 'closeTab', 'Ctrl+T');
  assert.equal(r.stolenFrom, 'newTab');
  assert.equal(r.error, undefined);
  const eff = resolveKeymap(r.overrides);
  assert.equal(eff.closeTab, 'Ctrl+T');
  assert.equal(eff.newTab, null);
});
test('applyBinding rejects reserved accelerators', () => {
  for (const a of ['Ctrl+1', 'Ctrl+9', 'Ctrl+Alt+3', 'Ctrl+Enter', 'Ctrl+Shift+Enter', 'Escape']) {
    const r = applyBinding({}, 'find', a);
    assert.equal(r.error, 'Reserved by Arbor', a);
    assert.deepEqual(r.overrides, {});
  }
});
test('applyBinding rejects disallowed accelerators', () => {
  assert.equal(applyBinding({}, 'find', 'Shift+A').error, 'Shortcuts need Ctrl or Alt (or an F-key)');
});
test('applyBinding setting back to default removes the override', () => {
  const r1 = applyBinding({}, 'graph', 'Ctrl+Alt+G');
  assert.deepEqual(r1.overrides, { graph: 'Ctrl+Alt+G' });
  const r2 = applyBinding(r1.overrides, 'graph', 'Ctrl+Shift+G');
  assert.deepEqual(r2.overrides, {});
});
test('applyBinding does not mutate its input', () => {
  const o = { find: 'Ctrl+Alt+F' };
  applyBinding(o, 'closeTab', 'Ctrl+Alt+F');
  assert.deepEqual(o, { find: 'Ctrl+Alt+F' });
});
test('applyBinding null disables and only overrides on the given id', () => {
  const r = applyBinding({}, 'devtools', null);
  assert.equal(resolveKeymap(r.overrides).devtools, null);
});

test('resolveKeymap uses overrides then defaults', () => {
  const eff = resolveKeymap({ reload: 'Ctrl+Alt+R', back: null });
  assert.equal(eff.reload, 'Ctrl+Alt+R');
  assert.equal(eff.back, null);
  assert.equal(eff.newTab, 'Ctrl+T');
  assert.equal(Object.keys(eff).length, COMMANDS.length);
});

test('formatAccel', () => {
  assert.equal(formatAccel(null), 'Disabled');
  assert.equal(formatAccel('Alt+ArrowLeft'), 'Alt+←');
  assert.equal(formatAccel('Ctrl+Shift+G'), 'Ctrl+Shift+G');
});
