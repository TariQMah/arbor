// Update status model and pure helpers. No Electron imports, so the main process and the UI can both bundle it.

export type UpdateState = 'disabled' | 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'up-to-date' | 'error';
/** install: downloaded and applied in place. notify: the user is sent to the release page. */
export type UpdateMode = 'install' | 'notify';

export interface UpdateStatus {
  state: UpdateState;
  version?: string;
  percent?: number;
  error?: string;
  mode: UpdateMode;
  reason?: string;
}

/** In-place updates work on Windows (NSIS) and on Linux only when running from an AppImage. */
export function updateMode(platform: string, env: { APPIMAGE?: string }): UpdateMode {
  if (platform === 'win32') return 'install';
  if (platform === 'linux' && env.APPIMAGE) return 'install';
  return 'notify';
}

export function statusText(s: UpdateStatus): string {
  switch (s.state) {
    case 'disabled': return s.reason ?? 'Updates are disabled';
    case 'idle': return 'Updates have not been checked yet';
    case 'checking': return 'Checking for updates…';
    case 'available': return s.version ? `Arbor v${s.version} is available` : 'An Arbor update is available';
    case 'downloading': return `Downloading update… ${Math.round(s.percent ?? 0)}%`;
    case 'ready': return `Update${s.version ? ` v${s.version}` : ''} downloaded — restart to finish`;
    case 'up-to-date': return "You're up to date";
    case 'error': return `Update failed: ${s.error ?? 'unknown error'}`;
  }
}
