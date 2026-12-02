// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / GLSL
// ☆ File Name: js/filters.js
// ☆ Date: 2026-12-01
// ☆
// ☆ Description: Modular WebGL fragment shader registry for
// ☆              Limina Found Footage Camera Studio, with
// ☆              authentic NTSC 59.94i interlaced field sampling.
// ☆              Add new camera effects & uniform sliders here.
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

          float luma = dot(color, vec3(0.299, 0.587, 0.114));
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
          float luma = dot(tex, vec3(0.299, 0.587, 0.114));
          luma = (luma - 0.5) * uContrast + 0.52;

          // Rolling hum bar
          float humBar = smoothstep(0.18, 0.0, abs(fract(vTexCoord.y - uTime * 0.18) - 0.5));
          luma += humBar * 0.08;

          // Heavy interlaced scanlines + ISO noise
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

          // Radial chromatic dispersion
          vec2 caOffset = centered * dist * 0.018 * uPrism;
          float r = sampleField(clamp(uv + caOffset, 0.001, 0.999)).r;
          float g = sampleField(uv).g;
          float b = sampleField(clamp(uv - caOffset, 0.001, 0.999)).b;
          vec3 base = vec3(r, g, b);

          // 6-tap soft highlight bloom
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

          // Creamy lifted shadows & subtle film grain
          color = mix(color, color * vec3(1.05, 0.99, 1.02) + vec3(0.04, 0.03, 0.045), clamp(uPastel, 0.0, 1.0));
          color += (hash(uv * 500.0 + fract(uTime * 30.0) * 50.0) - 0.5) * 0.035;

          gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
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
