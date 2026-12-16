# Shader Reference (All 29 WebGL Shaders)

All **29** real-time WebGL 1.0 shaders live in `js/filters.js` and are available in **Live Camera**, **FX Lab**, and as a stackable post-pass inside **Darkroom // 3D**. Every uniform slider and tint color picker persists automatically in `localStorage`.

---

## Liminal (6 Shaders)

| Filter ID | Display Name | Channel Code | Uniform Controls | Visual Signature |
| :--- | :--- | :--- | :--- | :--- |
| `backrooms` | **Backrooms VHS** | `CH-00` | `uStretch`, `uVStretch`, `uAspectStretch`, `uBarrel`, `uDiag`, `uWarp`, `uBleed`, `uGrain`, `uScanlines` | Granular VHS stretch optics (Anamorphic `1.50`, Vertical `0.00`, bi-directional Aspect Stretch `H ↔ V`), barrel `1.00`, diagonal skew `0.95`, chroma bleed & halo, plus separate VHS Grain and opt-in Scanlines (`0.00`). |
| `poolrooms` | **Poolrooms** | `PLR-37` | `uCaustic`, `uMist`, `uGlow` | Dreamy tile-water caustic shimmer, humid depth mist, and soft aqua highlight glow. |
| `cctv` | **Sublevel CCTV** | `CAM-04` | `uFisheye`, `uTint`, `uNoise`, `uContrast` | Wide security-camera fisheye lens, surveillance green/amber tint, crisp contrast, and sensor noise. |
| `analoghorror` | **Analog Horror** | `ANL-96` | `uDread`, `uDropout`, `uNoise` | Crushed shadows, unsettling high-contrast tone curve, random horizontal tape dropouts, and heavy static. |
| `deadchannel` | **Signal Static** | `CHN-03` | `uStatic`, `uGhost`, `uDrift` | Off-air VHF/UHF snow, horizontal signal ghosting, and vertical sync drift. |
| `bodycam` | **Bodycam / Dashcam** | `BDC-12` | `uWide`, `uClip`, `uBlock` | Ultra-wide body-worn lens curve, blown-highlight clipping, and subtle digital macroblock compression. |

---

## Retro (6 Shaders)

| Filter ID | Display Name | Channel Code | Uniform Controls | Visual Signature |
| :--- | :--- | :--- | :--- | :--- |
| `gameboy` | **Game Boy Camera** | `GBC-98` | `uPixels`, `uDither`, `uGrid` | Classic 4-shade olive LCD palette with Bayer ordered dithering and pixel grid lines. |
| `psx` | **PS1 / Low-Bit** | `PSX-95` | `uRes`, `uDepth`, `uDither` | Low-resolution 32-bit console quantization with 5-bit color depth and ordered dithering. |
| `flipphone` | **2000s Flip Phone** | `VGA-04` | `uSoft`, `uFringe`, `uCompress` | Soft 0.3MP VGA CMOS blur, purple optical fringing, and vintage JPEG block artifacts. |
| `crt` | **CRT Shadow Mask** | `CRT-88` | `uCurve`, `uMask`, `uGlow` | Curved glass tube distortion, RGB phosphor triad shadow mask, and phosphor bloom. |
| `ascii` | **ASCII** | `ASC-80` | `uDensity`, `uColorMix`, `uTermColor` (color) | Real-time luminance-mapped character cell rasterization with customizable phosphor terminal color. |
| `truebw` | **True Black & White** | `1BT-00` | `uThreshold`, `uDither`, `uInvert` | Pure 1-bit high-contrast monochrome threshold with Bayer dithering and invert toggle. |

---

## Aesthetic (12 Shaders)

| Filter ID | Display Name | Channel Code | Uniform Controls | Visual Signature |
| :--- | :--- | :--- | :--- | :--- |
| `dreamcore` | **Dreamcore Halation** | `REM-09` | `uBloom`, `uPrism`, `uPastel` | Ethereal dreamy highlight bloom, subtle prism dispersion, and warm nostalgic pastel lift. |
| `frutigeraero` | **Frutiger Aero** | `W7-08` | `uVibrance`, `uGloss`, `uBloom` | Mid-2000s glossy aqua/sky vibrance, crisp specular sheen, and airy highlight bloom. |
| `jiraikei` | **Jirai-Kei** | `JRK-02` | `uRose`, `uContrast`, `uHalo`, `uGrain` | Pale moody contrast with soft rose/pink tinting, ethereal halo glow, and fine film grain. |
| `vaporwave` | **Vaporwave** | `VPW-84` | `uSunset`, `uSmear`, `uGlow` | Magenta/cyan sunset split-toning, horizontal analog smear, and neon glow. |
| `weirdcore` | **Weirdcore** | `WRD-??` | `uUncanny`, `uSharpen`, `uWarp` | Over-sharpened early-web compression feel, uncanny color shift, and subtle spatial warp. |
| `y2kchrome` | **Y2K Chrome** | `Y2K-00` | `uChrome`, `uFisheye`, `uSpecular` | Metallic silver-blue curve mapping, Millennium fisheye bulge, and sharp specular highlights. |
| `cyberpunk` | **Cyber Punk** | `CPK-77` | `uNeon`, `uGlitch`, `uBloom` | High-voltage cyan/magenta neon grading, intermittent RGB glitch slices, and intense bloom. |
| `halftone` | **Halftone Manga** | `MNG-07` | `uDots`, `uInkColor` (color), `uColorMix` | Screentone comic dot matrix with customizable ink color and optional color blend. |
| `solarize` | **Solarize / Acid** | `SLR-68` | `uFold`, `uAcid`, `uContrast` | Sabattier darkroom tone inversion folding with psychedelic hue shifts. |
| `kaleidoscope` | **Liminal Mirror** | `MIR-08` | `uSlices`, `uSpin`, `uZoomIn` | Radial symmetry mirroring with adjustable slice count, slow rotation, and optical zoom. |
| `monochrome` | **Monochrome** | `MNO-01` | `uContrast`, `uGrain`, `uVignette` | Classic silver-gelatin black & white cinema grading with fine grain and lens vignette. |
| `duotone` | **Black & Color** | `CLR-XX` | `uTintColor` (color), `uContrast`, `uCrush` | High-contrast crushed black & single customizable accent tint duotone. |

---

## Optics (5 Shaders)

| Filter ID | Display Name | Channel Code | Uniform Controls | Visual Signature |
| :--- | :--- | :--- | :--- | :--- |
| `thermal` | **Thermal / FLIR** | `FLR-09` | `uGain`, `uBias`, `uNoise` | Ironbow thermal imaging palette mapping luminance to deep indigo, violet, orange, and white-hot yellow. |
| `nightvision` | **Night Vision Gen-1** | `NVG-01` | `uGain`, `uScint`, `uTube` | Phosphor-green image intensifier amplification, scintillation sparkles, and round optical tube vignette. |
| `aerochrome` | **Infrared Aerochrome** | `IRF-72` | `uShift`, `uContrast`, `uGrain` | False-color infrared film emulation turning foliage crimson/magenta against deep cobalt skies. |
| `wireframe` | **Wireframe** | `WIR-3D` | `uEdge`, `uGlow`, `uWireColor` (color), `uMix` | Sobel edge-detection vector wireframe glow with customizable line color and live-feed blend. |
| `raw` | **Clean Camera** | `RAW-01` | `uExposure` | Unfiltered sensor passthrough with clean exposure adjustment. |

---

## Stacking with Darkroom // 3D

In **Darkroom // 3D**, switch to the **Limina** tab (`4` on PC) to layer any of these 29 shaders directly on top of your `RGBA16F` Atmospheric preset, `33³` 3D LUT, spline tone curve, halation, and film grain — then export with 1:1 WYSIWYG fidelity.
