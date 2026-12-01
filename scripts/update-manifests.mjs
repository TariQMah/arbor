// Points the Homebrew cask, Scoop manifest and AUR PKGBUILD at a published release.
// Usage: node scripts/update-manifests.mjs 0.6.0-beta
// Reads the SHA256SUMS-*.txt files attached to the GitHub release (via the gh CLI).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? '')) { console.error('usage: update-manifests.mjs <version>'); process.exit(1); }

const dir = mkdtempSync(path.join(tmpdir(), 'arbor-sums-'));
execFileSync('gh', ['release', 'download', `v${version}`, '--repo', 'adityaaravind/arbor', '--pattern', 'SHA256SUMS-*.txt', '--dir', dir], { stdio: 'inherit' });
const sums = new Map();
for (const f of readdirSync(dir)) for (const line of readFileSync(path.join(dir, f), 'utf8').split('\n')) {
  const m = line.trim().match(/^([0-9a-f]{64})\s+\*?(?:.*\/)?(.+)$/);
  if (m) sums.set(m[2], m[1]);
}
const need = (name) => { const h = sums.get(name); if (!h) throw new Error(`no checksum for ${name} in the release`); return h; };

const edit = (file, fn) => { const before = readFileSync(file, 'utf8'); const after = fn(before); writeFileSync(file, after); console.log(`${file}: ${before === after ? 'unchanged' : 'updated'}`); };

edit('Casks/arbor.rb', s => s
  .replace(/version "[^"]+"/, `version "${version}"`)
  .replace(/sha256 arm:\s+"[0-9a-f]{64}",\s+intel: "[0-9a-f]{64}"/,
    `sha256 arm:   "${need(`Arbor-${version}-arm64.dmg`)}",\n         intel: "${need(`Arbor-${version}-x64.dmg`)}"`));

edit('bucket/arbor.json', s => {
  const j = JSON.parse(s);
  j.version = version;
  j.architecture['64bit'].url = `https://github.com/adityaaravind/arbor/releases/download/v${version}/Arbor-${version}-win-x64.zip`;
  j.architecture['64bit'].hash = need(`Arbor-${version}-win-x64.zip`);
  return JSON.stringify(j, null, 4) + '\n';
});

edit('packaging/aur/PKGBUILD', s => s
  .replace(/^_pkgver=.*$/m, `_pkgver=${version}`)
  .replace(/^pkgrel=.*$/m, 'pkgrel=1')
  .replace(/^sha256sums=\('[0-9a-f]{64}'\)$/m, `sha256sums=('${need(`Arbor-${version}-x86_64.AppImage`)}')`));
