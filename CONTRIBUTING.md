# Contributing to Arbor

Thanks for helping build a browser that treats browsing as a graph and security as something you can read. Contributions of every size are welcome: bug reports, docs, tests, features.

## Ground rules
- Be kind and assume good intent. See the [Code of Conduct](CODE_OF_CONDUCT.md).
- **Security issues go through private reporting, never public issues.** See [SECURITY.md](SECURITY.md).
- For anything larger than a small fix, open an issue first so we can agree on the approach.

## Getting started
```bash
git clone https://github.com/adityaaravind/arbor && cd arbor
npm install            # if Electron didn't download: node node_modules/electron/install.js
npm start              # build + run
npm test               # unit tests (phishing detector, shortcuts, trails, extension risk)
npm run typecheck
```
Arbor builds without native compilers. Node 22 or newer is recommended.

### Seeing your change
`ARBOR_SELFTEST=/tmp/arbor-shots npm start` drives the UI through its main flows in a **throwaway profile**, saves screenshots and quits. `scripts/composite.sh /tmp/arbor-shots` stitches them into full-window images. Add `-- --ozone-platform=headless --ozone-override-screen-size=1600,1000` to run it without opening a window, at the default 1340×860 size. Please attach a before/after screenshot to UI pull requests.

## Where things live
| Path | What |
|---|---|
| `src/main/browser.ts` | Window, tabs, spaces, layout, keyboard, the IPC surface |
| `src/main/security/` | Network shield, phishing heuristics, permissions, breach check |
| `src/main/extensions.ts` | Chrome extension loading and Web Store installs |
| `src/shared/` | Pure logic shared by main and UI, **unit-tested**: shortcuts, trails, extension risk |
| `src/renderer/` | The browser UI (no framework), Trail Graph canvas |
| `src/preload/ui.ts` | The only bridge between UI and main: an allow-list of methods and events |
| `docs/` | Architecture decision records (ADRs) |

## Pull requests
1. Fork, then create a branch: `feat/…`, `fix/…`, or `docs/…`.
2. Keep pure logic in `src/shared/` and add tests in `test/` for it.
3. `npm run typecheck && npm test` must pass. CI runs both.
4. Describe *why*, not just *what*. Link the issue.
5. One topic per PR. Small PRs get reviewed fast.

## Security-sensitive code
Changes to `src/preload/`, `src/main/security/`, IPC methods in `registerIpc`, or `webPreferences` get extra review. Web content must never get Node, a preload, or IPC access. New UI events must be added to the preload allow-list.

## Good first issues
Look for the [`good first issue`](https://github.com/adityaaravind/arbor/labels/good%20first%20issue) label.
