# LIMINA — Found Footage Camera Studio

> A mobile-first, zero-dependency WebGL camera studio for capturing Backrooms VHS, Sublevel CCTV, and Dreamcore found footage directly in your phone's browser.

Built by **Paper Saucer Softworks**, a division of **Cassiopeia Studios**.

---

## Features

- **Full-Bleed Mobile Viewfinder**: Edge-to-edge WebGL canvas framed with subtle camcorder reticle brackets, live channel tag, date stamp, translucent auto-fading **Zoom Slider** (`1.0×`–`4.0×`), and floating right-side quick controls (**Flip**, **HUD**, **Mic**).
- **Tap-for-Photo & Hold-for-Video Shutter**:
  - **Default (`Photo` mode)**: Quick tap snaps a full-resolution filtered PNG with instant shutter flash, thumbnail preview, and an actionable **Share / Save** toast.
  - **Press & Hold (~360 ms)**: Smoothly fills a red radial hold ring and locks into **hands-free video recording** until you tap the shutter button again to stop.
  - **Direct `Video` mode**: Switch to the `Video` tab for single-tap start/stop recording.
- **4 Real-Time WebGL Shaders**:
  - **`CH-00` Backrooms VHS**: Vertical stretch, barrel lens warp, jelly & tape wave jitter, left-edge tracking tear, YIQ chroma smear, warm fluorescent cast, scanlines, and grain.
  - **`CAM-04` Sublevel CCTV**: Wide security fisheye, rolling hum bar, interlaced scanlines, ISO static, and green phosphor tint.
  - **`REM-09` Dreamcore Halation**: Radial chromatic edge split, 6-tap highlight bloom, creamy lifted shadows, and subtle film grain.
  - **`RAW-01` Clean Camera**: Unprocessed sensor feed with real-time exposure trim.
- **Live FX & Shader Lab**: Keeps the filtered camera feed pinned compactly at the top while you switch presets and tune every GLSL uniform slider in real time, persisted automatically in `localStorage`.
- **Session Tapes & Native Share Sheet**: All recorded clips (`MP4` / `WebM`) and snapshots (`PNG`) are stored locally in memory for the active session with playback, native iOS/Android Share Sheet support (`navigator.share`), and download fallback.
- **100% On-Device Privacy**: All camera frames, shaders, and recordings are processed strictly in your device's browser—nothing is ever uploaded to external servers.
- **Tape Dark & Fluorescent Themes**: Switch between Limina's dark camcorder slate palette (`#121519`) and warm Level-0 fluorescent light mode (`#f3efe2`), synced with `<meta name="theme-color">`.
- **Desktop Browser Gate & Passcode-Locked Dev Suite**: Politely directs desktop visitors to open Limina on a handheld device, while keeping the Desktop Mobile Frame preview, runtime diagnostics, synthetic test signal, and UI test modals locked behind an obfuscated `.env` passcode.

---

## Folder Structure

```text
Limina/
├── .env                    # Local-only dev passcode (`PASS: ...`, gitignored)
├── .gitignore              # Keeps .env and local clutter out of git
├── LICENSE                 # MIT License for Limina source code
├── README.md               # Project & developer documentation
├── index.html              # Mobile-first Limina Camera Studio shell
├── manifest.webmanifest    # PWA manifest for "Add to Home Screen"
├── sw.js                   # Minimal network-first PWA service worker
├── prototype.html          # Original single-file WebGL prototype (reference)
├── assets/
│   ├── favicon.svg         # Scalable Limina isometric room + viewfinder icon
│   └── logo.png            # Limina app emblem
├── css/
│   └── styles.css          # Limina Tape Dark/Fluorescent tokens & studio UI
├── js/
│   ├── camera.js           # WebGL pipeline, shutter controller, recorder & Tapes
│   ├── dev-lock.js         # Auto-generated obfuscated SHA-256 passcode verifier
│   ├── filters.js          # GLSL fragment shader & parameter registry
│   └── main.js             # Desktop gate, dev lock, theme switcher, tabs & toasts
└── scripts/
    └── sync-passcode.mjs   # Regenerates js/dev-lock.js from local .env
```

---

## Camera Filters & Shader Uniforms

All shaders live in [`js/filters.js`](js/filters.js) under `window.LIMINA_FILTERS`.

| Filter ID | Display Name | Code | Controls (Uniforms) |
| :--- | :--- | :--- | :--- |
| `backrooms` | **Backrooms VHS** | `CH-00` | `uStretch`, `uBarrel`, `uWarp`, `uBleed`, `uGrain` |
| `cctv` | **Sublevel CCTV** | `CAM-04` | `uFisheye`, `uTint`, `uNoise`, `uContrast` |
| `dreamcore` | **Dreamcore Halation** | `REM-09` | `uBloom`, `uPrism`, `uPastel` |
| `raw` | **Clean Camera** | `RAW-01` | `uExposure` |

### Adding a New Filter

Open [`js/filters.js`](js/filters.js) and add a new entry inside `FILTERS`:

```javascript
myFilter: {
  name: "My Custom Tape",
  shortName: "Custom",
  code: "TAP-05",
  description: "Short description shown in FX Lab.",
  controls: [
    { uniform: "uAmount", label: "Effect Strength", min: 0, max: 2.0, step: 0.05, default: 1.0 }
  ],
  fragmentShader: SHARED_GLSL_UTILS + `
    uniform float uAmount;
    void main() {
      vec3 color = texture2D(uTexture, vTexCoord).rgb * uAmount;
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `
}
```

The quick filter strip, FX Lab preset grid, dynamic sliders, `localStorage` persistence, and WebGL shader compiler automatically pick up the new filter on reload.

---

## Local Development & Deployment

### Running Locally

Serve the project directory with any static HTTP server (no build step required):

```bash
# Python
python -m http.server 8000

# or Node.js
npx serve .
```

> **Note on Camera Permissions:** Mobile browsers require **HTTPS** (or `localhost` / `127.0.0.1`) for `navigator.mediaDevices.getUserMedia()`. To test shaders on desktop or without a webcam, unlock **Developer Preview** and enable **Test Signal**.

### Configuring the Developer Passcode

Developer options (Desktop Mobile Frame preview, runtime diagnostics, test modals, toast/form sandboxes, and desktop gate toggle) are protected by a salted, 2,048-round SHA-256 verifier whose obfuscated bytes live in [`js/dev-lock.js`](js/dev-lock.js). The plaintext passcode stays strictly in your local gitignored `.env` file.

1. Create or edit `.env` in the project root:
   ```text
   PASS: your-secret-passcode
   ```
2. Regenerate the obfuscated client verifier:
   ```bash
   node scripts/sync-passcode.mjs
   ```
3. Commit `js/dev-lock.js` (never `.env`—already excluded in `.gitignore`).

### Deploying (Cloudflare Pages / GitHub Pages)

Because Limina is pure HTML, CSS, and vanilla ES6+ JavaScript, deploy the repository root directly to any HTTPS static host (such as Cloudflare Pages or GitHub Pages). On mobile, users can install it to their home screen via **Share → Add to Home Screen** (iOS Safari) or **Install App** (Android Chrome).

---

## Runtime Helper API

Limina exposes lightweight global namespaces for debugging or extending the shell:

```javascript
// Toast notification ("info" | "success" | "warning" | "danger")
Limina.toast("Preset saved!", { type: "success", duration: 3000 });

// Switch mobile views ("camera" | "fx" | "tapes" | "settings" | "about")
Limina.setTab("fx");

// Theme switching ("dark" | "light")
Limina.toggleTheme();
Limina.setTheme("dark");

// Developer lock status & controls
Limina.dev.isUnlocked();
Limina.dev.promptUnlock("panel");
Limina.dev.lock();

// Camera studio controls
LiminaCamera.selectFilter("cctv");
LiminaCamera.setCaptureMode("photo");
LiminaCamera.enableTestSignal(true);
```

---

## Developer

- **MelodyHSong** — *Developer | Musician | Writer | World Builder*
- *"A passionate creative bringing ideas to life through the magic of writing and code."*
- **Studio:** Paper Saucer Softworks, a division of Cassiopeia Studios
- **GitHub:** [https://github.com/MelodyHSong](https://github.com/MelodyHSong)

---

## License

* **Source Code:** Licensed under the [MIT License](LICENSE).
* **Website, Branding & Assets:** © 2026 Paper Saucer Softworks, a division of Cassiopeia Studios. All rights reserved. The **Limina** name, logos, website copy, and proprietary visual/audio assets are not covered by the MIT License and may not be redistributed or used to represent derivative forks without permission.
