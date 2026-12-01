# Code signing (roadmap)

Arbor's Windows and macOS builds are currently **unsigned**: Windows SmartScreen and macOS Gatekeeper show warnings on first launch. Signing needs accounts that only the maintainer can create.

## Windows: free for open source
[SignPath Foundation](https://signpath.org/) signs open-source projects at no cost.
1. Apply at signpath.org with the repo URL. They require an OSI license (Arbor is MIT ✅) and builds from public CI (GitHub Actions ✅).
2. Once approved, add the SignPath GitHub Action after the `dist:win` step in `.github/workflows/release.yml`, with the `SIGNPATH_API_TOKEN` repository secret.

## macOS: needs the Apple Developer Program ($99/year)
1. Enroll, create a **Developer ID Application** certificate, and export it as `.p12`.
2. Add repository secrets: `CSC_LINK` (base64 .p12), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
3. In `package.json`, remove `"identity": null` and add `"notarize": true` under `build.mac`. Remove `CSC_IDENTITY_AUTO_DISCOVERY: false` for the macOS job.

Signed macOS builds also unlock **in-place auto-update** on macOS. Until then, Arbor only *notifies* Mac users about new versions.

## Linux
AppImages are verified with the `SHA256SUMS-Linux.txt` attached to each release.
