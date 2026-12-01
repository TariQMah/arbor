import { app, nativeImage, type Extension, type Session } from 'electron';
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
/** A toolbar button: an installed extension that declares a browser action or an options page. */
export interface ExtAction { id: string; name: string; title: string; icon?: string; popup?: string }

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
    /** Called (debounced) when an extension is loaded or unloaded in any attached session. */
    onChange?: () => void;
  } = {}) {}

  /** Called once per space session: enables Web Store installs and loads the shared installed set. */
  attach(ses: Session): void {
    if (this.sessions.has(ses)) return;
    const primary = this.sessions.size === 0;
    this.sessions.add(ses);
    ses.extensions.on('extension-loaded', (_e, ext) => {
      if (this.opts.isAllowed && !this.opts.isAllowed(ext.id)) { ses.extensions.removeExtension(ext.id); return; }
      this.mirror(ext, ses);
      this.changed();
    });
    ses.extensions.on('extension-unloaded', () => this.changed());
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

  /** Toolbar buttons for installed extensions that declare a browser action or an options page. */
  actions(): ExtAction[] {
    const out: ExtAction[] = [];
    for (const ext of this.list()) {
      const m = ext.manifest as ExtManifest | undefined;
      const action = (m?.action ?? m?.browser_action) as Record<string, unknown> | undefined;
      const hasOptions = !!((m?.options_ui as { page?: unknown } | undefined)?.page ?? m?.options_page);
      if (!action && !hasOptions) continue;
      const popup = typeof action?.default_popup === 'string' && action.default_popup ? action.default_popup : undefined;
      const title = typeof action?.default_title === 'string' && action.default_title ? action.default_title : ext.name;
      const icon = this.iconDataUrl(ext.path, action?.default_icon ?? m?.icons);
      out.push({ id: ext.id, name: ext.name, title, popup, ...(icon ? { icon } : {}) });
    }
    return out;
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

  /** Picks the largest icon of at most 48px (else the smallest) from a path or a {size: path} map. */
  private iconDataUrl(extPath: string, icons: unknown): string | undefined {
    let rel: string | undefined;
    if (typeof icons === 'string') rel = icons;
    else if (icons && typeof icons === 'object') {
      const sized = Object.entries(icons as Record<string, unknown>)
        .map(([size, file]) => [Number(size), file] as const)
        .filter((e): e is readonly [number, string] => typeof e[1] === 'string' && Number.isFinite(e[0]))
        .sort((a, b) => a[0] - b[0]);
      rel = (sized.filter(([s]) => s <= 48).pop() ?? sized[0])?.[1];
    }
    if (!rel) return undefined;
    try {
      const img = nativeImage.createFromPath(path.join(extPath, rel.replace(/^\/+/, '')));
      return img.isEmpty() ? undefined : img.toDataURL();
    } catch { return undefined; }
  }

  private changeTimer?: NodeJS.Timeout;
  private changed(): void {
    if (!this.opts.onChange) return;
    clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => this.opts.onChange?.(), 100);
  }

  /** Propagate an extension loaded in one session (e.g. by a web store install) to the other sessions. */
  private mirror(ext: Extension, from: Session): void {
    for (const other of this.sessions) {
      if (other === from || other.extensions.getExtension(ext.id)) continue;
      other.extensions.loadExtension(ext.path).catch(err => console.error(`[extensions] mirror of ${ext.id} failed:`, err));
    }
  }
}
