## What & why
<!-- What does this change, and why? Link the issue: Fixes #123 -->

## How I tested it
- [ ] `npm run typecheck && npm test`
- [ ] Ran Arbor (or `ARBOR_SELFTEST`) and checked the change. Screenshots below for UI changes.

## Security checklist (if touching preload, IPC, webPreferences or src/main/security)
- [ ] Web content still has no Node, preload or IPC access
- [ ] New UI events/methods are allow-listed in `src/preload/ui.ts`
