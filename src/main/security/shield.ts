import { ipcMain, type Session } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ElectronBlocker } from '@ghostery/adblocker-electron';

export interface ShieldOptions {
  enabled: () => boolean;
  httpsOnly: () => boolean;
  /** Top-level page host for a given webContents id (for per-site allowlisting). */
  pageHost: (webContentsId?: number) => string | undefined;
  isSiteAllowed: (host: string) => boolean;
  isDomainBlocked: (host: string) => boolean;
  isHttpsException: (host: string) => boolean;
  onUpgrade: (webContentsId: number, httpUrl: string) => void;
  /** Phishing screen for top-level navigations: return a URL to redirect to a warning page. */
  screen: (webContentsId: number | undefined, url: URL) => string | undefined;
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]|.*\.local$|.*\.localhost$)/;

/**
 * Network shield: tracker/ad blocking (Ghostery engine, EasyList/EasyPrivacy-class lists),
 * HTTPS-only upgrades, and policy domain blocking, in one webRequest pipeline per session.
 * (Electron allows only one onBeforeRequest listener per session, so we compose them here.)
 */
export class Shield {
  blocker?: ElectronBlocker;
  totalBlocked = 0;
  private perTab = new Map<number, Map<string, number>>();
  private sessions = new Set<Session>();
  private cosmeticIpcReady = false;

  constructor(private opts: ShieldOptions) {}

  async init(cacheDir: string): Promise<void> {
    try {
      this.blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
        path: path.join(cacheDir, 'shield-engine.bin'),
        read: fs.readFile,
        write: fs.writeFile,
      });
      this.blocker.on('request-blocked', req => {
        this.totalBlocked++;
        if (req.tabId === undefined) return;
        const m = this.perTab.get(req.tabId) ?? new Map<string, number>();
        m.set(req.hostname, (m.get(req.hostname) ?? 0) + 1);
        this.perTab.set(req.tabId, m);
      });
      for (const s of this.sessions) this.install(s);
    } catch (err) {
      console.error('[shield] blocklists unavailable, continuing without tracker blocking:', err);
    }
  }

  attach(ses: Session): void {
    if (this.sessions.has(ses)) return;
    this.sessions.add(ses);
    this.install(ses);
  }

  blockedFor(webContentsId: number): { count: number; hosts: [string, number][] } {
    const m = this.perTab.get(webContentsId);
    if (!m) return { count: 0, hosts: [] };
    const hosts = [...m.entries()].sort((a, b) => b[1] - a[1]);
    return { count: hosts.reduce((s, [, n]) => s + n, 0), hosts };
  }

  resetTab(webContentsId: number): void { this.perTab.delete(webContentsId); }

  private install(ses: Session): void {
    const b = this.blocker;
    if (b) {
      if (!this.cosmeticIpcReady) {
        ipcMain.handle('@ghostery/adblocker/inject-cosmetic-filters', (e, url, msg) =>
          this.opts.enabled() && !this.opts.isSiteAllowed(hostOf(url)) ? b.onInjectCosmeticFilters(e, url, msg) : undefined);
        ipcMain.handle('@ghostery/adblocker/is-mutation-observer-enabled', e => b.onIsMutationObserverEnabled(e));
        this.cosmeticIpcReady = true;
      }
      if (!ses.getPreloadScripts().some(p => p.filePath.includes('adblocker-electron-preload'))) {
        ses.registerPreloadScript({ type: 'frame', filePath: require.resolve('@ghostery/adblocker-electron-preload') });
      }
      ses.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, (d, cb) =>
        this.active(d.webContentsId) ? b.onHeadersReceived(d, cb) : cb({}));
    }

    ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, cb) => {
      const url = safeURL(details.url);
      if (!url) return cb({});
      if (details.resourceType === 'mainFrame') {
        if (this.opts.isDomainBlocked(url.hostname)) {
          return cb({ redirectURL: `arbor://pages/blocked.html?host=${encodeURIComponent(url.hostname)}` });
        }
        const warning = this.opts.screen(details.webContentsId, url);
        if (warning) return cb({ redirectURL: warning });
        if (url.protocol === 'http:' && this.opts.httpsOnly() && !PRIVATE_HOST.test(url.hostname)
            && !this.opts.isHttpsException(url.hostname) && details.webContentsId !== undefined) {
          this.opts.onUpgrade(details.webContentsId, details.url);
          url.protocol = 'https:';
          return cb({ redirectURL: url.toString() });
        }
        if (details.webContentsId !== undefined) this.resetTab(details.webContentsId);
        return cb({});
      }
      if (b && this.active(details.webContentsId)) return b.onBeforeRequest(details, cb);
      cb({});
    });
  }

  private active(webContentsId?: number): boolean {
    if (!this.opts.enabled()) return false;
    const host = this.opts.pageHost(webContentsId);
    return !(host && this.opts.isSiteAllowed(host));
  }
}

function safeURL(u: string): URL | null { try { return new URL(u); } catch { return null; } }
function hostOf(u: string): string { return safeURL(u)?.hostname ?? ''; }
