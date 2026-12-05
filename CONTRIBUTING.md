# Contributing to Limina

Thank you for your interest in contributing to **Limina** — a zero-dependency, offline-first WebGL Found Footage Camera Studio & Darkroom // 3D Photo Lab by **Paper Saucer Softworks** (a division of **Cassiopeia Studios**).

Please read through these rules before opening an issue or pull request so your contribution lands smoothly.

---

## Core Design Pillars (Non-Negotiable)

Every change in Limina must respect four core principles:

1. **Zero External Runtime Dependencies**: Limina runs on pure HTML5, CSS3, and vanilla ES6+ JavaScript with zero frameworks, bundlers, or external CDN libraries.
2. **100% On-Device Privacy**: All camera streams, WebGL shaders, audio synthesis, IndexedDB Tapes, and Darkroom exports run strictly locally in the user's browser. Never introduce telemetry, tracking, or remote media uploads.
3. **Offline-First PWA**: Every core feature (Live Camera, all 29 shaders, procedural Web Audio FX, and Darkroom // 3D) must work seamlessly offline — including in Airplane Mode on iOS Safari and Android Chrome.
4. **Cross-Platform Balance**:
   - **Darkroom // 3D (`/darkroom/`)** is a full cross-platform photo studio supporting both mobile touchscreens and PC workstation workflows.
   - **Live Camera Studio (`/`)** is mobile-first for handheld filming while remaining accessible on PC from the desktop landing page.
   - Never break or remove mobile Darkroom or iOS standalone PWA ergonomics when adding PC features.

---

## Branching & Pull Request Rules

- **Always branch from and open Pull Requests against `dev`** (not `main`).
- `main` is reserved for tested, versioned production releases merged from `dev`.
- Keep PRs focused — one feature, shader, or bugfix per PR.
- Use clear **Conventional Commit** messages:
  - `feat(darkroom): add custom .CUBE drag-and-drop loader`
  - `fix(sw): strip redirect flag on offline navigation responses`
  - `shader(liminal): add subtle diagonal distortion to Backrooms VHS`
  - `docs(wiki): document Darkroom keyboard shortcuts`
  - `style(css): refine Fluorescent Light contrast in FX Lab`

---

## Local Development Setup

No build step is required. Serve the repository root with any local HTTP server:

```bash
# Python 3
python -m http.server 8000

# or Node.js
npx serve .
```

Then open `http://localhost:8000` (main app / PC landing page) or `http://localhost:8000/darkroom/` (Darkroom // 3D).

> **Note:** Browsers require `localhost` or **HTTPS** to access `getUserMedia()` (webcam/phone camera) and Service Workers.

### Optional: Local Developer Portal Passcode

The Developer Portal lock uses a salted, 2,048-round SHA-256 verifier stored in `js/dev-lock.js`.

1. Create a local `.env` file in the repo root (already gitignored):
   ```text
   PASS: your-local-dev-passcode
   ```
2. Regenerate the obfuscated verifier only when intentionally updating the passcode:
   ```bash
   node scripts/sync-passcode.mjs
   ```
3. **Never commit `.env`** or hardcode plaintext passcodes anywhere in the codebase.

---

## Adding a New WebGL Shader

Limina compiles all **WebGL 1.0** shaders dynamically from `js/filters.js`:

1. Add your filter object inside `FILTERS` in `js/filters.js` with `name`, `shortName`, `code`, `category` (`liminal` | `retro` | `aesthetic` | `optics`), `description`, `controls`, and `fragmentShader` (using `SHARED_GLSL_UTILS`).
2. Keep GLSL strictly **WebGL 1.0 (`precision mediump float`)** compatible so it runs smoothly in both Live Camera and Darkroom // 3D's post-pass on mobile GPUs (especially iOS Safari).
3. *(Optional)* Add a matching zero-file procedural audio profile in `js/audio-fx.js`.
4. Document the new shader in `index.html` (About & Guide section), `README.md`, and `wiki/Shader-Reference.md`.

---

## Critical Technical Invariants

Before submitting a PR that touches app code, double-check these invariants:

### 1. Service Worker & Cloudflare Pages / iOS Safari Offline Safety
- **Never** add `./index.html` or `./darkroom/index.html` to `PRECACHE_URLS` in `sw.js`. Cloudflare Pages issues a `308` redirect from `/index.html` → `/`, which causes iOS Safari to reject the cached navigation response offline. Always precache directory URLs (`"./"` and `"./darkroom/"`) and wrap cached responses with `toCleanResponse()`.
- **Never** call `self.skipWaiting()` inside `install` or `self.clients.claim()` inside `activate` — updates in Limina are strictly opt-in via the `SKIP_WAITING` message so live recordings are never interrupted.
- Whenever you modify any cached `.html`, `.css`, `.js`, or asset file, keep the cache-busting `?v=N` query parameter and build ID **100% synchronized** across:
  - `sw.js` (`CACHE_NAME` and `PRECACHE_URLS`)
  - `index.html`
  - `darkroom/index.html`
  - `js/main.js` (`APP_CONFIG.version` & `APP_CONFIG.build`)
  - `version.json`

### 2. Mobile 60 FPS GPU & Memory Safety
- In Darkroom // 3D and photo editing, pre-scale source images once on load (`<= 1440px` for live preview, `<= 2400px` mobile / `<= 4096px` desktop export) and upload textures to the GPU once on activation — never re-upload raw camera-roll photos every animation frame.
- Keep grain, halation, and shader resolution math resolution-independent so exported images match the live preview (WYSIWYG).

### 3. Theme & UI Parity
- Test every UI addition in both **Tape Dark** (`data-theme="dark"`) and **Fluorescent Light** (`data-theme="light"`).
- Ensure `[hidden] { display: none !important; }` is respected and avoid overlapping element IDs.

---

## Pre-PR Validation Checklist

Run these quick checks before opening your PR:

```bash
# 1. Syntax-check every JavaScript file
node --check sw.js
node --check js/main.js
node --check js/camera.js
node --check js/filters.js
node --check js/audio-fx.js
node --check js/tapes-db.js
node --check js/darkroom.js
node --check js/dev-lock.js
```

Also verify:
- Balanced HTML tags and zero duplicate `id` attributes in `index.html` and `darkroom/index.html`.
- Balanced CSS braces in `css/styles.css` and `css/darkroom.css`.
- Mobile viewport (`390×844`) and desktop viewport (`1440×900`) both render cleanly without horizontal overflow.
- `.env` is untracked (`git status` shows no secret files).

---

## Licensing & Brand Boundaries

- **Source Code**: Contributions to Limina's source code are licensed under the **MIT License** (see [`LICENSE`](LICENSE)).
- **Branding & Proprietary Assets**: The **Limina** name, logos (`assets/logo.png`, `assets/mark.svg`, `assets/favicon.svg`), website copy, and proprietary visual/audio assets remain **© 2026 Paper Saucer Softworks, a division of Cassiopeia Studios. All rights reserved.** Please do not include third-party copyrighted assets or trademarked brand names in PRs.

---

## Code of Conduct

All contributors and community members are expected to uphold our [Code of Conduct](CODE_OF_CONDUCT.md).
