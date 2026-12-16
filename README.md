# LIMINA — Found Footage Camera Studio

> A mobile-first, zero-dependency WebGL camera studio for capturing Backrooms VHS, Sublevel CCTV, and Dreamcore found footage directly in your phone's browser.

Built by **Paper Saucer Softworks**, a division of **Cassiopeia Studios**.

---

## Features

- **Full-Bleed Mobile Viewfinder**: Edge-to-edge WebGL canvas framed with subtle camcorder reticle brackets, live channel tag, date & format stamp, thin left-aligned direct-drag **Vertical Zoom Bar** (`1.0×`–`4.0×`), floating right-side quick controls (**Flip**, **HUD**, **Mic**), and collapsible **Effects** & **Format** trays.
- **Flexible Format Controls (`Full · 60p · 1080p` Default)**: Defaults to native `Full Sensor`, smooth `60p`, and `1080p Full HD`—switchable anytime from the **Format** tray or **Settings** to authentic tape modes (`4:3`, `16:9`, `9:16`, `Full Sensor`; `29.97i / 59.94` NTSC interlaced, `24p`, `30p`, `60p`; `480p`, `720p`, `1080p`).
- **Tap-for-Photo & Hold-for-Video Shutter**:
  - **Default (`Photo` mode)**: Quick tap snaps a full-resolution filtered PNG with instant shutter flash, thumbnail preview, and an actionable **Share / Save** toast.
  - **Press & Hold (~360 ms)**: Smoothly fills a red radial hold ring and locks into **hands-free video recording** until you tap the shutter button again to stop.
  - **Direct `Video` mode**: Switch to the `Video` tab for single-tap start/stop recording.
- **29 Real-Time WebGL 1.0 Shaders Across 4 Categories**:
  - **Liminal (6)**: Backrooms VHS, Poolrooms, Sublevel CCTV, Analog Horror, Signal Static, Bodycam / Dashcam.
  - **Retro (6)**: Game Boy Camera, PS1 / Low-Bit, 2000s Flip Phone, CRT Shadow Mask, ASCII, True Black & White.
  - **Aesthetic (12)**: Dreamcore Halation, Frutiger Aero, Jirai-Kei, Vaporwave, Weirdcore, Y2K Chrome, Cyber Punk, Halftone Manga, Solarize / Acid, Liminal Mirror, Monochrome, Black & Color.
  - **Optics (5)**: Thermal / FLIR, Night Vision Gen-1, Infrared Aerochrome, Wireframe, Clean Camera.
- **Optional Preset Audio FX & Procedural Ambient (100% Offline)**: Off by default and toggleable via the right-rail **Audio FX** button (`FX Off → Distort → Ambient → FX + Amb`) or **Settings**—applies per-preset Web Audio microphone distortion/EQ/echo and synthesized background ambient beds (60 Hz fluorescent hum, Poolrooms cavern resonance, CCTV intercom buzz, RF static, 8-bit crunch, dreamy pads) directly into recorded videos with zero external audio files and zero speaker feedback.
- **Live FX & Shader Lab**: Keeps the filtered camera feed pinned compactly at the top while you filter by category (`All`, `Liminal`, `Retro`, `Aesthetic`, `Optics`), audition each preset's ambient soundscape, and tune every GLSL uniform slider and custom tint color picker in real time, persisted automatically in `localStorage`.
- **Cross-Platform Darkroom // 3D Photo Lab (`/darkroom/`, Mobile + PC)**: A dedicated, offline-ready grading studio available on **both mobile** (with a one-time desktop recommendation notice) and **PC / desktop** (directly from the Backrooms Level-0 PC Landing Page)—featuring a multi-pass WebGL2 engine with a **Linear Half-Float (`RGBA16F`) Atmospheric Post-Processing Engine (`Atmo` Tab)** featuring **5 flagship presets** (**`7 AM`** warm backlit dawn with 2-pass artifact-free god rays, draggable/off-frame sun origin & `Sun Disc` toggle; **`ZERO-G`** high-key cleanroom white-mist with skin-protected aqua/rose split & prismatic sheen; **`Nocturne Mist`** CineStill 800T + Pro-Mist halos & anamorphic streaks; **`3 AM`** deep petrol-cyan midnight fog with 3-tier Mie scatter & selective neon pop; and **`MONSOON`** wet-pavement vertical shimmer, light-caught rain & matte indigo street neon) plus inline Save Look & JSON Export/Import, `33³` 3D Film LUTs (Portra 400, CineStill 800T, Velvia 50, Ilford HP5 + custom `.CUBE` import), interactive `RGB / R / G / B` monotone cubic spline tone curves, Nyquist-continuous cascaded halation & analog grain (`ISO 100/400/800T`), Primary Developer controls, live 256-bin RGB/Luma scope, split-screen wipe + Hold RAW compare, all **29 Limina shaders** stackable on top, **Custom Burn-In Camcorder Stamps** (custom labels, tags, custom dates, timecode/battery/FX toggles, 4 color palettes & scale), a **Single Streamlined PNG Watermark / Sticker** slot (upload any transparent PNG or 1-tap studio marks with draggable canvas handle, quick snaps, size/opacity/rotation/blend & local persistence on both mobile and PC), Contact Sheet filmstrip synced with IndexedDB Tapes, **40-step Undo/Redo**, on-demand GPU rendering for static photos, streamlined **Lossless PNG at Original / Max** default export (`Original / Max`, `Match Preview`, `1080p`, `720p`, `480p` & `JPG 95%`), and PC workstation utilities (**Open Folder**, **Drag & Drop**, **`Ctrl+V` / `Ctrl+C` clipboard I/O**, native **Save As**, Theme toggle, and **Keyboard Shortcuts** via `?`).
- **Expanded Studio Tools (Burger Menu)**:
  - **Optional Burn-In Camcorder Stamp**: Bake authentic retro OSD (`REC ●`, `SP`, battery, live timecode, and selectable era dates: Real Date, `1996`, `1999`, `2004`, or `ERR // ??`) directly into exported PNGs and MP4/WebM videos.
  - **Live Glitch Kick, Self-Timer (`3s`/`10s`), Torch / Front Screen-Flash, 3×3 Grid & Pinch-to-Zoom**: Trigger 0.5s VHS tracking tears + audio crackle bursts mid-recording, shoot hands-free with countdown timers, and pinch-zoom directly on the viewfinder.
- **Persistent On-Device Tapes (IndexedDB) & Native Share Sheet**: Recorded clips (`MP4` / `WebM`) and snapshots (`PNG`) persist locally in IndexedDB across reloads and Airplane Mode sessions with a storage readout, native Share Sheet (`navigator.share`), and download fallback.
- **Favorites (`★`) & Saved Custom Looks**: Star favorite shaders to pin them first in the Camera Effects strip and save reusable custom slider/color combinations in FX Lab.
- **100% On-Device Privacy**: All camera frames, shaders, and recordings are processed strictly in your device's browser—nothing is ever uploaded to external servers.
- **Offline-First PWA, Orientation Lock & Opt-In Updates**: Precaches the entire local app shell (`manifest.webmanifest` + cache-first `sw.js`) so Limina launches and films even in Airplane Mode with zero network access, locks portrait UI orientation (`screen.orientation` + iOS counter-rotation), and announces updates via `version.json` without ever forcing mid-session reloads.
- **Tape Dark & Fluorescent Themes**: Switch between Limina's dark camcorder slate palette (`#121519`) and warm Level-0 fluorescent light mode (`#f3efe2`), synced with `<meta name="theme-color">`.
- **Liminal PC Landing Page, Open PC Camera Studio & Discreet Dev Portal Lock**: Desktop visitors land on an atmospheric Limina studio showcase highlighting all 29 shaders, Darkroom // 3D, procedural Audio FX, offline PWA capabilities, and direct links to the GitHub repository & `@MelodyHSong` profile—with one-click buttons to launch **Darkroom // 3D** or **Live Camera Studio** on PC, plus a subtle top-right lock icon for the passcode-protected Developer Portal.

---

## Folder Structure

```text
Limina/
├── .github/
│   ├── ISSUE_TEMPLATE/     # Bug Report, Feature Request & Shader Proposal YAML forms
│   └── PULL_REQUEST_TEMPLATE.md
├── .env                    # Local-only dev passcode (`PASS: ...`, gitignored)
├── .gitignore              # Keeps .env and local clutter out of git
├── CODE_OF_CONDUCT.md      # Community standards (Contributor Covenant v2.1)
├── CONTRIBUTING.md         # Contribution rules, architecture invariants & PR workflow
├── LICENSE                 # MIT License for Limina source code
├── README.md               # Project & developer documentation
├── SECURITY.md             # Privacy-first architecture & vulnerability reporting policy
├── index.html              # Live Camera Studio & Liminal PC Landing Page
├── darkroom/
│   └── index.html          # Cross-platform Darkroom // 3D photo grading studio page
├── manifest.webmanifest    # PWA manifest for "Add to Home Screen"
├── sw.js                   # Offline-first cache-first PWA service worker
├── version.json            # Live release version & build manifest for auto-updates
├── prototype.html          # Original single-file WebGL prototype (reference)
├── assets/
│   ├── arym.jpg            # Arym portrait featured in the Tape Log Dedication
│   ├── favicon.svg         # Scalable Limina isometric room + viewfinder icon
│   ├── gold-sakura.png     # Melody H. Song Gold Sakura mark (web-optimized RGBA PNG)
│   ├── logo.png            # Limina app emblem
│   ├── mark.svg            # Crisp vector topbar/drawer brand mark
│   └── paper-saucer-logo.png # Paper Saucer Softworks emblem (web-optimized RGBA PNG)
├── css/
│   ├── darkroom.css        # Darkroom // 3D tactile industrial studio styles
│   └── styles.css          # Limina Tape Dark/Fluorescent tokens & studio UI
├── js/
│   ├── audio-fx.js         # Zero-dependency Web Audio DSP & procedural ambient engine
│   ├── camera.js           # WebGL pipeline, shutter controller, recorder & Tapes
│   ├── darkroom-atmo.js    # Shared RGBA16F WebGL2 Atmospheric Engine (7 AM, ZERO-G, Nocturne, 3 AM, MONSOON)
│   ├── darkroom.js         # WebGL2 3D LUT, spline curve, halation & 29-shader photo engine
│   ├── dev-lock.js         # Auto-generated obfuscated SHA-256 passcode verifier
│   ├── filters.js          # GLSL fragment shader & parameter registry
│   ├── main.js             # PC landing page, dev lock, theme switcher, tabs & toasts
│   └── tapes-db.js         # IndexedDB local persistence layer for Recorded Tapes
├── scripts/
│   ├── publish-wiki.mjs    # Publishes wiki/*.md to the GitHub Wiki repository
│   └── sync-passcode.mjs   # Regenerates js/dev-lock.js from local .env
└── wiki/
    ├── Home.md             # Official Limina Wiki index & quick links
    ├── Getting-Started.md
    ├── Shader-Reference.md
    ├── Darkroom-3D-Guide.md
    ├── Audio-FX-and-Studio-Tools.md
    ├── Offline-PWA-and-Architecture.md
    └── Developer-Guide.md
```

---

## Camera Filters & Shader Uniforms

All **29** WebGL 1.0 shaders live in [`js/filters.js`](js/filters.js) under `window.LIMINA_FILTERS`, organized by `window.LIMINA_FILTER_CATEGORIES`.

| Category | Filter ID | Display Name | Code | Controls (Uniforms) |
| :--- | :--- | :--- | :--- | :--- |
| Liminal | `backrooms` | **Backrooms VHS** | `CH-00` | `uStretch`, `uVStretch`, `uAspectStretch`, `uBarrel`, `uDiag`, `uWarp`, `uBleed`, `uGrain`, `uScanlines` |
| Liminal | `poolrooms` | **Poolrooms** | `PLR-37` | `uCaustic`, `uMist`, `uGlow` |
| Liminal | `cctv` | **Sublevel CCTV** | `CAM-04` | `uFisheye`, `uTint`, `uNoise`, `uContrast` |
| Liminal | `analoghorror` | **Analog Horror** | `ANL-96` | `uDread`, `uDropout`, `uNoise` |
| Liminal | `deadchannel` | **Signal Static** | `CHN-03` | `uStatic`, `uGhost`, `uDrift` |
| Liminal | `bodycam` | **Bodycam / Dashcam** | `BDC-12` | `uWide`, `uClip`, `uBlock` |
| Retro | `gameboy` | **Game Boy Camera** | `GBC-98` | `uPixels`, `uDither`, `uGrid` |
| Retro | `psx` | **PS1 / Low-Bit** | `PSX-95` | `uRes`, `uDepth`, `uDither` |
| Retro | `flipphone` | **2000s Flip Phone** | `VGA-04` | `uSoft`, `uFringe`, `uCompress` |
| Retro | `crt` | **CRT Shadow Mask** | `CRT-88` | `uCurve`, `uMask`, `uGlow` |
| Retro | `ascii` | **ASCII** | `ASC-80` | `uDensity`, `uColorMix`, `uTermColor` (color) |
| Retro | `truebw` | **True Black & White** | `1BT-00` | `uThreshold`, `uDither`, `uInvert` |
| Aesthetic | `dreamcore` | **Dreamcore Halation** | `REM-09` | `uBloom`, `uPrism`, `uPastel` |
| Aesthetic | `frutigeraero` | **Frutiger Aero** | `W7-08` | `uVibrance`, `uGloss`, `uBloom` |
| Aesthetic | `jiraikei` | **Jirai-Kei** | `JRK-02` | `uRose`, `uContrast`, `uHalo`, `uGrain` |
| Aesthetic | `vaporwave` | **Vaporwave** | `VPW-84` | `uSunset`, `uSmear`, `uGlow` |
| Aesthetic | `weirdcore` | **Weirdcore** | `WRD-??` | `uUncanny`, `uSharpen`, `uWarp` |
| Aesthetic | `y2kchrome` | **Y2K Chrome** | `Y2K-00` | `uChrome`, `uFisheye`, `uSpecular` |
| Aesthetic | `cyberpunk` | **Cyber Punk** | `CPK-77` | `uNeon`, `uGlitch`, `uBloom` |
| Aesthetic | `halftone` | **Halftone Manga** | `MNG-07` | `uDots`, `uInkColor` (color), `uColorMix` |
| Aesthetic | `solarize` | **Solarize / Acid** | `SLR-68` | `uFold`, `uAcid`, `uContrast` |
| Aesthetic | `kaleidoscope` | **Liminal Mirror** | `MIR-08` | `uSlices`, `uSpin`, `uZoomIn` |
| Aesthetic | `monochrome` | **Monochrome** | `MNO-01` | `uContrast`, `uGrain`, `uVignette` |
| Aesthetic | `duotone` | **Black & Color** | `CLR-XX` | `uTintColor` (color), `uContrast`, `uCrush` |
| Optics | `thermal` | **Thermal / FLIR** | `FLR-09` | `uGain`, `uBias`, `uNoise` |
| Optics | `nightvision` | **Night Vision Gen-1** | `NVG-01` | `uGain`, `uScint`, `uTube` |
| Optics | `aerochrome` | **Infrared Aerochrome** | `IRF-72` | `uShift`, `uContrast`, `uGrain` |
| Optics | `wireframe` | **Wireframe** | `WIR-3D` | `uEdge`, `uGlow`, `uWireColor` (color), `uMix` |
| Optics | `raw` | **Clean Camera** | `RAW-01` | `uExposure` |

### Adding a New Filter

Open [`js/filters.js`](js/filters.js) and add a new entry inside `FILTERS`:

```javascript
myFilter: {
  name: "My Custom Tape",
  shortName: "Custom",
  code: "TAP-05",
  category: "liminal", // "liminal" | "retro" | "aesthetic" | "optics"
  description: "Short description shown in FX Lab.",
  controls: [
    { uniform: "uAmount", label: "Effect Strength", min: 0, max: 2.0, step: 0.05, default: 1.0 }
  ],
  fragmentShader: SHARED_GLSL_UTILS + `
    uniform float uAmount;
    void main() {
      vec3 color = sampleField(vTexCoord).rgb * uAmount;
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

## Documentation & Community

- **Wiki**: Browse [`wiki/Home.md`](wiki/Home.md) for the complete [Getting Started Guide](wiki/Getting-Started.md), [29-Shader Reference](wiki/Shader-Reference.md), [Darkroom // 3D Guide](wiki/Darkroom-3D-Guide.md), [Audio FX & Studio Tools](wiki/Audio-FX-and-Studio-Tools.md), [Offline PWA Architecture](wiki/Offline-PWA-and-Architecture.md), and [Developer Guide](wiki/Developer-Guide.md).
- **Contributing**: Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a PR against `dev`.
- **Issues & Proposals**: Use the structured **Bug Report**, **Feature Request**, and **New Shader / Look Proposal** templates in `.github/ISSUE_TEMPLATE/`.
- **Community & Security**: See [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) and [`SECURITY.md`](SECURITY.md).

---

## Dedication

Limina is dedicated to **Arym** — *Puerto Rican Kaigai Idol*.

- **Website:** [https://arymidol.com](https://arymidol.com)
- **Instagram:** [https://www.instagram.com/arymidol](https://www.instagram.com/arymidol)

---

## Developer

- **Melody H. Song** — *Developer | Musician | Writer | World Builder*
- *"A passionate creative bringing ideas to life through the magic of writing and code."*
- **Studio:** Paper Saucer Softworks, a division of Cassiopeia Studios
- **Bio:** [https://www.melodyhsong.com](https://www.melodyhsong.com)
- **Instagram:** [https://www.instagram.com/melodyhsong](https://www.instagram.com/melodyhsong)
- **GitHub:** [https://github.com/MelodyHSong](https://github.com/MelodyHSong)

---

## License

* **Source Code:** Licensed under the [MIT License](LICENSE).
* **Website, Branding & Assets:** © 2026 Paper Saucer Softworks, a division of Cassiopeia Studios. All rights reserved. The **Limina** name, logos, website copy, and proprietary visual/audio assets are not covered by the MIT License and may not be redistributed or used to represent derivative forks without permission.
