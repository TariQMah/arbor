---
type: decision
status: accepted
date: 2026-11-30
---
# ADR-001: Electron/Chromium over a Zen (Gecko) fork

**Context:** Need a beta tonight + resume-worthy project. Forking Zen means building Firefox (multi-hour builds, ~40GB), and a reskinned fork isn't distinctive.

**Options:** Gecko fork · Tauri + WebKitGTK · Electron/Chromium

**Decision:** Electron (`BaseWindow` + `WebContentsView`), TypeScript, no framework in the chrome UI.

**Why:** Chromium stability & site compat directly answer Zen Pain Points; Chrome extension path; ship AppImage in minutes; all differentiation lives in our code (Trail Graph, Security Center).

**Trade-offs:** Bigger binary (~100MB); not "engine work". Future story: native shell rewrite (Rust/CEF) once features are proven.

Related: Architecture
