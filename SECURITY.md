# Security Policy

Arbor is a security-focused browser, so we take reports seriously.

## Reporting a vulnerability
**Please do not open a public issue.** Report privately through **[GitHub private vulnerability reporting](https://github.com/adityaaravind/arbor/security/advisories/new)**.

Include the affected version, steps to reproduce, and the impact you expect. You'll get an acknowledgement within **72 hours** and a status update within **7 days**. Once a fix is released we credit reporters in the advisory, unless you prefer to stay anonymous.

## Supported versions
Arbor is in beta. Only the **latest release** receives security fixes.

## In scope
- Escaping the page sandbox, or a web page reaching Node, IPC or the UI bridge
- Bypassing the phishing screen, HTTPS-only mode, tracker shield, or enterprise policy enforcement
- Extensions exceeding what the audit shows, or getting past an install or block decision
- Leaking browsing data, the trail graph, or breach-check input off the device

## Out of scope
- Bugs in upstream Chromium/Electron with no Arbor-specific impact (report those upstream)
- Lookalike domains our heuristics don't catch. Please open a normal issue with the domain so we can improve detection.
