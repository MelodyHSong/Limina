# Security Policy

## Privacy-First Architecture

**Limina** is engineered as a **100% client-side, offline-first web application**:

- Camera streams, microphone DSP audio, photos, `.CUBE` LUT files, and IndexedDB Tapes never leave your device.
- Limina has no backend API, no user accounts, no cloud storage, and no analytics/tracking scripts.

## Supported Versions

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `v2.0.x` (`main` / `dev`) | Yes | Current production release (PC + Mobile Darkroom, PC Camera Studio, Liminal PC Landing Page) |
| `v1.9.x` | Security fixes only | Previous release |
| `< v1.9.0` | No | Please update to the latest release |

## Reporting a Vulnerability

If you discover a security or privacy issue — such as:

- Cross-site scripting (XSS) via crafted filenames, `.CUBE` LUT headers, or URL parameters
- Unexpected data leakage or Service Worker cache poisoning
- Accidental secret exposure or unsafe permissions handling

**Please do not open a public GitHub issue with exploit details.** Instead:

1. Use **GitHub Private Vulnerability Reporting** under the repository's **Security → Advisories** tab (if enabled), **or**
2. Reach out directly to the maintainer via [MelodyHSong's GitHub profile](https://github.com/MelodyHSong) with:
   - Affected file(s) and version/build (`version.json`)
   - Steps to reproduce or proof of concept
   - Potential impact and any suggested remediation

We will acknowledge reports as promptly as possible, investigate, and ship a fix on `dev` / `main` with credit to the reporter if desired.

## Notes on the Developer Portal Lock

The client-side Developer Portal passcode (`js/dev-lock.js`) uses a salted, 2,048-round SHA-256 verifier solely to keep internal diagnostic tools and test modals out of the way of regular users. Because Limina is a static client-side app with no privileged server state, the Developer Portal protects UI clutter rather than sensitive server credentials. Still, contributors must **never** commit `.env` or embed plaintext passcodes in repository history.
