# Darkroom // 3D Photo Lab Guide

**Darkroom // 3D** (`/darkroom/`) is Limina's dedicated, offline-first WebGL2 photo grading workstation — available on **both mobile** (Burger Menu → `Darkroom // 3D`, or the `Darkroom` button on any PNG card in **Tapes**) and **PC / desktop** (directly from the Limina PC Landing Page).

---

## Grading Pipeline (Multi-Pass WebGL2 + WebGL1)

Every frame passes through a real-time 60 FPS GPU pipeline designed so your export matches the live viewport (**1:1 WYSIWYG**):

1. **Primary Developer (`Grade` Tab)**: Exposure (EV), Contrast, Color Temperature, Tint, Saturation, and Optical Vignette — plus a real-time **256-bin RGB & Luma Histogram Scope** sampled cleanly without mobile GPU stalls.
2. **Interactive Tone Curve (`Grade` Tab)**: Monotone cubic spline curves for **RGB**, **Red**, **Green**, and **Blue** channels. Tap/click to add control points (up to 10 per channel); double-tap/double-click an interior point to delete it.
3. **33³ 3D LUT Engine (`Film` Tab)**:
   - Built-in procedural `33³` film stocks: **Bypass (Linear)**, **Kodak Portra 400**, **CineStill 800T**, **Fuji Velvia 50**, and **Ilford HP5 B&W**.
   - **Custom `.CUBE` Import**: Load industry-standard 3D `.CUBE` LUT files via `+ Load .CUBE` (or drag & drop a `.CUBE` file directly onto the viewport on PC).
4. **WYSIWYG Halation & Analog Film Grain (`Film` Tab)**:
   - Separable Gaussian red-orange highlight halation normalized in UV space so halation spread stays identical at every export resolution.
   - Luminance-weighted analog emulsion grain with **ISO 100**, **ISO 400**, and **ISO 800T** film stock response presets.
5. **Stackable 29 Limina Shaders (`Limina` Tab)**:
   - Layer any of Limina's 29 found-footage shaders (with all custom GLSL sliders and color pickers) directly on top of your Darkroom film grade.
6. **Master Export & Camcorder Stamp (`Export` Tab)**:
   - Optional **Burn-In Camcorder Stamp** (`PLAY ►`, `SP`, battery, live timecode, and era dates: Real Date, `1996`, `1999`, `2004`, or `ERR // ??`).
   - **Export Resolution Picker** with live pixel dimension readout:
     - `Match Preview (1:1 WYSIWYG)`
     - `480p Retro (640px max)`
     - `720p Tape HD (1280px max)`
     - `1080p Full HD (1920px max)`
     - `Original / Max` (up to **`2400px`** on mobile for iOS memory safety; up to **`4096px`** on desktop GPUs)
   - Formats: **JPG 95%** or **PNG 8-Bit Lossless**.
   - Actions: **Export & Share / Save** (native OS `Save As` picker on desktop Chromium, iOS/Android Share Sheet on mobile, `<a download>` fallback), **Copy Graded PNG to Clipboard**, and **Save Master to Limina Tapes** (IndexedDB).

---

## Shared Precision Controls (Mobile & PC)

- **40-Step Undo / Redo**: Tap `↶` / `↷` in the top bar (or `Ctrl+Z` / `Ctrl+Shift+Z` on PC).
- **Reset Single Slider**: Double-click or double-tap any slider (or its label) to reset just that control to default.
- **Before / After Comparison**: Toggle **`SPLIT`** for a draggable split-screen wipe, or hold **`RAW`** to inspect the ungraded negative.
- **Pan & Zoom**: Pinch-to-zoom on touchscreens, mouse wheel on PC, drag to pan, double-click stage to toggle `200%` / `FIT`, or click **`FIT`**.
- **Contact Sheet Filmstrip**: Automatically hydrates your saved IndexedDB **Limina Tapes** photos on launch, or shows procedural demo negatives when empty.

---

## PC Workstation Utilities & Keyboard Shortcuts

On PC, Darkroom // 3D unlocks additional studio tools while keeping the mobile top bar uncluttered:

- **Open Folder**: Batch-load an entire folder of photos into the Contact Sheet (`showDirectoryPicker` with `webkitdirectory` fallback).
- **Drag & Drop**: Drop one or many images (or a `.CUBE` 3D LUT file) directly onto the viewport.
- **Clipboard I/O**: Paste screenshots straight in with `Ctrl/Cmd + V`, and copy a graded PNG straight out with `Ctrl/Cmd + C`.
- **Theme Toggle**: Switch between **Tape Dark** and **Fluorescent Light** directly from the top bar or by pressing `T`.

### Keyboard Shortcuts (`?` Overlay)

| Action | Shortcut |
| :--- | :--- |
| Hold Original RAW | `Space` (hold) or `\` (hold) |
| Toggle Split-Screen Wipe | `S` |
| Fit Photo / Reset Zoom | `F` or `0` |
| Zoom In / Out | `+` / `-` |
| Previous / Next Photo | `←` / `→` (or `[` / `]`) |
| Switch Inspector Tabs (`Grade`, `Film`, `Limina`, `Export`) | `1` – `4` |
| Undo / Redo Edit | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` (or `Ctrl + Y`) |
| Export Master | `Ctrl/Cmd + S` |
| Copy Graded PNG to Clipboard | `Ctrl/Cmd + C` |
| Paste Image from Clipboard | `Ctrl/Cmd + V` |
| Toggle Contact Sheet Filmstrip | `H` |
| Toggle Tape Dark / Fluorescent Light Theme | `T` |
| Reset Single Slider | `Double-Click` slider or label |
| Toggle 200% / Fit Stage | `Double-Click` viewport stage |
| Open / Close Shortcuts Guide | `?` / `Esc` |
