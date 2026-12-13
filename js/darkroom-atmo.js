// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / WebGL2 (GLSL ES 3.00)
// ☆ File Name: js/darkroom-atmo.js
// ☆ Date: 2026-12-13
// ☆
// ☆ Description: Shared Linear Half-Float (RGBA16F) WebGL2
// ☆              Atmospheric Post-Processing Engine for Limina
// ☆              Darkroom // 3D. Supports "7 AM" (Warm Backlit
// ☆              Dawn: Auto Sun Centroid, 84-tap IGN Crepuscular
// ☆              Rays, 6-Level Dual Kawase Orton Bloom, Joint-
// ☆              Bilateral FBM Ground Mist) and "Nocturne Mist"
// ☆              (CineStill 800T + Black Pro-Mist: Color-Preserving
// ☆              Halos, Separable Anamorphic Streaks, Tungsten
// ☆              Halation, Optical f/1.4 Softness & Midnight Teal).
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  const PRESET_DEFAULTS = {
    none: {
      version: 1,
      presetId: "none",
      enabled: false,
      bloomIntensity: 0.0,
      bloomRadius: 0.55,
      gradeStrength: 0.0,
      shadowFloor: 0.0,
      mistDensity: 0.0,
      dawnWarmth: 0.5,
      rayIntensity: 0.0,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: true,
      halationStrength: 0.0,
      lensSoftness: 0.0,
      neonPop: 0.0,
      passes: {
        rays: true,
        bloom: true,
        mist: true,
        halation: true,
        streaks: true,
        softness: true
      }
    },
    "7am": {
      version: 1,
      presetId: "7am",
      enabled: true,
      bloomIntensity: 0.58,
      bloomRadius: 0.68,
      gradeStrength: 0.64,
      shadowFloor: 0.42,
      mistDensity: 0.52,
      dawnWarmth: 0.68,
      rayIntensity: 0.62,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: true,
      halationStrength: 0.0,
      lensSoftness: 0.0,
      neonPop: 0.0,
      passes: {
        rays: true,
        bloom: true,
        mist: true,
        halation: false,
        streaks: false,
        softness: false
      }
    },
    "nocturne-mist": {
      version: 1,
      presetId: "nocturne-mist",
      enabled: true,
      bloomIntensity: 0.66,
      bloomRadius: 0.72,
      gradeStrength: 0.72,
      shadowFloor: 0.52,
      mistDensity: 0.0,
      dawnWarmth: 0.0,
      rayIntensity: 0.0,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: false,
      halationStrength: 0.68,
      lensSoftness: 0.46,
      neonPop: 0.0,
      passes: {
        rays: false,
        bloom: true,
        mist: false,
        halation: true,
        streaks: true,
        softness: true
      }
    },
    "3am": {
      version: 1,
      presetId: "3am",
      enabled: true,
      bloomIntensity: 0.78,
      bloomRadius: 0.76,
      gradeStrength: 0.78,
      shadowFloor: 0.64,
      mistDensity: 0.62,
      dawnWarmth: 0.0,
      rayIntensity: 0.0,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: false,
      halationStrength: 0.0,
      lensSoftness: 0.34,
      neonPop: 0.74,
      passes: {
        rays: false,
        bloom: true,
        mist: true,
        halation: false,
        streaks: false,
        softness: true
      }
    },
    "zero-g": {
      version: 1,
      presetId: "zero-g",
      enabled: true,
      bloomIntensity: 0.62,
      bloomRadius: 0.68,
      gradeStrength: 0.66,
      shadowFloor: 0.48,
      mistDensity: 0.0,
      dawnWarmth: 0.0,
      rayIntensity: 0.0,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: false,
      halationStrength: 0.0,
      lensSoftness: 0.44,
      neonPop: 0.68,
      passes: {
        rays: false,
        bloom: true,
        mist: false,
        halation: false,
        streaks: false,
        softness: true
      }
    },
    monsoon: {
      version: 1,
      presetId: "monsoon",
      enabled: true,
      bloomIntensity: 0.56,
      bloomRadius: 0.44,
      gradeStrength: 0.72,
      shadowFloor: 0.54,
      mistDensity: 0.28,
      dawnWarmth: 0.0,
      rayIntensity: 0.0,
      sunPosition: [0.5, 0.22],
      sunAutoDetected: true,
      sunVisible: false,
      halationStrength: 0.68,
      lensSoftness: 0.0,
      neonPop: 0.64,
      passes: {
        rays: false,
        bloom: true,
        mist: false,
        halation: false,
        streaks: true,
        softness: false
      }
    }
  };

  function cloneParams(p) {
    const validPreset =
      p.presetId === "7am" ||
      p.presetId === "nocturne-mist" ||
      p.presetId === "3am" ||
      p.presetId === "zero-g" ||
      p.presetId === "monsoon"
        ? p.presetId
        : "none";
    return {
      version: 1,
      presetId: validPreset,
      enabled: validPreset !== "none" ? Boolean(p.enabled !== false) : false,
      bloomIntensity: clamp01(p.bloomIntensity),
      bloomRadius: clamp01(p.bloomRadius),
      gradeStrength: clamp01(p.gradeStrength),
      shadowFloor: clamp01(p.shadowFloor),
      mistDensity: clamp01(p.mistDensity),
      dawnWarmth: clamp01(p.dawnWarmth),
      rayIntensity: clamp01(p.rayIntensity),
      sunPosition: [
        clampRange(Array.isArray(p.sunPosition) ? p.sunPosition[0] : 0.5, -0.60, 1.60),
        clampRange(Array.isArray(p.sunPosition) ? p.sunPosition[1] : 0.22, -0.60, 1.40)
      ],
      sunAutoDetected: p.sunAutoDetected !== false,
      sunVisible: p.sunVisible !== false,
      halationStrength: clamp01(p.halationStrength),
      lensSoftness: clamp01(p.lensSoftness),
      neonPop: p.neonPop !== undefined
        ? clamp01(p.neonPop)
        : (validPreset === "3am" ? 0.74 : validPreset === "zero-g" ? 0.68 : validPreset === "monsoon" ? 0.64 : 0.0),
      passes: {
        rays: p.passes ? p.passes.rays !== false : true,
        bloom: p.passes ? p.passes.bloom !== false : true,
        mist: p.passes ? p.passes.mist !== false : true,
        halation: p.passes ? p.passes.halation !== false : true,
        streaks: p.passes ? p.passes.streaks !== false : true,
        softness: p.passes ? p.passes.softness !== false : true
      }
    };
  }

  function clamp01(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
  }

  function clampRange(v, lo, hi) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : (lo + hi) * 0.5;
  }

  function createDefaultParams(presetId = "none") {
    const base = PRESET_DEFAULTS[presetId] || PRESET_DEFAULTS.none;
    return cloneParams(base);
  }

  // =========================================================================
  // GLSL ES 3.00 SHADERS (LINEAR HALF-FLOAT RENDER GRAPH)
  // =========================================================================
  const VS_QUAD = `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 a_pos;
    out vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Pass 0: Exact piecewise sRGB -> Linear with single Y-flip into upright FBO space
  const FS_LINEARIZE = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_source;

    vec3 srgbToLinear(vec3 c) {
      vec3 lo = c / 12.92;
      vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
      return mix(lo, hi, step(vec3(0.04045), c));
    }

    void main() {
      vec2 srcUv = vec2(v_uv.x, 1.0 - v_uv.y);
      vec3 srgb = clamp(texture(u_source, srcUv).rgb, 0.0, 1.0);
      vec3 lin = srgbToLinear(srgb);
      float luma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
      fragColor = vec4(lin, luma);
    }
  `;

  // Pass 1: Soft-Knee Luminance Extract (preserves saturated light cores in .rgb, mask in .a)
  const FS_EXTRACT = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_linearTex;
    uniform float u_threshold;
    uniform float u_knee;
    uniform int u_mode; // 1 = 7 AM, 2 = Nocturne Mist, 3 = 3 AM Deep Fog, 4 = ZERO-G, 5 = MONSOON

    void main() {
      vec3 lin = texture(u_linearTex, v_uv).rgb;
      float luma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
      float peak = max(lin.r, max(lin.g, lin.b));
      float metric = u_mode == 3 ? mix(luma, peak, 0.80)
                   : u_mode == 5 ? mix(luma, peak, 0.72)
                   : u_mode == 2 ? mix(luma, peak, 0.62)
                   : u_mode == 4 ? mix(luma, peak, 0.52)
                   : mix(luma, peak, 0.35);

      float soft = clamp(metric - u_threshold + u_knee, 0.0, 2.0 * u_knee);
      soft = (soft * soft) / max(0.0001, 4.0 * u_knee);
      float contrib = max(soft, metric - u_threshold);
      float weight = contrib / max(metric, 0.0001);

      vec3 extracted = lin * weight;

      if (u_mode == 2 || u_mode == 3 || u_mode == 4 || u_mode == 5) {
        // Color-preserving neon/Pro-Mist/Glimmerglass core boost
        float maxC = max(extracted.r, max(extracted.g, extracted.b));
        float minC = min(extracted.r, min(extracted.g, extracted.b));
        float sat = (maxC - minC) / max(maxC, 0.0001);
        float boost = u_mode == 3 ? 0.78 : u_mode == 5 ? 0.68 : u_mode == 2 ? 0.55 : 0.46;
        extracted *= (1.0 + sat * boost);
        if (u_mode == 4) {
          // Keep cleanroom white LED strips crisp pearlescent icy-white
          extracted *= mix(vec3(0.96, 1.0, 1.03), vec3(1.0), sat);
        }
      }

      float mask = clamp(smoothstep(u_threshold * 0.82, u_threshold + u_knee * 1.45, metric), 0.0, 1.0);
      fragColor = vec4(max(extracted, vec3(0.0)), mask);
    }
  `;

  // Pass 2A (7 AM, on-demand): 32x32 Upper-Frame Sun-Anchor Reduction
  const FS_SUN_REDUCE = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_source;

    void main() {
      // Sample top-down source image over the upper 65% sky/horizon band
      float u = v_uv.x;
      float vTopDown = v_uv.y * 0.65;
      vec3 c = texture(u_source, vec2(u, vTopDown)).rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float hi = smoothstep(0.52, 0.98, luma);
      // Slight preference for upper horizon and horizontal interior
      float horizonBias = mix(0.65, 1.0, 1.0 - abs(vTopDown - 0.24) * 1.6);
      float w = hi * hi * max(0.15, horizonBias);
      fragColor = vec4(w, hi, luma, 1.0);
    }
  `;

  // Pass 2B (7 AM): 2-Pass Cascaded Volumetric Crepuscular Rays (Pre-Filtered + Tangent Denoise + Optional Solar Core)
  const FS_CREPUSCULAR_RAYS = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_linearTex;   // Linear base (.a = linear luma for silhouette occlusion)
    uniform sampler2D u_extractTex;  // Pass 0: mipDown[0] pre-filtered highlights | Pass 1: Pass 0 rays
    uniform vec2 u_sunPos;           // Top-down UI UV (supports off-frame [-0.60..1.60])
    uniform vec2 u_texelSize;        // 1.0 / half-res ray buffer dimensions
    uniform float u_aspect;          // width / height
    uniform float u_rayIntensity;
    uniform float u_dawnWarmth;
    uniform int u_passIndex;         // 0 = fine pre-filtered radial march, 1 = cascaded smooth + optional sun core
    uniform int u_sunVisible;        // 1 = render soft solar core orb, 0 = pure god rays only (no sun)

    void main() {
      vec2 sunGl = vec2(u_sunPos.x, 1.0 - u_sunPos.y);
      vec2 toSun = sunGl - v_uv;

      // Aspect-ratio normalized direction & distance toward light source (works in-frame & off-frame)
      float safeAspect = max(0.25, u_aspect);
      vec2 aspectDelta = vec2(toSun.x * safeAspect, toSun.y);
      float radialDist = length(aspectDelta);
      vec2 dirAspect = aspectDelta / max(radialDist, 0.0001);
      vec2 dirUv = vec2(dirAspect.x / safeAspect, dirAspect.y);
      vec2 perpUv = vec2(-dirAspect.y / safeAspect, dirAspect.x);

      if (u_passIndex == 0) {
        // Pass 0: 36-tap fine radial integration over Karis-prefiltered highlights (eliminates beaded/dotted ghosts)
        const int STEPS0 = 36;
        float marchLen0 = min(radialDist, 0.36);
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

        vec3 accum = vec3(0.0);
        float wSum = 0.0;

        for (int i = 0; i < STEPS0; i++) {
          float t = (float(i) + ign) / float(STEPS0);
          vec2 sUv = v_uv + dirUv * (t * marchLen0);

          // Smooth edge fade prevents border-pixel clamping streaks when sun is near or outside frame
          float inBounds = smoothstep(0.0, 0.03, sUv.x) * smoothstep(1.0, 0.97, sUv.x)
                         * smoothstep(0.0, 0.03, sUv.y) * smoothstep(1.0, 0.97, sUv.y);
          float w = exp(-t * 1.45);
          if (inBounds > 0.001) {
            vec4 ext = texture(u_extractTex, sUv);
            float baseLuma = texture(u_linearTex, sUv).a;
            // Dark foreground silhouettes occlude rays cleanly with a soft anti-aliased edge
            float skyPass = smoothstep(0.14, 0.58, baseLuma);
            vec3 shaft = (ext.rgb * 1.15 + vec3(ext.a * 0.14)) * skyPass * inBounds;
            accum += shaft * w;
          }
          wSum += w;
        }

        vec3 pass0Out = accum / max(wSum, 0.0001);
        fragColor = vec4(max(pass0Out, vec3(0.0)), 1.0);
        return;
      }

      // Pass 1: 28-tap cascaded radial integration (36 x 28 = 1,008 effective continuous taps)
      // + tiny alternating tangential offset eliminates 100% of IGN speckle while keeping rays crisp
      const int STEPS1 = 28;
      float marchLen1 = min(radialDist, 0.52);
      vec2 perpStep = perpUv * (u_texelSize.y * 1.25);

      vec3 accum1 = vec3(0.0);
      float wSum1 = 0.0;

      for (int i = 0; i < STEPS1; i++) {
        float t = (float(i) + 0.5) / float(STEPS1);
        float side = (mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0) * (0.45 + 0.65 * t);
        vec2 sUv = v_uv + dirUv * (t * marchLen1) + perpStep * side;

        float inBounds = smoothstep(0.0, 0.02, sUv.x) * smoothstep(1.0, 0.98, sUv.x)
                       * smoothstep(0.0, 0.02, sUv.y) * smoothstep(1.0, 0.98, sUv.y);
        float w = exp(-t * 1.60);
        if (inBounds > 0.001) {
          accum1 += texture(u_extractTex, sUv).rgb * (w * inBounds);
        }
        wSum1 += w;
      }

      vec3 rays = accum1 / max(wSum1, 0.0001);

      // Graceful radial falloff that stays natural even when light origin is dragged off-frame
      vec2 clampedSun = clamp(sunGl, vec2(0.0), vec2(1.0));
      float offFrameDist = length((sunGl - clampedSun) * vec2(safeAspect, 1.0));
      float effDist = max(0.0, radialDist - offFrameDist * 0.72);
      float sunFalloff = exp(-effDist * 1.05);

      // Soft highlight rolloff prevents harsh clipping around intense backlit hair/rim highlights
      rays = rays * (2.55 * u_rayIntensity) * (0.44 + 0.56 * sunFalloff);
      rays = rays / (vec3(1.0) + rays * 0.42);

      // Optional Solar Core Glow: suppressed completely when u_sunVisible == 0 ("Rays Only")
      float core = 0.0;
      if (u_sunVisible == 1) {
        float inFrameFade = exp(-offFrameDist * offFrameDist * 6.0);
        float tightCore = exp(-radialDist * radialDist * 26.0) * 0.24;
        float softCorona = exp(-radialDist * 3.8) * 0.14;
        core = (tightCore + softCorona) * u_rayIntensity * inFrameFade;
      }

      vec3 coolDawn = vec3(1.0, 0.95, 0.88);
      vec3 warmPeach = vec3(1.0, 0.76, 0.48);
      vec3 rayTint = mix(coolDawn, warmPeach, u_dawnWarmth);

      vec3 outCol = (rays + vec3(core)) * rayTint;
      fragColor = vec4(max(outCol, vec3(0.0)), 1.0);
    }
  `;

  // Pass 2C (Nocturne Mist: Horizontal Anamorphic Streaks + Smooth Halation | MONSOON: Wet-Pavement Vertical Shimmer)
  const FS_STREAKS_H = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_tex;       // Pre-filtered mipDown[0] (Pass 0) or rtHalfExtraA (Pass 1)
    uniform sampler2D u_haloTex;   // Pre-filtered mipDown[1] for smooth dot-free halation
    uniform float u_aspect;
    uniform float u_passIndex;     // 0.0 = tight/halation, 1.0 = extended cascade
    uniform float u_halationStrength;
    uniform int u_enableStreaks;
    uniform int u_enableHalation;
    uniform int u_vertical;        // 0 = Nocturne horizontal streaks, 1 = MONSOON vertical wet-pavement shimmer

    float hash21s(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.5);
      return fract(p.x * p.y);
    }

    float vnoiseS(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash21s(i), hash21s(i + vec2(1.0, 0.0)), f.x),
        mix(hash21s(i + vec2(0.0, 1.0)), hash21s(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      float normX = 1.0 / max(0.4, u_aspect);
      vec3 streakSum = vec3(0.0);
      vec3 haloSum = vec3(0.0);

      if (u_vertical == 1) {
        // MONSOON: Vertical Wet-Pavement Reflection Ribbons (marches upward from lights onto lower wet road)
        float stepY = (u_passIndex < 0.5 ? 0.0042 : 0.0115);
        float wSum = 0.0;
        vec3 c0 = texture(u_tex, v_uv).rgb;
        float spike0 = u_passIndex < 0.5 ? smoothstep(0.18, 0.72, max(c0.r, max(c0.g, c0.b))) : 1.0;
        streakSum += c0 * spike0 * 0.22;
        wSum += 0.22;

        // Subtle horizontal asphalt ripple perturbation breaks vertical streaks into shimmering wet reflections
        float r1 = vnoiseS(vec2(v_uv.x * u_aspect * 16.0, v_uv.y * 46.0));
        float r2 = vnoiseS(vec2(v_uv.x * u_aspect * 38.0 + 7.3, v_uv.y * 92.0));
        float ripple = smoothstep(0.24, 0.84, r1 * 0.62 + r2 * 0.38);
        float jitterX = (r1 - 0.5) * 0.0055 * normX;

        for (int i = 1; i <= 10; i++) {
          float fi = float(i);
          float w = exp(-fi * 0.26);
          // Sample upward (+Y) so lights stretch downward onto the wet street below them
          vec2 sUv = v_uv + vec2(jitterX * (fi * 0.22), stepY * fi);
          float inB = smoothstep(0.0, 0.02, sUv.x) * smoothstep(1.0, 0.98, sUv.x)
                    * smoothstep(0.0, 0.02, sUv.y) * smoothstep(1.0, 0.98, sUv.y);
          if (inB > 0.001) {
            vec3 s = texture(u_tex, sUv).rgb;
            if (u_passIndex < 0.5) {
              s *= smoothstep(0.18, 0.72, max(s.r, max(s.g, s.b)));
            }
            streakSum += s * (w * inB);
          }
          wSum += w;
        }

        streakSum /= max(wSum, 0.001);
        if (u_passIndex > 0.5) {
          // Weight wet reflection ribbons toward lower 62% road zone + asphalt ripple sparkle
          float roadMask = smoothstep(0.72, 0.14, v_uv.y);
          streakSum *= roadMask * mix(0.42, 1.38, ripple);
        }
        fragColor = vec4(max(streakSum, vec3(0.0)), 1.0);
        return;
      }

      // NOCTURNE MIST: Overlapping 11-tap Horizontal Anamorphic Streaks (pre-filtered input -> zero beaded dots)
      if (u_enableStreaks == 1) {
        float baseStep = (u_passIndex < 0.5 ? 0.0028 : 0.0076) * normX;
        float wSum = 0.24;
        vec3 c0 = texture(u_tex, v_uv).rgb;
        float spike0 = u_passIndex < 0.5 ? smoothstep(0.30, 0.84, max(c0.r, max(c0.g, c0.b))) : 1.0;
        streakSum += c0 * spike0 * 0.24;

        for (int i = 1; i <= 10; i++) {
          float fi = float(i);
          float w = exp(-fi * 0.28) * 0.14;
          vec2 off = vec2(baseStep * fi, 0.0);
          vec2 uvL = v_uv - off;
          vec2 uvR = v_uv + off;
          float inL = smoothstep(0.0, 0.02, uvL.x) * smoothstep(1.0, 0.98, uvL.x);
          float inR = smoothstep(0.0, 0.02, uvR.x) * smoothstep(1.0, 0.98, uvR.x);
          vec3 sL = inL > 0.001 ? texture(u_tex, uvL).rgb * inL : vec3(0.0);
          vec3 sR = inR > 0.001 ? texture(u_tex, uvR).rgb * inR : vec3(0.0);
          if (u_passIndex < 0.5) {
            sL *= smoothstep(0.30, 0.84, max(sL.r, max(sL.g, sL.b)));
            sR *= smoothstep(0.30, 0.84, max(sR.r, max(sR.g, sR.b)));
          }
          streakSum += (sL + sR) * w;
          wSum += w * 2.0;
        }
        streakSum = (streakSum / max(wSum, 0.001)) * 1.45;
        // Subtle warm/cool neutral anamorphic glass sheen without turning warm bulbs cyan
        streakSum *= vec3(0.94, 0.99, 1.04);
      }

      if (u_enableHalation == 1 && u_passIndex < 0.5) {
        // Smooth continuous remjet-free crimson halation sampled from quarter-res mipDown[1] (zero dot-ring ghosts)
        vec2 hSc = vec2(normX, 1.0) * 0.0095;
        vec3 h = texture(u_haloTex, v_uv).rgb * 0.25;
        h += texture(u_haloTex, clamp(v_uv + vec2(hSc.x, 0.0), 0.001, 0.999)).rgb * 0.125;
        h += texture(u_haloTex, clamp(v_uv - vec2(hSc.x, 0.0), 0.001, 0.999)).rgb * 0.125;
        h += texture(u_haloTex, clamp(v_uv + vec2(0.0, hSc.y), 0.001, 0.999)).rgb * 0.125;
        h += texture(u_haloTex, clamp(v_uv - vec2(0.0, hSc.y), 0.001, 0.999)).rgb * 0.125;
        h += texture(u_haloTex, clamp(v_uv + vec2(hSc.x, hSc.y) * 0.85, 0.001, 0.999)).rgb * 0.0625;
        h += texture(u_haloTex, clamp(v_uv + vec2(-hSc.x, hSc.y) * 0.85, 0.001, 0.999)).rgb * 0.0625;
        h += texture(u_haloTex, clamp(v_uv + vec2(hSc.x, -hSc.y) * 0.85, 0.001, 0.999)).rgb * 0.0625;
        h += texture(u_haloTex, clamp(v_uv + vec2(-hSc.x, -hSc.y) * 0.85, 0.001, 0.999)).rgb * 0.0625;
        float hEnergy = max(h.r, max(h.g, h.b));
        haloSum = vec3(1.16, 0.19, 0.24) * pow(max(0.0, hEnergy), 1.15) * (0.92 + 0.52 * u_halationStrength);
      }

      fragColor = vec4(max(streakSum + haloSum, vec3(0.0)), 1.0);
    }
  `;

  // Pass 3A: 13-Tap Jorge Jimenez Anti-Aliased Downsample (with Karis anti-firefly averaging on mip 0)
  // Eliminates point-light grid aliasing, vertical/horizontal ghost stripes, and blocky mip artifacts
  const FS_KAWASE_DOWN = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_tex;
    uniform vec2 u_halfPixel; // 0.5 / prevTexDimensions
    uniform int u_karis;      // 1 on level 0 to suppress harsh point-bulb fireflies

    float karisWeight(vec3 c) {
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      return 1.0 / (1.0 + max(0.0, l));
    }

    vec3 tap(vec2 off) {
      return texture(u_tex, clamp(v_uv + off, vec2(0.001), vec2(0.999))).rgb;
    }

    void main() {
      vec2 hp = u_halfPixel;
      vec2 tp = hp * 2.0; // full source texel step

      vec3 a = tap(vec2(-tp.x,  tp.y));
      vec3 b = tap(vec2( 0.0,   tp.y));
      vec3 c = tap(vec2( tp.x,  tp.y));
      vec3 d = tap(vec2(-tp.x,  0.0 ));
      vec3 e = tap(vec2( 0.0,   0.0 ));
      vec3 f = tap(vec2( tp.x,  0.0 ));
      vec3 g = tap(vec2(-tp.x, -tp.y));
      vec3 h = tap(vec2( 0.0,  -tp.y));
      vec3 i = tap(vec2( tp.x, -tp.y));

      vec3 j = tap(vec2(-hp.x,  hp.y));
      vec3 k = tap(vec2( hp.x,  hp.y));
      vec3 l = tap(vec2(-hp.x, -hp.y));
      vec3 m = tap(vec2( hp.x, -hp.y));

      vec3 g0 = (j + k + l + m) * 0.25;
      vec3 g1 = (a + b + d + e) * 0.25;
      vec3 g2 = (b + c + e + f) * 0.25;
      vec3 g3 = (d + e + g + h) * 0.25;
      vec3 g4 = (e + f + h + i) * 0.25;

      vec3 outCol;
      if (u_karis == 1) {
        float w0 = karisWeight(g0) * 0.50;
        float w1 = karisWeight(g1) * 0.125;
        float w2 = karisWeight(g2) * 0.125;
        float w3 = karisWeight(g3) * 0.125;
        float w4 = karisWeight(g4) * 0.125;
        outCol = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / max(w0 + w1 + w2 + w3 + w4, 0.0001);
      } else {
        outCol = g0 * 0.50 + (g1 + g2 + g3 + g4) * 0.125;
      }

      fragColor = vec4(max(outCol, vec3(0.0)), 1.0);
    }
  `;

  // Pass 3B: 9-Tap 3x3 Tent Upsample Filter (includes center weight 4/16 -> zero hollow-ring or waffle patterns)
  const FS_KAWASE_UP = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_lowTex;
    uniform sampler2D u_highTex;
    uniform vec2 u_halfPixel;
    uniform float u_spread;
    uniform float u_highWeight;

    vec3 tapLow(vec2 off) {
      return texture(u_lowTex, clamp(v_uv + off, vec2(0.001), vec2(0.999))).rgb;
    }

    void main() {
      // Safe clamped 3x3 tent footprint prevents octagonal/waffle ringing on bright rows of bulbs
      vec2 d = u_halfPixel * (2.0 * clamp(u_spread, 0.60, 1.32));
      vec3 sum = tapLow(vec2(0.0, 0.0)) * 4.0;
      sum += (tapLow(vec2(-d.x, 0.0)) + tapLow(vec2(d.x, 0.0)) + tapLow(vec2(0.0, -d.y)) + tapLow(vec2(0.0, d.y))) * 2.0;
      sum += tapLow(vec2(-d.x, -d.y)) + tapLow(vec2(d.x, -d.y)) + tapLow(vec2(-d.x, d.y)) + tapLow(vec2(d.x, d.y));
      vec3 up = sum * 0.0625; // / 16.0
      vec3 hi = texture(u_highTex, v_uv).rgb;
      fragColor = vec4(mix(up, hi, u_highWeight), 1.0);
    }
  `;

  // Pass 4A (7 AM Dawn Mist & 3 AM Nocturnal Enveloping Fog): FBM + Luminance Joint-Bilateral Filter
  const FS_GROUND_MIST = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_linearTex;
    uniform vec2 u_sunPos; // Top-down UI UV
    uniform float u_aspect;
    uniform float u_mistDensity;
    uniform float u_dawnWarmth;
    uniform int u_mode;    // 1 = 7 AM Dawn Ground Mist, 3 = 3 AM Nocturnal Enveloping Fog

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float sum = 0.0;
      float amp = 0.52;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        sum += amp * vnoise(p);
        p = rot * p * 2.04 + vec2(13.7, 7.3);
        amp *= 0.5;
      }
      return sum;
    }

    float computeRawMist(vec2 uv) {
      if (u_mode == 3) {
        // 3 AM Nocturnal Enveloping Fog: thick organic mist filling mid-to-upper atmosphere,
        // tapering off the immediate bottom foreground road so silhouettes stay grounded
        float vertEnv = smoothstep(0.04, 0.36, uv.y) * mix(0.72, 1.0, smoothstep(0.98, 0.42, uv.y));
        vec2 noiseUv = vec2(uv.x * u_aspect, uv.y) * vec2(1.45, 2.05);
        float n1 = fbm(noiseUv);
        float n2 = fbm(noiseUv * 2.15 + vec2(n1 * 0.65, -n1 * 0.45));
        float billow = smoothstep(0.18, 0.88, n1 * 0.64 + n2 * 0.36);
        return vertEnv * mix(0.46, 1.0, billow);
      }

      // 7 AM Upright FBO coordinates: y = 0 is bottom foreground, y = 1 is top sky.
      // Lower-midground horizon envelope peaks around y = 0.28..0.42
      float horizonCenter = 0.34;
      float spread = mix(0.24, 0.38, u_mistDensity);
      float dH = (uv.y - horizonCenter) / spread;
      float vertEnv = exp(-dH * dH * 1.35);
      // Taper gently at very bottom foreground so immediate ground stays grounded
      vertEnv *= smoothstep(0.0, 0.14, uv.y);

      vec2 noiseUv = vec2(uv.x * u_aspect, uv.y) * vec2(2.6, 4.2);
      float n1 = fbm(noiseUv);
      float n2 = fbm(noiseUv * 1.9 + vec2(n1 * 0.75, -n1 * 0.4));
      float wisp = smoothstep(0.22, 0.86, n1 * 0.62 + n2 * 0.38);
      return vertEnv * mix(0.42, 1.0, wisp);
    }

    void main() {
      vec3 centerLin = texture(u_linearTex, v_uv).rgb;
      float centerLuma = dot(centerLin, vec3(0.2126, 0.7152, 0.0722));

      // Luminance-guided Joint-Bilateral Filter: sharp dark/high-contrast foreground edges resist mist bleed
      vec2 stepUv = vec2(1.0 / max(0.4, u_aspect), 1.0) * 0.0085;
      float mistAccum = 0.0;
      float wAccum = 0.0;
      float edgeEnergy = 0.0;

      for (int dy = -1; dy <= 1; dy++) {
        for (int dx = -1; dx <= 1; dx++) {
          vec2 off = vec2(float(dx), float(dy)) * stepUv;
          vec2 suv = clamp(v_uv + off, vec2(0.001), vec2(0.999));
          vec3 sLin = texture(u_linearTex, suv).rgb;
          float sLuma = dot(sLin, vec3(0.2126, 0.7152, 0.0722));
          float diff = abs(sLuma - centerLuma);
          edgeEnergy += diff;

          float spatialW = (dx == 0 && dy == 0) ? 1.0 : ((dx == 0 || dy == 0) ? 0.65 : 0.42);
          float rangeW = exp(-(diff * diff) * 42.0);
          float w = spatialW * rangeW;
          mistAccum += computeRawMist(suv) * w;
          wAccum += w;
        }
      }

      float filteredMist = mistAccum / max(wAccum, 0.0001);

      if (u_mode == 3) {
        // 3 AM Silhouette protection: ink-black foreground objects & crisp contours stay dark and sharp
        float darkFgMask = smoothstep(0.012, 0.15, centerLuma);
        float contourResist = 1.0 - smoothstep(0.14, 0.72, edgeEnergy) * 0.68;
        float fogMask = filteredMist * mix(0.10, 1.0, darkFgMask) * contourResist;

        // Deep abyssal petrol-teal ambient fog base (gets illuminated from within by wide light scatter in Composite)
        vec3 deepPetrolFog = vec3(0.012, 0.072, 0.092);
        vec3 midCyanFog = vec3(0.032, 0.155, 0.185);
        vec3 fogCol = mix(deepPetrolFog, midCyanFog, smoothstep(0.06, 0.42, centerLuma));
        float strength = clamp(fogMask * u_mistDensity * 0.85, 0.0, 0.90);
        fragColor = vec4(fogCol * strength, strength);
        return;
      }

      // 7 AM Foreground contour resistance: dark, crisp-edged foreground objects reject fog wash
      float darkFgMask = smoothstep(0.025, 0.24, centerLuma);
      float contourResist = 1.0 - smoothstep(0.18, 0.85, edgeEnergy) * 0.62;
      float mistMask = filteredMist * mix(0.32, 1.0, darkFgMask) * contourResist;

      // Backlit sun scatter warms mist closest to the sun anchor
      vec2 sunGl = vec2(u_sunPos.x, 1.0 - u_sunPos.y);
      float sunProx = exp(-length((v_uv - sunGl) * vec2(u_aspect, 1.0)) * 1.45);
      vec3 coolFog = vec3(0.68, 0.76, 0.82);
      vec3 goldenFog = vec3(1.0, 0.74, 0.46);
      vec3 mistColor = mix(coolFog, goldenFog, clamp(u_dawnWarmth * 0.78 + sunProx * 0.42, 0.0, 1.0));

      float strength = clamp(mistMask * u_mistDensity * 0.68, 0.0, 0.82);
      fragColor = vec4(mistColor * strength, strength);
    }
  `;

  // Pass 4B (Nocturne Mist / 3 AM / ZERO-G): Luminance-Weighted Optical Lens Softness + Cleanroom Prismatic Sheen
  const FS_OPTICAL_SOFTNESS = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_linearTex;
    uniform float u_aspect;
    uniform float u_lensSoftness;
    uniform int u_mode; // 2/3 = nocturnal droplet softness, 4 = ZERO-G highlight Glimmerglass + micro prismatic sheen

    void main() {
      vec3 center = texture(u_linearTex, v_uv).rgb;
      float luma = dot(center, vec3(0.2126, 0.7152, 0.0722));
      // ZERO-G protects facial features & midtone detail, softening bright LED tubes & high-key panels
      float softMask = u_mode == 4
        ? smoothstep(0.26, 0.78, luma) * u_lensSoftness
        : smoothstep(0.06, 0.48, luma) * u_lensSoftness;

      if (softMask < 0.002) {
        fragColor = vec4(center, 1.0);
        return;
      }

      vec2 normSc = vec2(1.0 / max(0.4, u_aspect), 1.0);
      vec2 sc = normSc * (u_mode == 4 ? (0.0026 + 0.0038 * u_lensSoftness) : (0.0032 + 0.0046 * u_lensSoftness));
      vec3 cR = texture(u_linearTex, clamp(v_uv + vec2(sc.x, 0.0), 0.001, 0.999)).rgb;
      vec3 cL = texture(u_linearTex, clamp(v_uv - vec2(sc.x, 0.0), 0.001, 0.999)).rgb;
      vec3 cU = texture(u_linearTex, clamp(v_uv + vec2(0.0, sc.y), 0.001, 0.999)).rgb;
      vec3 cD = texture(u_linearTex, clamp(v_uv - vec2(0.0, sc.y), 0.001, 0.999)).rgb;

      vec3 blur = center * 0.24 + (cR + cL + cU + cD) * 0.11;
      blur += texture(u_linearTex, clamp(v_uv + vec2(sc.x, sc.y) * 0.75, 0.001, 0.999)).rgb * 0.08;
      blur += texture(u_linearTex, clamp(v_uv + vec2(-sc.x, sc.y) * 0.75, 0.001, 0.999)).rgb * 0.08;
      blur += texture(u_linearTex, clamp(v_uv + vec2(sc.x, -sc.y) * 0.75, 0.001, 0.999)).rgb * 0.08;
      blur += texture(u_linearTex, clamp(v_uv + vec2(-sc.x, -sc.y) * 0.75, 0.001, 0.999)).rgb * 0.08;

      vec3 outCol = mix(center, blur, clamp(softMask * (u_mode == 4 ? 0.56 : 0.72), 0.0, 0.78));

      if (u_mode == 4) {
        // Subtle cleanroom prismatic glass sheen on high-contrast LED/bright edges (zero face distortion)
        float edgeContrast = length(cR - cL) + length(cU - cD);
        float prismMask = smoothstep(0.12, 0.52, edgeContrast) * smoothstep(0.32, 0.80, luma) * u_lensSoftness;
        if (prismMask > 0.002) {
          vec2 radDir = (v_uv - vec2(0.5)) * 1.4 + vec2(0.28, -0.12);
          vec2 pOff = radDir * normSc * (0.0024 * u_lensSoftness);
          vec3 pPos = texture(u_linearTex, clamp(v_uv + pOff, 0.001, 0.999)).rgb;
          vec3 pNeg = texture(u_linearTex, clamp(v_uv - pOff, 0.001, 0.999)).rgb;
          vec3 prism = vec3(pPos.r, outCol.g * 0.65 + pNeg.g * 0.35, pNeg.b);
          outCol = mix(outCol, max(outCol, prism), clamp(prismMask * 0.62, 0.0, 0.55));
        }
      }

      fragColor = vec4(outCol, 1.0);
    }
  `;

  // Pass 5: Atmospheric Composite (Linear screen-blends + independent preset grade -> exact sRGB)
  const FS_ATMO_COMPOSITE = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;

    uniform sampler2D u_baseTex;      // Linearized (or optically softened) base
    uniform sampler2D u_bloomInner;   // Tight Dual Kawase mipUp[0]
    uniform sampler2D u_bloomOuter;   // Wide Dual Kawase mipUp[3] (or mipUp[2] for 3 AM & MONSOON)
    uniform sampler2D u_extraTex;     // 7 AM: Rays | Nocturne: Streaks+Halation | 3 AM: mipUp[4] | MONSOON: Wet Shimmer
    uniform sampler2D u_mistTex;      // 7 AM: Ground Mist | 3 AM: Nocturnal Enveloping Fog
    uniform int u_mode;               // 1 = 7 AM, 2 = Nocturne Mist, 3 = 3 AM, 4 = ZERO-G, 5 = MONSOON
    uniform float u_aspect;
    uniform float u_bloomIntensity;
    uniform float u_bloomRadius;
    uniform float u_gradeStrength;
    uniform float u_shadowFloor;
    uniform float u_dawnWarmth;
    uniform float u_halationStrength;
    uniform float u_neonPop;
    uniform float u_rainAmt;
    uniform int u_enableBloom;
    uniform int u_enableExtra;
    uniform int u_enableMist;

    vec3 linearToSrgb(vec3 c) {
      c = max(c, vec3(0.0));
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    vec3 screenBlend(vec3 base, vec3 addCol) {
      vec3 clampedBase = clamp(base, 0.0, 1.0);
      vec3 clampedAdd = clamp(addCol, 0.0, 0.96);
      return 1.0 - (1.0 - clampedBase) * (1.0 - clampedAdd);
    }

    // 1-LSB Triangular PDF Dithering eliminates dark-sky 8-bit gradient banding across all presets
    float tpdfDither(vec2 p) {
      float d1 = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
      float d2 = fract(52.9829189 * fract(dot(p + vec2(17.0, 31.0), vec2(0.06711056, 0.00583715))));
      return (d1 + d2 - 1.0) / 255.0;
    }

    float rainHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    // Light-caught falling rain streak layer (only glistens inside glowing streetlight/neon cones)
    float rainLayer(vec2 uv, float cols, float rows, float tilt) {
      vec2 p = vec2(uv.x * u_aspect + uv.y * tilt, uv.y);
      vec2 grid = vec2(p.x * cols, p.y * rows);
      vec2 id = floor(grid);
      vec2 f = fract(grid);
      float rnd = rainHash(id);
      if (rnd < 0.76) return 0.0;
      float xOff = fract(rnd * 19.37) * 0.72 + 0.14;
      float yOff = fract(rnd * 43.11) * 0.35;
      float dx = abs(f.x - xOff);
      float streakX = smoothstep(0.075, 0.012, dx);
      float streakY = smoothstep(yOff, yOff + 0.12, f.y) * smoothstep(yOff + 0.62, yOff + 0.24, f.y);
      return streakX * streakY * smoothstep(0.76, 0.98, rnd);
    }

    void main() {
      vec3 lin = texture(u_baseTex, v_uv).rgb;

      // Combine inner tight core + wide velvety 3x3 tent bloom
      vec3 innerB = vec3(0.0);
      vec3 outerB = vec3(0.0);
      vec3 bloom = vec3(0.0);
      if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
        innerB = texture(u_bloomInner, v_uv).rgb;
        outerB = texture(u_bloomOuter, v_uv).rgb;
        if (u_mode != 3) {
          bloom = mix(innerB, outerB, clamp(u_bloomRadius, 0.0, 1.0)) * (u_bloomIntensity * 1.15);
        }
      }

      vec3 outFinal = vec3(0.0);

      if (u_mode == 1) {
        // ===== PRESET 1: "7 AM" (Warm Backlit Dawn Atmosphere) =====
        if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
          vec3 ortonTint = mix(vec3(1.0, 0.96, 0.90), vec3(1.0, 0.835, 0.647), u_dawnWarmth);
          lin = screenBlend(lin, bloom * ortonTint);
        }

        if (u_enableExtra == 1) {
          vec3 rays = texture(u_extraTex, v_uv).rgb;
          lin = screenBlend(lin, rays);
        }

        if (u_enableMist == 1) {
          vec4 mist = texture(u_mistTex, v_uv);
          lin = screenBlend(lin, mist.rgb);
        }

        // Convert to perceptual sRGB for dawn color grade & milky shadow lift
        vec3 col = linearToSrgb(lin);

        if (u_gradeStrength > 0.001 || u_shadowFloor > 0.001) {
          float g = u_gradeStrength;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float hi = smoothstep(0.42, 0.98, luma);
          float sh = 1.0 - smoothstep(0.0, 0.45, luma);

          // Soften harsh midday contrast
          vec3 graded = mix(col, (col - 0.50) * (1.0 - 0.14 * g) + 0.51, g);

          // Shift greens toward warm olive & skies/highlights toward peach-amber (#FFD5A5)
          float greenDominance = clamp(graded.g - max(graded.r, graded.b), 0.0, 1.0);
          graded.r += greenDominance * 0.24 * g * (0.4 + 0.6 * u_dawnWarmth);
          graded.b -= greenDominance * 0.14 * g;

          vec3 warmShift = mix(vec3(1.02, 1.01, 0.99), vec3(1.09, 1.01, 0.87), u_dawnWarmth);
          graded *= mix(vec3(1.0), warmShift, g * (0.45 + 0.55 * hi));

          // Milky morning shadow floor lift
          float liftAmt = u_shadowFloor * 0.115;
          vec3 liftTint = mix(vec3(0.92, 0.96, 1.0), vec3(1.06, 0.98, 0.88), u_dawnWarmth);
          graded = graded * (1.0 - liftAmt) + (liftAmt * liftTint);
          graded += sh * (0.025 * g) * vec3(1.0, 0.95, 0.86);

          col = graded;
        }

        outFinal = col;
      } else if (u_mode == 2) {
        // ===== PRESET 2: "NOCTURNE MIST" (CineStill 800T + Pro-Mist Night Diffusion) =====
        if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
          // Color-preserving velvety Pro-Mist halo
          lin = screenBlend(lin, bloom * 1.18);
        }

        if (u_enableExtra == 1 && u_halationStrength > 0.001) {
          vec3 streakHalo = texture(u_extraTex, v_uv).rgb * (0.45 + 0.95 * u_halationStrength);
          lin = screenBlend(lin, streakHalo);
        }

        vec3 col = linearToSrgb(lin);

        if (u_gradeStrength > 0.001 || u_shadowFloor > 0.001) {
          float g = u_gradeStrength;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float sh = 1.0 - smoothstep(0.0, 0.50, luma);
          float hi = smoothstep(0.50, 0.98, luma);

          // Bloom-guided chromaticity + incandescent white-core protection:
          // Prevents clipped white-hot centers of warm tungsten bulbs from flipping cyan!
          vec3 haloSrgb = linearToSrgb(min((innerB + outerB) * 1.1, vec3(1.0)));
          vec3 chromaRef = col + haloSrgb * 0.72;
          float minC = min(col.r, min(col.g, col.b));
          float whiteCore = smoothstep(0.66, 0.95, minC);

          // Push deep shadows & night skies toward emerald-teal (#041418 .. #0E2D32)
          vec3 tealShadow = vec3(0.016, 0.078, 0.094);
          vec3 midTeal = vec3(0.055, 0.176, 0.196);
          vec3 graded = col;
          graded = mix(graded, graded * vec3(0.84, 1.03, 1.09) + tealShadow * 0.45, sh * g * 0.88);

          // Shift genuinely cool lights toward icy mint-cyan, warm tungsten bulbs toward golden-amber (protecting white-hot filament cores)
          float warmth = smoothstep(-0.08, 0.24, chromaRef.r - chromaRef.b);
          vec3 coolTint = mix(vec3(1.0), vec3(0.62, 1.02, 0.98), 0.55 * (1.0 - whiteCore * 0.85));
          vec3 warmTint = mix(vec3(1.08, 0.94, 0.76), vec3(1.02, 0.99, 0.94), whiteCore * 0.80);
          vec3 hiTarget = graded * mix(coolTint, warmTint, warmth);
          graded = mix(graded, hiTarget, hi * g * 0.65);

          // Boost warm tungsten / taillight crimson-amber saturation (outside clipped white filament cores)
          float warmMask = smoothstep(0.08, 0.48, chromaRef.r - chromaRef.b) * smoothstep(0.18, 0.82, chromaRef.r) * (1.0 - whiteCore * 0.75);
          float l2 = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(graded, l2 + (graded - l2) * 1.36, warmMask * g * 0.75);

          // Subtle nocturnal cyan veil in hazy midtones
          float veilMask = smoothstep(0.12, 0.55, luma) * (1.0 - hi * 0.65);
          graded = mix(graded, graded + midTeal * 0.14, veilMask * g * 0.45);

          // Shadow Depth: crush deep blacks slightly + dark nocturnal vignette keeping foreground grounded
          float crush = u_shadowFloor * 0.065;
          graded = max(vec3(0.0), (graded - crush) / max(0.5, 1.0 - crush));
          vec2 vc = (v_uv - 0.5) * vec2(u_aspect, 1.0);
          float vig = smoothstep(0.38, 1.18, length(vc));
          graded *= (1.0 - vig * u_shadowFloor * 0.58);

          col = graded;
        }

        outFinal = col;
      } else if (u_mode == 3) {
        // ===== PRESET 3: "3 AM" (Deep Petrol-Cyan Midnight Fog + Selective Neon Mie Scatter) =====
        vec3 wideScatter = vec3(0.0);
        if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
          vec3 midB = outerB;                             // mipUp[2]: dense circular fog cloud
          vec3 hugeB = texture(u_extraTex, v_uv).rgb;    // mipUp[4]: massive sky-filling fog scatter
          wideScatter = hugeB;

          float reach = clamp(u_bloomRadius, 0.0, 1.0);
          // Core & mid halos preserve exact neon hue (red traffic light, golden arches, green ASDA sign)
          vec3 neonCloud = (innerB * 0.42 + midB * mix(0.65, 1.25, reach)) * (u_bloomIntensity * 1.15);

          // Huge atmospheric scatter blends the light's color with luminous petrol-cyan fog scatter
          float hugeEnergy = dot(hugeB, vec3(0.30, 0.55, 0.15)) + max(hugeB.r, max(hugeB.g, hugeB.b)) * 0.45;
          vec3 petrolSkyGlow = vec3(0.04, 0.46, 0.56) * hugeEnergy;
          vec3 skyCloud = mix(hugeB * 0.85, mix(hugeB, petrolSkyGlow, 0.62), u_gradeStrength) * (u_bloomIntensity * mix(0.45, 1.65, reach));

          // Soft rolloff keeps massive fog clouds velvety instead of clipping white
          vec3 totalScatter = neonCloud + skyCloud;
          totalScatter = totalScatter / (vec3(1.0) + totalScatter * 0.45);
          lin = screenBlend(lin, totalScatter);
        }

        if (u_enableMist == 1) {
          vec4 fog = texture(u_mistTex, v_uv);
          // Light-excited fog: bright signs & streetlights illuminate surrounding midnight mist from within
          float scatterEnergy = max(wideScatter.r, max(wideScatter.g, wideScatter.b));
          vec3 excitedFog = mix(fog.rgb, fog.rgb + vec3(0.035, 0.28, 0.34) * scatterEnergy * fog.a * 2.4, 0.85);
          // Subtle aerial perspective veil over distant/midground regions (protected on ink-black foreground silhouettes)
          lin = mix(lin, max(lin, excitedFog * 1.15), fog.a * 0.24);
          lin = screenBlend(lin, excitedFog);
        }

        vec3 col = linearToSrgb(lin);

        if (u_gradeStrength > 0.001 || u_shadowFloor > 0.001 || u_neonPop > 0.001) {
          float g = u_gradeStrength;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float maxC = max(col.r, max(col.g, col.b));
          float minC = min(col.r, min(col.g, col.b));
          float sat = (maxC - minC) / max(maxC, 0.001);
          float whiteCore = smoothstep(0.68, 0.96, minC);

          // Bloom-guided chromaticity: white-hot centers of warm/red/amber bulbs inherit their halo warmth so they NEVER turn cyan!
          vec3 haloSrgb = linearToSrgb(min((innerB + outerB) * 1.25, vec3(1.0)));
          vec3 chromaRef = col + haloSrgb * 0.78;
          float refMax = max(chromaRef.r, max(chromaRef.g, chromaRef.b));
          float refMin = min(chromaRef.r, min(chromaRef.g, chromaRef.b));
          float refSat = (refMax - refMin) / max(refMax, 0.001);

          // Selective Neon Survival Mask: pure reds, amber-oranges & electric greens slice through the teal fog
          float redAmber = smoothstep(0.05, 0.34, chromaRef.r - chromaRef.b) * smoothstep(0.14, 0.58, chromaRef.r);
          float vividGreen = smoothstep(0.08, 0.36, chromaRef.g - chromaRef.r) * smoothstep(0.18, 0.68, chromaRef.g);
          float neonKeep = clamp(max(redAmber * 1.22, vividGreen * 0.96) * (0.45 + 0.55 * max(sat, refSat)), 0.0, 1.0) * u_neonPop;
          // Also keep pure incandescent white bulb centers natural warm-white instead of cyan
          neonKeep = max(neonKeep, whiteCore * smoothstep(-0.04, 0.16, chromaRef.r - chromaRef.b) * 0.92);

          // Deep Petrol-Teal / Abyssal Cyan Atmospheric Ramp (signature UK midnight fog palette)
          vec3 abyss = vec3(0.006, 0.024, 0.032);
          vec3 petrolMid = vec3(0.045, 0.255, 0.305);
          vec3 mistyCyan = vec3(0.36, 0.84, 0.86);
          vec3 icyCore = vec3(0.92, 0.99, 0.99);

          vec3 tealRamp = mix(abyss, petrolMid, smoothstep(0.0, 0.36, luma));
          tealRamp = mix(tealRamp, mistyCyan, smoothstep(0.30, 0.78, luma));
          tealRamp = mix(tealRamp, icyCore, smoothstep(0.78, 1.0, luma));

          // Unify ambient world into monochrome petrol-teal while letting neon signs & warm bulb cores keep their natural hue
          float unifyAmt = g * (1.0 - neonKeep * 0.94);
          vec3 graded = mix(col, tealRamp, unifyAmt * 0.82);

          // Shift cool neutral highlights slightly toward seafoam-cyan (protected on white-hot cores)
          float hi = smoothstep(0.45, 0.98, luma);
          graded = mix(graded, graded * vec3(0.86, 1.06, 1.09), hi * unifyAmt * (1.0 - whiteCore * 0.85) * 0.45);

          // Amplify surviving neon reds, warm ambers & electric greens so they glow against the cyan soup
          float l2 = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(graded, l2 + (graded - l2) * (1.0 + 0.50 * u_neonPop), neonKeep * (1.0 - whiteCore * 0.72) * 0.88);
          graded += vec3(redAmber * 0.05, vividGreen * 0.035, 0.0) * neonKeep * (1.0 - whiteCore * 0.8);

          // Ink-Black Silhouette Depth: crisp crushed foreground blacks + bottom-anchored nocturnal vignette
          float crush = u_shadowFloor * 0.082;
          graded = max(vec3(0.0), (graded - crush) / max(0.45, 1.0 - crush));
          vec2 vc = (v_uv - vec2(0.5, 0.52)) * vec2(u_aspect, 1.0);
          float radVig = smoothstep(0.34, 1.15, length(vc));
          float bottomFloor = smoothstep(0.30, 0.0, v_uv.y) * 0.42;
          float totalDark = clamp(radVig * 0.64 + bottomFloor, 0.0, 0.86);
          graded *= (1.0 - totalDark * u_shadowFloor * 0.72);

          col = graded;
        }

        outFinal = col;
      } else if (u_mode == 4) {
        // ===== PRESET 4: "ZERO-G" (High-Key Clinical Cleanroom + White-Mist + Aqua/Rose Dual-Neon Split) =====
        if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
          // Pearlescent White-Mist / Glimmerglass bloom: crisp icy-white LED core + airy pastel cloud
          vec3 pearlescentTint = mix(vec3(1.0), vec3(0.91, 1.02, 1.05), u_gradeStrength * 0.62);
          vec3 mistBloom = bloom * pearlescentTint;
          mistBloom = mistBloom / (vec3(1.0) + mistBloom * 0.35);
          lin = screenBlend(lin, mistBloom);

          // Whisper-soft weightless cleanroom air sheen across high-key surfaces
          float airLuma = dot(lin, vec3(0.2126, 0.7152, 0.0722));
          float airLift = smoothstep(0.18, 0.85, airLuma) * u_bloomIntensity * u_bloomRadius * 0.065;
          lin = screenBlend(lin, vec3(0.88, 0.98, 1.02) * airLift);
        }

        vec3 col = linearToSrgb(lin);

        if (u_gradeStrength > 0.001 || u_shadowFloor > 0.001 || u_neonPop > 0.001) {
          float g = u_gradeStrength;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float maxC = max(col.r, max(col.g, col.b));
          float minC = min(col.r, min(col.g, col.b));
          float sat = (maxC - minC) / max(maxC, 0.001);

          // Porcelain Skin Protection Mask: keeps faces natural porcelain-rose instead of blue-green or neon pink
          float skinHue = smoothstep(0.015, 0.085, col.r - col.g)
                        * (1.0 - smoothstep(0.17, 0.34, col.r - col.g))
                        * smoothstep(0.015, 0.13, col.g - col.b);
          float skinMask = skinHue * smoothstep(0.22, 0.42, luma) * (1.0 - smoothstep(0.84, 0.96, luma)) * (1.0 - smoothstep(0.42, 0.64, sat));

          vec3 graded = col;

          // 1. High-Key Clinical Silver-White Normalization (airy cool porcelain whites + cool periwinkle-slate shadows)
          float sh = 1.0 - smoothstep(0.0, 0.48, luma);
          float hi = smoothstep(0.42, 0.96, luma);
          // Soften harsh contrast slightly for airy studio-cleanroom feel
          graded = mix(graded, (graded - 0.50) * (1.0 - 0.10 * g) + 0.515, g);

          // Calm muddy yellow-brown casts into clean architectural silver-gray (outside protected skin)
          float yellowMud = clamp(min(graded.r, graded.g) - graded.b, 0.0, 1.0) * (1.0 - skinMask * 0.85);
          float lY = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(graded, vec3(lY), yellowMud * g * 0.68);

          // Cool glacial porcelain tint on walls/panels & cool steel-slate in shadows (protected on skin)
          vec3 coolHighlight = vec3(0.92, 0.99, 1.03);
          vec3 coolShadow = vec3(0.86, 0.94, 1.02);
          vec3 clinicalMult = mix(coolShadow, coolHighlight, hi);
          graded *= mix(vec3(1.0), clinicalMult, g * (1.0 - skinMask * 0.78) * 0.72);

          // 2. Dual-Chromatic Accent Split (Electric Aqua-Cyan + Editorial Berry-Magenta Rose)
          float splitAmt = u_neonPop;
          if (splitAmt > 0.001) {
            // Cool cyan/blue lights & LED strips -> hyper-aqua turquoise (#14F5E8)
            float aquaMask = smoothstep(0.015, 0.22, max(col.b, col.g) - col.r) * (1.0 - skinMask);
            vec3 aquaTarget = vec3(graded.r * 0.76, min(1.0, graded.g * 1.12 + 0.05 * aquaMask), min(1.0, graded.b * 1.10 + 0.04 * aquaMask));
            graded = mix(graded, aquaTarget, aquaMask * splitAmt * 0.82);

            // Reds, pinks & warm accents -> rich editorial berry-magenta / rose-crimson (#C82D6F)
            float roseMask = smoothstep(0.07, 0.32, col.r - col.g) * (1.0 - skinMask * 0.82);
            vec3 roseTarget = vec3(min(1.0, graded.r * 1.08), graded.g * 0.84, min(1.0, graded.b * 1.18 + (graded.r - graded.g) * 0.34));
            graded = mix(graded, roseTarget, roseMask * splitAmt * 0.86);

            // Boost clean separation of aqua & berry accents without oversaturating neutral white walls
            float accentPop = clamp(max(aquaMask, roseMask) * (0.45 + 0.55 * sat), 0.0, 1.0);
            float l2 = dot(graded, vec3(0.2126, 0.7152, 0.0722));
            graded = mix(graded, l2 + (graded - l2) * (1.0 + 0.38 * splitAmt), accentPop * 0.85);
          }

          // Gentle porcelain-rose skin polish
          graded = mix(graded, graded * vec3(1.03, 0.99, 1.01), skinMask * g * 0.45);

          // 3. Airy Matte Shadow Lift (cool silver-slate toe, never crushed black)
          float liftAmt = u_shadowFloor * 0.095;
          vec3 slateLift = vec3(0.86, 0.94, 1.02);
          graded = graded * (1.0 - liftAmt) + (liftAmt * slateLift);
          graded += sh * (0.018 * u_shadowFloor) * vec3(0.84, 0.94, 1.02);

          // Subtle architectural edge framing (airy cool slate, not dark black vignette)
          vec2 vc = (v_uv - 0.5) * vec2(u_aspect, 1.0);
          float softEdge = smoothstep(0.52, 1.32, length(vc));
          graded = mix(graded, graded * vec3(0.88, 0.94, 0.99), softEdge * u_shadowFloor * 0.42);

          // Protect incandescent white LED strip cores from over-tinting
          float whiteCoreZ = smoothstep(0.76, 0.98, minC);
          col = mix(graded, mix(graded, col, 0.55), whiteCoreZ * 0.75);
        }

        outFinal = col;
      } else {
        // ===== PRESET 5: "MONSOON" (Wet-Asphalt Vertical Shimmer + 4-Way Electric Street Neon + Matte Indigo Film) =====
        if (u_enableBloom == 1 && u_bloomIntensity > 0.001) {
          // Crisp, tight electric LED & reflection halos (not foggy washout)
          vec3 tightGlow = (innerB * 0.72 + outerB * 0.42) * (u_bloomIntensity * 1.15);
          tightGlow = tightGlow / (vec3(1.0) + tightGlow * 0.38);
          lin = screenBlend(lin, tightGlow);
        }

        if (u_enableExtra == 1 && u_halationStrength > 0.001) {
          // Broken vertical wet-pavement reflection ribbons in lower road zone
          vec3 wetRibbon = texture(u_extraTex, v_uv).rgb * (u_halationStrength * 1.35);
          wetRibbon = wetRibbon / (vec3(1.0) + wetRibbon * 0.40);
          lin = screenBlend(lin, wetRibbon);
        }

        // Light-caught falling rain streaks: ONLY glisten where bright streetlights/bloom illuminate the air!
        if (u_rainAmt > 0.005) {
          float lightField = max(innerB.r, max(innerB.g, innerB.b)) * 0.75 + max(outerB.r, max(outerB.g, outerB.b)) * 1.15;
          float litMask = smoothstep(0.035, 0.34, lightField);
          if (litMask > 0.005) {
            float rNear = rainLayer(v_uv, 92.0, 14.0, 0.11);
            float rFar = rainLayer(v_uv + vec2(0.37, 0.19), 156.0, 22.0, 0.09);
            float rainSparkle = (rNear * 0.68 + rFar * 0.45) * litMask * u_rainAmt * 0.55;
            vec3 rainTint = mix(vec3(0.68, 0.80, 1.0), normalize(max(outerB + innerB, vec3(0.05))) * 1.15, 0.55);
            lin = screenBlend(lin, rainTint * rainSparkle);
          }
        }

        vec3 col = linearToSrgb(lin);

        if (u_gradeStrength > 0.001 || u_shadowFloor > 0.001 || u_neonPop > 0.001) {
          float g = u_gradeStrength;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float sh = 1.0 - smoothstep(0.0, 0.44, luma);
          float hi = smoothstep(0.42, 0.96, luma);
          float minC = min(col.r, min(col.g, col.b));
          float whiteCore = smoothstep(0.68, 0.96, minC);

          // Bloom-guided light chromaticity so warm headlights/rickshaws stay warm gold to their core
          vec3 haloSrgb = linearToSrgb(min((innerB + outerB) * 1.15, vec3(1.0)));
          vec3 chromaRef = col + haloSrgb * 0.65;

          vec3 graded = col;

          // 1. Dusty Charcoal-Teal Shadow Base (muted street shadows so neon reflections pop!)
          graded = mix(graded, graded * vec3(0.84, 0.96, 1.02), sh * g * 0.72);

          // 2. 4-Way Electric Street Neon Palette:
          //    - Cool LEDs & blue reflections -> Electric Cobalt / Ultraviolet-Indigo (#4C66FF)
          //    - Sodium headlights & rickshaws -> Rich Marigold-Amber (#FFB338)
          //    - Taillights & billboards -> Saturated Ruby-Crimson (#FF2A4A)
          //    - Storefronts & signals -> Vivid Emerald-Cyan (#00E8A8)
          float coolLed = smoothstep(-0.02, 0.24, chromaRef.b - chromaRef.r) * smoothstep(0.20, 0.85, max(chromaRef.b, chromaRef.g));
          float warmAmp = smoothstep(0.06, 0.34, chromaRef.r - chromaRef.b) * smoothstep(0.18, 0.80, chromaRef.r);
          float emGreen = smoothstep(0.06, 0.32, chromaRef.g - max(chromaRef.r, chromaRef.b * 0.92)) * smoothstep(0.16, 0.75, chromaRef.g);

          // Shift cool streetlamps & wet cyan reflections toward electric cobalt-indigo (protected on white cores)
          vec3 indigoShift = vec3(graded.r * 0.86 + graded.b * 0.14, graded.g * 0.92, min(1.0, graded.b * 1.18 + 0.08 * coolLed));
          graded = mix(graded, indigoShift, coolLed * g * (1.0 - whiteCore * 0.82) * 0.78);

          // Enrich amber headlights, ruby taillights & emerald neon signs
          vec3 warmRich = vec3(min(1.0, graded.r * 1.10), graded.g * 1.01, graded.b * 0.86);
          graded = mix(graded, warmRich, warmAmp * g * (1.0 - whiteCore * 0.78) * 0.72);

          float neonMask = clamp(max(coolLed, max(warmAmp, emGreen)), 0.0, 1.0) * (1.0 - whiteCore * 0.78);
          float l2 = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(graded, l2 + (graded - l2) * (1.0 + 0.46 * g), neonMask * 0.85);

          // 3. Wet Specular Punch: crisp glossy S-curve micro-contrast on wet puddles & highlights
          if (u_neonPop > 0.001) {
            float specCurve = smoothstep(0.24, 0.92, luma);
            vec3 punched = (graded - 0.38) * (1.0 + 0.26 * u_neonPop) + 0.38;
            graded = mix(graded, clamp(punched, 0.0, 1.0), specCurve * u_neonPop * 0.65);
          }

          // 4. Lifted Dusty Charcoal-Teal 35mm Matte Shadow Floor (#141E21 -> authentic pushed street film)
          float matteLift = u_shadowFloor * 0.125;
          vec3 matteSlate = vec3(0.085, 0.125, 0.138);
          graded = graded * (1.0 - matteLift * 0.55) + matteSlate * (matteLift * 1.15 * (0.45 + 0.55 * sh));

          col = graded;
        }

        outFinal = col;
      }

      // Apply 1-LSB Triangular PDF Dithering so dark skies & soft halos never show 8-bit contour bands
      outFinal += vec3(tpdfDither(gl_FragCoord.xy));
      fragColor = vec4(clamp(outFinal, 0.0, 1.0), 1.0);
    }
  `;

  // =========================================================================
  // ENGINE FACTORY
  // =========================================================================
  function create(gl, quadVAO) {
    if (!gl || !quadVAO) return null;

    function compile(type, src, label) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(`Darkroom Atmo GLSL compile error (${label}):`, gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    function makeProg(fsSrc, label) {
      const vs = compile(gl.VERTEX_SHADER, VS_QUAD, "VS_QUAD");
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc, label);
      if (!vs || !fs) return null;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error(`Darkroom Atmo GLSL link error (${label}):`, gl.getProgramInfoLog(prog));
        gl.deleteProgram(prog);
        return null;
      }
      return prog;
    }

    // Probe RGBA16F renderability + linear filtering (iOS Safari safe fallback to RGBA8)
    function probeRenderFormat() {
      gl.getExtension("EXT_color_buffer_half_float");
      gl.getExtension("EXT_color_buffer_float");
      gl.getExtension("OES_texture_half_float_linear");
      gl.getExtension("OES_texture_float_linear");

      const testTex = gl.createTexture();
      const testFbo = gl.createFramebuffer();
      let okHalfFloat = false;
      try {
        gl.bindTexture(gl.TEXTURE_2D, testTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, testFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, testTex, 0);
        okHalfFloat = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      } catch {
        okHalfFloat = false;
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(testFbo);
        gl.deleteTexture(testTex);
      }

      return okHalfFloat
        ? { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT, label: "RGBA16F" }
        : { internalFormat: gl.RGBA8, type: gl.UNSIGNED_BYTE, label: "RGBA8" };
    }

    const fmt = probeRenderFormat();

    const progLinearize = makeProg(FS_LINEARIZE, "FS_LINEARIZE");
    const progExtract = makeProg(FS_EXTRACT, "FS_EXTRACT");
    const progSunReduce = makeProg(FS_SUN_REDUCE, "FS_SUN_REDUCE");
    const progRays = makeProg(FS_CREPUSCULAR_RAYS, "FS_CREPUSCULAR_RAYS");
    const progStreaks = makeProg(FS_STREAKS_H, "FS_STREAKS_H");
    const progKawaseDown = makeProg(FS_KAWASE_DOWN, "FS_KAWASE_DOWN");
    const progKawaseUp = makeProg(FS_KAWASE_UP, "FS_KAWASE_UP");
    const progGroundMist = makeProg(FS_GROUND_MIST, "FS_GROUND_MIST");
    const progSoftness = makeProg(FS_OPTICAL_SOFTNESS, "FS_OPTICAL_SOFTNESS");
    const progComposite = makeProg(FS_ATMO_COMPOSITE, "FS_ATMO_COMPOSITE");

    const allProgramsReady = Boolean(
      progLinearize && progExtract && progSunReduce && progRays && progStreaks &&
      progKawaseDown && progKawaseUp && progGroundMist && progSoftness && progComposite
    );

    // Lazy FBO Pool
    const KAWASE_LEVELS = 6;
    let poolW = 0;
    let poolH = 0;
    let rtLinear = null;
    let rtExtract = null;
    let rtHalfExtraA = null;
    let rtHalfExtraB = null;
    let rtMist = null;
    let rtSoft = null;
    let rtComposite = null;
    let mipDown = [];
    let mipUp = [];
    let rtSun32 = null;

    function createRT(w, h, forceRGBA8 = false) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const internalFmt = forceRGBA8 ? gl.RGBA8 : fmt.internalFormat;
      const pixType = forceRGBA8 ? gl.UNSIGNED_BYTE : fmt.type;
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, pixType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex, width: w, height: h };
    }

    function destroyRT(rt) {
      if (!rt) return;
      gl.deleteFramebuffer(rt.fbo);
      gl.deleteTexture(rt.tex);
    }

    function disposePool() {
      destroyRT(rtLinear); rtLinear = null;
      destroyRT(rtExtract); rtExtract = null;
      destroyRT(rtHalfExtraA); rtHalfExtraA = null;
      destroyRT(rtHalfExtraB); rtHalfExtraB = null;
      destroyRT(rtMist); rtMist = null;
      destroyRT(rtSoft); rtSoft = null;
      destroyRT(rtComposite); rtComposite = null;
      for (const rt of mipDown) destroyRT(rt);
      for (const rt of mipUp) destroyRT(rt);
      mipDown = [];
      mipUp = [];
      poolW = 0;
      poolH = 0;
    }

    function dispose() {
      disposePool();
      destroyRT(rtSun32);
      rtSun32 = null;
    }

    function ensurePool(w, h) {
      if (rtLinear && poolW === w && poolH === h) return;
      disposePool();
      poolW = w;
      poolH = h;

      rtLinear = createRT(w, h, false);
      rtExtract = createRT(w, h, false);
      const hw = Math.max(2, Math.floor(w * 0.5));
      const hh = Math.max(2, Math.floor(h * 0.5));
      rtHalfExtraA = createRT(hw, hh, false);
      rtHalfExtraB = createRT(hw, hh, false);
      rtMist = createRT(hw, hh, false);
      rtSoft = createRT(w, h, false);
      // Composite outputs exact sRGB for Darkroom's downstream progGrade
      rtComposite = createRT(w, h, false);

      let mw = w;
      let mh = h;
      for (let i = 0; i < KAWASE_LEVELS; i++) {
        mw = Math.max(2, Math.floor(mw * 0.5));
        mh = Math.max(2, Math.floor(mh * 0.5));
        mipDown.push(createRT(mw, mh, false));
      }
      for (let i = 0; i < KAWASE_LEVELS - 1; i++) {
        mipUp.push(createRT(mipDown[i].width, mipDown[i].height, false));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // On-demand 32x32 Upper-Frame Sun-Anchor Centroid (never called per frame)
    function detectSunAnchor(sourceTex) {
      if (!allProgramsReady || !sourceTex) return [0.5, 0.22];
      if (!rtSun32) rtSun32 = createRT(32, 32, true);

      gl.bindVertexArray(quadVAO);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rtSun32.fbo);
      gl.viewport(0, 0, 32, 32);
      gl.useProgram(progSunReduce);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sourceTex);
      gl.uniform1i(gl.getUniformLocation(progSunReduce, "u_source"), 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const pixels = new Uint8Array(32 * 32 * 4);
      gl.readPixels(0, 0, 32, 32, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      let sumW = 0;
      let sumX = 0;
      let sumY = 0;
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const idx = (y * 32 + x) * 4;
          const w = pixels[idx] / 255.0;
          if (w > 0.02) {
            const u = (x + 0.5) / 32.0;
            const vTopDown = ((y + 0.5) / 32.0) * 0.65;
            sumW += w;
            sumX += u * w;
            sumY += vTopDown * w;
          }
        }
      }

      if (sumW < 0.05) return [0.5, 0.22];
      return [
        clampRange(sumX / sumW, 0.08, 0.92),
        clampRange(sumY / sumW, 0.06, 0.58)
      ];
    }

    function drawQuadTo(rt) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fbo);
      gl.viewport(0, 0, rt.width, rt.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Main Render Entry: executes upstream of Darkroom's progGrade and returns output texture
    function render(sourceTex, targetW, targetH, params, opts = {}) {
      if (!allProgramsReady || !sourceTex || !params || !params.enabled || params.presetId === "none") {
        if (rtLinear) disposePool();
        return null;
      }

      const mode = params.presetId === "7am"
        ? 1
        : params.presetId === "nocturne-mist"
          ? 2
          : params.presetId === "3am"
            ? 3
            : params.presetId === "zero-g"
              ? 4
              : params.presetId === "monsoon"
                ? 5
                : 0;
      if (mode === 0) {
        if (rtLinear) disposePool();
        return null;
      }

      // Interactive half-res evaluation during active drag; full target resolution on release & export
      const scale = opts.interactive ? 0.5 : 1.0;
      const runW = Math.max(4, Math.round((targetW * scale) / 2) * 2);
      const runH = Math.max(4, Math.round((targetH * scale) / 2) * 2);
      const aspect = targetW / Math.max(1.0, targetH);
      const passes = params.passes || {};

      ensurePool(runW, runH);
      gl.bindVertexArray(quadVAO);

      // Pass 0: Linearize Base (sRGB -> Linear, Y-flip once)
      gl.useProgram(progLinearize);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sourceTex);
      gl.uniform1i(gl.getUniformLocation(progLinearize, "u_source"), 0);
      drawQuadTo(rtLinear);

      // Pass 1: Soft-Knee Luma Extract
      gl.useProgram(progExtract);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
      gl.uniform1i(gl.getUniformLocation(progExtract, "u_linearTex"), 0);
      gl.uniform1f(
        gl.getUniformLocation(progExtract, "u_threshold"),
        mode === 3 ? 0.24 : mode === 5 ? 0.30 : mode === 4 ? 0.36 : mode === 1 ? 0.40 : 0.46
      );
      gl.uniform1f(
        gl.getUniformLocation(progExtract, "u_knee"),
        mode === 4 ? 0.38 : mode === 3 ? 0.32 : mode === 5 ? 0.30 : mode === 1 ? 0.34 : 0.30
      );
      gl.uniform1i(gl.getUniformLocation(progExtract, "u_mode"), mode);
      drawQuadTo(rtExtract);

      // Helper to populate first N Jimenez anti-aliased downsample levels when needed
      function runDownsampleLevels(count) {
        gl.useProgram(progKawaseDown);
        let prevTex = rtExtract.tex;
        let prevW = rtExtract.width;
        let prevH = rtExtract.height;
        const locTex = gl.getUniformLocation(progKawaseDown, "u_tex");
        const locHp = gl.getUniformLocation(progKawaseDown, "u_halfPixel");
        const locKaris = gl.getUniformLocation(progKawaseDown, "u_karis");
        gl.uniform1i(locTex, 0);

        for (let i = 0; i < count; i++) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, prevTex);
          gl.uniform2f(locHp, 0.5 / prevW, 0.5 / prevH);
          gl.uniform1i(locKaris, i === 0 ? 1 : 0);
          drawQuadTo(mipDown[i]);
          prevTex = mipDown[i].tex;
          prevW = mipDown[i].width;
          prevH = mipDown[i].height;
        }
      }

      // Pass 3: 6-Level Jimenez Anti-Aliased Downsample + 3x3 Tent Upsample Pyramid
      const enableBloom = passes.bloom !== false && params.bloomIntensity > 0.001;
      let downsampledCount = 0;
      if (enableBloom) {
        runDownsampleLevels(KAWASE_LEVELS);
        downsampledCount = KAWASE_LEVELS;

        // Upsample chain: mipDown[5] -> mipUp[4] -> mipUp[3] -> mipUp[2] -> mipUp[1] -> mipUp[0]
        gl.useProgram(progKawaseUp);
        const uLowLoc = gl.getUniformLocation(progKawaseUp, "u_lowTex");
        const uHighLoc = gl.getUniformLocation(progKawaseUp, "u_highTex");
        const uHpLoc = gl.getUniformLocation(progKawaseUp, "u_halfPixel");
        const uSpreadLoc = gl.getUniformLocation(progKawaseUp, "u_spread");
        const uHighWLoc = gl.getUniformLocation(progKawaseUp, "u_highWeight");
        gl.uniform1i(uLowLoc, 0);
        gl.uniform1i(uHighLoc, 1);

        const spread = mode === 3
          ? 0.96 + params.bloomRadius * 0.34
          : mode === 5
            ? 0.80 + params.bloomRadius * 0.30
            : mode === 4
              ? 0.88 + params.bloomRadius * 0.32
              : 0.84 + params.bloomRadius * 0.34;
        let lowRt = mipDown[KAWASE_LEVELS - 1];
        for (let i = KAWASE_LEVELS - 2; i >= 0; i--) {
          const highRt = mipDown[i];
          const destRt = mipUp[i];
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, lowRt.tex);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, highRt.tex);
          gl.uniform2f(uHpLoc, 0.5 / lowRt.width, 0.5 / lowRt.height);
          gl.uniform1f(uSpreadLoc, spread);
          gl.uniform1f(uHighWLoc, mode === 3 ? 0.22 : mode === 5 ? 0.42 : mode === 4 ? 0.32 : mode === 2 ? 0.36 : 0.28);
          drawQuadTo(destRt);
          lowRt = destRt;
        }
      }

      let baseForCompositeTex = rtLinear.tex;
      let extraTex = rtHalfExtraA.tex;
      let enableExtra = false;
      let enableMist = false;

      if (mode === 1) {
        // ===== 7 AM: 2-Pass Cascaded Crepuscular Rays + Joint-Bilateral Ground Mist =====
        enableExtra = passes.rays !== false && params.rayIntensity > 0.001;
        if (enableExtra) {
          // Guarantee mipDown[0] is freshly pre-filtered even if Bloom is turned off
          if (downsampledCount < 1) {
            runDownsampleLevels(1);
            downsampledCount = 1;
          }

          gl.useProgram(progRays);
          const uLinLoc = gl.getUniformLocation(progRays, "u_linearTex");
          const uExtLoc = gl.getUniformLocation(progRays, "u_extractTex");
          const uSunLoc = gl.getUniformLocation(progRays, "u_sunPos");
          const uTexelLoc = gl.getUniformLocation(progRays, "u_texelSize");
          const uAspLoc = gl.getUniformLocation(progRays, "u_aspect");
          const uRayIntLoc = gl.getUniformLocation(progRays, "u_rayIntensity");
          const uWarmLoc = gl.getUniformLocation(progRays, "u_dawnWarmth");
          const uPassIdxLoc = gl.getUniformLocation(progRays, "u_passIndex");
          const uSunVisLoc = gl.getUniformLocation(progRays, "u_sunVisible");

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(uLinLoc, 0);
          gl.uniform1i(uExtLoc, 1);
          gl.uniform2f(uSunLoc, params.sunPosition[0], params.sunPosition[1]);
          gl.uniform2f(uTexelLoc, 1.0 / rtHalfExtraA.width, 1.0 / rtHalfExtraA.height);
          gl.uniform1f(uAspLoc, aspect);
          gl.uniform1f(uRayIntLoc, params.rayIntensity);
          gl.uniform1f(uWarmLoc, params.dawnWarmth);
          gl.uniform1i(uSunVisLoc, params.sunVisible !== false ? 1 : 0);

          // Pass 2B-1: Fine 36-tap pre-filtered ray march -> rtHalfExtraA
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, mipDown[0].tex);
          gl.uniform1i(uPassIdxLoc, 0);
          drawQuadTo(rtHalfExtraA);

          // Pass 2B-2: Cascaded 28-tap radial smooth + tangent anti-noise + optional sun core -> rtHalfExtraB
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, rtHalfExtraA.tex);
          gl.uniform1i(uPassIdxLoc, 1);
          drawQuadTo(rtHalfExtraB);
          extraTex = rtHalfExtraB.tex;
        }

        enableMist = passes.mist !== false && params.mistDensity > 0.001;
        if (enableMist) {
          gl.useProgram(progGroundMist);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(gl.getUniformLocation(progGroundMist, "u_linearTex"), 0);
          gl.uniform2f(gl.getUniformLocation(progGroundMist, "u_sunPos"), params.sunPosition[0], params.sunPosition[1]);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_mistDensity"), params.mistDensity);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_dawnWarmth"), params.dawnWarmth);
          gl.uniform1i(gl.getUniformLocation(progGroundMist, "u_mode"), 1);
          drawQuadTo(rtMist);
        }
      } else if (mode === 2) {
        // ===== Nocturne Mist: Separable Horizontal Streaks + Tungsten Halation + Optical Lens Softness =====
        const doStreaks = passes.streaks !== false;
        const doHalation = passes.halation !== false;
        enableExtra = (doStreaks || doHalation) && params.halationStrength > 0.001;
        if (enableExtra) {
          if (downsampledCount < 2) {
            runDownsampleLevels(2);
            downsampledCount = 2;
          }

          gl.useProgram(progStreaks);
          const uTexLoc = gl.getUniformLocation(progStreaks, "u_tex");
          const uHaloTexLoc = gl.getUniformLocation(progStreaks, "u_haloTex");
          const uAspLoc = gl.getUniformLocation(progStreaks, "u_aspect");
          const uPassLoc = gl.getUniformLocation(progStreaks, "u_passIndex");
          const uHaloLoc = gl.getUniformLocation(progStreaks, "u_halationStrength");
          const uEnStrLoc = gl.getUniformLocation(progStreaks, "u_enableStreaks");
          const uEnHalLoc = gl.getUniformLocation(progStreaks, "u_enableHalation");
          const uVertLoc = gl.getUniformLocation(progStreaks, "u_vertical");
          gl.uniform1i(uTexLoc, 0);
          gl.uniform1i(uHaloTexLoc, 1);
          gl.uniform1f(uAspLoc, aspect);
          gl.uniform1f(uHaloLoc, params.halationStrength);
          gl.uniform1i(uEnStrLoc, doStreaks ? 1 : 0);
          gl.uniform1i(uEnHalLoc, doHalation ? 1 : 0);
          gl.uniform1i(uVertLoc, 0);

          // Pass 2C-1: Pre-filtered horizontal streaks (mipDown[0]) + smooth continuous halation (mipDown[1])
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, mipDown[0].tex);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, mipDown[1].tex);
          gl.uniform1f(uPassLoc, 0.0);
          drawQuadTo(rtHalfExtraA);

          // Pass 2C-2: Extended horizontal anamorphic streak cascade
          if (doStreaks) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, rtHalfExtraA.tex);
            gl.uniform1f(uPassLoc, 1.0);
            drawQuadTo(rtHalfExtraB);
            extraTex = rtHalfExtraB.tex;
          } else {
            extraTex = rtHalfExtraA.tex;
          }
        }

        if (passes.softness !== false && params.lensSoftness > 0.001) {
          gl.useProgram(progSoftness);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_linearTex"), 0);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_lensSoftness"), params.lensSoftness);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_mode"), 2);
          drawQuadTo(rtSoft);
          baseForCompositeTex = rtSoft.tex;
        }
      } else if (mode === 3) {
        // ===== 3 AM: Enveloping Nocturnal Petrol Fog + Droplet Optical Softness + 3-Tier Mie Scatter =====
        enableMist = passes.mist !== false && params.mistDensity > 0.001;
        if (enableMist) {
          gl.useProgram(progGroundMist);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(gl.getUniformLocation(progGroundMist, "u_linearTex"), 0);
          gl.uniform2f(gl.getUniformLocation(progGroundMist, "u_sunPos"), 0.5, 0.25);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_mistDensity"), params.mistDensity);
          gl.uniform1f(gl.getUniformLocation(progGroundMist, "u_dawnWarmth"), 0.0);
          gl.uniform1i(gl.getUniformLocation(progGroundMist, "u_mode"), 3);
          drawQuadTo(rtMist);
        }

        // Moisture lens softness scales gently with fog density while keeping dark foreground silhouettes crisp
        const fogSoft = Math.min(0.65, 0.14 + params.mistDensity * 0.42);
        if (passes.softness !== false && fogSoft > 0.001) {
          gl.useProgram(progSoftness);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_linearTex"), 0);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_lensSoftness"), fogSoft);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_mode"), 3);
          drawQuadTo(rtSoft);
          baseForCompositeTex = rtSoft.tex;
        }

        // Reuse u_extraTex slot to pass massive 1/32-res mipUp[4] sky-filling fog scatter
        extraTex = mipUp[mipUp.length - 1].tex;
      } else if (mode === 4) {
        // ===== ZERO-G: High-Key Glimmerglass Highlight Softness + Micro Prismatic Glass Sheen =====
        if (passes.softness !== false && params.lensSoftness > 0.001) {
          gl.useProgram(progSoftness);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtLinear.tex);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_linearTex"), 0);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progSoftness, "u_lensSoftness"), params.lensSoftness);
          gl.uniform1i(gl.getUniformLocation(progSoftness, "u_mode"), 4);
          drawQuadTo(rtSoft);
          baseForCompositeTex = rtSoft.tex;
        }
      } else {
        // ===== MONSOON: Vertical Wet-Pavement Shimmer Ribbons + Crisp Electric Halos =====
        enableExtra = passes.streaks !== false && params.halationStrength > 0.001;
        if (enableExtra) {
          if (downsampledCount < 1) {
            runDownsampleLevels(1);
            downsampledCount = 1;
          }

          gl.useProgram(progStreaks);
          gl.uniform1i(gl.getUniformLocation(progStreaks, "u_tex"), 0);
          gl.uniform1i(gl.getUniformLocation(progStreaks, "u_haloTex"), 1);
          gl.uniform1f(gl.getUniformLocation(progStreaks, "u_aspect"), aspect);
          gl.uniform1f(gl.getUniformLocation(progStreaks, "u_halationStrength"), params.halationStrength);
          gl.uniform1i(gl.getUniformLocation(progStreaks, "u_enableStreaks"), 1);
          gl.uniform1i(gl.getUniformLocation(progStreaks, "u_enableHalation"), 0);
          gl.uniform1i(gl.getUniformLocation(progStreaks, "u_vertical"), 1);

          // Pass 2C-1: Initial upward wet reflection gather from mipDown[0]
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, mipDown[0].tex);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, mipDown[0].tex);
          gl.uniform1f(gl.getUniformLocation(progStreaks, "u_passIndex"), 0.0);
          drawQuadTo(rtHalfExtraA);

          // Pass 2C-2: Cascaded vertical wet-asphalt ripple ribbons -> rtHalfExtraB
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rtHalfExtraA.tex);
          gl.uniform1f(gl.getUniformLocation(progStreaks, "u_passIndex"), 1.0);
          drawQuadTo(rtHalfExtraB);
          extraTex = rtHalfExtraB.tex;
        }
      }

      // Pass 5: Atmospheric Composite (Linear -> sRGB output ready for Darkroom progGrade)
      gl.useProgram(progComposite);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, baseForCompositeTex);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_baseTex"), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mipUp[0].tex);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_bloomInner"), 1);

      gl.activeTexture(gl.TEXTURE2);
      const outerMipIdx = (mode === 3 || mode === 5) ? Math.min(2, mipUp.length - 1) : Math.min(3, mipUp.length - 1);
      gl.bindTexture(gl.TEXTURE_2D, mipUp[outerMipIdx].tex);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_bloomOuter"), 2);

      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, extraTex);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_extraTex"), 3);

      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, rtMist.tex);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_mistTex"), 4);

      gl.uniform1i(gl.getUniformLocation(progComposite, "u_mode"), mode);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_aspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_bloomIntensity"), params.bloomIntensity);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_bloomRadius"), params.bloomRadius);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_gradeStrength"), params.gradeStrength);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_shadowFloor"), params.shadowFloor);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_dawnWarmth"), params.dawnWarmth);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_halationStrength"), params.halationStrength);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_neonPop"), params.neonPop !== undefined ? params.neonPop : 0.68);
      gl.uniform1f(gl.getUniformLocation(progComposite, "u_rainAmt"), mode === 5 ? params.mistDensity : 0.0);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_enableBloom"), enableBloom ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_enableExtra"), enableExtra ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(progComposite, "u_enableMist"), enableMist ? 1 : 0);

      drawQuadTo(rtComposite);
      return rtComposite.tex;
    }

    return {
      render,
      detectSunAnchor,
      dispose,
      getCapabilities: () => ({
        ready: allProgramsReady,
        format: fmt.label,
        halfFloat: fmt.label === "RGBA16F"
      })
    };
  }

  window.LiminaAtmoEngine = {
    create,
    createDefaultParams,
    cloneParams,
    PRESET_DEFAULTS
  };
})();
