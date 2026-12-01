// Keyboard accelerators: canonical string form, validation and the command table.
// Pure TypeScript with no Electron imports, so both the main process and the renderer can bundle it.

export interface KeyLike { code: string; key: string; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }

const MODIFIER_KEY = /^(Control|Shift|Alt|Meta|AltGraph|OS)$/;
const MODIFIER_CODE = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;
const FKEY = /^F([1-9]|1[0-2])$/;
const PUNCT: Record<string, string> = {
  Backslash: '\\', Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.',
  Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Space: 'Space',
};
const NAMED = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Space', 'Escape',
  'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown']);

/** Base key name, derived from the physical key (layout and Shift independent). */
function baseKey(k: KeyLike): string | null {
  if (MODIFIER_KEY.test(k.key) || MODIFIER_CODE.test(k.code)) return null;
  const c = k.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit[0-9]$/.test(c)) return c.slice(5);
  if (FKEY.test(c)) return c;
  if (PUNCT[c]) return PUNCT[c];
  if (NAMED.has(c)) return c;
  // Unknown or empty code: fall back to the produced character or a named key.
  if (k.key === ' ') return 'Space';
  if (k.key.length === 1) return k.key.toUpperCase();
  if (NAMED.has(k.key) || FKEY.test(k.key)) return k.key;
  return null;
}

/** Canonical accelerator such as "Ctrl+Shift+G". Meta counts as Ctrl. Null for modifier-only presses. */
export function accelFrom(k: KeyLike): string | null {
  const base = baseKey(k);
  if (!base) return null;
  let s = '';
  if (k.ctrl || k.meta) s += 'Ctrl+';
  if (k.alt) s += 'Alt+';
  if (k.shift) s += 'Shift+';
  return s + base;
}

/** Shortcuts need Ctrl or Alt, or a bare F-key. Shift-only and bare keys would fire while typing. */
export function isAllowedBinding(accel: string): boolean {
  const parts = accel.split('+');
  const base = parts[parts.length - 1];
  return parts.includes('Ctrl') || parts.includes('Alt') || FKEY.test(base);
}

export const COMMANDS: { id: string; label: string; default: string | null }[] = [
  { id: 'newTab', label: 'New tab', default: 'Ctrl+T' },
  { id: 'reopenTab', label: 'Reopen closed tab', default: 'Ctrl+Shift+T' },
  { id: 'closeTab', label: 'Close tab', default: 'Ctrl+W' },
  { id: 'focusUrl', label: 'Focus address bar', default: 'Ctrl+L' },
  { id: 'palette', label: 'Command palette', default: 'Ctrl+K' },
  { id: 'find', label: 'Find in page', default: 'Ctrl+F' },
  { id: 'graph', label: 'Trail Graph', default: 'Ctrl+Shift+G' },
  { id: 'security', label: 'Security Center', default: 'Ctrl+Shift+S' },
  { id: 'compact', label: 'Toggle compact mode', default: 'Ctrl+\\' },
  { id: 'split', label: 'Split view', default: 'Ctrl+Shift+E' },
  { id: 'reload', label: 'Reload', default: 'Ctrl+R' },
  { id: 'hardReload', label: 'Hard reload', default: 'Ctrl+Shift+R' },
  { id: 'back', label: 'Back', default: 'Alt+ArrowLeft' },
  { id: 'forward', label: 'Forward', default: 'Alt+ArrowRight' },
  { id: 'nextTab', label: 'Next tab', default: 'Ctrl+Tab' },
  { id: 'prevTab', label: 'Previous tab', default: 'Ctrl+Shift+Tab' },
  { id: 'zoomIn', label: 'Zoom in', default: 'Ctrl+=' },
  { id: 'zoomOut', label: 'Zoom out', default: 'Ctrl+-' },
  { id: 'zoomReset', label: 'Reset zoom', default: 'Ctrl+0' },
  { id: 'devtools', label: 'Developer tools', default: 'F12' },
];

/** Only the sparse map of changed bindings is stored. null means the command is disabled. */
export type Overrides = Record<string, string | null>;

/** Accelerators that are fixed in the app and cannot be bound to a command. */
const RESERVED = new Set<string>([
  ...Array.from({ length: 9 }, (_, i) => `Ctrl+${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `Ctrl+Alt+${i + 1}`),
  'Ctrl+Enter', 'Ctrl+Shift+Enter', 'Escape',
]);

/** Effective accelerator for every command: the override if present, otherwise the default. */
export function resolveKeymap(overrides: Overrides): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const c of COMMANDS) out[c.id] = Object.hasOwn(overrides, c.id) ? overrides[c.id]! : c.default;
  return out;
}

/** Pure: returns new overrides. Binding a key another command uses takes it away from that command. */
export function applyBinding(overrides: Overrides, id: string, accel: string | null): { overrides: Overrides; stolenFrom?: string; error?: string } {
  const cmd = COMMANDS.find(c => c.id === id);
  if (!cmd) return { overrides, error: 'Unknown command' };
  if (accel !== null) {
    if (RESERVED.has(accel)) return { overrides, error: 'Reserved by Arbor' };
    if (!isAllowedBinding(accel)) return { overrides, error: 'Shortcuts need Ctrl or Alt (or an F-key)' };
  }
  const next: Overrides = { ...overrides };
  let stolenFrom: string | undefined;
  if (accel !== null) {
    const eff = resolveKeymap(overrides);
    const other = COMMANDS.find(c => c.id !== id && eff[c.id] === accel);
    if (other) { next[other.id] = null; stolenFrom = other.id; }
  }
  if (accel === cmd.default) delete next[id];
  else next[id] = accel;
  return stolenFrom ? { overrides: next, stolenFrom } : { overrides: next };
}

/** Human-readable accelerator for display. */
export function formatAccel(a: string | null): string {
  if (a === null) return 'Disabled';
  return a.replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('ArrowUp', '↑').replace('ArrowDown', '↓');
}
