<p align="center"><img src="assets/icon.png" width="96" alt="Arbor logo"></p>
<h1 align="center">Arbor</h1>
<p align="center"><b>A browser where your browsing is a graph, with security you can actually read.</b><br>
Chromium engine · vertical tabs · isolated spaces · live Trail Graph · built-in Security Center</p>

<p align="center"><img src="docs/screenshots/trail-graph.png" width="760" alt="Trail Graph"></p>

> **Status: v0.1.0-beta.** Linux AppImage available. Windows and macOS builds are on the [roadmap](#roadmap).

## Why Arbor?

I studied the most-upvoted issues and ideas in [Zen Browser](https://github.com/zen-browser/desktop). People love its calm, vertical-tab design, but they keep hitting the same walls: freezes and crashes on a fast-moving Gecko fork, no Chrome extensions, spaces that can't be exported, locked-in shortcuts, and `policies.json` getting overwritten on update.

Arbor keeps the calm design, moves to the stable Chromium engine, and adds two things no mainstream browser ships:

### 🌳 Trail Graph
Every page you visit is a node, and every "came from" is an edge. Following a link draws a solid edge; opening it in a new tab draws a dashed one. Revisiting a page reuses its node, so a research session grows into a real graph, Obsidian-style. Pages cluster around site hubs and are colored by space.

- Click a node to jump to its tab, or reopen it if the tab is closed
- Filter by this session, the last 7 days, or all time; search to highlight
- Drag, zoom and pan. All data stays on your device.

### 🛡️ Security Center
One panel for everyday users and for IT.

| | |
|---|---|
| **Shield score (A–F)** per site | HTTPS, trackers, lookalike risk and granted permissions, explained in plain language |
| **Tracker & ad blocking** | Network-level blocking (Ghostery engine, EasyList/EasyPrivacy-class lists) with per-site counts and an on/off switch per site |
| **Phishing & lookalike detection** | On-device: punycode/IDN homographs, Cyrillic look-alikes, digit swaps (`paypa1`), typo-squats (`gooogle`), brand-in-subdomain tricks (`paypal.com.verify.io`). 35 unit tests. |
| **HTTPS-only mode** | Upgrades every navigation and warns before falling back to HTTP |
| **Password breach check** | Have I Been Pwned with k-anonymity: only 5 hex characters of a SHA-1 hash leave the device, and responses are padded |
| **Permission prompts + audit log** | Camera, mic, location, notifications, clipboard and more. Remembered per origin and revocable, with a full log. |
| **Risky download warning** | Executables trigger a confirmation that flags insecure or suspicious sources |
| **Isolated spaces** | Each space is its own cookie jar (container), so Work logins never see Personal browsing |
| **Enterprise policies** | `/etc/arbor/policies.json` locks settings and blocks domains; updates never overwrite it |
| **Exportable report** | A JSON security report for audits |

<p align="center"><img src="docs/screenshots/phishing-block.png" width="49%" alt="Phishing block"> <img src="docs/screenshots/security-center.png" width="49%" alt="Security Center"></p>

### ✨ Zen-class UX
Vertical tabs with pinned favicons, drag to reorder, **spaces** with emoji and color (the whole UI tints to match), **compact mode** (`Ctrl+\`, hover the left edge to peek), a **command palette** (`Ctrl+K`) over tabs, trail history and commands, **tab sleep** (idle tabs unload after 30 minutes; restored sessions load lazily), find in page, audio indicators and mute, and space export/import.

## Install (Linux)

```bash
chmod +x Arbor-0.1.0-beta-x86_64.AppImage
./Arbor-0.1.0-beta-x86_64.AppImage
# Arch / no libfuse2?  APPIMAGE_EXTRACT_AND_RUN=1 ./Arbor-0.1.0-beta-x86_64.AppImage
```

## Keyboard

| Keys | Action | Keys | Action |
|---|---|---|---|
| `Ctrl T` / `Ctrl W` | new / close tab | `Ctrl Shift T` | reopen closed tab |
| `Ctrl L` | address bar | `Ctrl K` | command palette |
| `Ctrl Shift G` | Trail Graph | `Ctrl Shift S` | Security Center |
| `Ctrl \` | compact mode | `Ctrl F` | find in page |
| `Ctrl 1–9` | jump to tab | `Ctrl Alt 1–9` | switch space |
| `Ctrl Tab` | next tab | `Alt ← / →` | back / forward |

## Architecture

```
BaseWindow
├── UI view (WebContentsView)        src/renderer: sidebar, palette, graph, Security Center
│     └── preload: one allow-listed IPC method channel (contextBridge)
└── Tab views (WebContentsView × N)  sandboxed, contextIsolation, no preload, no node
Main process (src/main)
├── browser.ts        tabs, spaces, layout, sessions, keyboard, IPC surface
├── trail.ts          Trail Graph store (nodes = pages, edges = navigations)
├── policy.ts         enterprise policy loader (read-only)
└── security/
    ├── shield.ts     single composed webRequest pipeline: policy block → phishing screen → HTTPS upgrade → tracker blocking
    ├── lookalike.ts  on-device phishing heuristics
    ├── permissions.ts prompts, remembered decisions, audit log
    └── breach.ts     HIBP k-anonymity client
```

**Security model:** web content runs in sandboxed renderers with no preload and no IPC access. The UI bridge rejects calls from any sender but the UI view, and methods are looked up from a fixed table. `<webview>` attachment is blocked globally. Internal `arbor://` pages are served from a fixed directory with path-traversal checks. Each space uses its own persistent partition.

**Why Chromium and not a Gecko fork?** See [ADR-001](docs/ADR-001-engine.md): stability and extension compatibility were the top Zen complaints, and a fork would put all the effort into the build instead of the product.

## Enterprise policy example

```json
{
  "organization": "Acme Corp",
  "httpsOnly": true,
  "blockTrackers": true,
  "phishingProtection": true,
  "blockedDomains": ["example-gambling.com"],
  "disableDevTools": true,
  "homepage": "https://intranet.acme.example"
}
```

Put it at `/etc/arbor/policies.json` (system) or `~/.config/Arbor/policies.json` (user). Policy keys are applied, then shown as *Managed by your organization* in the Security Center.

## Develop

```bash
npm install
npm start          # build + run
npm test           # phishing-detector unit tests
npm run typecheck
npm run dist       # AppImage → release/
ARBOR_SELFTEST=/tmp/arbor-shots npm start   # scripted UI run + screenshots, throwaway profile
```

## Roadmap

- **v0.2:** split view, Glance (link preview with promote-to-tab), editable shortcuts, saved trails, policy-managed extension allowlist
- **v0.3:** Chrome extension loading, Windows and macOS builds, auto-update, saved-trail library
- **Later:** end-to-end encrypted sync, shareable trails

## License

MIT © Aditya Aravind
