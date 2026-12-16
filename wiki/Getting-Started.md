# Getting Started

Limina runs directly in modern mobile and desktop browsers with zero installation required — and can be added to your home screen as a 100% offline Progressive Web App (PWA).

---

## On Mobile (iOS & Android)

### 1. Install for Full-Screen & Airplane Mode Use

- **iPhone / iPad (Safari)**:
  1. Open [limina.papersaucer.com](https://limina.papersaucer.com) in **Safari**.
  2. Tap the **Share** button → **Add to Home Screen** → **Add**.
  3. Launch **Limina** from your Home Screen once while online so the Service Worker caches the full studio (`/` and `/darkroom/`).
- **Android (Chrome / Edge)**:
  1. Open [limina.papersaucer.com](https://limina.papersaucer.com).
  2. Tap the menu (`⋮`) → **Install App** (or **Add to Home Screen**).

Once cached, Limina boots, shoots filtered photos/videos, runs procedural Audio FX, and edits photos in Darkroom // 3D even in **Airplane Mode** or zero-signal basements.

### 2. Shooting Your First Tape

1. Tap **Camera** and grant camera (and optional microphone) permission.
2. Swipe the bottom **Effects** bar to switch between all 29 WebGL shaders (default: `CH-00 Backrooms VHS`).
3. **Tap the Shutter** to snap a full-res filtered PNG, or **Press & Hold (~360 ms)** to lock into hands-free video recording (tap again to stop).
4. Open the **Burger Menu (`☰`)** for Studio Tools: **Darkroom // 3D**, **Burn-In Camcorder Stamp**, **Self-Timer**, **3×3 Grid**, **Torch / Screen Flash**, and **Glitch Kick**.
5. View and share your saved clips and photos anytime in **Tapes** (persisted locally in IndexedDB).

---

## On PC / Desktop (Windows, macOS, Linux)

Visiting Limina from a desktop browser opens the concise **Backrooms Level-0 PC Landing Page** (`CH-00 // LEVEL 0`), giving you direct access to both studios:

1. **Open Darkroom // 3D (`/darkroom/`)**: Launches the full PC photo grading workstation with the **5-preset `RGBA16F` Atmospheric Engine**, **Open Folder** batch import, **Drag & Drop** (photos and `.CUBE` LUTs), **`Ctrl+V`** clipboard paste, **Copy PNG**, Custom Burn-In Camcorder Stamps, draggable PNG Watermarks, native **Save As** picker, **Lossless PNG at Original / Max** (up to `4096px` on PC / `2400px` on mobile), 40-step **Undo/Redo**, and full **Keyboard Shortcuts** (`?`).
2. **Launch Camera**: Opens Limina's live WebGL camcorder and FX Lab directly in a centered desktop studio frame using your PC webcam or virtual camera — with a top utility bar to jump to Darkroom // 3D or return to the landing page.
3. **Developer Portal (`🔒`)**: The subtle padlock icon in the top-right HUD opens the passcode-protected Developer Portal for runtime diagnostics, test signal generator, and UI test modals.

> **Mobile Darkroom Tip**: Darkroom // 3D runs locally on phones too (showing a one-time notice recommending a computer for the largest canvas and 4096px exports, with a quick **Copy Link for PC** button).

---

## Opt-In App Updates

Limina never reloads mid-recording or mid-edit. When a new build is deployed, an unobtrusive update banner appears (or you can check manually under **Settings → Check for Updates**). Tapping **Update** cleanly stops active camera tracks, activates the new cached build, and reloads.
