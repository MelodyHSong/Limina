# Offline PWA & Technical Architecture

Limina is engineered from the ground up as a **zero-dependency, offline-first static web application** that runs identically on GitHub Pages, Cloudflare Pages, and `localhost`.

---

## Architecture Overview

```text
index.html (Live Camera Studio + PC Landing Page)
├── css/styles.css          # Tape Dark (#121519) & Fluorescent (#f3efe2) tokens & studio UI
├── js/main.js              # Device detection, PC landing page, Dev Portal lock, tabs, themes, opt-in updates
├── js/dev-lock.js          # Obfuscated salted SHA-256 verifier (generated from local .env)
├── js/filters.js           # 29 WebGL 1.0 GLSL shaders, categories & uniform schemas
├── js/audio-fx.js          # Zero-file Web Audio DSP distortion & procedural ambient synthesizer
├── js/tapes-db.js          # IndexedDB persistence layer for recorded clips & snapshots
└── js/camera.js            # WebGL1 camera pipeline, shutter, MediaRecorder, OSD burn-in & Studio Tools

darkroom/index.html (Cross-Platform Darkroom // 3D Photo Lab)
├── css/darkroom.css        # Tactile industrial grading rack, responsive mobile stack & PC workstation styles
├── js/filters.js           # Shared 29 WebGL 1.0 shaders (stacked as optional post-pass)
├── js/tapes-db.js          # Shared IndexedDB Tapes hydration & Master save
└── js/darkroom.js          # Multi-pass WebGL2 engine (33³ 3D LUTs, .CUBE, curves, halation, grain, PC I/O)
```

---

## Dual-Pipeline WebGL Rendering

### Live Camera (`js/camera.js`)
- Runs a lightweight **WebGL 1.0** pipeline for maximum compatibility across mobile GPUs.
- Handles `Full Sensor`, `4:3`, `16:9`, and `9:16` framing, `24p / 30p / 60p` and authentic NTSC interlaced (`29.97i / 59.94`) timing, hardware/digital zoom, live Glitch Kick (`uGlitchKick`), and optional 2D canvas OSD burn-in compositing for `MediaRecorder`.

### Darkroom // 3D (`js/darkroom.js`)
- Runs a **WebGL 2.0** multi-pass framebuffer pipeline (`TEXTURE_3D` for `33³` LUTs, `1D` spline curve LUT texture, highlight extract FBO, separable Gaussian horizontal + vertical halation blur FBOs, and final composite pass with resolution-independent grain & vignette).
- Chains an offscreen **WebGL 1.0** pass whenever one of the **29 Limina shaders** is stacked on top.
- **60 FPS Mobile Optimization**: Pre-scales uploaded photos once on import (`<= 1440px` live preview, `<= 2400px` mobile / `<= 4096px` desktop export) and uploads textures to GPU memory once on negative activation rather than per frame.
- **WYSIWYG Resolution Independence**: Normalizes film grain coordinates and Limina shader `uResolution` to a fixed `900px` reference height and computes halation blur steps in normalized UV space (`1 / 450`, aspect-corrected) so exports at any resolution look virtually identical to the live preview.

---

## Offline-First Service Worker & Cloudflare Pages / iOS Safari Safety

Limina's Service Worker (`sw.js`) implements a strict **Cache-First, Opt-In Update** strategy engineered specifically to eliminate two notorious iOS Safari PWA pitfalls:

1. **Cloudflare Pages `308` Redirect Protection**:
   - Cloudflare Pages redirects `/index.html` → `/` (`308 Permanent Redirect`), setting `response.redirected = true`. iOS Safari throws `"Response served by service worker has redirections"` if a redirected response is served to a navigation request.
   - **Fix**: `sw.js` precaches clean directory URLs (`"./"` and `"./darkroom/"`), `manifest.webmanifest` uses `start_url: "./"`, and every cached or fetched response passes through `toCleanResponse()` which strips the `.redirected` flag cleanly.
2. **Opt-In Updates (Zero Mid-Recording Freezes)**:
   - `sw.js` intentionally does **not** call `self.skipWaiting()` in `install` or `self.clients.claim()` in `activate`.
   - New versions sit passively in the `waiting` state while `version.json` informs the user via a non-intrusive update banner. Only when the user clicks **Update** does `js/main.js` stop active camera tracks, send `SKIP_WAITING`, and reload cleanly with safety timeouts.

---

## iOS Standalone Viewport Settling

On iOS Home Screen (`display: standalone`) cold launches, `position: fixed; bottom: 0` with `100dvh` can initially miscalculate viewport height until the first touch. Limina solves this by locking the active Camera shell (`body.tab-camera:not(.is-desktop-preview):not(.ui-lock-active) .app-shell`) to `position: fixed; inset: 0; height: 100%` as a flex column with a `position: relative` bottom nav, paired with `initViewportSettle()` in `js/main.js`.
