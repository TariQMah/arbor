import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Enterprise policies. Read from /etc/arbor/policies.json (system) and
 * <userData>/policies.json (user). Arbor never writes or overwrites these files.
 * Any setting key present here is applied and locked in the UI.
 */
export interface Policy {
  organization?: string;
  httpsOnly?: boolean;
  blockTrackers?: boolean;
  phishingProtection?: boolean;
  searchEngine?: string;
  /** Engines the organization adds. They appear as managed and cannot be edited or removed by the user. */
  searchEngines?: { name: string; url: string; keyword?: string }[];
  homepage?: string;
  blockedDomains?: string[];
  disableDevTools?: boolean;
  extensionAllowlist?: string[];
  extensionBlocklist?: string[];
  extensionInstallBlocked?: boolean;
  disableAutoUpdate?: boolean;
}

export const POLICY_SETTING_KEYS = ['httpsOnly', 'blockTrackers', 'phishingProtection', 'searchEngine'] as const;

export function loadPolicy(): { policy: Policy; sources: string[] } {
  const candidates = [
    process.platform === 'win32' ? path.join(process.env.ProgramData ?? 'C:\\ProgramData', 'Arbor', 'policies.json') : '/etc/arbor/policies.json',
    path.join(app.getPath('userData'), 'policies.json'),
  ];
  const policy: Policy = {};
  const sources: string[] = [];
  for (const file of candidates) {
    try {
      Object.assign(policy, JSON.parse(fs.readFileSync(file, 'utf8')));
      sources.push(file);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`[policy] could not read ${file}:`, err);
    }
  }
  return { policy, sources };
}

export function isDomainBlocked(host: string, list: string[] = []): boolean {
  return list.some(d => host === d || host.endsWith(`.${d}`));
}
