# Code signing and free distribution

Arbor is free and open source, and it ships **without paid certificates**. This is what users see, and how each install channel keeps it painless.

| Platform | How Arbor is signed | First launch |
|---|---|---|
| macOS | **Ad-hoc signed** (free; `mac.identity: "-"` in `package.json`). Apple Silicon refuses fully unsigned apps as "damaged", but accepts ad-hoc signed ones. | Homebrew cask: opens normally (the cask clears the quarantine flag). DMG: right-click → *Open* once. |
| Windows | Unsigned | Scoop: no prompt. Installer: SmartScreen → *More info → Run anyway*. |
| Linux | Not needed | AppImage, `.deb` and AUR verify with `SHA256SUMS-Linux.txt`. |

## Optional, still free: Windows signing through SignPath Foundation
[SignPath Foundation](https://signpath.org/) signs OSI-licensed projects that build on public CI at no cost. Arbor qualifies: it's MIT-licensed and builds on GitHub Actions. The maintainer applies with the repo URL. Once approved, add the SignPath GitHub Action after `dist:win` in `.github/workflows/release.yml` with a `SIGNPATH_API_TOKEN` secret, and SmartScreen warnings fade as the certificate builds reputation.

## Not planned: Apple notarization
Notarization requires the Apple Developer Program ($99/year). Without it, macOS can't install updates in place, so Mac users get an in-app notice and update with `brew upgrade --cask arbor` or a new DMG.
