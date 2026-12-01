import type { WebContents } from 'electron';
import { JsonStore } from '../store';

export type Decision = 'allow' | 'deny';
export interface PermissionLogEntry { t: number; origin: string; permission: string; decision: Decision; by: 'user' | 'remembered' | 'default' }
export interface PromptRequest { id: number; origin: string; permission: string; detail: string }

/** Permissions that silently allow (no privacy impact). Everything not listed in SENSITIVE is denied. */
const HARMLESS = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'keyboardLock']);
const SENSITIVE: Record<string, string> = {
  media: 'use your camera / microphone', geolocation: 'know your location', notifications: 'show notifications',
  'clipboard-read': 'read your clipboard', 'display-capture': 'record your screen', midi: 'access MIDI devices',
  midiSysex: 'control MIDI devices', 'idle-detection': 'know when you are idle', 'storage-access': 'use cookies across sites',
  'top-level-storage-access': 'use cookies across sites', 'speaker-selection': 'choose your audio output', hid: 'access HID devices',
  serial: 'access serial ports', usb: 'access USB devices', 'window-management': 'manage windows on your screens',
};

/**
 * Prompts the user for sensitive permissions, remembers per-origin decisions,
 * and keeps an audit log that the Security Center surfaces (and can revoke).
 */
export class PermissionManager {
  private store = new JsonStore<{ decisions: Record<string, Record<string, Decision>>; log: PermissionLogEntry[] }>(
    'permissions', { decisions: {}, log: [] });
  private pending = new Map<number, (allow: boolean, remember: boolean) => void>();
  private seq = 0;

  constructor(private prompt: (req: PromptRequest) => void) {}

  async request(wc: WebContents, permission: string, details: { requestingUrl?: string; mediaTypes?: string[] }): Promise<boolean> {
    if (HARMLESS.has(permission)) return true;
    const origin = safeOrigin(details.requestingUrl ?? wc.getURL());
    const what = SENSITIVE[permission];
    if (!what) { this.log(origin, permission, 'deny', 'default'); return false; }
    const remembered = this.store.data.decisions[origin]?.[permission];
    if (remembered) { this.log(origin, permission, remembered, 'remembered'); return remembered === 'allow'; }

    let detail = what;
    if (permission === 'media' && details.mediaTypes?.length) {
      detail = `use your ${details.mediaTypes.map(m => (m === 'video' ? 'camera' : 'microphone')).join(' & ')}`;
    }
    const id = ++this.seq;
    return new Promise(resolve => {
      this.pending.set(id, (allow, remember) => {
        const d: Decision = allow ? 'allow' : 'deny';
        if (remember) (this.store.data.decisions[origin] ??= {})[permission] = d;
        this.log(origin, permission, d, 'user');
        resolve(allow);
      });
      this.prompt({ id, origin, permission, detail });
    });
  }

  check(origin: string, permission: string): boolean {
    if (HARMLESS.has(permission)) return true;
    return this.store.data.decisions[safeOrigin(origin)]?.[permission] === 'allow';
  }

  respond(id: number, allow: boolean, remember: boolean): void {
    this.pending.get(id)?.(allow, remember);
    this.pending.delete(id);
  }

  forOrigin(origin: string) { return this.store.data.decisions[safeOrigin(origin)] ?? {}; }
  all() { return { decisions: this.store.data.decisions, log: this.store.data.log.slice(-200).reverse() }; }

  revoke(origin: string, permission?: string): void {
    const d = this.store.data.decisions[origin];
    if (!d) return;
    if (permission) delete d[permission]; else delete this.store.data.decisions[origin];
    this.store.save();
  }

  flush(): void { this.store.flush(); }

  private log(origin: string, permission: string, decision: Decision, by: PermissionLogEntry['by']): void {
    const log = this.store.data.log;
    log.push({ t: Date.now(), origin, permission, decision, by });
    if (log.length > 1000) log.splice(0, log.length - 1000);
    this.store.save();
  }
}

function safeOrigin(url: string): string { try { return new URL(url).origin; } catch { return url; } }
