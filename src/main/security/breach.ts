import { createHash } from 'node:crypto';
import { net } from 'electron';

/**
 * Have I Been Pwned "range" API with k-anonymity: only the first 5 hex chars of the
 * SHA-1 hash ever leave the device, and responses are padded so their size leaks nothing.
 */
export async function pwnedCount(password: string): Promise<number> {
  const hash = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const prefix = hash.slice(0, 5), suffix = hash.slice(5);
  const res = await net.fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
    headers: { 'Add-Padding': 'true', 'User-Agent': 'Arbor-Browser' },
  });
  if (!res.ok) throw new Error(`Breach service returned ${res.status}`);
  for (const line of (await res.text()).split('\n')) {
    const [s, count] = line.trim().split(':');
    if (s === suffix) return Number(count);
  }
  return 0;
}
