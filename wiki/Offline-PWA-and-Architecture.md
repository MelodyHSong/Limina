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
├── js/darkroom-atmo.js     # Shared Linear Half-Float (RGBA16F) WebGL2 Atmospheric Engine (5 presets)
└── js/darkroom.js          # Multi-pass WebGL2 engine (33³ LUTs, .CUBE, curves, cascaded halation, stamps, PNG watermarks)
```

---

## Dual-Pipeline WebGL Rendering

### Live Camera (`js/camera.js`)
- Runs a lightweight **WebGL 1.0** pipeline for maximum compatibility across mobile GPUs.
- Handles `Full Sensor`, `4:3`, `16:9`, and `9:16` framing, `24p / 30p / 60p` and authentic NTSC interlaced (`29.97i / 59.94`) timing, hardware/digital zoom, live Glitch Kick (`uGlitchKick`), and optional 2D canvas OSD burn-in compositing for `MediaRecorder`.

### Darkroom // 3D (`js/darkroom-atmo.js` + `js/darkroom.js`)
- **Upstream Linear Half-Float (`RGBA16F`) Atmospheric Engine (`js/darkroom-atmo.js`)**: Probes `EXT_color_buffer_half_float` / `EXT_color_buffer_float` with automatic `RGBA8` fallback and lazy FBO pooling (`dispose()` on `pagehide` / `webglcontextlost`). Runs 11 GLSL ES 3.00 shaders including a **13-tap Jorge Jimenez Karis anti-aliased downsample**, **9-tap 3×3 tent upsample**, **2-pass cascaded crepuscular rays** (`1,008` effective samples + off-frame origin & `Sun Disc` toggle), pre-filtered horizontal anamorphic & vertical wet-pavement shimmer passes, luminance-guided joint-bilateral FBM mist, bloom-guided white-core warmth protection, and **1-LSB TPDF anti-banding dithering** before handing off upstream of Darkroom's `33³` 3D LUT.
- **Downstream Film & Master Engine (`js/darkroom.js`)**: Runs `TEXTURE_3D` (`33³` LUTs), `1D` spline curve LUT texture, a **resolution-normalized (`<= 480px`) 4-tap pre-filtered 2-stage Nyquist-continuous separable Gaussian halation cascade** (zero echo stripes across all resolutions), resolution-independent analog grain & vignette, optional **WebGL 1.0 29-shader overlay**, and normalized 2D compositing for **Custom Burn-In Camcorder Stamps** and **PNG Watermarks / Stickers**.
- **On-Demand Static GPU Rendering**: Renders static photos strictly on state changes (`requestRender()`, settling to `READY` at ~0% idle GPU/battery load, with `0.5×` interactive drag scaling during active Atmo drags and instant `1.0×` settle on release) and automatically switches to live 60 FPS whenever an animated Limina shader is stacked on top.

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
