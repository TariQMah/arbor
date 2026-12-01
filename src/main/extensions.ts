import { app, type Extension, type Session } from 'electron';
import path from 'node:path';
import { installChromeWebStore, installExtension, uninstallExtension } from 'electron-chrome-web-store';

/** The manifest fields Arbor's permission audit reads. */
export interface ExtManifest {
  name?: string; version?: string; manifest_version?: number; description?: string;
  permissions?: string[]; optional_permissions?: string[]; host_permissions?: string[];
  content_scripts?: { matches?: string[] }[];
  [key: string]: unknown;
}
export interface InstallRequest { id: string; name: string; manifest: ExtManifest }

/**
 * Chrome extension support across Arbor's per-space sessions, using Electron's built-in
 * extension runtime plus Chrome Web Store installs (electron-chrome-web-store).
 *
 * Extensions are downloaded once into <userData>/Extensions and loaded into every space session,
 * so all spaces share the same installed set.
 *
 * Note: electron-chrome-extensions (chrome.tabs / toolbar popups) is intentionally NOT used: with
 * one instance per session it prevented Chromium from shutting down (see docs/ADR-002-extensions.md).
 */
export class ExtensionHost {
  readonly extensionsPath = path.join(app.getPath('userData'), 'Extensions');
  private sessions = new Set<Session>();

  constructor(private opts: {
    /** Policy gate: extensions that fail it are removed as soon as they load. */
    isAllowed?: (id: string) => boolean;
    beforeInstall?: (req: InstallRequest) => Promise<boolean>;
  } = {}) {}

  /** Called once per space session: enables Web Store installs and loads the shared installed set. */
  attach(ses: Session): void {
    if (this.sessions.has(ses)) return;
    const primary = this.sessions.size === 0;
    this.sessions.add(ses);
    ses.extensions.on('extension-loaded', (_e, ext) => {
      if (this.opts.isAllowed && !this.opts.isAllowed(ext.id)) { ses.extensions.removeExtension(ext.id); return; }
      this.mirror(ext, ses);
    });
    // Only the primary session runs the background updater, so updates aren't fetched N times.
    void installChromeWebStore({
      session: ses, extensionsPath: this.extensionsPath, autoUpdate: primary,
      beforeInstall: this.opts.beforeInstall
        ? async d => ({ action: (await this.opts.beforeInstall!({ id: d.id, name: d.localizedName, manifest: d.manifest as unknown as ExtManifest })) ? 'allow' : 'deny' })
        : undefined,
    }).catch(err => console.error('[extensions] web store init failed:', err));
  }

  /** Installed extensions (as loaded in the first session). */
  list(): Extension[] {
    const first = this.sessions.values().next().value as Session | undefined;
    return first ? first.extensions.getAllExtensions() : [];
  }

  /** The loaded manifest of an installed extension, if any. */
  manifest(id: string): ExtManifest | undefined {
    return this.list().find(e => e.id === id)?.manifest as ExtManifest | undefined;
  }

  /** Install from the Chrome Web Store into every attached space session (one download, shared dir). */
  async install(extensionId: string): Promise<void> {
    for (const ses of this.sessions) await installExtension(extensionId, { session: ses, extensionsPath: this.extensionsPath });
  }

  /** Remove from every session and delete it from disk. */
  async uninstall(extensionId: string): Promise<void> {
    let first = true;
    for (const ses of this.sessions) {
      if (first) { await uninstallExtension(extensionId, { session: ses, extensionsPath: this.extensionsPath }); first = false; }
      else if (ses.extensions.getExtension(extensionId)) ses.extensions.removeExtension(extensionId);
    }
  }

  /** Propagate an extension loaded in one session (e.g. by a web store install) to the other sessions. */
  private mirror(ext: Extension, from: Session): void {
    for (const other of this.sessions) {
      if (other === from || other.extensions.getExtension(ext.id)) continue;
      other.extensions.loadExtension(ext.path).catch(err => console.error(`[extensions] mirror of ${ext.id} failed:`, err));
    }
  }
}
