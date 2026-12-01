import fs from 'node:fs';
import path from 'node:path';
import { app, shell } from 'electron';
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater';
import { updateMode, type UpdateState, type UpdateStatus } from '../shared/update';

export const RELEASES_URL = 'https://github.com/adityaaravind/arbor/releases/latest';
const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 6 * 60 * 60_000;

export interface UpdaterOptions {
  /** Called on every status change. */
  onStatus: (s: UpdateStatus) => void;
  /** The user's "Check for updates automatically" setting. */
  autoEnabled: () => boolean;
  /** Enterprise policy: disableAutoUpdate. */
  policyDisabled: () => boolean;
  /** Runs before an update is installed: persists state and closes every page, so the quit can proceed. */
  beforeInstall: () => Promise<void>;
}

/**
 * Background and manual update checks via electron-updater. Nothing here touches the network when
 * the app is unpackaged, under ARBOR_SELFTEST, or when policy disables updates.
 */
export class Updater {
  // The NSIS installer leaves an uninstaller next to Arbor.exe; the portable zip (Scoop) doesn't.
  readonly mode = updateMode(process.platform, process.env, {
    nsis: process.platform === 'win32' && fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall Arbor.exe')),
  });
  private current: UpdateStatus;
  private timers: { first?: NodeJS.Timeout; every?: NodeJS.Timeout } = {};
  private installing = false;
  private wired = false;

  constructor(private opts: UpdaterOptions) {
    const reason = this.blockReason();
    this.current = reason ? { state: 'disabled', reason, mode: this.mode } : { state: 'idle', mode: this.mode };
  }

  get status(): UpdateStatus { return this.current; }

  /** True once restartToUpdate has begun; main.ts lets the quit through then. */
  get installingUpdate(): boolean { return this.installing; }

  /** Schedules background checks when enabled: first after 15 s, then every 6 hours. */
  start(): void {
    this.stop();
    if (this.blockReason() || !this.opts.autoEnabled()) return;
    this.wire();
    this.timers.first = setTimeout(() => void this.check(), FIRST_CHECK_MS).unref();
    this.timers.every = setInterval(() => void this.check(), CHECK_EVERY_MS).unref();
  }

  stop(): void {
    clearTimeout(this.timers.first);
    clearInterval(this.timers.every);
    this.timers = {};
  }

  /** Manual or scheduled check. Never throws; failures become the 'error' state. */
  async check(): Promise<UpdateStatus> {
    try {
      const reason = this.blockReason();
      if (reason) { this.set('disabled', { reason }); return this.current; }
      if (this.busy()) return this.current;
      this.wire();
      this.set('checking');
      await autoUpdater.checkForUpdates();
    } catch (err) {
      this.fail(err);
    }
    return this.current;
  }

  /** Quits and installs a downloaded update. Only valid in the 'ready' state. */
  async restartToUpdate(): Promise<UpdateStatus> {
    if (this.current.state !== 'ready' || this.installing) return this.current;
    this.installing = true;
    try {
      await this.opts.beforeInstall();
      autoUpdater.quitAndInstall(false, true);
    } catch (err) {
      this.fail(err);
    }
    return this.current;
  }

  openReleasePage(): void {
    shell.openExternal(RELEASES_URL).catch(() => { /* no browser available: nothing else to do */ });
  }

  private blockReason(): string | undefined {
    if (!app.isPackaged) return 'Updates are disabled in development builds';
    if (process.env.ARBOR_SELFTEST) return 'Updates are disabled in self-test (no network)';
    if (this.opts.policyDisabled()) return 'Updates are managed by your organization';
    return undefined;
  }

  private busy(): boolean {
    return ['checking', 'downloading', 'ready'].includes(this.current.state);
  }

  private holding(): boolean {
    return this.current.state === 'downloading' || this.current.state === 'ready';
  }

  private set(state: UpdateState, extra: Partial<UpdateStatus> = {}): void {
    this.current = { mode: this.mode, state, ...extra };
    try { this.opts.onStatus(this.current); } catch { /* the window may be gone during quit */ }
  }

  private fail(err: unknown): void {
    const wasInstalling = this.installing;
    this.set('error', { error: shortError(err) });
    // The pages are already closed for the install. If it did not start, quit cleanly
    // (the session was saved) rather than leave a window with no content.
    if (wasInstalling) { this.installing = false; app.quit(); }
  }

  private wire(): void {
    if (this.wired) return;
    this.wired = true;
    autoUpdater.autoDownload = false;
    autoUpdater.allowPrerelease = app.getVersion().includes('-');
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = null;
    autoUpdater.on('checking-for-update', () => { if (!this.holding()) this.set('checking'); });
    autoUpdater.on('update-available', (info: UpdateInfo) => {
      if (this.holding()) return;
      if (this.mode === 'install') {
        this.set('downloading', { version: info.version, percent: 0 });
        autoUpdater.downloadUpdate().catch(err => this.fail(err));
      } else {
        this.set('available', { version: info.version });
      }
    });
    autoUpdater.on('update-not-available', () => { if (!this.holding()) this.set('up-to-date'); });
    autoUpdater.on('download-progress', (p: ProgressInfo) => {
      const cur = this.current;
      if (cur.state !== 'downloading' || Math.round(p.percent) === Math.round(cur.percent ?? -1)) return;
      this.set('downloading', { version: cur.version, percent: p.percent });
    });
    autoUpdater.on('update-downloaded', (info: UpdateInfo) => this.set('ready', { version: info.version }));
    autoUpdater.on('error', (err: Error) => this.fail(err));
  }
}

/** A short, user-facing message. Network failures are reported as such, without the raw error. */
function shortError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|net::|getaddrinfo|network/i.test(msg)) {
    return 'could not reach the update server';
  }
  return msg.split('\n')[0]!.slice(0, 120) || 'unknown error';
}
