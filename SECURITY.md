# Security Policy

## Supported versions

OpenMailBuilder is pre-1.0; security fixes are made on the latest release and on `main`.

| Version | Supported |
| --- | --- |
| 0.1.x / `main` | Yes |
| < 0.1.0 | No |

## Reporting a vulnerability

Please **do not** open a public issue for security vulnerabilities.

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/joconh/OpenMailBuilder/security/advisories/new).
Include steps to reproduce, affected versions/commits, and any proof-of-concept input (for example a malicious design JSON or HTML payload).

We aim to acknowledge reports within 5 business days and to ship a fix or mitigation within 30 days for confirmed issues. We will credit reporters in the advisory unless you prefer to remain anonymous.

## Security model and scope

OpenMailBuilder processes untrusted content in several places:

- **Design JSON import** — validated by `parseDesign` / `parseDesignJson` before use. Rejects unknown schema versions, malformed blocks, out-of-range dimensions and duplicate IDs.
- **Rich text, HTML blocks and custom block output** — sanitized before rendering in the editor canvas and before inclusion in exported email HTML. Scripts, embedded frames/objects, forms, meta/link elements, inline event handler attributes and `javascript:` URLs are stripped.
- **Preview** — rendered inside a sandboxed iframe (`sandbox=""`) with no scripts or same-origin privileges.
- **Persistence adapters** — the bundled `localStorage` adapters store JSON only, and stored designs are re-validated on load.

Out of scope: vulnerabilities requiring a compromised host page, malicious code already running in the embedding application, or social engineering. Email rendering fidelity quirks in specific clients are tracked as regular bugs.

## Dependencies

Dependabot monitors npm dependencies and GitHub Actions weekly. Reports involving a dependency should include the package name, version and advisory link if available.
