// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / GLSL ES 1.00
// ☆ File Name: js/filters.js
// ☆ Date: 2026-12-02
// ☆
// ☆ Description: Modular WebGL 1.0 fragment shader registry for
// ☆              Limina Found Footage Camera Studio (29 shaders),
// ☆              with NTSC 59.94i interlaced field sampling,
// ☆              category metadata & custom tint color pickers.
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
    uniform float uGlitchKick;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    // Samples either a progressive frame or authentic NTSC 480i alternating fields
    // (59.94 fields/sec woven into 29.97 frames/sec), plus optional live Glitch Kick tear.
    vec4 sampleField(vec2 uv) {
      vec2 sampleUv = uv;
      float kick = clamp(uGlitchKick, 0.0, 1.0);
      if (kick > 0.001) {
        float slice = floor(uv.y * 26.0);
        float rnd = hash(vec2(slice, floor(uTime * 34.0)));
        float tear = (rnd - 0.5) * 0.16 * kick * step(0.45, rnd);
        float rollBand = smoothstep(0.14, 0.0, abs(fract(uv.y - uTime * 2.4) - 0.5));
        sampleUv.x = clamp(uv.x + tear + rollBand * 0.065 * kick, 0.001, 0.999);
      }

      vec4 tex;
      if (uInterlace < 0.5) {
        tex = texture2D(uTexture, sampleUv);
      } else {
        float lineIdx = floor(sampleUv.y * 480.0);
        float isOddLine = mod(lineIdx, 2.0);
        float useCurrent = abs(isOddLine - uFieldParity) < 0.5 ? 1.0 : 0.0;
        tex = mix(texture2D(uPrevTexture, sampleUv), texture2D(uTexture, sampleUv), useCurrent);
      }

      if (kick > 0.001) {
        float rgbShift = 0.018 * kick;
        tex.r = texture2D(uTexture, clamp(sampleUv + vec2(rgbShift, 0.0), 0.001, 0.999)).r;
        tex.b = texture2D(uTexture, clamp(sampleUv - vec2(rgbShift, 0.0), 0.001, 0.999)).b;
        float snow = hash(uv * vec2(410.0, 290.0) + floor(uTime * 48.0));
        float band = smoothstep(0.09, 0.0, abs(fract(uv.y + uTime * 3.1) - 0.5));
        tex.rgb = mix(tex.rgb, vec3(snow), band * 0.65 * kick + 0.14 * kick);
      }
      return tex;
    }

    float lumaOf(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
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

  const FILTER_CATEGORIES = [
    { id: "all", label: "All" },
    { id: "favorites", label: "★ Favs" },
    { id: "liminal", label: "Liminal" },
    { id: "retro", label: "Retro" },
    { id: "aesthetic", label: "Aesthetic" },
    { id: "optics", label: "Optics" }
  ];

  const FILTERS = {
    // =========================================================================
    // LIMINAL & ANALOG HORROR
    // =========================================================================
    backrooms: {
      name: "Backrooms VHS",
      shortName: "VHS",
      code: "CH-00",
      category: "liminal",
      description: "Anamorphic & vertical VHS optics, barrel & diagonal distortion, YIQ chroma bleed & separate grain/scanlines.",
      controls: [
        { uniform: "uStretch", label: "Anamorphic Stretch", min: 0, max: 2.0, step: 0.05, default: 1.50 },
        { uniform: "uVStretch", label: "Vertical Stretch", min: 0, max: 2.0, step: 0.05, default: 0.00 },
        { uniform: "uAspectStretch", label: "Aspect Stretch (H ↔ V)", min: -2.0, max: 2.0, step: 0.05, default: 0.00 },
        { uniform: "uBarrel", label: "Lens Barrel Warp", min: 0, max: 2.0, step: 0.05, default: 1.00 },
        { uniform: "uDiag", label: "Diagonal Distortion", min: -2.0, max: 2.0, step: 0.05, default: 0.95 },
        { uniform: "uWarp", label: "Jelly & Tape Wave", min: 0, max: 2.5, step: 0.05, default: 0.00 },
        { uniform: "uBleed", label: "Chroma Bleed & Halo", min: 0, max: 2.5, step: 0.05, default: 1.00 },
        { uniform: "uGrain", label: "VHS Grain", min: 0, max: 2.0, step: 0.05, default: 0.25 },
        { uniform: "uScanlines", label: "Scanlines", min: 0, max: 2.0, step: 0.05, default: 0.00 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uStretch;
        uniform float uVStretch;
        uniform float uAspectStretch;
        uniform float uBarrel;
        uniform float uDiag;
        uniform float uWarp;
        uniform float uBleed;
        uniform float uGrain;
        uniform float uScanlines;

        void main() {
          vec2 uv = vTexCoord;
          vec2 texel = 1.0 / max(uResolution, vec2(1.0));

          // Granular stretch optics:
          // - uStretch (Anamorphic): shrinks uv.x to stretch horizontally (wide VHS)
          // - uVStretch (Vertical): shrinks uv.y to stretch vertically (tall hallways)
          // - uAspectStretch (-2..+2): negative stretches horizontally, positive vertically
          float xScale = mix(1.0, 0.76, clamp(uStretch, 0.0, 2.0));
          float yScale = mix(1.0, 0.76, clamp(uVStretch, 0.0, 2.0));
          float aspectClamped = clamp(uAspectStretch, -2.0, 2.0);
          if (aspectClamped < 0.0) {
            xScale *= mix(1.0, 0.76, -aspectClamped);
          } else if (aspectClamped > 0.0) {
            yScale *= mix(1.0, 0.76, aspectClamped);
          }
          uv.x = (uv.x - 0.5) * max(0.32, xScale) + 0.5;
          uv.y = (uv.y - 0.5) * max(0.32, yScale) + 0.5;

          vec2 centered = uv - 0.5;
          float r2 = dot(centered, centered);
          float diagClamped = clamp(uDiag, -2.0, 2.0);
          float absDiag = abs(diagClamped);
          float overscan = max(0.55, 1.0 - (0.06 * clamp(uBarrel, 0.0, 2.0) + 0.025 * clamp(uWarp, 0.0, 2.5) + 0.12 * absDiag));

          // Uncanny diagonal affine shear + non-Euclidean corner pull
          vec2 skewed = centered;
          skewed.x += centered.y * 0.10 * diagClamped;
          skewed.y += centered.x * 0.07 * diagClamped;
          float diagAxis = centered.x * centered.y;
          skewed += vec2(centered.y, centered.x) * (0.22 * diagClamped * r2) + vec2(0.08 * diagClamped * diagAxis);

          uv = 0.5 + skewed * overscan * (1.0 + 0.32 * uBarrel * r2);

          float warpAmt = max(uWarp, 0.0);
          float edgeMask = 0.0;
          if (warpAmt > 0.001) {
            float jellyX = sin(uv.y * 5.5 + uTime * 2.4) * cos(uv.x * 3.2 - uTime * 1.5) * 0.014 * warpAmt;
            float jellyY = cos(uv.x * 4.5 + uTime * 1.9) * sin(uv.y * 3.8 + uTime * 1.3) * 0.010 * warpAmt;
            uv += vec2(jellyX, jellyY);

            float slowWave = sin(uv.y * 32.0 + uTime * 6.0) * 0.0022 * warpAmt;
            float lineJitter = (noise1D(uv.y * 260.0 + uTime * 35.0) - 0.5) * 0.0024 * warpAmt;
            uv.x += slowWave + lineJitter;

            edgeMask = (1.0 - smoothstep(0.0, 0.022, vTexCoord.x)) * min(1.0, warpAmt * 1.5);
            if (edgeMask > 0.0) {
              float edgeTear = sin(vTexCoord.y * 95.0 + uTime * 16.0) * 0.015 + 0.012;
              uv.x += edgeMask * edgeTear * warpAmt;
            }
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
          if (edgeMask > 0.0) {
            color = mix(color, color * vec3(0.85, 0.98, 1.15) + vec3(0.04), edgeMask * 0.55);
          }

          if (uScanlines > 0.001) {
            color -= sin(vTexCoord.y * 540.0) * 0.028 * uScanlines;
          }
          if (uGrain > 0.001) {
            color += (hash(vTexCoord * vec2(640.0, 480.0) + fract(uTime * 60.0) * 100.0) - 0.5) * 0.085 * uGrain;
          }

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
      category: "liminal",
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

          vec2 ripple = vec2(
            sin(uv.y * 14.0 + uTime * 1.4),
            cos(uv.x * 12.0 - uTime * 1.1)
          ) * 0.0018 * uCaustic;
          vec2 ruv = clamp(uv + ripple, vec2(0.001), vec2(0.999));

          vec3 base = sampleField(ruv).rgb;
          vec3 blur = (
            sampleField(clamp(ruv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
            sampleField(clamp(ruv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
          ) * 0.25;

          float c1 = sin(uv.x * 26.0 + sin(uv.y * 16.0 + uTime * 1.7) * 1.6 + uTime * 1.2);
          float c2 = cos(uv.y * 22.0 - cos(uv.x * 18.0 - uTime * 1.4) * 1.5 - uTime * 1.0);
          float causticPattern = pow(max(0.0, (c1 * c2) * 0.5 + 0.5), 4.0);
          float brightMask = smoothstep(0.25, 0.85, lumaOf(base));

          vec3 highlights = max(blur - 0.48, 0.0) * 1.45 * uGlow;
          vec3 color = base + highlights * vec3(0.76, 1.06, 1.12);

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
      category: "liminal",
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

          luma -= sin(vTexCoord.y * 360.0) * 0.022;
          luma += (hash(vTexCoord * vec2(480.0, 360.0) + fract(uTime * 45.0) * 90.0) - 0.5) * 0.16 * uNoise;

          vec3 mono = vec3(luma);
          vec3 phosphor = vec3(luma * 0.72, luma * 1.12, luma * 0.78);
          vec3 color = mix(mono, phosphor, uTint);

          color *= clamp(1.0 - r2 * 0.65, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    analoghorror: {
      name: "Analog Horror",
      shortName: "Horror",
      code: "ANL-96",
      category: "liminal",
      description: "Crushed broadcast contrast, VHS tracking snow dropouts, cold dread teal & dark aura.",
      controls: [
        { uniform: "uDread", label: "Shadow Crush", min: 0.8, max: 2.4, step: 0.05, default: 1.55 },
        { uniform: "uDropout", label: "Tracking Dropouts", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uNoise", label: "Broadcast Static", min: 0, max: 2.0, step: 0.05, default: 1.1 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uDread;
        uniform float uDropout;
        uniform float uNoise;

        void main() {
          vec2 uv = vTexCoord;

          // Erratic horizontal VHS tracking tear band
          float bandPos = fract(uTime * 0.17 + sin(uTime * 0.7) * 0.15);
          float bandMask = smoothstep(0.06, 0.0, abs(uv.y - bandPos));
          float tear = (noise1D(uv.y * 180.0 + uTime * 55.0) - 0.5) * 0.04 * bandMask * uDropout;
          uv.x = clamp(uv.x + tear, 0.001, 0.999);

          float ca = 0.004 * (1.0 + bandMask * 2.5);
          float r = sampleField(clamp(uv + vec2(ca, 0.0), 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - vec2(ca, 0.0), 0.001, 0.999)).b;
          vec3 col = vec3(r, g, b);

          // Cold desaturated broadcast horror grade + harsh crushed shadows
          float lum = lumaOf(col);
          col = mix(vec3(lum), col, 0.34);
          col = (col - 0.44) * uDread + 0.40;
          col = max(col, vec3(0.0));
          col *= vec3(0.86, 0.97, 0.98);

          // White horizontal tape dropout flecks inside the tracking band
          float fleck = step(0.965 - 0.05 * bandMask, hash(vec2(floor(uv.x * 110.0), floor(uv.y * 240.0) + floor(uTime * 30.0))));
          col = mix(col, vec3(0.92), fleck * bandMask * clamp(uDropout, 0.0, 1.0));

          // Heavy CRT scanlines + film static
          col -= sin(vTexCoord.y * 420.0) * 0.055;
          col += (hash(vTexCoord * vec2(520.0, 390.0) + fract(uTime * 60.0) * 120.0) - 0.5) * 0.14 * uNoise;

          vec2 vc = vTexCoord - 0.5;
          col *= clamp(1.0 - dot(vc, vc) * 1.15, 0.0, 1.0);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    },

    deadchannel: {
      name: "Signal Static",
      shortName: "Static",
      code: "CHN-03",
      category: "liminal",
      description: "Snow-heavy RF interference, horizontal sync-hold drift, ghosted echo & tracking bars.",
      controls: [
        { uniform: "uStatic", label: "RF Snow", min: 0.1, max: 1.5, step: 0.05, default: 0.65 },
        { uniform: "uGhost", label: "Signal Ghosting", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uDrift", label: "Sync Drift", min: 0, max: 2.0, step: 0.05, default: 0.8 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uStatic;
        uniform float uGhost;
        uniform float uDrift;

        void main() {
          vec2 uv = vTexCoord;

          // Horizontal sync-hold jitter
          float syncJitter = (noise1D(uv.y * 90.0 + uTime * 42.0) - 0.5) * 0.022 * uDrift;
          float roll = fract(uv.y + sin(uTime * 0.9) * 0.02 * uDrift);
          vec2 suv = vec2(clamp(uv.x + syncJitter, 0.001, 0.999), clamp(roll, 0.001, 0.999));

          vec3 mainSig = sampleField(suv).rgb;
          vec3 ghostSig = sampleField(clamp(suv - vec2(0.035 * uGhost, 0.0), 0.001, 0.999)).rgb;
          vec3 color = mix(mainSig, (mainSig * 0.72 + ghostSig * 0.45), clamp(uGhost * 0.65, 0.0, 0.85));

          // Desaturated broadcast RF palette
          float lum = lumaOf(color);
          color = mix(vec3(lum), color, 0.55);

          // Rolling dark interference bar + heavy static snow
          float bar = smoothstep(0.11, 0.0, abs(fract(uv.y + uTime * 0.28) - 0.5));
          float snow = hash(vec2(floor(uv.x * 360.0), floor(uv.y * 270.0)) + fract(uTime * 59.94) * 173.0);
          float snowAmt = clamp(uStatic * (0.35 + bar * 0.55), 0.0, 0.92);

          color = mix(color, vec3(snow), snowAmt);
          color -= sin(uv.y * 480.0) * 0.045;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    bodycam: {
      name: "Bodycam / Dashcam",
      shortName: "Body",
      code: "BDC-12",
      category: "liminal",
      description: "Ultra-wide barrel lens, clipped streetlamp highlights, macro-compression & cool sensor tone.",
      controls: [
        { uniform: "uWide", label: "Wide Barrel Lens", min: 0, max: 2.0, step: 0.05, default: 1.25 },
        { uniform: "uClip", label: "Highlight Clip", min: 0.8, max: 2.0, step: 0.05, default: 1.35 },
        { uniform: "uBlock", label: "Bitrate Artifacts", min: 0, max: 1.5, step: 0.05, default: 0.65 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uWide;
        uniform float uClip;
        uniform float uBlock;

        void main() {
          vec2 c = vTexCoord - 0.5;
          float r2 = dot(c, c);
          float overscan = 1.0 - 0.09 * clamp(uWide, 0.0, 2.0);
          vec2 uv = 0.5 + c * overscan * (1.0 + 0.52 * uWide * r2);
          uv = clamp(uv, vec2(0.001), vec2(0.999));

          // Subtle low-bitrate macroblock quantization
          vec2 bGrid = vec2(120.0, 90.0);
          vec2 qUV = (floor(uv * bGrid) + 0.5) / bGrid;
          vec3 clean = sampleField(uv).rgb;
          vec3 blocky = sampleField(clamp(qUV, vec2(0.001), vec2(0.999))).rgb;
          vec3 color = mix(clean, blocky, clamp(uBlock * 0.42, 0.0, 0.7));

          // Harsh dynamic-range highlight clipping + cool overcast CMOS tint
          color = (color - 0.45) * uClip + 0.48;
          color = color * vec3(0.93, 0.98, 1.05);
          float lum = lumaOf(color);
          color = mix(vec3(lum), color, 0.78);

          // Digital sharpening halo + subtle CMOS ISO noise
          color += (hash(uv * vec2(640.0, 480.0) + fract(uTime * 30.0) * 60.0) - 0.5) * 0.055;
          color *= clamp(1.0 - r2 * 0.52, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    // =========================================================================
    // OPTICS & SENSORS
    // =========================================================================
    thermal: {
      name: "Thermal / FLIR",
      shortName: "FLIR",
      code: "FLR-09",
      category: "optics",
      description: "False-color ironbow heat vision mapping intensity from cold indigo to white-hot.",
      controls: [
        { uniform: "uGain", label: "Thermal Gain", min: 0.6, max: 2.2, step: 0.05, default: 1.25 },
        { uniform: "uBias", label: "Temp Offset", min: -0.3, max: 0.3, step: 0.02, default: 0.0 },
        { uniform: "uNoise", label: "Sensor Noise", min: 0, max: 1.5, step: 0.05, default: 0.4 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uGain;
        uniform float uBias;
        uniform float uNoise;

        vec3 ironbow(float t) {
          vec3 c0 = vec3(0.03, 0.02, 0.16);
          vec3 c1 = vec3(0.38, 0.05, 0.48);
          vec3 c2 = vec3(0.84, 0.16, 0.22);
          vec3 c3 = vec3(0.98, 0.64, 0.08);
          vec3 c4 = vec3(1.00, 0.99, 0.88);
          if (t < 0.25) return mix(c0, c1, t / 0.25);
          if (t < 0.52) return mix(c1, c2, (t - 0.25) / 0.27);
          if (t < 0.80) return mix(c2, c3, (t - 0.52) / 0.28);
          return mix(c3, c4, (t - 0.80) / 0.20);
        }

        void main() {
          vec2 uv = vTexCoord;
          // Slight thermal microbolometer softness
          vec2 t = (1.0 / max(uResolution, vec2(1.0))) * 2.0;
          vec3 s = (
            sampleField(uv).rgb * 2.0 +
            sampleField(clamp(uv + vec2(t.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(t.x, 0.0), 0.001, 0.999)).rgb
          ) * 0.25;

          float heat = clamp((lumaOf(s) - 0.5) * uGain + 0.5 + uBias, 0.0, 1.0);
          heat += (hash(uv * vec2(320.0, 240.0) + fract(uTime * 30.0) * 90.0) - 0.5) * 0.06 * uNoise;
          vec3 color = ironbow(clamp(heat, 0.0, 1.0));
          color -= sin(uv.y * 320.0) * 0.008;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    nightvision: {
      name: "Night Vision Gen-1",
      shortName: "NVG",
      code: "NVG-01",
      category: "optics",
      description: "Circular intensifier tube, amplified phosphor green glow & high-ISO photon scintillation.",
      controls: [
        { uniform: "uGain", label: "Light Gain", min: 0.8, max: 2.8, step: 0.05, default: 1.65 },
        { uniform: "uScint", label: "Photon Snow", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uTube", label: "Tube Vignette", min: 0, max: 1.5, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uGain;
        uniform float uScint;
        uniform float uTube;

        void main() {
          vec2 uv = vTexCoord;
          vec2 c = uv - 0.5;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 ac = vec2(c.x * aspect, c.y);
          float dist = length(ac);

          // Gen-1 tube edge pincushion distortion
          vec2 duv = clamp(0.5 + c * (1.0 + 0.22 * dot(c, c)), vec2(0.001), vec2(0.999));

          vec2 tx = (1.0 / max(uResolution, vec2(1.0))) * 5.0;
          float baseL = lumaOf(sampleField(duv).rgb);
          float blurL = (
            lumaOf(sampleField(clamp(duv + vec2(tx.x, 0.0), 0.001, 0.999)).rgb) +
            lumaOf(sampleField(clamp(duv - vec2(tx.x, 0.0), 0.001, 0.999)).rgb) +
            lumaOf(sampleField(clamp(duv + vec2(0.0, tx.y), 0.001, 0.999)).rgb) +
            lumaOf(sampleField(clamp(duv - vec2(0.0, tx.y), 0.001, 0.999)).rgb)
          ) * 0.25;

          float amp = clamp(pow(baseL, 0.82) * uGain + max(blurL - 0.45, 0.0) * 1.15, 0.0, 1.25);

          // Photon scintillation snow + fine scanlines
          float n = (hash(uv * vec2(520.0, 390.0) + fract(uTime * 59.94) * 110.0) - 0.5) * 0.24 * uScint;
          float spark = step(0.992, hash(uv * vec2(400.0, 300.0) + fract(uTime * 45.0) * 200.0)) * 0.35 * uScint;
          amp = clamp(amp + n + spark, 0.0, 1.2);

          vec3 color = vec3(amp * 0.20, amp * 1.08, amp * 0.28);
          color += vec3(0.45, 0.55, 0.45) * max(amp - 0.92, 0.0);

          // Circular intensifier optics mask
          float tubeMask = 1.0 - smoothstep(0.44, 0.66, dist * uTube);
          color *= mix(1.0, tubeMask, clamp(uTube, 0.0, 1.0));
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    aerochrome: {
      name: "Infrared Aerochrome",
      shortName: "IR-72",
      code: "IRF-72",
      category: "optics",
      description: "Surreal Kodak Aerochrome infrared film: turns greens vivid crimson-pink against deep skies.",
      controls: [
        { uniform: "uShift", label: "Infrared Shift", min: 0.2, max: 1.5, step: 0.05, default: 1.0 },
        { uniform: "uContrast", label: "Film Contrast", min: 0.8, max: 1.8, step: 0.05, default: 1.2 },
        { uniform: "uGrain", label: "E-6 Slide Grain", min: 0, max: 1.5, step: 0.05, default: 0.45 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uShift;
        uniform float uContrast;
        uniform float uGrain;

        void main() {
          vec2 uv = vTexCoord;
          vec3 src = sampleField(uv).rgb;

          // False-color Aerochrome channel remap: green foliage -> crimson/pink, blues -> deep indigo
          float foliage = clamp((src.g - (src.r + src.b) * 0.46) * 2.8, 0.0, 1.0);
          vec3 ir = vec3(
            clamp(src.g * 1.18 + src.r * 0.25, 0.0, 1.0),
            clamp(src.r * 0.65 + src.b * 0.28, 0.0, 1.0),
            clamp(src.b * 0.92 + src.r * 0.16, 0.0, 1.0)
          );
          ir = mix(ir, vec3(0.98, 0.18, 0.36) * (0.45 + src.g * 0.75), foliage * 0.72);

          vec3 color = mix(src, ir, clamp(uShift, 0.0, 1.0));
          color = (color - 0.48) * uContrast + 0.50;
          color += (hash(uv * 560.0 + fract(uTime * 24.0) * 60.0) - 0.5) * 0.06 * uGrain;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    wireframe: {
      name: "Wireframe",
      shortName: "Wire",
      code: "WIR-3D",
      category: "optics",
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

          float tl = lumaOf(sampleField(clamp(uv + vec2(-t.x, -t.y), 0.001, 0.999)).rgb);
          float tc = lumaOf(sampleField(clamp(uv + vec2( 0.0, -t.y), 0.001, 0.999)).rgb);
          float tr = lumaOf(sampleField(clamp(uv + vec2( t.x, -t.y), 0.001, 0.999)).rgb);
          float ml = lumaOf(sampleField(clamp(uv + vec2(-t.x,  0.0), 0.001, 0.999)).rgb);
          float mr = lumaOf(sampleField(clamp(uv + vec2( t.x,  0.0), 0.001, 0.999)).rgb);
          float bl = lumaOf(sampleField(clamp(uv + vec2(-t.x,  t.y), 0.001, 0.999)).rgb);
          float bc = lumaOf(sampleField(clamp(uv + vec2( 0.0,  t.y), 0.001, 0.999)).rgb);
          float br = lumaOf(sampleField(clamp(uv + vec2( t.x,  t.y), 0.001, 0.999)).rgb);

          float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
          float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
          float mag = sqrt(gx * gx + gy * gy) * uEdge;

          float wire = smoothstep(0.16, 0.62, mag);
          float halo = smoothstep(0.08, 0.55, mag) * 0.35 * uGlow;

          vec2 gridCoord = abs(fract(uv * vec2(24.0, 18.0) - 0.5) - 0.5);
          float gridLine = 1.0 - smoothstep(0.0, 0.035, min(gridCoord.x, gridCoord.y));

          vec3 bg = vec3(0.02, 0.03, 0.045) + uWireColor * gridLine * 0.07 + sampleField(uv).rgb * uMix;
          vec3 lineCol = uWireColor * (wire * 1.15 + halo) + vec3(0.35) * pow(wire, 3.0);
          gl_FragColor = vec4(clamp(bg + lineCol, 0.0, 1.0), 1.0);
        }
      `
    },

    // =========================================================================
    // RETRO HARDWARE & 90s / 2000s TECH
    // =========================================================================
    gameboy: {
      name: "Game Boy Camera",
      shortName: "GBC",
      code: "GBC-98",
      category: "retro",
      description: "Chunky 128px handheld sensor with 4-shade DMG olive LCD palette, Bayer dither & pixel grid.",
      controls: [
        { uniform: "uPixels", label: "LCD Resolution", min: 64.0, max: 200.0, step: 8.0, default: 128.0 },
        { uniform: "uDither", label: "4×4 Dither", min: 0, max: 1.5, step: 0.05, default: 0.9 },
        { uniform: "uGrid", label: "LCD Pixel Grid", min: 0, max: 1.0, step: 0.05, default: 0.35 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uPixels;
        uniform float uDither;
        uniform float uGrid;

        vec3 gbPalette(float idx) {
          if (idx < 0.5) return vec3(0.059, 0.220, 0.059); // #0f380f
          if (idx < 1.5) return vec3(0.188, 0.384, 0.188); // #306230
          if (idx < 2.5) return vec3(0.545, 0.675, 0.059); // #8bac0f
          return vec3(0.608, 0.737, 0.059);                // #9bbc0f
        }

        void main() {
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 res = vec2(uPixels, floor(uPixels / max(aspect, 0.35)));
          vec2 pixCoord = floor(vTexCoord * res);
          vec2 cellUV = (pixCoord + 0.5) / res;
          vec2 sub = fract(vTexCoord * res);

          float lum = lumaOf(sampleField(clamp(cellUV, vec2(0.001), vec2(0.999))).rgb);
          float d = (bayer4(pixCoord) - 0.5) * 0.32 * uDither;
          float shade = floor(clamp(lum + d, 0.0, 0.999) * 4.0);
          vec3 color = gbPalette(shade);

          // Subtle LCD matrix subpixel border
          float gap = step(0.1, sub.x) * step(0.1, sub.y);
          color *= mix(1.0 - 0.28 * uGrid, 1.0, gap);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    psx: {
      name: "PS1 / Low-Bit",
      shortName: "PS1",
      code: "PSX-95",
      category: "retro",
      description: "Late-90s 32-bit console vibe: low-res pixelation, 5-bit RGB posterization & Bayer dithering.",
      controls: [
        { uniform: "uRes", label: "Pixel Width", min: 120.0, max: 360.0, step: 16.0, default: 240.0 },
        { uniform: "uDepth", label: "Color Steps", min: 4.0, max: 24.0, step: 1.0, default: 10.0 },
        { uniform: "uDither", label: "Ordered Dither", min: 0, max: 1.5, step: 0.05, default: 0.85 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uRes;
        uniform float uDepth;
        uniform float uDither;

        void main() {
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 grid = vec2(uRes, floor(uRes / max(aspect, 0.35)));
          vec2 pix = floor(vTexCoord * grid);
          vec2 puv = clamp((pix + 0.5) / grid, vec2(0.001), vec2(0.999));

          vec3 col = sampleField(puv).rgb;
          float d = (bayer4(pix) - 0.5) * (1.0 / max(uDepth, 2.0)) * uDither;
          col = floor(clamp(col + d, 0.0, 1.0) * uDepth + 0.5) / uDepth;

          // Subtle CRT scanline sheen
          col -= sin(vTexCoord.y * 360.0) * 0.010;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    },

    flipphone: {
      name: "2000s Flip Phone",
      shortName: "VGA",
      code: "VGA-04",
      category: "retro",
      description: "Soft 0.3MP VGA flip-phone sensor with blown highlights, purple/green fringing & macroblocks.",
      controls: [
        { uniform: "uSoft", label: "VGA Softness", min: 0.5, max: 2.0, step: 0.05, default: 1.1 },
        { uniform: "uFringe", label: "Cheap Lens Fringe", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uCompress", label: "3GP Blockiness", min: 0, max: 1.5, step: 0.05, default: 0.75 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uSoft;
        uniform float uFringe;
        uniform float uCompress;

        void main() {
          vec2 uv = vTexCoord;
          vec2 vga = vec2(220.0, 165.0) / max(uSoft * 0.8, 0.5);
          vec2 quv = clamp((floor(uv * vga) + 0.5) / vga, vec2(0.001), vec2(0.999));

          // Purple/green vertical & horizontal CMOS fringing
          float fShift = 0.0045 * uFringe;
          float r = sampleField(clamp(quv + vec2(fShift, -fShift * 0.5), 0.001, 0.999)).r;
          float g = sampleField(quv).g;
          float b = sampleField(clamp(quv - vec2(fShift, fShift * 0.5), 0.001, 0.999)).b;
          vec3 col = vec3(r, g, b);

          // 3GP/JPEG macroblock quantization
          vec2 macro = clamp((floor(uv * vec2(72.0, 54.0)) + 0.5) / vec2(72.0, 54.0), vec2(0.001), vec2(0.999));
          col = mix(col, sampleField(macro).rgb, clamp(uCompress * 0.35, 0.0, 0.6));

          // Blown highlights & washed 2004 color curve
          col = pow(clamp(col, 0.0, 1.0), vec3(0.92)) * vec3(1.03, 1.02, 0.95) + vec3(0.03);
          col += max(col - 0.72, 0.0) * 0.7;
          col = floor(clamp(col, 0.0, 1.0) * 28.0 + 0.5) / 28.0;
          col += (hash(uv * 320.0 + fract(uTime * 15.0) * 40.0) - 0.5) * 0.05;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    },

    crt: {
      name: "CRT Shadow Mask",
      shortName: "CRT",
      code: "CRT-88",
      category: "retro",
      description: "Curved Trinitron tube glass, RGB phosphor aperture-grille subpixels & warm tube glow.",
      controls: [
        { uniform: "uCurve", label: "Tube Curvature", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uMask", label: "RGB Phosphor Mask", min: 0, max: 1.5, step: 0.05, default: 0.9 },
        { uniform: "uGlow", label: "Tube Glow", min: 0, max: 1.5, step: 0.05, default: 0.8 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uCurve;
        uniform float uMask;
        uniform float uGlow;

        void main() {
          vec2 c = vTexCoord * 2.0 - 1.0;
          vec2 offset = abs(c.yx) / vec2(4.2, 3.6);
          c = c + c * offset * offset * uCurve;
          vec2 uv = c * 0.5 + 0.5;

          // Curved black CRT bezel outside tube glass
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
            gl_FragColor = vec4(0.015, 0.018, 0.022, 1.0);
            return;
          }

          vec3 col = sampleField(clamp(uv, vec2(0.001), vec2(0.999))).rgb;

          // RGB aperture-grille vertical phosphor triads
          float triad = mod(floor(gl_FragCoord.x), 3.0);
          vec3 maskVec = triad < 0.5 ? vec3(1.18, 0.82, 0.82)
                       : triad < 1.5 ? vec3(0.82, 1.18, 0.82)
                       :               vec3(0.82, 0.82, 1.18);
          col *= mix(vec3(1.0), maskVec, clamp(uMask * 0.7, 0.0, 1.0));

          // Crisp CRT horizontal scanlines + subtle bloom lift
          float scan = 0.88 + 0.12 * sin(uv.y * 480.0 * 3.14159);
          col = col * scan + max(col - 0.55, 0.0) * 0.35 * uGlow;

          // Soft bezel corner shadow
          vec2 edge = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - uv);
          col *= edge.x * edge.y;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    },

    ascii: {
      name: "ASCII",
      shortName: "ASCII",
      code: "ASC-80",
      category: "retro",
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

        float asciiGlyph(float level, vec2 p) {
          float x = floor(p.x * 5.0);
          float y = floor(p.y * 5.0);
          if (x < 0.5 || x > 3.5 || y < 0.5 || y > 3.5) {
            if (level < 6.5) return 0.0;
          }
          if (level < 0.5) return 0.0;
          if (level < 1.5) return (abs(x - 2.0) < 0.5 && abs(y - 3.0) < 0.5) ? 1.0 : 0.0;
          if (level < 2.5) return (abs(x - 2.0) < 0.5 && (abs(y - 1.0) < 0.5 || abs(y - 3.0) < 0.5)) ? 1.0 : 0.0;
          if (level < 3.5) return (abs(y - 2.0) < 0.5 && x >= 1.0 && x <= 3.0) ? 1.0 : 0.0;
          if (level < 4.5) return ((abs(x - 2.0) < 0.5 && y >= 1.0 && y <= 3.0) || (abs(y - 2.0) < 0.5 && x >= 1.0 && x <= 3.0)) ? 1.0 : 0.0;
          if (level < 5.5) return (abs(x - y) < 0.5 || abs((4.0 - x) - y) < 0.5) ? 1.0 : 0.0;
          if (level < 6.5) return (abs(x - 1.0) < 0.5 || abs(x - 3.0) < 0.5 || abs(y - 1.0) < 0.5 || abs(y - 3.0) < 0.5) ? 1.0 : 0.0;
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

    truebw: {
      name: "True Black & White",
      shortName: "1-Bit",
      code: "1BT-00",
      category: "retro",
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

    // =========================================================================
    // INTERNET AESTHETICS & ARTISTIC
    // =========================================================================
    dreamcore: {
      name: "Dreamcore Halation",
      shortName: "Dream",
      code: "REM-09",
      category: "aesthetic",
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
      category: "aesthetic",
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

          float lum = lumaOf(base);
          vec3 color = mix(vec3(lum), base, uVibrance);
          color = color * vec3(0.95, 1.06, 1.12) + vec3(0.0, 0.02, 0.035);

          vec3 bloom = max(blur - 0.50, 0.0) * 1.45 * uBloom;
          color += bloom * vec3(0.88, 1.04, 1.14);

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
      category: "aesthetic",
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

          float lum = lumaOf(base);
          float redness = clamp((base.r - max(base.g, base.b)) * 2.4, 0.0, 1.0);
          vec3 muted = mix(vec3(lum), base, mix(0.42, 1.05, redness));

          vec3 color = (muted - 0.48) * uContrast + 0.50;
          color = max(color, vec3(0.0));

          float midHi = smoothstep(0.18, 0.85, lum);
          vec3 roseCast = color * vec3(1.09, 0.94, 1.03) + vec3(0.045, 0.008, 0.032) * midHi;
          color = mix(color, roseCast, clamp(uRose * 0.8, 0.0, 1.0));

          vec3 halo = max(blur - 0.52, 0.0) * 1.4 * uHalo;
          color += halo * vec3(1.08, 0.90, 1.00);

          vec2 vc = uv - 0.5;
          color *= clamp(1.0 - dot(vc, vc) * 0.55, 0.0, 1.0);
          color += (hash(uv * 540.0 + fract(uTime * 30.0) * 70.0) - 0.5) * 0.055 * uGrain;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    vaporwave: {
      name: "Vaporwave",
      shortName: "Vapor",
      code: "VPW-84",
      category: "aesthetic",
      description: "Sunset magenta-peach highlights, dreamy turquoise shadows, VHS chroma smear & warm glow.",
      controls: [
        { uniform: "uSunset", label: "Sunset Palette", min: 0.2, max: 1.5, step: 0.05, default: 1.0 },
        { uniform: "uSmear", label: "Chroma Smear", min: 0, max: 2.0, step: 0.05, default: 1.0 },
        { uniform: "uGlow", label: "Mallsoft Glow", min: 0, max: 2.0, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uSunset;
        uniform float uSmear;
        uniform float uGlow;

        void main() {
          vec2 uv = vTexCoord;
          float shift = 0.005 * uSmear;
          float r = sampleField(clamp(uv + vec2(shift, 0.0), 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - vec2(shift, 0.0), 0.001, 0.999)).b;
          vec3 base = vec3(r, g, b);

          float lum = lumaOf(base);
          vec3 tealShadow = vec3(0.06, 0.72, 0.80);
          vec3 pinkMid    = vec3(0.96, 0.34, 0.76);
          vec3 peachHi    = vec3(1.00, 0.80, 0.58);

          vec3 graded = mix(tealShadow * 0.38, pinkMid, smoothstep(0.18, 0.65, lum));
          graded = mix(graded, peachHi, smoothstep(0.68, 1.0, lum));

          vec3 color = mix(base, base * 0.5 + graded * 0.68, clamp(uSunset * 0.75, 0.0, 0.95));

          vec2 tx = (1.0 / max(uResolution, vec2(1.0))) * 7.0;
          vec3 blur = (
            sampleField(clamp(uv + vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, tx.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, tx.y), 0.001, 0.999)).rgb
          ) * 0.25;
          color += max(blur - 0.5, 0.0) * vec3(1.12, 0.68, 1.05) * 1.15 * uGlow;
          color -= sin(uv.y * 420.0) * 0.010;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    weirdcore: {
      name: "Weirdcore",
      shortName: "Weird",
      code: "WRD-??",
      category: "aesthetic",
      description: "Uncanny oversaturated primaries, harsh JPEG unsharp halos, eerie drift & flat lifted darks.",
      controls: [
        { uniform: "uUncanny", label: "Oversaturation", min: 0.8, max: 2.6, step: 0.05, default: 1.75 },
        { uniform: "uSharpen", label: "Jagged Halo", min: 0, max: 2.5, step: 0.05, default: 1.3 },
        { uniform: "uWarp", label: "Uncanny Drift", min: 0, max: 2.0, step: 0.05, default: 0.8 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uUncanny;
        uniform float uSharpen;
        uniform float uWarp;

        void main() {
          vec2 uv = vTexCoord;
          uv += vec2(
            sin(uv.y * 9.0 + uTime * 1.6),
            cos(uv.x * 7.5 - uTime * 1.3)
          ) * 0.006 * uWarp;
          uv = clamp(uv, vec2(0.001), vec2(0.999));

          vec2 tx = (1.0 / max(uResolution, vec2(1.0))) * 2.5;
          vec3 center = sampleField(uv).rgb;
          vec3 avg = (
            sampleField(clamp(uv + vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, tx.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, tx.y), 0.001, 0.999)).rgb
          ) * 0.25;

          // Aggressive unsharp-mask ringing + oversaturated uncanny primaries
          vec3 color = center + (center - avg) * 1.8 * uSharpen;
          float lum = lumaOf(color);
          color = mix(vec3(lum), color, uUncanny);

          // Subtle flat lifted shadow + mild JPEG posterization
          color = color * 0.94 + vec3(0.045, 0.04, 0.05);
          color = floor(clamp(color, 0.0, 1.0) * 24.0 + 0.5) / 24.0;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    y2kchrome: {
      name: "Y2K Chrome",
      shortName: "Y2K",
      code: "Y2K-00",
      category: "aesthetic",
      description: "Metallic liquid-silver highlights, icy cyan-lilac bloom & 2000s music-video fisheye.",
      controls: [
        { uniform: "uChrome", label: "Liquid Chrome", min: 0.2, max: 1.8, step: 0.05, default: 1.1 },
        { uniform: "uFisheye", label: "Video Fisheye", min: 0, max: 2.0, step: 0.05, default: 0.95 },
        { uniform: "uSpecular", label: "Icy Specular", min: 0, max: 2.0, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uChrome;
        uniform float uFisheye;
        uniform float uSpecular;

        void main() {
          vec2 c = vTexCoord - 0.5;
          float r2 = dot(c, c);
          float overscan = 1.0 - 0.08 * clamp(uFisheye, 0.0, 2.0);
          vec2 uv = clamp(0.5 + c * overscan * (1.0 + 0.45 * uFisheye * r2), vec2(0.001), vec2(0.999));

          vec3 base = sampleField(uv).rgb;
          float lum = lumaOf(base);

          // Metallic silver-blue solarized reflection curve
          float metal = 0.5 + 0.5 * sin((lum * 2.4 - 0.6) * 3.14159);
          vec3 silver = mix(vec3(0.08, 0.12, 0.22), vec3(0.84, 0.94, 1.0), smoothstep(0.15, 0.85, lum));
          silver += vec3(0.76, 0.72, 1.0) * pow(metal, 3.0) * 0.35;

          vec3 color = mix(base, silver * 0.78 + base * 0.32, clamp(uChrome * 0.65, 0.0, 0.95));
          color = (color - 0.48) * 1.25 + 0.50;

          // Icy cyan-lilac highlight bloom
          vec2 tx = (1.0 / max(uResolution, vec2(1.0))) * 6.0;
          vec3 blur = (
            sampleField(clamp(uv + vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(tx.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv + vec2(0.0, tx.y), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(0.0, tx.y), 0.001, 0.999)).rgb
          ) * 0.25;
          color += max(blur - 0.56, 0.0) * vec3(0.85, 0.96, 1.22) * 1.5 * uSpecular;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    cyberpunk: {
      name: "Cyber Punk",
      shortName: "Cyber",
      code: "CPK-77",
      category: "aesthetic",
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

          float band = floor(uv.y * 28.0);
          float sliceNoise = hash(vec2(band, floor(uTime * 10.0)));
          float sliceShift = step(0.92, sliceNoise) * (sliceNoise - 0.92) * 0.25 * uGlitch;
          uv.x = clamp(uv.x + sliceShift, 0.001, 0.999);

          float ca = 0.0055 * uGlitch;
          float r = sampleField(clamp(uv + vec2(ca, 0.0), 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - vec2(ca, 0.0), 0.001, 0.999)).b;
          vec3 base = vec3(r, g, b);

          float lum = lumaOf(base);
          vec3 shadowTint = vec3(0.04, 0.88, 1.0);
          vec3 midTint = vec3(0.95, 0.12, 0.68);
          vec3 hiTint = vec3(1.0, 0.85, 0.35);
          vec3 duo = mix(shadowTint * 0.32, midTint, smoothstep(0.15, 0.68, lum));
          duo = mix(duo, hiTint, smoothstep(0.76, 1.0, lum));

          vec3 color = mix(base, base * 0.55 + duo * (0.65 + lum * 0.65), clamp(uNeon * 0.72, 0.0, 1.0));

          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * 5.0;
          vec3 glowSample = (
            sampleField(clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
            sampleField(clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb
          ) * 0.5;
          color += max(glowSample - 0.55, 0.0) * vec3(1.15, 0.35, 1.2) * 1.2 * uBloom;
          color -= sin(vTexCoord.y * 420.0) * 0.016 * uBloom;

          vec2 vc = vTexCoord - 0.5;
          color *= clamp(1.0 - dot(vc, vc) * 0.42, 0.0, 1.0);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    halftone: {
      name: "Halftone Manga",
      shortName: "Manga",
      code: "MNG-07",
      category: "aesthetic",
      description: "Rotated Ben-Day comic & manga screentone dots with custom ink color and paper contrast.",
      controls: [
        { uniform: "uDots", label: "Dot Density", min: 45.0, max: 140.0, step: 5.0, default: 85.0 },
        { uniform: "uInkColor", label: "Ink Color", type: "color", default: "#14161c" },
        { uniform: "uColorMix", label: "Comic Color Mix", min: 0, max: 1.0, step: 0.05, default: 0.15 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uDots;
        uniform vec3 uInkColor;
        uniform float uColorMix;

        void main() {
          vec2 uv = vTexCoord;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 p = vec2(uv.x * aspect, uv.y) * uDots;

          // 45-degree rotated classic screentone grid
          float s = 0.70710678;
          vec2 rot = vec2(p.x * s - p.y * s, p.x * s + p.y * s);
          vec2 cell = fract(rot) - 0.5;

          vec3 tex = sampleField(uv).rgb;
          float lum = clamp(lumaOf(tex), 0.0, 1.0);

          // Darker areas produce larger ink dots
          float radius = sqrt(1.0 - lum) * 0.62;
          float dotMask = 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(cell));

          vec3 paper = mix(vec3(0.96, 0.94, 0.89), tex * 1.15, uColorMix);
          vec3 ink = mix(uInkColor, tex * 0.25, uColorMix * 0.5);
          vec3 color = mix(paper, ink, dotMask);
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    solarize: {
      name: "Solarize / Acid",
      shortName: "Acid",
      code: "SLR-68",
      category: "aesthetic",
      description: "Sabattier darkroom solarization inverting bright tones into electric iridescent halos.",
      controls: [
        { uniform: "uFold", label: "Solarize Fold", min: 0.25, max: 0.85, step: 0.02, default: 0.52 },
        { uniform: "uAcid", label: "Iridescent Shift", min: 0, max: 2.0, step: 0.05, default: 1.1 },
        { uniform: "uContrast", label: "Punch", min: 0.8, max: 1.8, step: 0.05, default: 1.25 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uFold;
        uniform float uAcid;
        uniform float uContrast;

        void main() {
          vec3 src = sampleField(vTexCoord).rgb;

          // Sabattier tone fold per channel
          vec3 sol = 1.0 - abs(src - uFold) / max(uFold, 1.0 - uFold);
          sol = 1.0 - sol;

          // Iridescent harmonic hue shimmer
          float lum = lumaOf(src);
          vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (lum * 1.35 + vec3(0.0, 0.33, 0.67) + uTime * 0.08));
          vec3 color = mix(sol, sol * 0.55 + rainbow * 0.62, clamp(uAcid * 0.45, 0.0, 0.85));
          color = (color - 0.48) * uContrast + 0.50;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    kaleidoscope: {
      name: "Liminal Mirror",
      shortName: "Mirror",
      code: "MIR-08",
      category: "aesthetic",
      description: "Architectural corridor mirror symmetry & hypnotic multi-slice kaleidoscope optics.",
      controls: [
        { uniform: "uSlices", label: "Symmetry Slices", min: 2.0, max: 10.0, step: 1.0, default: 2.0 },
        { uniform: "uSpin", label: "Slow Drift", min: 0, max: 1.0, step: 0.05, default: 0.15 },
        { uniform: "uZoomIn", label: "Mirror Zoom", min: 0.7, max: 1.6, step: 0.05, default: 1.0 }
      ],
      fragmentShader: SHARED_GLSL_UTILS + `
        uniform float uSlices;
        uniform float uSpin;
        uniform float uZoomIn;

        void main() {
          vec2 uv = vTexCoord;

          if (uSlices < 2.5) {
            // Crisp architectural horizontal mirror corridor
            vec2 muv = vec2(abs(uv.x - 0.5) + 0.5, uv.y);
            muv = (muv - 0.5) / max(uZoomIn, 0.5) + 0.5;
            gl_FragColor = vec4(sampleField(clamp(muv, vec2(0.001), vec2(0.999))).rgb, 1.0);
            return;
          }

          vec2 c = uv - 0.5;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          c.x *= aspect;

          float r = length(c) / max(uZoomIn, 0.5);
          float a = atan(c.y, c.x) + uTime * 0.25 * uSpin;
          float seg = 6.2831853 / max(uSlices, 2.0);
          a = mod(a, seg);
          a = abs(a - seg * 0.5);

          vec2 kuv = vec2(cos(a) * r / max(aspect, 0.35), sin(a) * r) + 0.5;
          vec3 col = sampleField(clamp(kuv, vec2(0.001), vec2(0.999))).rgb;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `
    },

    monochrome: {
      name: "Monochrome",
      shortName: "Mono",
      code: "MNO-01",
      category: "aesthetic",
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

    duotone: {
      name: "Black & Color",
      shortName: "Color",
      code: "CLR-XX",
      category: "aesthetic",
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

          vec3 color = uTintColor * lum;
          color += vec3(0.22) * pow(lum, 4.0) * uTintColor;
          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
      `
    },

    raw: {
      name: "Clean Camera",
      shortName: "Clean",
      code: "RAW-01",
      category: "optics",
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

  window.LIMINA_FILTER_CATEGORIES = Object.freeze(FILTER_CATEGORIES);
  window.LIMINA_FILTERS = Object.freeze(FILTERS);
})();
