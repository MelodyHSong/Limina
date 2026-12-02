// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / GLSL ES 1.00
// ☆ File Name: js/filters.js
// ☆ Date: 2026-12-01
// ☆
// ☆ Description: Modular WebGL 1.0 fragment shader registry for
// ☆              Limina Found Footage Camera Studio, with NTSC
// ☆              59.94i interlaced field sampling & custom tint
// ☆              color picker support.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  const SHARED_GLSL_UTILS = `
    precision mediump float;
    varying vec2 vTexCoord;
    uniform sampler2D uTexture;
    uniform sampler2D uPrevTexture;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uInterlace;
    uniform float uFieldParity;

    // Samples either a progressive frame or authentic NTSC 480i alternating fields
    // (59.94 fields/sec woven into 29.97 frames/sec).
    vec4 sampleField(vec2 uv) {
      if (uInterlace < 0.5) {
        return texture2D(uTexture, uv);
      }
      float lineIdx = floor(uv.y * 480.0);
      float isOddLine = mod(lineIdx, 2.0);
      float useCurrent = abs(isOddLine - uFieldParity) < 0.5 ? 1.0 : 0.0;
      return mix(texture2D(uPrevTexture, uv), texture2D(uTexture, uv), useCurrent);
    }

    float lumaOf(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise1D(float y) {
      float i = floor(y);
      float f = fract(y);
      float u = f * f * (3.0 - 2.0 * f);
      return mix(hash(vec2(i, 1.0)), hash(vec2(i + 1.0, 1.0)), u);
    }

    vec3 rgb2yiq(vec3 c) {
      return vec3(
        dot(c, vec3(0.299, 0.587, 0.114)),
        dot(c, vec3(0.596, -0.274, -0.322)),
        dot(c, vec3(0.211, -0.523, 0.312))
      );
    }

    vec3 yiq2rgb(vec3 yiq) {
      return vec3(
        yiq.x + 0.956 * yiq.y + 0.621 * yiq.z,
        yiq.x - 0.272 * yiq.y - 0.647 * yiq.z,
        yiq.x - 1.106 * yiq.y + 1.703 * yiq.z
      );
    }

    // Pure GLSL ES 1.00 4x4 Bayer ordered dithering matrix (returns 0.0..1.0)
    float bayer4(vec2 p) {
      float x = floor(mod(p.x, 4.0));
      float y = floor(mod(p.y, 4.0));
      float v = 0.0;
      if (y < 0.5) {
        if (x < 0.5) v = 0.0; else if (x < 1.5) v = 8.0; else if (x < 2.5) v = 2.0; else v = 10.0;
      } else if (y < 1.5) {
        if (x < 0.5) v = 12.0; else if (x < 1.5) v = 4.0; else if (x < 2.5) v = 14.0; else v = 6.0;
      } else if (y < 2.5) {
        if (x < 0.5) v = 3.0; else if (x < 1.5) v = 11.0; else if (x < 2.5) v = 1.0; else v = 9.0;
      } else {
        if (x < 0.5) v = 15.0; else if (x < 1.5) v = 7.0; else if (x < 2.5) v = 13.0; else v = 5.0;
      }
      return (v + 0.5) / 16.0;
    }
  `;

  const FILTERS = {
    backrooms: {
      name: "Backrooms VHS",
      shortName: "VHS",
      code: "CH-00",
      description: "Warped Hi8/VHS tape smear, barrel optics, YIQ chroma bleed & warm fluorescent cast.",
      controls: [
        { uniform: "uStretch", label: "Vertical Stretch", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uBarrel", label: "Lens Barrel Warp", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uWarp", label: "Jelly & Tape Wave", min: 0, max: 2.5, step: 0.05, default: 1.0 },
        { uniform: "uBleed", label: "Chroma Bleed & Halo", min: 0, max: 2.5, step: 0.05, default: 1.0 },
        { uniform: "uGrain", label: "VHS Grain & Scanlines", min: 0, max: 2.0, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uStretch;
        uniform float uBarrel;
        uniform float uWarp;
        uniform float uBleed;
        uniform float uGrain;

        void main() {
          vec2 uv = vTexCoord;
          vec2 texel = 1.0 / max(uResolution, vec2(1.0));

          float xScale = mix(1.0, 0.76, clamp(uStretch, 0.0, 2.0));
          uv.x = (uv.x - 0.5) * xScale + 0.5;

          vec2 centered = uv - 0.5;
          float r2 = dot(centered, centered);
          float overscan = 1.0 - (0.06 * clamp(uBarrel, 0.0, 2.0) + 0.025 * clamp(uWarp, 0.0, 2.5));
          uv = 0.5 + centered * overscan * (1.0 + 0.32 * uBarrel * r2);

          float jellyX = sin(uv.y * 5.5 + uTime * 2.4) * cos(uv.x * 3.2 - uTime * 1.5) * 0.014 * uWarp;
          float jellyY = cos(uv.x * 4.5 + uTime * 1.9) * sin(uv.y * 3.8 + uTime * 1.3) * 0.010 * uWarp;
          uv += vec2(jellyX, jellyY);

          float slowWave = sin(uv.y * 32.0 + uTime * 6.0) * 0.0022 * uWarp;
          float lineJitter = (noise1D(uv.y * 260.0 + uTime * 35.0) - 0.5) * 0.0024 * uWarp;
          uv.x += slowWave + lineJitter;

          float edgeMask = 1.0 - smoothstep(0.0, 0.022, vTexCoord.x);
          if (edgeMask > 0.0) {
            float edgeTear = sin(vTexCoord.y * 95.0 + uTime * 16.0) * 0.015 + 0.012;
            uv.x += edgeMask * edgeTear * max(uWarp, 0.4);
          }

          vec2 clampedUV = clamp(uv, vec2(0.001), vec2(0.999));

          float caShift = (0.0025 + edgeMask * 0.006) * max(uBleed, 0.25);
          float r = sampleField(clamp(clampedUV + vec2(caShift, 0.0), 0.001, 0.999)).r;
          float g = sampleField(clampedUV).g;
          float b = sampleField(clamp(clampedUV - vec2(caShift, 0.0), 0.001, 0.999)).b;
          vec3 baseColor = vec3(r, g, b);

          vec3 leftSample  = sampleField(clamp(clampedUV - vec2(texel.x * 3.0 * uBleed, 0.0), 0.001, 0.999)).rgb;
          vec3 rightSample = sampleField(clamp(clampedUV + vec2(texel.x * 3.0 * uBleed, 0.0), 0.001, 0.999)).rgb;
          vec3 farLeft     = sampleField(clamp(clampedUV - vec2(texel.x * 6.0 * uBleed, 0.0), 0.001, 0.999)).rgb;
          vec3 farRight    = sampleField(clamp(clampedUV + vec2(texel.x * 6.0 * uBleed, 0.0), 0.001, 0.999)).rgb;

          vec3 yiqCenter = rgb2yiq(baseColor);
          vec3 yiqBlur = rgb2yiq((leftSample + rightSample + farLeft + farRight) * 0.25);
          float lumaDetail = yiqCenter.x - rgb2yiq((leftSample + rightSample) * 0.5).x;
          float enhancedLuma = yiqCenter.x + lumaDetail * 0.45 * uBleed;
          vec2 smearedChroma = mix(yiqCenter.yz, yiqBlur.yz, clamp(0.65 * uBleed, 0.0, 0.95));
          vec3 color = yiq2rgb(vec3(enhancedLuma, smearedChroma));

          float luma = lumaOf(color);
          color = mix(vec3(luma), color, 0.88);
          color = color * vec3(1.04, 1.01, 0.91) + vec3(0.032, 0.030, 0.024);
          color = mix(color, color * vec3(0.85, 0.98, 1.15) + vec3(0.04), edgeMask * 0.55);

          color -= sin(vTexCoord.y * 540.0) * 0.028 * uGrain;
          color += (hash(vTexCoord * vec2(640.0, 480.0) + fract(uTime * 60.0) * 100.0) - 0.5) * 0.085 * uGrain;

          vec2 vigCenter = vTexCoord - 0.5;
          color *= clamp(1.0 - dot(vigCenter, vigCenter) * 0.20, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    poolrooms: {
      name: "Poolrooms",
      shortName: "Pool",
      code: "PLR-37",
      description: "Submerged porcelain aqua haze, shimmering water caustics & humid skylight bloom.",
      controls: [
        { uniform: "uCaustic", label: "Water Caustics", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uMist", label: "Aqua Mist", min: 0, max: 1.5, step: 0.05, default: 1.0 },
        { uniform: "uGlow", label: "Wet Skylight Glow", min: 0, max: 2.0, step: 0.05, default: 1.1 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uCaustic;
        uniform float uMist;
        uniform float uGlow;

        void main() {
          vec2 uv = vTexCoord;
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 6.0;

          // Subtle humid air refraction ripple
          vec2 ripple = vec2(
            sin(uv.y * 14.0 + uTime * 1.4),
            cos(uv.x * 12.0 - uTime * 1.1)
          ) * 0.0018 * uCaustic;
          vec2 ruv = clamp(uv + ripple, vec2(0.001), vec2(0.999));

          vec3 base = sampleField(ruv).rgb;

          // Soft humid bloom
          vec3 blur = (
            sampleField(clamp(ruv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
          ) * 0.25;

          // Animated dual-wave caustic shimmer
          float c1 = sin(uv.x * 26.0 + sin(uv.y * 16.0 + uTime * 1.7) * 1.6 + uTime * 1.2);
          float c2 = cos(uv.y * 22.0 - cos(uv.x * 18.0 - uTime * 1.4) * 1.5 - uTime * 1.0);
          float causticPattern = pow(max(0.0, (c1 * c2) * 0.5 + 0.5), 4.0);
          float brightMask = smoothstep(0.25, 0.85, lumaOf(base));

          vec3 highlights = max(blur - 0.48, 0.0) * 1.45 * uGlow;
          vec3 color = base + highlights * vec3(0.76, 1.06, 1.12);

          // Cool tile aqua color grade + lifted humid shadows
          color = mix(color, color * vec3(0.84, 1.05, 1.10) + vec3(0.015, 0.055, 0.068), clamp(uMist * 0.72, 0.0, 0.95));
          color += vec3(0.58, 0.96, 1.0) * causticPattern * brightMask * 0.20 * uCaustic;

          vec2 vc = uv - 0.5;
          color *= clamp(1.0 - dot(vc, vc) * 0.28, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    cctv: {
      name: "Sublevel CCTV",
      shortName: "CCTV",
      code: "CAM-04",
      description: "Wide security fisheye, rolling hum bar, heavy interlaced scanlines & green phosphor.",
      controls: [
        { uniform: "uFisheye", label: "Security Fisheye", min: 0, max: 2.0, step: 0.05, default: 1.1 },
        { uniform: "uTint", label: "Phosphor Green Tint", min: 0, max: 1.0, step: 0.05, default: 0.7 },
        { uniform: "uNoise", label: "Low-Light Static", min: 0, max: 2.0, step: 0.05, default: 1.1 },
        { uniform: "uContrast", label: "Sensor Contrast", min: 0.6, max: 1.8, step: 0.05, default: 1.25 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uFisheye;
        uniform float uTint;
        uniform float uNoise;
        uniform float uContrast;

        void main() {
          vec2 centered = vTexCoord - 0.5;
          float r2 = dot(centered, centered);
          float overscan = 1.0 - 0.08 * clamp(uFisheye, 0.0, 2.0);
          vec2 uv = 0.5 + centered * overscan * (1.0 + 0.45 * uFisheye * r2);
          uv = clamp(uv, vec2(0.001), vec2(0.999));

          vec3 tex = sampleField(uv).rgb;
          float luma = lumaOf(tex);
          luma = (luma - 0.5) * uContrast + 0.52;

          float humBar = smoothstep(0.18, 0.0, abs(fract(vTexCoord.y - uTime * 0.18) - 0.5));
          luma += humBar * 0.08;

          luma -= sin(vTexCoord.y * 360.0) * 0.055;
          luma += (hash(vTexCoord * vec2(480.0, 360.0) + fract(uTime * 45.0) * 90.0) - 0.5) * 0.16 * uNoise;

          vec3 mono = vec3(luma);
          vec3 phosphor = vec3(luma * 0.72, luma * 1.12, luma * 0.78);
          vec3 color = mix(mono, phosphor, uTint);

          color *= clamp(1.0 - r2 * 0.65, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    dreamcore: {
      name: "Dreamcore Halation",
      shortName: "Dream",
      code: "REM-09",
      description: "Soft nostalgic highlight bloom, radial edge prism dispersion & lifted pastel shadows.",
      controls: [
        { uniform: "uBloom", label: "Highlight Glow", min: 0, max: 2.0, step: 0.05, default: 1.1 },
        { uniform: "uPrism", label: "Edge Chromatic Split", min: 0, max: 2.0, step: 0.05, default: 0.9 },
        { uniform: "uPastel", label: "Nostalgic Warmth", min: 0, max: 1.5, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uBloom;
        uniform float uPrism;
        uniform float uPastel;

        void main() {
          vec2 uv = vTexCoord;
          vec2 centered = uv - 0.5;
          float dist = length(centered);

          vec2 caOffset = centered * dist * 0.018 * uPrism;
          float r = sampleField(clamp(uv + caOffset, 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - caOffset, 0.001, 0.999)).b;
          vec3 base = vec3(r, g, b);

          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 7.0;
          vec3 blur = (
            sampleField(clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + texel * 0.7, 0.001, 0.999)).rgb +
            sampleField(clamp(uv - texel * 0.7, 0.001, 0.999)).rgb
          ) / 6.0;

          vec3 highlights = max(blur - 0.52, 0.0) * 1.65 * uBloom;
          vec3 color = base + highlights * vec3(1.08, 0.96, 1.05);

          color = mix(color, color * vec3(1.05, 0.99, 1.02) + vec3(0.04, 0.03, 0.045), clamp(uPastel, 0.0, 1.0));
          color += (hash(uv * 500.0 + fract(uTime * 30.0) * 50.0) - 0.5) * 0.035;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    frutigeraero: {
      name: "Frutiger Aero",
      shortName: "Aero",
      code: "W7-08",
      description: "Glossy 2000s glass-and-water optimism: vibrant sky cyan, lush greens & translucent lens sheen.",
      controls: [
        { uniform: "uVibrance", label: "Aero Vibrance", min: 0.5, max: 2.0, step: 0.05, default: 1.35 },
        { uniform: "uGloss", label: "Glass Sheen", min: 0, max: 1.5, step: 0.05, default: 0.85 },
        { uniform: "uBloom", label: "Sky Bloom", min: 0, max: 2.0, step: 0.05, default: 1.05 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uVibrance;
        uniform float uGloss;
        uniform float uBloom;

        void main() {
          vec2 uv = vTexCoord;
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 5.0;

          vec3 base = sampleField(uv).rgb;
          vec3 blur = (
            sampleField(clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
          ) * 0.25;

          // Lush saturation boost leaning into cyan-sky & spring-green
          float lum = lumaOf(base);
          vec3 color = mix(vec3(lum), base, uVibrance);
          color = color * vec3(0.95, 1.06, 1.12) + vec3(0.0, 0.02, 0.035);

          // Bright airy bloom
          vec3 bloom = max(blur - 0.50, 0.0) * 1.45 * uBloom;
          color += bloom * vec3(0.88, 1.04, 1.14);

          // Iconic curved Vista/Aero glass-orb specular reflection across upper lens
          float curve = smoothstep(0.54, 0.14, uv.y + sin(uv.x * 3.14159) * 0.12);
          float softOrb = smoothstep(0.55, 0.0, length(uv - vec2(0.24, 0.18)));
          color += vec3(0.75, 0.95, 1.0) * (curve * 0.13 + softOrb * 0.10) * uGloss;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    jiraikei: {
      name: "Jirai-Kei",
      shortName: "Jirai",
      code: "JRK-02",
      description: "Porcelain pale highlights, velvet-black shadows, rosy blush midtones & dreamy soft halo.",
      controls: [
        { uniform: "uRose", label: "Blush Rose Tint", min: 0, max: 1.5, step: 0.05, default: 1.0 },
        { uniform: "uContrast", label: "Velvet Contrast", min: 0.8, max: 1.8, step: 0.05, default: 1.25 },
        { uniform: "uHalo", label: "Dream Halo", min: 0, max: 2.0, step: 0.05, default: 0.95 },
        { uniform: "uGrain", label: "Soft Film Grain", min: 0, max: 1.5, step: 0.05, default: 0.5 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uRose;
        uniform float uContrast;
        uniform float uHalo;
        uniform float uGrain;

        void main() {
          vec2 uv = vTexCoord;
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 6.0;

          vec3 base = sampleField(uv).rgb;
          vec3 blur = (
            sampleField(clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
          ) * 0.25;

          // Slightly desaturated porcelain base with preserved pink/red blush
          float lum = lumaOf(base);
          float redness = clamp((base.r - max(base.g, base.b)) * 2.4, 0.0, 1.0);
          vec3 muted = mix(vec3(lum), base, mix(0.42, 1.05, redness));

          // Crushed ink shadows + bright porcelain highlights
          vec3 color = (muted - 0.48) * uContrast + 0.50;
          color = max(color, vec3(0.0));

          // Soft blush-rose grade in midtones/highlights, deep cool charcoal in shadows
          float midHi = smoothstep(0.18, 0.85, lum);
          vec3 roseCast = color * vec3(1.09, 0.94, 1.03) + vec3(0.045, 0.008, 0.032) * midHi;
          color = mix(color, roseCast, clamp(uRose * 0.8, 0.0, 1.0));

          // Dreamy pale pink highlight halo
          vec3 halo = max(blur - 0.52, 0.0) * 1.4 * uHalo;
          color += halo * vec3(1.08, 0.90, 1.00);

          // Subtle soft vignette + fine grain
          vec2 vc = uv - 0.5;
          color *= clamp(1.0 - dot(vc, vc) * 0.55, 0.0, 1.0);
          color += (hash(uv * 540.0 + fract(uTime * 30.0) * 70.0) - 0.5) * 0.055 * uGrain;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    monochrome: {
      name: "Monochrome",
      shortName: "Mono",
      code: "MNO-01",
      description: "Classic 35mm silver-halide black & white film with smooth tonal curve & fine grain.",
      controls: [
        { uniform: "uContrast", label: "Film Contrast", min: 0.7, max: 1.8, step: 0.05, default: 1.2 },
        { uniform: "uGrain", label: "Silver Grain", min: 0, max: 2.0, step: 0.05, default: 0.75 },
        { uniform: "uVignette", label: "Lens Vignette", min: 0, max: 1.5, step: 0.05, default: 0.65 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uContrast;
        uniform float uGrain;
        uniform float uVignette;

        void main() {
          vec2 uv = vTexCoord;
          vec3 tex = sampleField(uv).rgb;
          float lum = lumaOf(tex);

          // Classic film S-curve contrast
          float s = lum * lum * (3.0 - 2.0 * lum);
          lum = mix(lum, s, 0.45);
          lum = (lum - 0.5) * uContrast + 0.5;

          lum += (hash(uv * vec2(600.0, 450.0) + fract(uTime * 48.0) * 80.0) - 0.5) * 0.09 * uGrain;

          vec2 vc = uv - 0.5;
          lum *= clamp(1.0 - dot(vc, vc) * 0.75 * uVignette, 0.0, 1.0);
          gl_FragColor = vec4(vec3(clamp(lum, 0.0, 1.0)), 1.0);
        }
      `
    },

    truebw: {
      name: "True Black & White",
      shortName: "1-Bit",
      code: "1BT-00",
      description: "Pure 1-bit stark black & white ink with adjustable threshold & 4x4 halftone dither.",
      controls: [
        { uniform: "uThreshold", label: "Ink Threshold", min: 0.15, max: 0.85, step: 0.02, default: 0.48 },
        { uniform: "uDither", label: "4×4 Dither", min: 0, max: 1.0, step: 0.05, default: 0.35 },
        { uniform: "uInvert", label: "Invert Ink", min: 0, max: 1.0, step: 1.0, default: 0.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uThreshold;
        uniform float uDither;
        uniform float uInvert;

        void main() {
          vec2 uv = vTexCoord;
          float lum = lumaOf(sampleField(uv).rgb);

          float ditherVal = (bayer4(gl_FragCoord.xy * 0.5) - 0.5) * 0.42 * uDither;
          float bit = step(uThreshold, lum + ditherVal);
          if (uInvert > 0.5) bit = 1.0 - bit;

          gl_FragColor = vec4(vec3(bit), 1.0);
        }
      `
    },

    duotone: {
      name: "Black & Color",
      shortName: "Color",
      code: "CLR-XX",
      description: "Obsidian shadows paired with your custom highlight color.",
      controls: [
        { uniform: "uTintColor", label: "Highlight Color", type: "color", default: "#ff2e7a" },
        { uniform: "uContrast", label: "Contrast", min: 0.7, max: 2.2, step: 0.05, default: 1.35 },
        { uniform: "uCrush", label: "Black Crush", min: 0, max: 0.45, step: 0.02, default: 0.12 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform vec3 uTintColor;
        uniform float uContrast;
        uniform float uCrush;

        void main() {
          float lum = lumaOf(sampleField(vTexCoord).rgb);
          lum = (lum - uCrush) / max(1.0 - uCrush, 0.05);
          lum = clamp((lum - 0.5) * uContrast + 0.5, 0.0, 1.0);

          // Pure deep black shadows ramping cleanly into user's chosen color (+ bright peak)
          vec3 color = uTintColor * lum;
          color += vec3(0.22) * pow(lum, 4.0) * uTintColor;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    cyberpunk: {
      name: "Cyber Punk",
      shortName: "Cyber",
      code: "CPK-77",
      description: "Neon cyan-magenta night grade, chromatic RGB split, glitch slices & CRT bloom.",
      controls: [
        { uniform: "uNeon", label: "Neon Grade", min: 0.3, max: 1.8, step: 0.05, default: 1.15 },
        { uniform: "uGlitch", label: "Chromatic Glitch", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uBloom", label: "Neon Bloom & Scan", min: 0, max: 2.0, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uNeon;
        uniform float uGlitch;
        uniform float uBloom;

        void main() {
          vec2 uv = vTexCoord;

          // Occasional horizontal neon slice glitch
          float band = floor(uv.y * 28.0);
          float sliceNoise = hash(vec2(band, floor(uTime * 10.0)));
          float sliceShift = step(0.92, sliceNoise) * (sliceNoise - 0.92) * 0.25 * uGlitch;
          uv.x = clamp(uv.x + sliceShift, 0.001, 0.999);

          // Strong RGB chromatic split
          float ca = 0.0055 * uGlitch;
          float r = sampleField(clamp(uv + vec2(ca, 0.0), 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - vec2(ca, 0.0), 0.001, 0.999)).b;
          vec3 base = vec3(r, g, b);

          // Neon cyan shadow / hot magenta-violet highlight split
          float lum = lumaOf(base);
          vec3 shadowTint = vec3(0.04, 0.88, 1.0);
          vec3 midTint = vec3(0.95, 0.12, 0.68);
          vec3 hiTint = vec3(1.0, 0.85, 0.35);
          vec3 duo = mix(shadowTint * 0.32, midTint, smoothstep(0.15, 0.68, lum));
          duo = mix(duo, hiTint, smoothstep(0.76, 1.0, lum));

          vec3 color = mix(base, base * 0.55 + duo * (0.65 + lum * 0.65), clamp(uNeon * 0.72, 0.0, 1.0));

          // Neon edge bloom + scanlines
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 5.0;
          vec3 glowSample = (
            sampleField(clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb
          ) * 0.5;
          color += max(glowSample - 0.55, 0.0) * vec3(1.15, 0.35, 1.2) * 1.2 * uBloom;
          color -= sin(vTexCoord.y * 420.0) * 0.038 * uBloom;

          vec2 vc = vTexCoord - 0.5;
          color *= clamp(1.0 - dot(vc, vc) * 0.42, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    ascii: {
      name: "ASCII",
      shortName: "ASCII",
      code: "ASC-80",
      description: "Live procedural 5x5 bitmap ASCII character matrix with custom terminal color or full color.",
      controls: [
        { uniform: "uDensity", label: "Char Density", min: 32.0, max: 110.0, step: 2.0, default: 64.0 },
        { uniform: "uColorMix", label: "Original Color Mix", min: 0, max: 1.0, step: 0.05, default: 0.25 },
        { uniform: "uTermColor", label: "Terminal Color", type: "color", default: "#a3e635" }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uDensity;
        uniform float uColorMix;
        uniform vec3 uTermColor;

        // Procedural 5x5 bitmap ASCII glyph patterns (pure WebGL 1.0)
        float asciiGlyph(float level, vec2 p) {
          float x = floor(p.x * 5.0);
          float y = floor(p.y * 5.0);
          // Border margin between cells
          if (x < 0.5 || x > 3.5 || y < 0.5 || y > 3.5) {
            // Only the densest glyphs touch the outer ring
            if (level < 6.5) return 0.0;
          }

          // Level 0: space
          if (level < 0.5) return 0.0;
          // Level 1: '.'
          if (level < 1.5) return (abs(x - 2.0) < 0.5 && abs(y - 3.0) < 0.5) ? 1.0 : 0.0;
          // Level 2: ':'
          if (level < 2.5) return (abs(x - 2.0) < 0.5 && (abs(y - 1.0) < 0.5 || abs(y - 3.0) < 0.5)) ? 1.0 : 0.0;
          // Level 3: '-'
          if (level < 3.5) return (abs(y - 2.0) < 0.5 && x >= 1.0 && x <= 3.0) ? 1.0 : 0.0;
          // Level 4: '+'
          if (level < 4.5) return ((abs(x - 2.0) < 0.5 && y >= 1.0 && y <= 3.0) || (abs(y - 2.0) < 0.5 && x >= 1.0 && x <= 3.0)) ? 1.0 : 0.0;
          // Level 5: 'X' / '*'
          if (level < 5.5) return (abs(x - y) < 0.5 || abs((4.0 - x) - y) < 0.5) ? 1.0 : 0.0;
          // Level 6: '#'
          if (level < 6.5) return (abs(x - 1.0) < 0.5 || abs(x - 3.0) < 0.5 || abs(y - 1.0) < 0.5 || abs(y - 3.0) < 0.5) ? 1.0 : 0.0;
          // Level 7: '@' dense block
          return (abs(x - 2.0) < 0.5 && abs(y - 2.0) < 0.5) ? 0.35 : 1.0;
        }

        void main() {
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 grid = vec2(uDensity, floor(uDensity / max(aspect, 0.35)));
          vec2 cellUV = (floor(vTexCoord * grid) + 0.5) / grid;
          vec2 localUV = fract(vTexCoord * grid);

          vec3 tex = sampleField(clamp(cellUV, vec2(0.001), vec2(0.999))).rgb;
          float lum = lumaOf(tex);
          float level = floor(clamp(lum, 0.0, 0.999) * 8.0);
          float ink = asciiGlyph(level, localUV);

          vec3 fg = mix(uTermColor, tex * 1.25, uColorMix);
          vec3 bg = fg * 0.05;
          vec3 color = mix(bg, fg * (0.45 + lum * 0.75), ink);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    wireframe: {
      name: "Wireframe",
      shortName: "Wire",
      code: "WIR-3D",
      description: "Sobel structural edge-detection wireframe over a subtle vector grid with custom line color.",
      controls: [
        { uniform: "uEdge", label: "Edge Sensitivity", min: 0.4, max: 3.0, step: 0.05, default: 1.5 },
        { uniform: "uGlow", label: "Line Glow", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uWireColor", label: "Wire Color", type: "color", default: "#00f0ff" },
        { uniform: "uMix", label: "Scene Ghosting", min: 0, max: 0.6, step: 0.02, default: 0.12 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uEdge;
        uniform float uGlow;
        uniform vec3 uWireColor;
        uniform float uMix;

        void main() {
          vec2 uv = vTexCoord;
          vec2 t = (1.0 / max(uResolution, vec2(1.0))) * 1.35;

          // 3x3 Sobel edge detection on luminance
          float tl = lumaOf(sampleField(clamp(uv + vec2(-t.x, -t.y), 0.001, 0.999)).rgb);
          float tc = lumaOf(sampleField(clamp(uv + vec2( 0.0, -t.y), 0.001, 0.999)).rgb);
          float tr = lumaOf(sampleField(clamp(uv + vec2( t.x, -t.y), 0.001, 0.999)).rgb);
          float ml = lumaOf(sampleField(clamp(uv + vec2(-t.x,  0.0), 0.001, 0.999)).rgb);
          float mc = lumaOf(sampleField(uv).rgb);
          float mr = lumaOf(sampleField(clamp(uv + vec2( t.x,  0.0), 0.001, 0.999)).rgb);
          float bl = lumaOf(sampleField(clamp(uv + vec2(-t.x,  t.y), 0.001, 0.999)).rgb);
          float bc = lumaOf(sampleField(clamp(uv + vec2( 0.0,  t.y), 0.001, 0.999)).rgb);
          float br = lumaOf(sampleField(clamp(uv + vec2( t.x,  t.y), 0.001, 0.999)).rgb);

          float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
          float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
          float mag = sqrt(gx * gx + gy * gy) * uEdge;

          float wire = smoothstep(0.16, 0.62, mag);
          float halo = smoothstep(0.08, 0.55, mag) * 0.35 * uGlow;

          // Subtle background blueprint mesh grid
          vec2 gridCoord = abs(fract(uv * vec2(24.0, 18.0) - 0.5) - 0.5);
          float gridLine = 1.0 - smoothstep(0.0, 0.035, min(gridCoord.x, gridCoord.y));

          vec3 bg = vec3(0.02, 0.03, 0.045) + uWireColor * gridLine * 0.07 + sampleField(uv).rgb * uMix;
          vec3 lineCol = uWireColor * (wire * 1.15 + halo) + vec3(0.35) * pow(wire, 3.0);
          gl_FragColor = vec4(clamp(bg + lineCol, 0.0, 1.0), 1.0);
        }
      `
    },

    raw: {
      name: "Clean Camera",
      shortName: "Clean",
      code: "RAW-01",
      description: "Unprocessed live sensor feed with straightforward exposure trim.",
      controls: [
        { uniform: "uExposure", label: "Brightness", min: 0.7, max: 1.4, step: 0.02, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uExposure;
        void main() {
          vec3 color = sampleField(vTexCoord).rgb * uExposure;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    }
  };

  window.LIMINA_FILTERS = Object.freeze(FILTERS);
})();
