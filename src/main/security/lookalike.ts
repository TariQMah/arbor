import { domainToUnicode } from 'node:url';

/**
 * Phishing / lookalike-domain heuristics. Runs fully on-device, no lookups.
 * Flags: punycode (IDN homograph), digit/letter swaps (paypa1), typo-squats (gooogle),
 * brand-in-subdomain tricks (paypal.com.secure-login.io), raw IPs, risky TLDs.
 */
const BRANDS = [
  'google', 'gmail', 'youtube', 'paypal', 'apple', 'icloud', 'microsoft', 'outlook', 'office', 'office365',
  'amazon', 'facebook', 'instagram', 'whatsapp', 'netflix', 'github', 'linkedin', 'dropbox', 'coinbase',
  'binance', 'kraken', 'metamask', 'chase', 'wellsfargo', 'bankofamerica', 'hsbc', 'barclays', 'santander',
  'americanexpress', 'capitalone', 'yahoo', 'twitter', 'telegram', 'discord', 'steamcommunity', 'steampowered',
  'roblox', 'adobe', 'docusign', 'okta', 'stripe', 'shopify', 'ebay', 'walmart', 'fedex', 'usps', 'openai',
  'anthropic', 'slack', 'notion', 'spotify', 'salesforce', 'zoom', 'atlassian', 'cloudflare', 'robinhood',
];
const RISKY_TLDS = new Set(['zip', 'mov', 'top', 'xyz', 'click', 'country', 'gq', 'tk', 'ml', 'cf', 'ga', 'work', 'support', 'rest', 'cam', 'quest', 'icu']);
const MULTI_PART_SUFFIX = new Set(['co.uk', 'com.au', 'co.in', 'co.jp', 'com.br', 'co.nz', 'com.mx', 'co.za', 'com.sg', 'org.uk', 'ac.uk', 'gov.uk', 'net.au']);
const HOMOGLYPHS: [RegExp, string][] = [[/rn/g, 'm'], [/vv/g, 'w'], [/0/g, 'o'], [/1/g, 'l'], [/3/g, 'e'], [/5/g, 's'], [/7/g, 't'], [/\$/g, 's'],
  // Cyrillic/Greek letters that render like Latin ones
  [/а/g, 'a'], [/е/g, 'e'], [/о/g, 'o'], [/р/g, 'p'], [/с/g, 'c'], [/у/g, 'y'], [/х/g, 'x'], [/і/g, 'i'], [/ј/g, 'j'], [/ѕ/g, 's'], [/ο/g, 'o'], [/ν/g, 'v']];

export type RiskLevel = 'safe' | 'caution' | 'danger';
export interface RiskResult { level: RiskLevel; score: number; reasons: string[]; displayHost: string; imitates?: string }

export function registrableDomain(host: string): { label: string; domain: string; sub: string } {
  const parts = host.split('.');
  const two = parts.slice(-2).join('.');
  const n = MULTI_PART_SUFFIX.has(two) ? 3 : 2;
  const domain = parts.slice(-n).join('.');
  return { label: parts[parts.length - n] ?? host, domain, sub: parts.slice(0, -n).join('.') };
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function analyzeHost(host: string): RiskResult {
  host = host.toLowerCase().replace(/\.$/, '');
  const reasons: string[] = [];
  let score = 0;
  let imitates: string | undefined;
  const displayHost = domainToUnicode(host) || host;

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    if (!/^(127\.|10\.|192\.168\.|\[::1\])/.test(host)) { score += 2; reasons.push('Site uses a raw IP address instead of a domain name'); }
    return { level: level(score), score, reasons, displayHost };
  }
  if (host === 'localhost' || host.endsWith('.local')) return { level: 'safe', score: 0, reasons, displayHost };

  const { label, domain, sub } = registrableDomain(host);
  const tld = host.split('.').pop()!;

  if (host.split('.').some(p => p.startsWith('xn--'))) {
    score += 2; reasons.push(`Internationalized domain: displays as “${displayHost}”, which can imitate familiar letters`);
  }
  if (!BRANDS.includes(label)) {
    const deglyph = (t: string) => {
      let n = t.normalize('NFKD').replace(/\p{M}/gu, '');
      for (const [re, rep] of HOMOGLYPHS) n = n.replace(re, rep);
      return n;
    };
    const uniLabel = registrableDomain(displayHost).label;
    const normalized = deglyph(uniLabel);
    // Each hyphen/dot-separated piece of the label and subdomains: paypa1-secure-login → [paypa1, secure, login]
    const tokens = [...uniLabel.split('-'), ...sub.split(/[.-]/)].filter(Boolean);
    for (const brand of BRANDS) {
      if (normalized === brand) { score += 4; imitates = brand; reasons.push(`Looks like “${brand}” but uses swapped characters`); break; }
      const d = levenshtein(uniLabel, brand);
      if (brand.length >= 5 && d > 0 && d <= (brand.length >= 8 ? 2 : 1)) { score += 3; imitates = brand; reasons.push(`Domain is one typo away from “${brand}”`); break; }
      if (tokens.includes(brand)) { score += 3; imitates = brand; reasons.push(`Uses the brand name “${brand}” but the real domain is ${domain}`); break; }
      if (tokens.some(t => deglyph(t) === brand)) { score += 4; imitates = brand; reasons.push(`Contains a disguised “${brand}” with swapped characters`); break; }
    }
  }
  if (host.split('.').length > 5) { score += 1; reasons.push('Unusually deep subdomain chain'); }
  if (RISKY_TLDS.has(tld)) { score += 1; reasons.push(`.${tld} domains are frequently used for abuse`); }
  if ((label.match(/-/g) ?? []).length >= 3) { score += 1; reasons.push('Many hyphens in the domain name'); }

  return { level: level(score), score, reasons, displayHost, imitates };
}

function level(score: number): RiskLevel { return score >= 3 ? 'danger' : score >= 1 ? 'caution' : 'safe'; }
