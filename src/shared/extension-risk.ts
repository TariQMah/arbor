// Pure extension permission audit: no electron imports, so it runs in tests and in the main process alike.

export type Risk = 'high' | 'medium' | 'low';
export interface Finding { permission: string; level: Risk; plain: string }

export interface ManifestLike {
  permissions?: string[];
  optional_permissions?: string[];
  host_permissions?: string[];
  content_scripts?: { matches?: string[] }[];
  manifest_version?: number;
}

const BROAD_HOSTS = new Set(['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*', '*://*/']);
const MAX_HOSTS_LISTED = 3;

const HIGH_API: Record<string, string> = {
  webRequest: 'Watch and intercept your network traffic',
  webRequestBlocking: 'Watch, change and block your network traffic',
  cookies: 'Read and change cookies, including login sessions',
  history: 'Read your browsing history',
  debugger: 'Take full control of pages via the debugger',
  nativeMessaging: 'Talk to programs installed on your computer',
  clipboardRead: 'Read what you copy',
  proxy: 'Route your traffic through another server',
  privacy: 'Change your privacy and security settings',
  management: 'Manage other extensions',
  declarativeNetRequestWithHostAccess: 'Block and change network requests on matching sites',
};
const MEDIUM_API: Record<string, string> = {
  tabs: 'See the URLs and titles of your tabs',
  downloads: 'Manage your downloads',
  bookmarks: 'Read and change your bookmarks',
  topSites: 'See your most visited sites',
  webNavigation: 'See the pages you navigate to',
  geolocation: 'Know your location',
  clipboardWrite: 'Write to your clipboard',
  browsingData: 'Clear your browsing data',
  contentSettings: 'Change site settings',
  desktopCapture: 'Capture your screen',
  tabCapture: 'Capture the contents of your tabs',
};
const SCRIPTING_PLAIN = 'Run scripts inside web pages';

/** Match patterns (and <all_urls>) are host access, not API permissions. */
const looksLikeHostPattern = (p: string) => p.includes('://') || p === '<all_urls>';

export function classifyManifest(m: ManifestLike): { level: Risk; findings: Finding[] } {
  const apiPerms = new Set<string>();
  const hosts = new Set<string>();
  for (const p of [...(m.permissions ?? []), ...(m.optional_permissions ?? [])]) {
    if (looksLikeHostPattern(p)) hosts.add(p); else apiPerms.add(p);
  }
  for (const h of m.host_permissions ?? []) hosts.add(h);
  for (const cs of m.content_scripts ?? []) for (const h of cs.matches ?? []) hosts.add(h);

  const broad = [...hosts].some(h => BROAD_HOSTS.has(h));
  const findings: Finding[] = [];

  if (broad) {
    findings.push({ permission: '<all_urls>', level: 'high', plain: 'Read and change all your data on every website' });
  }
  const narrow = [...hosts].filter(h => !BROAD_HOSTS.has(h));
  if (narrow.length) {
    const shown = narrow.slice(0, MAX_HOSTS_LISTED).join(', ');
    const more = narrow.length - MAX_HOSTS_LISTED;
    findings.push({
      permission: 'host access', level: 'medium',
      plain: `Read and change your data on ${shown}${more > 0 ? ` and ${more} more` : ''}`,
    });
  }

  for (const p of apiPerms) {
    if (p === 'scripting') {
      findings.push({ permission: p, level: broad ? 'high' : 'medium', plain: SCRIPTING_PLAIN });
    } else if (p in HIGH_API) {
      findings.push({ permission: p, level: 'high', plain: HIGH_API[p] });
    } else if (p in MEDIUM_API) {
      findings.push({ permission: p, level: 'medium', plain: MEDIUM_API[p] });
    }
    // Everything else is treated as basic and is not listed.
  }

  if (!findings.length) findings.push({ permission: 'basic', level: 'low', plain: 'Basic permissions only' });

  // Deduplicate (same permission and text), then sort high -> medium -> low, keeping input order within a level.
  const seen = new Set<string>();
  const unique = findings.filter(f => {
    const key = `${f.permission}\u0000${f.plain}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const rank: Record<Risk, number> = { high: 0, medium: 1, low: 2 };
  unique.sort((a, b) => rank[a.level] - rank[b.level]);

  const level = unique.reduce<Risk>((worst, f) => (rank[f.level] < rank[worst] ? f.level : worst), 'low');
  return { level, findings: unique };
}

/** The part of Arbor's policy that governs extensions. */
export interface ExtensionPolicy {
  extensionAllowlist?: string[];
  extensionBlocklist?: string[];
  extensionInstallBlocked?: boolean;
}

export function isExtensionAllowed(id: string, p: ExtensionPolicy): boolean {
  const allow = p.extensionAllowlist ?? [];
  if (p.extensionBlocklist?.includes(id)) return false;
  if (p.extensionInstallBlocked && !allow.includes(id)) return false;
  if (allow.length && !allow.includes(id)) return false;
  return true;
}
