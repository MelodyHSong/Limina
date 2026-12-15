# Darkroom // 3D Photo Lab Guide

**Darkroom // 3D** (`/darkroom/`) is Limina's dedicated, offline-first WebGL2 photo grading workstation — available on **both mobile** (Burger Menu → `Darkroom // 3D`, or the `Darkroom` button on any PNG card in **Tapes**) and **PC / desktop** (directly from the Limina PC Landing Page).

---

## Grading Pipeline (Multi-Pass WebGL2 + WebGL1)

Darkroom // 3D runs an on-demand GPU pipeline for static photos (cutting idle battery/GPU load to near zero while settling instantly at full resolution) and automatically runs live at 60 FPS whenever an animated Limina shader is stacked on top.

1. **Atmospheric Post-Processing Engine (`Atmo` Tab — Linear `RGBA16F` Upstream Render Graph)**:
   Runs in linear half-float space (with automatic `RGBA8` fallback) upstream of the `33³` 3D LUT using a 13-tap Jorge Jimenez Karis anti-aliased downsample, 9-tap 3×3 tent upsample, bloom-guided incandescent bulb-core protection, and 1-LSB TPDF anti-banding dithering:
   - **`7 AM` (Dawn • Rays + Mist)**: Auto `32×32` upper-frame sun centroid + draggable canvas sun reticle (drag past the frame border for off-frame light angles, toggle **`Sun Disc`** off for pure god rays with no sun orb), artifact-free 2-pass cascaded crepuscular rays (`1,008` effective samples), Orton bloom, joint-bilateral FBM ground mist, and warm dawn shadow lift.
   - **`ZERO-G` (Cleanroom • Aqua & Rose)**: High-key glacial silver-white normalization, pearlescent White-Mist / Glimmerglass bloom, skin-protected electric aqua-cyan & berry-magenta accent split, airy silver-slate matte shadow lift, and highlight-only micro prismatic glass sheen.
   - **`Nocturne Mist` (800T • Pro-Mist)**: Color-preserving Pro-Mist diffusion halos, pre-filtered horizontal anamorphic specular streaks, smooth remjet-free tungsten crimson halation, luminance-weighted `f/1.4` optical lens softness, and midnight emerald-teal grading.
   - **`3 AM` (Deep Fog • Teal Neon)**: 3-tier circular Mie fog scatter (`mipUp[0]` + `mipUp[2]` + `mipUp[4]`), enveloping joint-bilateral nocturnal petrol-cyan fog, selective red/amber/emerald neon survival, moisture softness, and ink-black silhouette depth.
   - **`MONSOON` (Wet Neon • Matte Indigo)**: Vertical wet-pavement reflection shimmer ribbons confined to the lower road zone, tight electric LED halos, light-caught falling rain streaks (only glistening inside glowing light cones), 4-way cobalt-indigo/emerald/amber/crimson street neon separation, wet specular punch, and lifted dusty charcoal-teal 35mm matte shadows.
   - Includes collapsible **Render Pass Switches** (low-power/debug), inline **Save Look** (`localStorage`), and **Export / Import JSON** custom preset sharing.
2. **Primary Developer (`Grade` Tab)**: Exposure (EV), Contrast, Color Temperature, Tint, Saturation, and Optical Vignette — plus a real-time **256-bin RGB & Luma Histogram Scope** sampled cleanly without mobile GPU stalls.
3. **Interactive Tone Curve (`Grade` Tab)**: Monotone cubic spline curves for **RGB**, **Red**, **Green**, and **Blue** channels. Tap/click to add control points (up to 10 per channel); double-tap/double-click an interior point to delete it.
4. **33³ 3D LUT Engine (`Film` Tab)**:
   - Built-in procedural `33³` film stocks: **Bypass (Linear)**, **Kodak Portra 400**, **CineStill 800T**, **Fuji Velvia 50**, and **Ilford HP5 B&W**.
   - **Custom `.CUBE` Import**: Load industry-standard 3D `.CUBE` LUT files via `+ Load .CUBE` (or drag & drop a `.CUBE` file directly onto the viewport on PC).
5. **Cascaded WYSIWYG Halation & Analog Film Grain (`Film` Tab)**:
   - Resolution-normalized (`<= 480px` long edge) 4-tap pre-filtered 2-stage Nyquist-continuous separable Gaussian halation — silky smooth with zero echo stripes at every export resolution.
   - Luminance-weighted analog emulsion grain with **ISO 100**, **ISO 400**, and **ISO 800T** film stock response presets.
6. **Stackable 29 Limina Shaders (`Limina` Tab)**:
   - Layer any of Limina's 29 found-footage shaders (with all custom GLSL sliders and color pickers) directly on top of your Darkroom & Atmospheric grade.
7. **Streamlined Master Export, Custom Stamps & PNG Watermarks (`Export` Tab)**:
   - **Custom Burn-In Camcorder Stamp**: Toggle on to customize the top-left label, top-right mode tag (`SP` / `HI-8` / `DV`), timecode/battery/FX-code toggles, era dates (`Real Date`, `1996`, `1999`, `2004`, `ERR // ??`, or **`Custom Date / Text`**), 4 stamp color palettes (`VCR White`, `90s Amber`, `Phosphor`, `Sakura`), and stamp scale (`0.70x–1.60x`).
   - **Single Streamlined PNG Watermark / Sticker** *(Mobile & Desktop)*: Load any transparent PNG or pick a built-in studio mark (`Limina`, `Paper Saucer`, `Gold Sakura`), drag directly on the viewport or quick-snap (`TL`, `TR`, `CTR`, `BL`, `BR`), tune **Size**, **Opacity**, **Rotation**, and **Blend Mode** (`Normal`, `Screen`, `Overlay`, `Soft Light`), and keep it persisted locally across reloads with 1:1 WYSIWYG scaling.
   - **Export Resolution Picker** (available on both Mobile and PC) with live pixel dimension readout:
     - `Original / Max` (**default**, up to **`2400px`** on mobile for iOS memory safety; up to **`4096px`** on desktop GPUs)
     - `Match Preview (1:1 WYSIWYG)`
     - `1080p Full HD (1920px max)`
     - `720p Tape HD (1280px max)`
     - `480p Retro (640px max)`
   - Formats: **`PNG 8-Bit (Lossless)`** (**default**) or `JPG 95% (Fast, Compact)`.
   - Actions: Single dynamic primary **Export** button (native OS `Save As` picker on desktop Chromium, iOS/Android Share Sheet on mobile, `<a download>` fallback), plus compact **Copy PNG** and **Save to Tapes** (IndexedDB) buttons.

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
| Switch Inspector Tabs (`Grade`, `Film`, `Atmo`, `Limina`, `Export`) | `1` – `5` |
| Undo / Redo Edit | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` (or `Ctrl + Y`) |
| Export Master | `Ctrl/Cmd + S` |
| Copy Graded PNG to Clipboard | `Ctrl/Cmd + C` |
| Paste Image from Clipboard | `Ctrl/Cmd + V` |
| Toggle Contact Sheet Filmstrip | `H` |
| Toggle Tape Dark / Fluorescent Light Theme | `T` |
| Reset Single Slider | `Double-Click` slider or label |
| Toggle 200% / Fit Stage | `Double-Click` viewport stage |
| Open / Close Shortcuts Guide | `?` / `Esc` |
