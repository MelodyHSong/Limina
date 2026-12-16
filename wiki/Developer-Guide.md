# Developer Guide

This guide covers running Limina locally, extending shaders and audio profiles, syncing the Developer Portal lock, running validation checks, and publishing the Wiki to GitHub.

---

## 1. Local Development

Clone the repository and use the 3-tier branch workflow (`experimental` → `dev` → `main`):

```bash
git clone https://github.com/MelodyHSong/Limina.git
cd Limina
git checkout experimental
```

Serve the project root over HTTP (no build step):

```bash
python -m http.server 8000
# or
npx serve .
```

Visit:
- **PC Landing Page & Live Camera Studio**: `http://localhost:8000/`
- **Darkroom // 3D Photo Lab**: `http://localhost:8000/darkroom/`

---

## 2. Adding a New Shader & Optional Audio Profile

### Step A — Register in `js/filters.js`

Add an entry inside `FILTERS`:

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

Live Camera, FX Lab sliders, `localStorage` persistence, and Darkroom // 3D automatically pick up the new shader on reload.

### Step B — Optional Audio Profile in `js/audio-fx.js`

Add a matching preset key in `js/audio-fx.js` using pure Web Audio synthesis (oscillators, biquad filters, waveshapers, filtered noise) with zero external audio files.

### Step C — Update Documentation

Add the new shader row to:
- `index.html` (About & Guide shader reference)
- `README.md`
- `wiki/Shader-Reference.md`

---

## 3. Configuring the Developer Portal Passcode

The subtle lock icon (`🔒`) on the PC Landing Page and the Dev Options section in Settings verify against an obfuscated salted SHA-256 hash in `js/dev-lock.js`.

1. Create a local gitignored `.env` in the repo root:
   ```text
   PASS: your-secret-passcode
   ```
2. Regenerate the client verifier:
   ```bash
   node scripts/sync-passcode.mjs
   ```
3. Commit `js/dev-lock.js` (never `.env`).

---

## 4. Release & Cache-Busting Checklist

Whenever cached runtime files (`index.html`, `darkroom/index.html`, `css/*`, `js/*`, `assets/*`) change:

1. Increment `?v=N` and build number consistently across:
   - `sw.js` (`CACHE_NAME` and `PRECACHE_URLS` — keep `"./"` and `"./darkroom/"`, never `./index.html`)
   - `index.html`
   - `darkroom/index.html`
   - `js/darkroom.js` (built-in studio watermark `?v=N` URLs)
   - `js/main.js` (`APP_CONFIG.version` & `APP_CONFIG.build`)
   - `version.json`
2. Run syntax checks on all JS files:
   ```bash
   node --check sw.js js/main.js js/camera.js js/filters.js js/audio-fx.js js/tapes-db.js js/darkroom-atmo.js js/darkroom.js js/dev-lock.js
   ```
3. Verify balanced HTML tags, unique element IDs, CSS brace balance, and both **Tape Dark** & **Fluorescent Light** themes on mobile (`390×844`) and desktop (`1440×900`).

---

## 5. Publishing `wiki/` to the GitHub Wiki Tab

All official Wiki pages are version-controlled right inside `wiki/` in this repository. To publish them to the live **GitHub Wiki** tab:

1. **One-time GitHub initialization**: Open the **Wiki** tab on `https://github.com/MelodyHSong/Limina/wiki`, click **Create the first page**, and click **Save Page** (GitHub only initializes `Limina.wiki.git` after the first page exists).
2. Run the included publisher script from the repo root:
   ```bash
   node scripts/publish-wiki.mjs
   ```
   This clones `Limina.wiki.git` into a temporary folder, copies every `wiki/*.md` page, automatically normalizes relative `.md` links into native GitHub Wiki links, commits, and pushes to GitHub Wiki!
