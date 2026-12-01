# ADR-002: Chrome extensions via Electron's built-in runtime and the Web Store installer

**Status:** accepted (2026-11-30)

## Context
v0.4 adds Chrome extensions. The spike integrated `electron-chrome-extensions` (chrome.tabs, toolbar popups) and `electron-chrome-web-store` (installs and updates from chromewebstore.google.com).

## Finding
With one `ElectronChromeExtensions` instance per space session (each space is an isolated partition), **Arbor could not quit**. A trace showed:
- every quit event fired
- `webContents.close()` was called on every page, but no page was ever destroyed
- Chromium's shutdown detector started, after which Node timers stopped firing; the process sat idle at 0% CPU
- the same happened when the user closed the window

Removing only that library while keeping the Web Store installer gave a clean exit in about 40s, and Dark Reader still darkened pages.

We also found and fixed a real bug of our own: `WebContentsView` pages are not destroyed when their window closes. Arbor now closes every page and waits for it to be destroyed before quitting (`Browser.shutdown`).

## Decision
Ship extensions on Electron's built-in extension runtime plus `electron-chrome-web-store`. Drop `electron-chrome-extensions` for now.

## Consequences
- Works: content-script extensions work (Dark Reader, style/site customizers, many productivity tools). Installs and updates come straight from the Chrome Web Store.
- Limited: no `chrome.tabs`-heavy features yet, so some popup-driven extensions (e.g. password managers) are limited.
- Update (v0.5): Arbor now hosts toolbar buttons and popups itself, in `Browser.openActionPopup`, without the library. Popups whose code relies on APIs Electron lacks may still fail; see issue #4.
- Follow-up: reproduce the hang minimally (one BaseWindow, two partitions, one ElectronChromeExtensions per session), report it upstream, and revisit.
