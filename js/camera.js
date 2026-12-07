// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / WebGL
// ☆ File Name: js/camera.js
// ☆ Date: 2026-11-30
// ☆
// ☆ Description: WebGL real-time found-footage camera engine,
// ☆              tap-for-photo / hold-for-video mobile
// ☆              shutter controller, dynamic shader sliders,
// ☆              video recording + Share Sheet, snapshots,
// ☆              synthetic test signal, and Session Tapes.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  const STORAGE_KEY = "limina_camera_state_v1";
  const LEGACY_STORAGE_KEY = "found_footage_cam_state_v1";
  const HOLD_TO_RECORD_MS = 360;

  const RESOLUTIONS = {
    "480p": { base: 480, width: 640, height: 480, label: "480p VHS" },
    "720p": { base: 720, width: 1280, height: 720, label: "720p HD" },
    "1080p": { base: 1080, width: 1920, height: 1080, label: "1080p Full HD" }
  };

  const ASPECT_RATIOS = {
    "4:3": { ratio: 4 / 3, label: "4:3 Classic (1.33:1)", hud: "4:3", contain: true },
    "16:9": { ratio: 16 / 9, label: "16:9 Widescreen", hud: "16:9", contain: true },
    "9:16": { ratio: 9 / 16, label: "9:16 Vertical", hud: "9:16", contain: true },
    full: { ratio: null, label: "Full Sensor", hud: "FULL", contain: false }
  };

  const FRAME_RATES = {
    "29.97i": {
      renderHz: 59.94,
      captureFps: 29.97,
      cameraIdealFps: 60,
      interlace: true,
      label: "29.97 fps · 59.94i NTSC",
      hud: "29.97i"
    },
    "24p": {
      renderHz: 23.976,
      captureFps: 23.976,
      cameraIdealFps: 24,
      interlace: false,
      label: "23.976 fps Cinema",
      hud: "24p"
    },
    "30p": {
      renderHz: 30,
      captureFps: 30,
      cameraIdealFps: 30,
      interlace: false,
      label: "30 fps Progressive",
      hud: "30p"
    },
    "60p": {
      renderHz: 60,
      captureFps: 60,
      cameraIdealFps: 60,
      interlace: false,
      label: "60 fps Modern Smooth",
      hud: "60p"
    }
  };

  const MIC_ICONS = {
    on: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line>',
    off: '<line x1="1" y1="1" x2="23" y2="23"></line><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line>'
  };

  const DEFAULT_TAPE_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"></rect><circle cx="8" cy="12" r="2.2"></circle><circle cx="16" cy="12" r="2.2"></circle><line x1="8" y1="14.2" x2="16" y2="14.2"></line></svg>';

  const VERTEX_SHADER_SRC = `
    attribute vec2 aPosition;
    varying vec2 vTexCoord;
    uniform float uMirror;
    uniform float uZoom;
    uniform vec2 uCoverScale;
    void main() {
      vec2 uv = aPosition * 0.5 + 0.5;
      if (uMirror > 0.5) uv.x = 1.0 - uv.x;
      uv = (uv - 0.5) * uCoverScale / max(uZoom, 1.0) + 0.5;
      vTexCoord = vec2(uv.x, 1.0 - uv.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  // Real-time WebGL 1.0 Darkroom Film Post-Pass (Film LUT + Halation + Analog Grain)
  const FILM_PASS_VS = `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main() {
      vUv = aPosition * 0.5 + 0.5;
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `;

  const FILM_PASS_FS = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uSceneTex;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uFilmLut;
    uniform float uFilmLutStrength;
    uniform float uFilmHalation;
    uniform float uFilmGrain;

    vec3 applyFilmStockLut(vec3 c, float lutId) {
      float rf = c.r;
      float gf = c.g;
      float bf = c.b;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));

      if (lutId < 1.5) {
        // 1: Kodak Portra 400
        rf = rf * 0.96 + 0.032;
        gf = gf * 0.95 + 0.026;
        bf = bf * 0.92 + 0.030;
        float hi = smoothstep(0.45, 1.0, luma);
        rf += hi * 0.055;
        gf += hi * 0.032;
        bf -= hi * 0.035;
        rf /= 1.0 + 0.08 * max(0.0, rf - 0.7);
        gf /= 1.0 + 0.08 * max(0.0, gf - 0.7);
        return clamp(vec3(rf, gf, bf), 0.0, 1.0);
      } else if (lutId < 2.5) {
        // 2: CineStill 800T
        float sh = 1.0 - smoothstep(0.0, 0.52, luma);
        float hi = smoothstep(0.55, 1.0, luma);
        rf = smoothstep(-0.04, 1.02, rf * 1.04 - sh * 0.045 + hi * 0.065);
        gf = smoothstep(-0.04, 1.02, gf * 1.02 + sh * 0.025 + hi * 0.015);
        bf = smoothstep(-0.04, 1.02, bf * 1.05 + sh * 0.075 - hi * 0.045);
        return clamp(vec3(rf, gf, bf), 0.0, 1.0);
      } else if (lutId < 3.5) {
        // 3: Fuji Velvia 50
        rf = rf - 0.07 * sin(rf * 6.2831853);
        gf = gf - 0.07 * sin(gf * 6.2831853);
        bf = bf - 0.07 * sin(bf * 6.2831853);
        float l2 = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        rf = (l2 + (rf - l2) * 1.38) * 0.97;
        gf = l2 + (gf - l2) * 1.36;
        bf = l2 + (bf - l2) * 1.42 + 0.02 * (1.0 - l2);
        return clamp(vec3(rf, gf, bf), 0.0, 1.0);
      } else {
        // 4: Ilford HP5 B&W
        float mono = 0.34 * rf + 0.54 * gf + 0.12 * bf;
        mono = (pow(max(0.0, mono), 0.94) - 0.45) * 1.24 + 0.46;
        return clamp(vec3(mono * 1.015 + 0.012, mono + 0.010, mono * 0.965 + 0.008), 0.0, 1.0);
      }
    }

    vec3 extractHaloSample(vec2 uv) {
      vec3 s = texture2D(uSceneTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
      float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
      float mask = smoothstep(0.70, 0.96, l);
      return vec3(1.0, 0.24, 0.05) * mask * (0.45 + 0.55 * s.r);
    }

    vec3 hash33(vec3 p3) {
      p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
      p3 += dot(p3, p3.yxz + 33.33);
      return fract((p3.xxy + p3.yxx) * p3.zyx);
    }

    float valueNoise(vec2 p, float seed) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash33(vec3(i, seed)).x;
      float b = hash33(vec3(i + vec2(1.0, 0.0), seed)).x;
      float c = hash33(vec3(i + vec2(0.0, 1.0), seed)).x;
      float d = hash33(vec3(i + vec2(1.0, 1.0), seed)).x;
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    void main() {
      vec3 col = texture2D(uSceneTex, vUv).rgb;

      if (uFilmLut > 0.5 && uFilmLutStrength > 0.001) {
        vec3 graded = applyFilmStockLut(col, uFilmLut);
        col = mix(col, graded, clamp(uFilmLutStrength, 0.0, 1.0));
      }

      if (uFilmHalation > 0.001) {
        float aspectX = uResolution.y / max(1.0, uResolution.x);
        vec2 sc = vec2(aspectX, 1.0);
        float r1 = 0.0095;
        float r2 = 0.020;
        float d2 = r2 * 0.7071;
        // Fast 8-tap dual-ring highlight bloom (zero redundant LUT math per tap)
        vec3 halo = vec3(0.0);
        halo += extractHaloSample(vUv + vec2(r1, 0.0) * sc) * 0.16;
        halo += extractHaloSample(vUv - vec2(r1, 0.0) * sc) * 0.16;
        halo += extractHaloSample(vUv + vec2(0.0, r1) * sc) * 0.16;
        halo += extractHaloSample(vUv - vec2(0.0, r1) * sc) * 0.16;
        halo += extractHaloSample(vUv + vec2(d2, d2) * sc) * 0.09;
        halo += extractHaloSample(vUv + vec2(-d2, d2) * sc) * 0.09;
        halo += extractHaloSample(vUv + vec2(d2, -d2) * sc) * 0.09;
        halo += extractHaloSample(vUv + vec2(-d2, -d2) * sc) * 0.09;
        halo *= (uFilmHalation * 1.70);
        col = 1.0 - (1.0 - col) * (1.0 - clamp(halo, 0.0, 0.92));
      }

      if (uFilmGrain > 0.001) {
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float midtoneWeight = mix(0.35, 1.0, sin(clamp(luma, 0.0, 1.0) * 3.14159265));
        float refAspect = uResolution.x / max(1.0, uResolution.y);
        vec2 grainCoord = (vUv * vec2(refAspect, 1.0) * 900.0) / 1.35;
        float tSeed = fract(uTime * 0.17) * 100.0;
        float gLuma = (valueNoise(grainCoord, tSeed) - 0.5) * 2.0;
        vec3 gChroma = (hash33(vec3(floor(grainCoord), tSeed)) - 0.5) * 0.45;
        col += (vec3(gLuma) + gChroma) * (uFilmGrain * 0.24) * midtoneWeight;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  const FILM_LUT_LABELS = ["Film", "Portra", "800T", "Velvia", "HP5"];

  function getFilters() {
    return window.LIMINA_FILTERS || {};
  }

  function notify(message, type = "info", duration = 2600, action = null) {
    if (window.Limina && typeof window.Limina.toast === "function") {
      window.Limina.toast(message, { type, duration, action });
    }
  }

  // =========================================================================
  // ☆ 1. Persistent Camera & Filter State
  // =========================================================================
  const DEFAULT_FORMAT_VERSION = 6;

  const TUNED_DEFAULT_UNIFORMS_V4 = {
    backrooms: ["uWarp", "uGrain"],
    cctv: ["uNoise"],
    bodycam: ["uBlock"],
    thermal: ["uNoise"],
    aerochrome: ["uGrain"],
    flipphone: ["uCompress"],
    jiraikei: ["uGrain"],
    vaporwave: ["uSmear"],
    weirdcore: ["uWarp"],
    cyberpunk: ["uGlitch", "uBloom"],
    monochrome: ["uGrain"]
  };

  const TUNED_DEFAULT_UNIFORMS_V5 = {
    backrooms: ["uStretch", "uBarrel", "uDiag", "uWarp", "uBleed", "uGrain", "uScanlines"]
  };

  const TUNED_DEFAULT_UNIFORMS_V6 = {
    backrooms: ["uVStretch", "uAspectStretch"]
  };

  const STAMP_ERAS = [
    { id: "real", label: "Real Date", chip: "Real" },
    { id: "1996", label: "1996 VHS", chip: "1996" },
    { id: "1999", label: "1999 Y2K", chip: "1999" },
    { id: "2004", label: "2004 MiniDV", chip: "2004" },
    { id: "glitched", label: "ERR // ??", chip: "ERR" }
  ];

  const TIMER_OPTIONS = [0, 3, 10];
  const GLITCH_KICK_MS = 560;

  function createDefaultState(filters) {
    const firstId = filters.backrooms ? "backrooms" : Object.keys(filters)[0] || "backrooms";
    return {
      activeFilter: firstId,
      facingMode: "environment",
      audioEnabled: true,
      audioFxEnabled: false,
      distortionLevel: 0.7,
      ambientEnabled: false,
      ambientLevel: 0.35,
      burnStamp: false,
      stampEra: "real",
      selfTimer: 0,
      showGrid: false,
      torchEnabled: false,
      doubleTapGlitch: false,
      favorites: [],
      customLooks: [],
      showHud: true,
      resolution: "1080p",
      aspectRatio: "full",
      frameRate: "60p",
      filmLut: 0,
      filmLutStrength: 0.85,
      filmHalation: 0.0,
      filmGrain: 0.0,
      defaultsVersion: DEFAULT_FORMAT_VERSION,
      values: {}
    };
  }

  function loadState(filters) {
    const fallback = createDefaultState(filters);
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ||
        window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const savedVer = parsed.defaultsVersion || 1;
      if (!filters[parsed.activeFilter]) parsed.activeFilter = fallback.activeFilter;
      if (savedVer < 2) {
        parsed.resolution = fallback.resolution;
        parsed.aspectRatio = fallback.aspectRatio;
        parsed.frameRate = fallback.frameRate;
      } else {
        if (!RESOLUTIONS[parsed.resolution]) parsed.resolution = fallback.resolution;
        if (!ASPECT_RATIOS[parsed.aspectRatio]) parsed.aspectRatio = fallback.aspectRatio;
        if (!FRAME_RATES[parsed.frameRate]) parsed.frameRate = fallback.frameRate;
      }
      if (typeof parsed.audioFxEnabled !== "boolean") parsed.audioFxEnabled = fallback.audioFxEnabled;
      if (typeof parsed.distortionLevel !== "number" || Number.isNaN(parsed.distortionLevel)) {
        parsed.distortionLevel = fallback.distortionLevel;
      } else {
        parsed.distortionLevel = Math.max(0, Math.min(1, parsed.distortionLevel));
      }
      if (typeof parsed.ambientEnabled !== "boolean") parsed.ambientEnabled = fallback.ambientEnabled;
      if (typeof parsed.ambientLevel !== "number" || Number.isNaN(parsed.ambientLevel)) {
        parsed.ambientLevel = fallback.ambientLevel;
      } else {
        parsed.ambientLevel = Math.max(0, Math.min(1, parsed.ambientLevel));
      }
      if (typeof parsed.burnStamp !== "boolean") parsed.burnStamp = fallback.burnStamp;
      if (!STAMP_ERAS.some((e) => e.id === parsed.stampEra)) parsed.stampEra = fallback.stampEra;
      if (!TIMER_OPTIONS.includes(parsed.selfTimer)) parsed.selfTimer = fallback.selfTimer;
      if (typeof parsed.showGrid !== "boolean") parsed.showGrid = fallback.showGrid;
      if (typeof parsed.torchEnabled !== "boolean") parsed.torchEnabled = fallback.torchEnabled;
      if (typeof parsed.doubleTapGlitch !== "boolean") parsed.doubleTapGlitch = fallback.doubleTapGlitch;
      if (typeof parsed.filmLut !== "number" || !Number.isInteger(parsed.filmLut) || parsed.filmLut < 0 || parsed.filmLut > 4) {
        parsed.filmLut = fallback.filmLut;
      }
      if (typeof parsed.filmLutStrength !== "number" || Number.isNaN(parsed.filmLutStrength)) {
        parsed.filmLutStrength = fallback.filmLutStrength;
      } else {
        parsed.filmLutStrength = Math.max(0, Math.min(1, parsed.filmLutStrength));
      }
      if (typeof parsed.filmHalation !== "number" || Number.isNaN(parsed.filmHalation)) {
        parsed.filmHalation = fallback.filmHalation;
      } else {
        parsed.filmHalation = Math.max(0, Math.min(1, parsed.filmHalation));
      }
      if (typeof parsed.filmGrain !== "number" || Number.isNaN(parsed.filmGrain)) {
        parsed.filmGrain = fallback.filmGrain;
      } else {
        parsed.filmGrain = Math.max(0, Math.min(1, parsed.filmGrain));
      }
      if (!Array.isArray(parsed.favorites)) {
        parsed.favorites = [];
      } else {
        parsed.favorites = parsed.favorites.filter((id) => Boolean(filters[id]));
      }
      if (!Array.isArray(parsed.customLooks)) {
        parsed.customLooks = [];
      } else {
        parsed.customLooks = parsed.customLooks.filter(
          (look) => look && look.id && look.name && filters[look.filterId] && look.values
        );
      }
      parsed.values = parsed.values || {};
      if (savedVer < 4) {
        for (const [filterId, uniforms] of Object.entries(TUNED_DEFAULT_UNIFORMS_V4)) {
          if (!parsed.values[filterId] || !filters[filterId]) continue;
          for (const u of uniforms) {
            const ctrl = filters[filterId].controls.find((c) => c.uniform === u);
            if (ctrl) parsed.values[filterId][u] = ctrl.default;
          }
        }
      }
      if (savedVer < 5) {
        for (const [filterId, uniforms] of Object.entries(TUNED_DEFAULT_UNIFORMS_V5)) {
          if (!parsed.values[filterId] || !filters[filterId]) continue;
          for (const u of uniforms) {
            const ctrl = filters[filterId].controls.find((c) => c.uniform === u);
            if (ctrl) parsed.values[filterId][u] = ctrl.default;
          }
        }
      }
      if (savedVer < 6) {
        for (const [filterId, uniforms] of Object.entries(TUNED_DEFAULT_UNIFORMS_V6)) {
          if (!parsed.values[filterId] || !filters[filterId]) continue;
          for (const u of uniforms) {
            const ctrl = filters[filterId].controls.find((c) => c.uniform === u);
            if (ctrl) parsed.values[filterId][u] = ctrl.default;
          }
        }
      }
      parsed.defaultsVersion = DEFAULT_FORMAT_VERSION;
      return { ...fallback, ...parsed };
    } catch {
      return fallback;
    }
  }

  function hexToRgb01(hex) {
    const clean = String(hex || "#ffffff").replace("#", "").trim();
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return [r / 255, g / 255, b / 255];
      }
    }
    return [1.0, 1.0, 1.0];
  }

  function hydrateFilterDefaults(appState, filters) {
    for (const [id, filter] of Object.entries(filters)) {
      if (!appState.values[id]) appState.values[id] = {};
      for (const ctrl of filter.controls) {
        if (ctrl.type === "color") {
          if (typeof appState.values[id][ctrl.uniform] !== "string" || !/^#[0-9a-fA-F]{6}$/.test(appState.values[id][ctrl.uniform])) {
            appState.values[id][ctrl.uniform] = ctrl.default;
          }
        } else if (typeof appState.values[id][ctrl.uniform] !== "number") {
          appState.values[id][ctrl.uniform] = ctrl.default;
        }
      }
    }
  }

  // =========================================================================
  // ☆ 2. Synthetic Liminal Test Signal (fallback when no camera available)
  // =========================================================================
  function createTestSignalGenerator() {
    const offscreen = document.createElement("canvas");
    offscreen.width = 640;
    offscreen.height = 480;
    const ctx = offscreen.getContext("2d");

    function draw(nowMs) {
      if (!ctx) return offscreen;
      const isLandscape = window.innerWidth >= window.innerHeight;
      const targetW = isLandscape ? 640 : 480;
      const targetH = isLandscape ? 480 : 640;
      if (offscreen.width !== targetW || offscreen.height !== targetH) {
        offscreen.width = targetW;
        offscreen.height = targetH;
      }

      const t = nowMs * 0.001;
      const w = offscreen.width;
      const h = offscreen.height;

      const swayX = Math.sin(t * 1.1) * 14;
      const swayY = Math.cos(t * 0.85) * 9;

      const gradWall = ctx.createLinearGradient(0, 0, w, h);
      gradWall.addColorStop(0, "#c8aa24");
      gradWall.addColorStop(0.5, "#dfc236");
      gradWall.addColorStop(1, "#a68b1c");
      ctx.fillStyle = gradWall;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "rgba(85, 68, 12, 0.14)";
      for (let x = -20; x < w + 40; x += 28) {
        ctx.fillRect(x + swayX * 0.3, 0, 10, h);
      }

      ctx.fillStyle = "#32373e";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w * 0.78 + swayX, h * 0.24 + swayY);
      ctx.lineTo(w * 0.22 + swayX, h * 0.24 + swayY);
      ctx.closePath();
      ctx.fill();

      const flicker = 0.86 + Math.sin(t * 29.0) * 0.05 + (Math.sin(t * 7.3) > 0.92 ? -0.18 : 0);
      ctx.fillStyle = `rgba(255, 250, 218, ${flicker.toFixed(2)})`;
      ctx.fillRect(w * 0.36 + swayX * 0.7, h * 0.06 + swayY * 0.5, w * 0.28, h * 0.07);

      ctx.fillStyle = "#5f656d";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.78 + swayX, h * 0.72 + swayY);
      ctx.lineTo(w * 0.22 + swayX, h * 0.72 + swayY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(26, 30, 36, 0.45)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 6; i++) {
        const frac = i / 6;
        ctx.beginPath();
        ctx.moveTo(w * frac, h);
        ctx.lineTo(w * (0.22 + frac * 0.56) + swayX, h * 0.72 + swayY);
        ctx.stroke();
      }

      ctx.fillStyle = "#262b33";
      ctx.fillRect(w * 0.22 + swayX, h * 0.69 + swayY, w * 0.56, 12);

      const dx = w * 0.44 + swayX;
      const dy = h * 0.3 + swayY;
      const dw = w * 0.14;
      const dh = h * 0.41;

      const spill = ctx.createLinearGradient(dx + dw * 0.5, dy + dh, dx - 60, h);
      spill.addColorStop(0, "rgba(255, 168, 52, 0.58)");
      spill.addColorStop(1, "rgba(255, 168, 52, 0.0)");
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.moveTo(dx, dy + dh);
      ctx.lineTo(dx + dw, dy + dh);
      ctx.lineTo(dx + dw + 40, h);
      ctx.lineTo(dx - 95, h);
      ctx.closePath();
      ctx.fill();

      const doorGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
      doorGrad.addColorStop(0, "#b84306");
      doorGrad.addColorStop(0.6, "#f0790e");
      doorGrad.addColorStop(1, "#ffd060");
      ctx.fillStyle = doorGrad;
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = "#20242a";
      ctx.lineWidth = 5;
      ctx.strokeRect(dx, dy, dw, dh);

      ctx.fillStyle = "rgba(245, 242, 220, 0.78)";
      ctx.font = "bold 16px monospace";
      ctx.fillText("LIMINA // TEST SIGNAL", 24, 34);
      ctx.font = "14px monospace";
      ctx.fillText(`T+${t.toFixed(1)}s`, 24, 54);

      return offscreen;
    }

    return { canvas: offscreen, draw };
  }

  // =========================================================================
  // ☆ 3. Camera Studio Controller
  // =========================================================================
  function initCameraStudio() {
    const filters = getFilters();
    const video = document.getElementById("camera-video");
    const canvas = document.getElementById("glcanvas");
    if (!video || !canvas || Object.keys(filters).length === 0) return;

    const appState = loadState(filters);
    hydrateFilterDefaults(appState, filters);

    // Runtime state
    let currentStream = null;
    let sourceMode = "idle"; // "idle" | "camera" | "signal"
    let captureMode = "photo"; // "photo" (default: tap=photo, hold=video) | "video"
    let hasAttemptedStart = false;
    let renderActive = true;

    // Recorder & Shutter Hold state
    let mediaRecorder = null;
    let activeRecAudioFx = null;
    let recordingUsesStamp = false;
    let recordedChunks = [];
    let recStartTime = 0;
    let recTimerInterval = null;
    let recPosterUrl = null;
    let recPosterBlob = null;
    let holdTimer = null;
    let activePointerId = null;
    let holdTriggeredRecording = false;
    let startedFromPhotoHold = false;

    // Self-timer, Glitch Kick, Pinch-to-Zoom & Media Import state
    let selfTimerInterval = null;
    let glitchKickUntil = 0;
    let importedMedia = null; // { kind: "image" | "video", el, url, name }
    let pinchStartDist = 0;
    let pinchStartZoom = 1.0;
    let lastCanvasTapAt = 0;

    // Offscreen 2D canvas used only when Burn-In Camcorder Stamp is enabled
    const stampCanvas = document.createElement("canvas");
    const stampCtx = stampCanvas.getContext("2d");

    let saveBadgeTimer = null;
    let pendingSnapshot = null;
    let zoomLevel = 1.0;
    let appliedHardwareZoom = 1.0;
    let zoomFadeTimer = null;
    let lastFieldTimestamp = 0;
    let fieldParity = 0;
    let fieldPrimed = false;
    let openTray = null; // null | "effects" | "format"
    let activeCategory = "all";
    const sessionTapes = [];

    const testSignal = createTestSignalGenerator();

    // DOM elements
    const stageEl = document.getElementById("camera-stage");
    const overlayEl = document.getElementById("camera-overlay");
    const overlayTitleEl = document.getElementById("camera-overlay-title");
    const overlayMsgEl = document.getElementById("camera-overlay-msg");
    const retryCamBtn = document.getElementById("camera-retry-btn");
    const signalBtn = document.getElementById("camera-signal-btn");
    const flashEl = document.getElementById("camera-flash");

    const hudOverlayEl = document.getElementById("viewfinder-hud");
    const hudFilterEl = document.getElementById("hud-filter-label");
    const hudRecPillEl = document.getElementById("hud-rec-pill");
    const hudRecTimeEl = document.getElementById("hud-rec-time");
    const hudDateEl = document.getElementById("hud-date-stamp");
    const hudFormatEl = document.getElementById("hud-format-stamp");

    const quickFilterChipsEl = document.getElementById("quick-filter-chips");
    const fxCategoryPillsEl = document.getElementById("fx-category-pills");
    const fxFilterCardsEl = document.getElementById("fx-filter-cards");
    const fxSavedLooksWrapEl = document.getElementById("fx-saved-looks");
    const fxSavedLooksListEl = document.getElementById("fx-saved-looks-list");
    const fxActiveNameEl = document.getElementById("fx-active-name");
    const fxActiveDescEl = document.getElementById("fx-active-desc");
    const fxAudioProfileNameEl = document.getElementById("fx-audio-profile-name");
    const fxPreviewAmbientBtn = document.getElementById("fx-preview-ambient-btn");
    const dynamicControlsEl = document.getElementById("dynamicControls");
    const savedBadgeEl = document.getElementById("savedBadge");
    const saveLookBtn = document.getElementById("saveLookBtn");
    const saveLookForm = document.getElementById("save-look-form");
    const saveLookNameInput = document.getElementById("save-look-name");
    const resetFilterBtn = document.getElementById("resetBtn");
    const resetAllBtn = document.getElementById("resetAllFiltersBtn");

    // Full-bleed mobile camera controls
    const flipBtn = document.getElementById("flipBtn");
    const railHudBtn = document.getElementById("rail-hud-btn");
    const railHudLabel = document.getElementById("rail-hud-label");
    const railMicBtn = document.getElementById("rail-mic-btn");
    const railMicIcon = document.getElementById("rail-mic-icon");
    const railMicLabel = document.getElementById("rail-mic-label");
    const railAudioFxBtn = document.getElementById("rail-audiofx-btn");
    const railAudioFxLabel = document.getElementById("rail-audiofx-label");

    const shutterBtn = document.getElementById("shutterBtn");
    const shutterHintEl = document.getElementById("shutter-hint");
    const modePhotoBtn = document.getElementById("mode-photo-btn");
    const modeVideoBtn = document.getElementById("mode-video-btn");
    const effectsToggleBtn = document.getElementById("effectsToggleBtn");
    const formatToggleBtn = document.getElementById("formatToggleBtn");
    const effectsTrayEl = document.getElementById("effects-tray");
    const formatTrayEl = document.getElementById("format-tray");
    const filmTrayEl = document.getElementById("film-tray");
    const railFilmBtn = document.getElementById("rail-film-btn");
    const railFilmLabel = document.getElementById("rail-film-label");
    const filmLutMixRow = document.getElementById("film-lut-mix-row");
    const filmLutStrengthInput = document.getElementById("film-lut-strength");
    const filmLutStrengthVal = document.getElementById("film-lut-strength-val");
    const filmHalationInput = document.getElementById("film-halation");
    const filmHalationVal = document.getElementById("film-halation-val");
    const filmGrainInput = document.getElementById("film-grain");
    const filmGrainVal = document.getElementById("film-grain-val");
    const filmResetBtn = document.getElementById("film-reset-btn");

    // FX Lab Live Preview Controls & Sub-Tabs
    const fxSampleBtn = document.getElementById("fx-sample-btn");
    const fxHoldRawBtn = document.getElementById("fx-hold-raw-btn");
    const fxSubtabPresetsBtn = document.getElementById("fx-subtab-presets");
    const fxSubtabSlidersBtn = document.getElementById("fx-subtab-sliders");
    const fxSubtabFilterName = document.getElementById("fx-subtab-filter-name");
    const fxPanelPresetsEl = document.getElementById("fx-panel-presets");
    const fxPanelSlidersEl = document.getElementById("fx-panel-sliders");

    let fxSamplePreview = false;
    let fxHoldRaw = false;
    let fxSampleCanvas = null;
    let fxActiveSubtab = "presets";

    // Procedural 100% offline Liminal Corridor & Optical Reference Scene for FX Lab preview
    function getFxSampleCanvas() {
      if (fxSampleCanvas) return fxSampleCanvas;
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      const g = c.getContext("2d");

      // Distant glowing back wall + warm fluorescent ambient
      const bg = g.createLinearGradient(0, 0, 0, 720);
      bg.addColorStop(0, "#1c1a12");
      bg.addColorStop(0.42, "#594e2c");
      bg.addColorStop(0.68, "#3e3721");
      bg.addColorStop(1, "#1e1a11");
      g.fillStyle = bg;
      g.fillRect(0, 0, 1280, 720);

      // Perspective ceiling, floor, and yellow Backrooms corridor walls
      const vx = 640, vy = 340;
      // Ceiling
      g.fillStyle = "#2b281c";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(1280, 0); g.lineTo(860, 220); g.lineTo(420, 220); g.closePath(); g.fill();
      // Floor
      g.fillStyle = "#4c4226";
      g.beginPath(); g.moveTo(0, 720); g.lineTo(1280, 720); g.lineTo(860, 495); g.lineTo(420, 495); g.closePath(); g.fill();
      // Left wall
      const lw = g.createLinearGradient(0, 0, 430, 0);
      lw.addColorStop(0, "#b8a258"); lw.addColorStop(1, "#5c502b");
      g.fillStyle = lw;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(420, 220); g.lineTo(420, 495); g.lineTo(0, 720); g.closePath(); g.fill();
      // Right wall
      const rw = g.createLinearGradient(1280, 0, 850, 0);
      rw.addColorStop(0, "#ae9950"); rw.addColorStop(1, "#564a27");
      g.fillStyle = rw;
      g.beginPath(); g.moveTo(1280, 0); g.lineTo(860, 220); g.lineTo(860, 495); g.lineTo(1280, 720); g.closePath(); g.fill();

      // Perspective vertical wall panels (ideal visual reference for stretch, barrel & diagonal distortion!)
      g.strokeStyle = "rgba(38, 32, 16, 0.36)";
      g.lineWidth = 2;
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const lx = 420 * t;
        const lyTop = 220 * t;
        const lyBot = 720 - (720 - 495) * t;
        g.beginPath(); g.moveTo(lx, lyTop); g.lineTo(lx, lyBot); g.stroke();
        const rx = 1280 - 420 * t;
        g.beginPath(); g.moveTo(rx, lyTop); g.lineTo(rx, lyBot); g.stroke();
      }

      // Perspective floor tile grid
      g.strokeStyle = "rgba(25, 22, 12, 0.32)";
      g.lineWidth = 1.5;
      for (let k = -4; k <= 4; k++) {
        g.beginPath();
        g.moveTo(vx + k * 55, 495);
        g.lineTo(vx + k * 210, 720);
        g.stroke();
      }
      for (let r = 1; r <= 6; r++) {
        const p = Math.pow(r / 6, 1.5);
        const y = 495 + (720 - 495) * p;
        const xOff = 420 * (1 - p);
        g.beginPath(); g.moveTo(xOff, y); g.lineTo(1280 - xOff, y); g.stroke();
      }

      // Recessed fluorescent ceiling light troffers (ideal for Halation & Chroma Bleed!)
      const lights = [
        [520, 45, 240, 46],
        [558, 122, 164, 30],
        [585, 174, 110, 18]
      ];
      lights.forEach(([x, y, w, h]) => {
        const cx = x + w * 0.5, cy = y + h * 0.5;
        const glow = g.createRadialGradient(cx, cy, 4, cx, cy, w * 0.85);
        glow.addColorStop(0, "rgba(255, 252, 224, 0.92)");
        glow.addColorStop(0.35, "rgba(255, 232, 145, 0.42)");
        glow.addColorStop(1, "rgba(255, 210, 90, 0)");
        g.fillStyle = glow;
        g.fillRect(cx - w, cy - w * 0.6, w * 2, w * 1.2);
        g.fillStyle = "#fffef2";
        g.fillRect(x, y, w, h);
      });

      // Distant warm doorway + cool Poolrooms/neon cyan side spill (tests color LUTs & tint!)
      g.fillStyle = "#191710";
      g.fillRect(545, 245, 190, 250);
      const doorGlow = g.createRadialGradient(640, 365, 8, 640, 365, 145);
      doorGlow.addColorStop(0, "#ffffff");
      doorGlow.addColorStop(0.28, "#ffe48f");
      doorGlow.addColorStop(0.65, "rgba(255, 138, 42, 0.35)");
      doorGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = doorGlow;
      g.fillRect(490, 220, 300, 290);
      g.fillStyle = "#fff5d2";
      g.fillRect(588, 286, 104, 209);

      // Subtle red EXIT sign over doorway (great test for red halation & chroma bleed!)
      const exitGlow = g.createRadialGradient(640, 254, 2, 640, 254, 48);
      exitGlow.addColorStop(0, "rgba(255, 70, 50, 0.95)");
      exitGlow.addColorStop(1, "rgba(255, 40, 20, 0)");
      g.fillStyle = exitGlow;
      g.fillRect(585, 210, 110, 88);
      g.fillStyle = "#2b0d0b";
      g.fillRect(612, 242, 56, 22);
      g.fillStyle = "#ff4a3d";
      g.font = "800 13px Consolas, monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("EXIT", 640, 254);

      // Subtle aqua side light reflection on left corridor wall
      const aqua = g.createRadialGradient(135, 385, 8, 135, 385, 165);
      aqua.addColorStop(0, "rgba(110, 245, 255, 0.65)");
      aqua.addColorStop(0.5, "rgba(40, 195, 220, 0.22)");
      aqua.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = aqua;
      g.fillRect(0, 200, 310, 370);

      fxSampleCanvas = c;
      return fxSampleCanvas;
    }

    function setFxSubtab(subtab) {
      fxActiveSubtab = subtab === "sliders" ? "sliders" : "presets";
      if (fxSubtabPresetsBtn) {
        const active = fxActiveSubtab === "presets";
        fxSubtabPresetsBtn.classList.toggle("is-active", active);
        fxSubtabPresetsBtn.setAttribute("aria-selected", String(active));
      }
      if (fxSubtabSlidersBtn) {
        const active = fxActiveSubtab === "sliders";
        fxSubtabSlidersBtn.classList.toggle("is-active", active);
        fxSubtabSlidersBtn.setAttribute("aria-selected", String(active));
      }
      if (fxPanelPresetsEl) fxPanelPresetsEl.hidden = fxActiveSubtab !== "presets";
      if (fxPanelSlidersEl) fxPanelSlidersEl.hidden = fxActiveSubtab !== "sliders";
    }

    function setFxSamplePreview(enabled) {
      fxSamplePreview = Boolean(enabled);
      fieldPrimed = false;
      if (fxSampleBtn) {
        fxSampleBtn.classList.toggle("is-active", fxSamplePreview);
        fxSampleBtn.setAttribute("aria-pressed", String(fxSamplePreview));
        fxSampleBtn.textContent = fxSamplePreview ? "Live Cam" : "Sample";
      }
      if (fxSamplePreview) {
        hideOverlay();
      } else if (sourceMode === "idle") {
        showOverlay("Signal Standby", "Grant camera permission, or tap Sample / Test Signal to preview shaders.");
      }
    }
    const zoomPillEl = document.getElementById("zoom-pill");
    const zoomBarFillEl = document.getElementById("zoom-bar-fill");
    const zoomResetBtn = document.getElementById("zoom-reset-btn");

    // Expanded Studio Tools (Overlays, Burger Menu & Settings)
    const viewfinderGridEl = document.getElementById("viewfinder-grid");
    const timerCountdownEl = document.getElementById("timer-countdown");
    const timerCountdownNumEl = document.getElementById("timer-countdown-num");
    const glitchKickBtn = document.getElementById("glitch-kick-btn");

    const drawerStampBtn = document.getElementById("drawer-stamp-btn");
    const drawerStampChip = document.getElementById("drawer-stamp-chip");
    const drawerEraBtn = document.getElementById("drawer-era-btn");
    const drawerEraChip = document.getElementById("drawer-era-chip");
    const drawerTimerBtn = document.getElementById("drawer-timer-btn");
    const drawerTimerChip = document.getElementById("drawer-timer-chip");
    const drawerTorchBtn = document.getElementById("drawer-torch-btn");
    const drawerTorchChip = document.getElementById("drawer-torch-chip");
    const drawerGridBtn = document.getElementById("drawer-grid-btn");
    const drawerGridChip = document.getElementById("drawer-grid-chip");
    const drawerGlitchBtn = document.getElementById("drawer-glitch-btn");
    const drawerDblGlitchBtn = document.getElementById("drawer-dblglitch-btn");
    const drawerDblGlitchChip = document.getElementById("drawer-dblglitch-chip");

    // Settings preferences
    const prefHudBtn = document.getElementById("pref-hud-btn");
    const prefAudioBtn = document.getElementById("pref-audio-btn");
    const prefAudioFxBtn = document.getElementById("pref-audiofx-btn");
    const prefDistortionSlider = document.getElementById("pref-distortion-level");
    const prefDistortionVal = document.getElementById("pref-distortion-level-val");
    const prefAmbientBtn = document.getElementById("pref-ambient-btn");
    const prefAmbientLevelSlider = document.getElementById("pref-ambient-level");
    const prefAmbientLevelVal = document.getElementById("pref-ambient-level-val");
    const prefBurnStampBtn = document.getElementById("pref-burn-stamp-btn");
    const prefStampEraSelect = document.getElementById("pref-stamp-era-select");
    const prefTimerSelect = document.getElementById("pref-timer-select");
    const prefRatioSelect = document.getElementById("pref-ratio-select");
    const prefFpsSelect = document.getElementById("pref-fps-select");
    const prefResSelect = document.getElementById("pref-resolution-select");
    const devSignalBtn = document.getElementById("dev-toggle-signal-btn");

    // Tapes gallery
    const tapesListEl = document.getElementById("tapes-list");
    const tapesEmptyEl = document.getElementById("tapes-empty");
    const tapesBadgeEl = document.getElementById("tapes-count-badge");
    const tapesStorageMetaEl = document.getElementById("tapes-storage-meta");
    const clearTapesBtn = document.getElementById("clear-tapes-btn");

    function isRecordingNow() {
      return Boolean(mediaRecorder && mediaRecorder.state === "recording");
    }

    // -----------------------------------------------------------------------
    // Debounced save state helper (zero main-thread JSON lag on taps/drags)
    // -----------------------------------------------------------------------
    let saveDebounceTimer = null;
    let stateDirty = false;

    function flushSavedState() {
      if (!stateDirty) return;
      stateDirty = false;
      window.clearTimeout(saveDebounceTimer);
      saveDebounceTimer = null;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
      } catch {
        // Ignore storage quota errors
      }
    }

    function saveState() {
      stateDirty = true;
      window.clearTimeout(saveDebounceTimer);
      saveDebounceTimer = window.setTimeout(flushSavedState, 180);
      if (savedBadgeEl) {
        savedBadgeEl.classList.add("show");
        window.clearTimeout(saveBadgeTimer);
        saveBadgeTimer = window.setTimeout(() => savedBadgeEl.classList.remove("show"), 950);
      }
    }

    window.addEventListener("pagehide", flushSavedState);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushSavedState();
    });

    // -----------------------------------------------------------------------
    // WebGL initialization
    // -----------------------------------------------------------------------
    const gl = canvas.getContext("webgl", {
      preserveDrawingBuffer: false,
      antialias: false,
      powerPreference: "high-performance"
    });

    if (!gl) {
      showOverlay("WebGL Unavailable", "This browser does not support WebGL shader rendering.");
      return;
    }

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Limina GLSL error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vertexShader = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const compiledPrograms = {};

    function getCompiledFilter(filterId) {
      if (compiledPrograms[filterId]) return compiledPrograms[filterId];
      const def = filters[filterId];
      const frag = compileShader(gl.FRAGMENT_SHADER, def.fragmentShader);
      if (!frag) {
        if (filterId !== "raw" && filters.raw) return getCompiledFilter("raw");
        return null;
      }
      const program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, frag);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(`Limina GLSL link error (${filterId}):`, gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        if (filterId !== "raw" && filters.raw) return getCompiledFilter("raw");
        return null;
      }

      const uniformLocations = {
        uTexture: gl.getUniformLocation(program, "uTexture"),
        uPrevTexture: gl.getUniformLocation(program, "uPrevTexture"),
        uTime: gl.getUniformLocation(program, "uTime"),
        uMirror: gl.getUniformLocation(program, "uMirror"),
        uZoom: gl.getUniformLocation(program, "uZoom"),
        uCoverScale: gl.getUniformLocation(program, "uCoverScale"),
        uInterlace: gl.getUniformLocation(program, "uInterlace"),
        uFieldParity: gl.getUniformLocation(program, "uFieldParity"),
        uGlitchKick: gl.getUniformLocation(program, "uGlitchKick"),
        uResolution: gl.getUniformLocation(program, "uResolution")
      };
      for (const ctrl of def.controls) {
        uniformLocations[ctrl.uniform] = gl.getUniformLocation(program, ctrl.uniform);
      }

      compiledPrograms[filterId] = {
        program,
        posLoc: gl.getAttribLocation(program, "aPosition"),
        uniforms: uniformLocations
      };
      return compiledPrograms[filterId];
    }

    function createVideoTexture() {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    }

    // Two alternating field textures for genuine 59.94 fields/s NTSC interlacing
    const fieldTextures = [createVideoTexture(), createVideoTexture()];

    // Optional Real-Time Darkroom Film Post-Pass (LUT + Halation + Analog Grain)
    let filmPost = null;
    let filmFbo = null;
    let filmTex = null;
    let filmFboW = 0;
    let filmFboH = 0;
    let filmFboReady = false;

    function getFilmPostProgram() {
      if (filmPost) return filmPost;
      const vs = compileShader(gl.VERTEX_SHADER, FILM_PASS_VS);
      const fs = compileShader(gl.FRAGMENT_SHADER, FILM_PASS_FS);
      if (!vs || !fs) return null;
      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error("Limina Film Post-Pass link error:", gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        return null;
      }
      filmPost = {
        program,
        posLoc: gl.getAttribLocation(program, "aPosition"),
        uniforms: {
          uSceneTex: gl.getUniformLocation(program, "uSceneTex"),
          uResolution: gl.getUniformLocation(program, "uResolution"),
          uTime: gl.getUniformLocation(program, "uTime"),
          uFilmLut: gl.getUniformLocation(program, "uFilmLut"),
          uFilmLutStrength: gl.getUniformLocation(program, "uFilmLutStrength"),
          uFilmHalation: gl.getUniformLocation(program, "uFilmHalation"),
          uFilmGrain: gl.getUniformLocation(program, "uFilmGrain")
        }
      };
      return filmPost;
    }

    function ensureFilmFbo(w, h) {
      if (filmFbo && filmTex && filmFboW === w && filmFboH === h) return filmFboReady;
      const firstInit = !filmFbo;
      if (!filmTex) filmTex = createVideoTexture();
      gl.bindTexture(gl.TEXTURE_2D, filmTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      if (firstInit) {
        filmFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, filmFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, filmTex, 0);
        filmFboReady = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      if (filmFboReady) {
        filmFboW = w;
        filmFboH = h;
      }
      return filmFboReady;
    }

    // Warm-compile the Film post-pass during idle time so first tap has 0ms shader compile hitch
    const scheduleIdlePrecompile = () => {
      try {
        getFilmPostProgram();
      } catch {
        // Ignore idle precompile errors
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(scheduleIdlePrecompile, { timeout: 1200 });
    } else {
      window.setTimeout(scheduleIdlePrecompile, 650);
    }

    // -----------------------------------------------------------------------
    // Overlay, HUD & Rail Sync Helpers
    // -----------------------------------------------------------------------
    function showOverlay(title, msg) {
      if (!overlayEl) return;
      if (overlayTitleEl) overlayTitleEl.textContent = title;
      if (overlayMsgEl) overlayMsgEl.textContent = msg;
      overlayEl.hidden = false;
    }

    function hideOverlay() {
      if (overlayEl) overlayEl.hidden = true;
    }

    function getFormattedEraDate(era) {
      if (era === "glitched") return "ERR // ?? ?? ????";
      const now = new Date();
      const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      const dd = String(now.getDate()).padStart(2, "0");
      const yyyy = era === "real" ? now.getFullYear() : era;
      return `${months[now.getMonth()]} ${dd} ${yyyy}`;
    }

    function updateHudDisplay() {
      const def = filters[appState.activeFilter];
      if (stageEl) {
        stageEl.classList.toggle("is-hud-hidden", !appState.showHud);
      }
      if (hudOverlayEl) {
        hudOverlayEl.classList.toggle("is-minimal", !appState.showHud);
      }
      if (viewfinderGridEl) {
        viewfinderGridEl.hidden = !appState.showGrid;
      }
      if (hudFilterEl && def) {
        const suffix =
          sourceMode === "signal"
            ? " // TEST"
            : sourceMode === "import"
              ? " // DECK"
              : "";
        hudFilterEl.textContent = `${def.code} · ${def.name.toUpperCase()}${suffix}`;
      }
      if (hudDateEl) {
        hudDateEl.textContent = getFormattedEraDate(appState.stampEra);
      }
      if (hudFormatEl) {
        const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
        const fpsCfg = FRAME_RATES[appState.frameRate] || FRAME_RATES["60p"];
        const stampTag = appState.burnStamp ? " · OSD" : "";
        hudFormatEl.textContent = `${ratioCfg.hud} · ${fpsCfg.hud}${stampTag}`;
      }
    }

    function updatePreferenceControls() {
      const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
      if (canvas) {
        canvas.classList.toggle("is-contained", Boolean(ratioCfg.contain));
      }
      if (prefRatioSelect) {
        prefRatioSelect.value = appState.aspectRatio;
      }
      if (prefFpsSelect) {
        prefFpsSelect.value = appState.frameRate;
      }

      document.querySelectorAll("[data-quick-ratio]").forEach((btn) => {
        const active = btn.getAttribute("data-quick-ratio") === appState.aspectRatio;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      document.querySelectorAll("[data-quick-fps]").forEach((btn) => {
        const active = btn.getAttribute("data-quick-fps") === appState.frameRate;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      document.querySelectorAll("[data-quick-res]").forEach((btn) => {
        const active = btn.getAttribute("data-quick-res") === appState.resolution;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
      if (prefHudBtn) {
        prefHudBtn.textContent = appState.showHud ? "Visible" : "Hidden";
        prefHudBtn.setAttribute("aria-pressed", String(appState.showHud));
      }
      if (railHudBtn) {
        railHudBtn.classList.toggle("is-off", !appState.showHud);
        railHudBtn.setAttribute("aria-pressed", String(appState.showHud));
      }
      if (railHudLabel) {
        railHudLabel.textContent = appState.showHud ? "HUD" : "No HUD";
      }

      if (prefAudioBtn) {
        prefAudioBtn.textContent = appState.audioEnabled ? "On" : "Muted";
        prefAudioBtn.setAttribute("aria-pressed", String(appState.audioEnabled));
      }
      if (railMicBtn) {
        railMicBtn.classList.toggle("is-off", !appState.audioEnabled);
        railMicBtn.setAttribute("aria-pressed", String(appState.audioEnabled));
      }
      if (railMicIcon) {
        railMicIcon.innerHTML = appState.audioEnabled ? MIC_ICONS.on : MIC_ICONS.off;
      }
      if (railMicLabel) {
        railMicLabel.textContent = appState.audioEnabled ? "Mic On" : "Muted";
      }

      const fxOn = Boolean(appState.audioFxEnabled);
      const ambOn = Boolean(appState.ambientEnabled);
      const anyAudioFx = fxOn || ambOn;
      if (railAudioFxBtn) {
        railAudioFxBtn.classList.toggle("is-active", anyAudioFx);
        railAudioFxBtn.classList.toggle("is-off", !anyAudioFx);
        railAudioFxBtn.setAttribute("aria-pressed", String(anyAudioFx));
      }
      if (railAudioFxLabel) {
        railAudioFxLabel.textContent =
          fxOn && ambOn ? "FX + Amb" : fxOn ? "Distort" : ambOn ? "Ambient" : "FX Off";
      }
      if (prefAudioFxBtn) {
        prefAudioFxBtn.textContent = fxOn ? "On" : "Off";
        prefAudioFxBtn.classList.toggle("btn--primary", fxOn);
        prefAudioFxBtn.setAttribute("aria-pressed", String(fxOn));
      }
      if (prefDistortionSlider) {
        prefDistortionSlider.value = String(Math.round((appState.distortionLevel || 0) * 100));
      }
      if (prefDistortionVal) {
        prefDistortionVal.textContent = `${Math.round((appState.distortionLevel || 0) * 100)}%`;
      }
      if (prefAmbientBtn) {
        prefAmbientBtn.textContent = ambOn ? "On" : "Off";
        prefAmbientBtn.classList.toggle("btn--primary", ambOn);
        prefAmbientBtn.setAttribute("aria-pressed", String(ambOn));
      }
      if (prefAmbientLevelSlider) {
        prefAmbientLevelSlider.value = String(Math.round((appState.ambientLevel || 0) * 100));
      }
      if (prefAmbientLevelVal) {
        prefAmbientLevelVal.textContent = `${Math.round((appState.ambientLevel || 0) * 100)}%`;
      }

      // Burn-in stamp, era date, self-timer, torch, grid & double-tap glitch sync
      const eraMeta = STAMP_ERAS.find((e) => e.id === appState.stampEra) || STAMP_ERAS[0];
      if (prefBurnStampBtn) {
        prefBurnStampBtn.textContent = appState.burnStamp ? "On" : "Off";
        prefBurnStampBtn.classList.toggle("btn--primary", appState.burnStamp);
        prefBurnStampBtn.setAttribute("aria-pressed", String(appState.burnStamp));
      }
      if (prefStampEraSelect) {
        prefStampEraSelect.value = appState.stampEra;
      }
      if (prefTimerSelect) {
        prefTimerSelect.value = String(appState.selfTimer || 0);
      }

      if (drawerStampChip) {
        drawerStampChip.textContent = appState.burnStamp ? "On" : "Off";
        drawerStampChip.classList.toggle("is-on", appState.burnStamp);
      }
      if (drawerEraChip) {
        drawerEraChip.textContent = eraMeta.chip;
      }
      if (drawerTimerChip) {
        drawerTimerChip.textContent = appState.selfTimer ? `${appState.selfTimer}s` : "Off";
        drawerTimerChip.classList.toggle("is-on", appState.selfTimer > 0);
      }
      if (drawerTorchChip) {
        drawerTorchChip.textContent = appState.torchEnabled
          ? appState.facingMode === "user"
            ? "Screen"
            : "On"
          : "Off";
        drawerTorchChip.classList.toggle("is-on", appState.torchEnabled);
      }
      if (drawerGridChip) {
        drawerGridChip.textContent = appState.showGrid ? "3×3" : "Off";
        drawerGridChip.classList.toggle("is-on", appState.showGrid);
      }
      if (drawerDblGlitchChip) {
        drawerDblGlitchChip.textContent = appState.doubleTapGlitch ? "On" : "Off";
        drawerDblGlitchChip.classList.toggle("is-on", appState.doubleTapGlitch);
      }

      updateAudioProfileUI();

      if (prefResSelect) {
        prefResSelect.value = appState.resolution;
      }
      if (devSignalBtn) {
        devSignalBtn.textContent = sourceMode === "signal" ? "Active" : "Off";
      }
      updateHudDisplay();
    }

    // -----------------------------------------------------------------------
    // Capture Mode & Shutter Visual State
    // -----------------------------------------------------------------------
    function updateCaptureModeUI() {
      const recording = isRecordingNow();

      if (modePhotoBtn) {
        const isPhoto = captureMode === "photo" && !recording;
        modePhotoBtn.classList.toggle("is-active", isPhoto);
        modePhotoBtn.setAttribute("aria-selected", String(isPhoto));
      }
      if (modeVideoBtn) {
        const isVideo = captureMode === "video" || recording;
        modeVideoBtn.classList.toggle("is-active", isVideo);
        modeVideoBtn.setAttribute("aria-selected", String(isVideo));
      }

      if (shutterBtn) {
        shutterBtn.classList.toggle("is-recording", recording);
        shutterBtn.classList.toggle("is-photo-mode", !recording && captureMode === "photo");
        shutterBtn.classList.toggle("is-video-mode", !recording && captureMode === "video");
        shutterBtn.setAttribute("aria-pressed", String(recording));
        shutterBtn.setAttribute(
          "aria-label",
          recording
            ? "Stop recording"
            : captureMode === "photo"
              ? "Take photo, or hold to record video"
              : "Start video recording"
        );
      }

      if (shutterHintEl) {
        if (recording) {
          shutterHintEl.textContent = "Recording • Tap shutter to stop";
        } else if (captureMode === "photo") {
          shutterHintEl.textContent = "Tap for photo • Hold to record";
        } else {
          shutterHintEl.textContent = "Tap shutter to start recording";
        }
      }

      if (hudRecPillEl) {
        hudRecPillEl.classList.toggle("is-live", recording);
      }
      if (!recording && hudRecTimeEl) {
        hudRecTimeEl.textContent = captureMode === "photo" ? "PHOTO" : "STBY";
      }
      if (glitchKickBtn) {
        glitchKickBtn.hidden = !recording;
      }
    }

    function setCaptureMode(mode) {
      if (isRecordingNow()) return;
      captureMode = mode === "video" ? "video" : "photo";
      updateCaptureModeUI();
    }

    // -----------------------------------------------------------------------
    // Filter Selectors, Favorites, Custom Looks & Dynamic Sliders UI
    // -----------------------------------------------------------------------
    function isFavoriteFilter(id) {
      return Array.isArray(appState.favorites) && appState.favorites.includes(id);
    }

    function toggleFavoriteFilter(id) {
      if (!filters[id]) return;
      const idx = appState.favorites.indexOf(id);
      if (idx === -1) {
        appState.favorites.push(id);
        notify(`Starred ${filters[id].name}`, "info", 1500);
      } else {
        appState.favorites.splice(idx, 1);
      }
      saveState();
      renderCategoryPills();
      renderFilterSelectors();
    }

    function renderSavedLooks() {
      if (!fxSavedLooksWrapEl || !fxSavedLooksListEl) return;
      const looks = Array.isArray(appState.customLooks) ? appState.customLooks : [];
      fxSavedLooksWrapEl.hidden = looks.length === 0;
      fxSavedLooksListEl.innerHTML = "";

      for (const look of looks) {
        const def = filters[look.filterId];
        if (!def) continue;

        const row = document.createElement("div");
        row.className = "saved-look-pill";

        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className = "saved-look-pill__apply";
        applyBtn.innerHTML = `<span class="saved-look-pill__name">${look.name}</span><span class="saved-look-pill__base">${def.code} · ${def.shortName || def.name}</span>`;
        applyBtn.addEventListener("click", () => {
          appState.values[look.filterId] = { ...appState.values[look.filterId], ...look.values };
          selectFilter(look.filterId);
          notify(`Loaded look "${look.name}"`, "success", 1800);
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "saved-look-pill__del";
        delBtn.setAttribute("aria-label", `Delete saved look ${look.name}`);
        delBtn.textContent = "×";
        delBtn.addEventListener("click", () => {
          appState.customLooks = appState.customLooks.filter((item) => item.id !== look.id);
          saveState();
          renderSavedLooks();
          notify(`Removed "${look.name}"`, "info", 1600);
        });

        row.append(applyBtn, delBtn);
        fxSavedLooksListEl.appendChild(row);
      }
    }

    function renderCategoryPills() {
      if (!fxCategoryPillsEl) return;
      const categories = Array.isArray(window.LIMINA_FILTER_CATEGORIES)
        ? window.LIMINA_FILTER_CATEGORIES
        : [{ id: "all", label: "All" }];
      const entries = Object.values(filters);

      fxCategoryPillsEl.innerHTML = "";
      for (const cat of categories) {
        const count =
          cat.id === "all"
            ? entries.length
            : cat.id === "favorites"
              ? appState.favorites.length
              : entries.filter((def) => def.category === cat.id).length;
        const isActive = cat.id === activeCategory;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.role = "tab";
        btn.className = `fx-category-pill${isActive ? " is-active" : ""}`;
        btn.dataset.categoryId = cat.id;
        btn.setAttribute("aria-selected", String(isActive));
        btn.innerHTML = `<span>${cat.label}</span><span class="fx-category-pill__count">${count}</span>`;
        btn.addEventListener("click", () => {
          if (activeCategory === cat.id) return;
          activeCategory = cat.id;
          renderCategoryPills();
          renderFilterSelectors();
        });
        fxCategoryPillsEl.appendChild(btn);
      }
    }

    function renderFilterSelectors() {
      if (quickFilterChipsEl) {
        quickFilterChipsEl.innerHTML = "";
        const orderedEntries = Object.entries(filters).sort(([aId], [bId]) => {
          const aFav = isFavoriteFilter(aId) ? 0 : 1;
          const bFav = isFavoriteFilter(bId) ? 0 : 1;
          return aFav - bFav;
        });

        for (const [id, def] of orderedEntries) {
          const fav = isFavoriteFilter(id);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `filter-chip${id === appState.activeFilter ? " is-active" : ""}${fav ? " is-fav" : ""}`;
          btn.dataset.filterId = id;
          btn.textContent = fav ? `★ ${def.name}` : def.name;
          btn.setAttribute("aria-pressed", String(id === appState.activeFilter));
          btn.addEventListener("click", () => selectFilter(id));
          quickFilterChipsEl.appendChild(btn);
        }
      }

      if (fxFilterCardsEl) {
        fxFilterCardsEl.innerHTML = "";
        const matching = Object.entries(filters).filter(([id, def]) => {
          if (activeCategory === "all") return true;
          if (activeCategory === "favorites") return isFavoriteFilter(id);
          return def.category === activeCategory;
        });

        if (matching.length === 0 && activeCategory === "favorites") {
          const emptyNote = document.createElement("p");
          emptyNote.className = "text-muted fx-empty-note";
          emptyNote.textContent = "Tap the ★ star on any preset to pin your favorite looks here and at the front of the Camera Effects tray.";
          fxFilterCardsEl.appendChild(emptyNote);
          return;
        }

        for (const [id, def] of matching) {
          const fav = isFavoriteFilter(id);
          const card = document.createElement("div");
          card.className = `fx-preset-card${id === appState.activeFilter ? " is-active" : ""}`;
          card.dataset.filterId = id;
          card.setAttribute("role", "button");
          card.tabIndex = 0;
          card.setAttribute("aria-pressed", String(id === appState.activeFilter));
          card.innerHTML = `<span class="fx-preset-card__code">${def.code}</span><span class="fx-preset-card__name">${def.name}</span>`;

          const starBtn = document.createElement("button");
          starBtn.type = "button";
          starBtn.className = `fx-fav-btn${fav ? " is-fav" : ""}`;
          starBtn.setAttribute("aria-label", fav ? `Remove ${def.name} from favorites` : `Favorite ${def.name}`);
          starBtn.setAttribute("aria-pressed", String(fav));
          starBtn.textContent = fav ? "★" : "☆";
          starBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleFavoriteFilter(id);
          });

          card.appendChild(starBtn);
          card.addEventListener("click", () => {
            const alreadyActive = appState.activeFilter === id;
            selectFilter(id);
            if (alreadyActive) setFxSubtab("sliders");
          });
          card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              const alreadyActive = appState.activeFilter === id;
              selectFilter(id);
              if (alreadyActive) setFxSubtab("sliders");
            }
          });
          fxFilterCardsEl.appendChild(card);
        }
      }
    }

    function renderFilterSliders(skipQuickColorSync = false) {
      const filterId = appState.activeFilter;
      const filter = filters[filterId];
      const currentVals = appState.values[filterId];

      if (fxActiveNameEl) fxActiveNameEl.textContent = filter.name;
      if (fxActiveDescEl) fxActiveDescEl.textContent = filter.description || "";
      if (fxSubtabFilterName) fxSubtabFilterName.textContent = filter.shortName || filter.name;
      if (!dynamicControlsEl) return;

      dynamicControlsEl.innerHTML = "";

      for (const ctrl of filter.controls) {
        if (ctrl.type === "color") {
          const row = document.createElement("label");
          row.className = "fx-color-row";

          const meta = document.createElement("div");
          meta.className = "fx-color-row__meta";
          const nameSpan = document.createElement("span");
          nameSpan.className = "fx-color-row__name";
          nameSpan.textContent = ctrl.label;
          const hexSpan = document.createElement("span");
          hexSpan.className = "fx-slider-row__val";
          hexSpan.textContent = String(currentVals[ctrl.uniform]).toUpperCase();
          meta.append(nameSpan, hexSpan);

          const picker = document.createElement("input");
          picker.type = "color";
          picker.className = "fx-color-input";
          picker.value = currentVals[ctrl.uniform];

          picker.addEventListener("input", () => {
            currentVals[ctrl.uniform] = picker.value;
            hexSpan.textContent = picker.value.toUpperCase();
            syncQuickColorRow();
            saveState();
          });

          row.append(meta, picker);
          dynamicControlsEl.appendChild(row);
          continue;
        }

        const row = document.createElement("label");
        row.className = "fx-slider-row";

        const header = document.createElement("div");
        header.className = "fx-slider-row__header";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = ctrl.label;
        nameSpan.title = "Double-tap or double-click to reset";

        const valSpan = document.createElement("span");
        valSpan.className = "fx-slider-row__val";
        valSpan.textContent = currentVals[ctrl.uniform].toFixed(2);

        header.append(nameSpan, valSpan);

        const slider = document.createElement("input");
        slider.type = "range";
        slider.className = "fx-slider";
        slider.min = ctrl.min;
        slider.max = ctrl.max;
        slider.step = ctrl.step;
        slider.value = currentVals[ctrl.uniform];

        slider.addEventListener("input", () => {
          const num = parseFloat(slider.value);
          currentVals[ctrl.uniform] = num;
          valSpan.textContent = num.toFixed(2);
          saveState();
        });

        const resetSingleControl = () => {
          slider.value = ctrl.default;
          currentVals[ctrl.uniform] = ctrl.default;
          valSpan.textContent = Number(ctrl.default).toFixed(2);
          saveState();
          notify(`Reset ${ctrl.label}`, "info", 1400);
        };

        let lastTapAt = 0;
        const onTouchReset = () => {
          const now = Date.now();
          if (now - lastTapAt < 340) {
            lastTapAt = 0;
            resetSingleControl();
          } else {
            lastTapAt = now;
          }
        };

        nameSpan.addEventListener("dblclick", resetSingleControl);
        nameSpan.addEventListener("touchend", onTouchReset, { passive: true });
        slider.addEventListener("dblclick", resetSingleControl);

        row.append(header, slider);
        dynamicControlsEl.appendChild(row);
      }
      if (!skipQuickColorSync) syncQuickColorRow();
    }

    // Inline color picker inside the Camera Effects tray when the active filter has a color tint
    function syncQuickColorRow() {
      if (!effectsTrayEl) return;
      let bar = document.getElementById("quick-color-bar");
      const filterId = appState.activeFilter;
      const filter = filters[filterId];
      const colorCtrl = filter ? filter.controls.find((c) => c.type === "color") : null;

      if (!colorCtrl) {
        if (bar) bar.hidden = true;
        return;
      }

      if (!bar) {
        bar = document.createElement("label");
        bar.id = "quick-color-bar";
        bar.className = "quick-color-bar";
        effectsTrayEl.appendChild(bar);
      }

      const curHex = String(appState.values[filterId][colorCtrl.uniform] || colorCtrl.default);
      bar.hidden = false;
      bar.innerHTML = "";

      const title = document.createElement("span");
      title.className = "quick-color-bar__label";
      title.textContent = colorCtrl.label;

      const right = document.createElement("span");
      right.className = "quick-color-bar__right";

      const hexLabel = document.createElement("span");
      hexLabel.className = "quick-color-bar__hex";
      hexLabel.textContent = curHex.toUpperCase();

      const input = document.createElement("input");
      input.type = "color";
      input.className = "fx-color-input fx-color-input--sm";
      input.value = curHex;
      input.addEventListener("input", () => {
        appState.values[filterId][colorCtrl.uniform] = input.value;
        hexLabel.textContent = input.value.toUpperCase();
        renderFilterSliders(true);
        saveState();
      });

      right.append(hexLabel, input);
      bar.append(title, right);
    }

    function updateAudioProfileUI() {
      const audioFx = window.LiminaAudioFX;
      const profile = audioFx ? audioFx.getProfile(appState.activeFilter) : null;
      if (fxAudioProfileNameEl) {
        fxAudioProfileNameEl.textContent = profile ? profile.name : "Clean Unprocessed Audio";
      }
      if (fxPreviewAmbientBtn) {
        const hasAmb = Boolean(profile && !profile.isBypass && profile.ambient);
        const playing = Boolean(audioFx && audioFx.isPreviewing(appState.activeFilter));
        fxPreviewAmbientBtn.disabled = !hasAmb;
        fxPreviewAmbientBtn.classList.toggle("btn--primary", playing);
        fxPreviewAmbientBtn.setAttribute("aria-pressed", String(playing));
        fxPreviewAmbientBtn.textContent = !hasAmb
          ? "No Ambient"
          : playing
            ? "Stop Preview"
            : "Preview Sound";
      }
    }

    function selectFilter(filterId) {
      if (!filters[filterId]) return;
      const audioFx = window.LiminaAudioFX;
      const wasPreviewing = Boolean(audioFx && audioFx.isPreviewing());
      appState.activeFilter = filterId;
      renderFilterSelectors();
      renderFilterSliders();
      updateHudDisplay();
      if (wasPreviewing && audioFx) {
        audioFx.stopPreview();
        const nextProf = audioFx.getProfile(filterId);
        if (nextProf && !nextProf.isBypass && nextProf.ambient) {
          audioFx.togglePreviewAmbient(filterId, appState.ambientLevel);
        }
      }
      updateAudioProfileUI();
      saveState();
    }

    // -----------------------------------------------------------------------
    // Camera Stream & Synthetic Signal Management
    // -----------------------------------------------------------------------
    function stopCameraTracks() {
      if (currentStream) {
        currentStream.getTracks().forEach((track) => track.stop());
        currentStream = null;
      }
      video.srcObject = null;
    }

    function enableTestSignal(announce = true) {
      stopCameraTracks();
      sourceMode = "signal";
      fieldPrimed = false;
      hideOverlay();
      updatePreferenceControls();
      if (announce) {
        notify("Test Signal active — previewing shaders without camera.", "warning", 2400);
      }
    }

    async function startCamera() {
      hasAttemptedStart = true;
      fieldPrimed = false;
      stopCameraTracks();

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        sourceMode = "idle";
        showOverlay(
          "Camera Unavailable",
          "Camera access requires HTTPS (or localhost) in a supported mobile browser. You can still test shaders using Test Signal."
        );
        updatePreferenceControls();
        return false;
      }

      const res = RESOLUTIONS[appState.resolution] || RESOLUTIONS["1080p"];
      const fpsCfg = FRAME_RATES[appState.frameRate] || FRAME_RATES["60p"];
      const videoConstraints = {
        facingMode: { ideal: appState.facingMode },
        width: { ideal: res.width },
        height: { ideal: res.height },
        frameRate: { ideal: fpsCfg.cameraIdealFps }
      };

      try {
        currentStream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: appState.audioEnabled
        });
      } catch (firstErr) {
        if (appState.audioEnabled) {
          try {
            currentStream = await navigator.mediaDevices.getUserMedia({
              video: videoConstraints,
              audio: false
            });
            notify("Camera ready (microphone unavailable — video only).", "warning", 2600);
          } catch (secondErr) {
            sourceMode = "idle";
            showOverlay(
              "Camera Access Needed",
              `${secondErr.message || firstErr.message}. Grant camera permission or use Test Signal.`
            );
            updatePreferenceControls();
            return false;
          }
        } else {
          sourceMode = "idle";
          showOverlay(
            "Camera Access Needed",
            `${firstErr.message}. Grant camera permission or use Test Signal.`
          );
          updatePreferenceControls();
          return false;
        }
      }

      try {
        video.srcObject = currentStream;
        await video.play();
        sourceMode = "camera";
        hideOverlay();
        if (appState.torchEnabled && appState.facingMode === "environment") {
          applyTorchState(true, false);
        } else {
          updatePreferenceControls();
        }
        return true;
      } catch (playErr) {
        sourceMode = "idle";
        showOverlay("Camera Standby", `Tap Start Camera to begin (${playErr.message}).`);
        updatePreferenceControls();
        return false;
      }
    }

    // -----------------------------------------------------------------------
    // Burn-In Camcorder Stamp Compositor & Imported Media Deck
    // -----------------------------------------------------------------------
    function drawStampedFrame(nowMs) {
      if (!stampCtx || canvas.width <= 0 || canvas.height <= 0) return canvas;
      if (stampCanvas.width !== canvas.width || stampCanvas.height !== canvas.height) {
        stampCanvas.width = canvas.width;
        stampCanvas.height = canvas.height;
      }

      const w = stampCanvas.width;
      const h = stampCanvas.height;
      stampCtx.drawImage(canvas, 0, 0, w, h);

      const minDim = Math.min(w, h);
      const fs = Math.max(15, Math.round(minDim * 0.036));
      const padX = Math.round(w * 0.045);
      const padY = Math.round(h * 0.045);
      const def = filters[appState.activeFilter];
      const recording = isRecordingNow();

      stampCtx.save();
      stampCtx.font = `700 ${fs}px "SFMono-Regular", Consolas, Menlo, monospace`;
      stampCtx.textBaseline = "top";
      stampCtx.lineJoin = "round";
      stampCtx.lineWidth = Math.max(2.5, fs * 0.14);
      stampCtx.strokeStyle = "rgba(8, 10, 14, 0.88)";
      stampCtx.fillStyle = "rgba(245, 242, 220, 0.94)";

      const drawText = (txt, x, y, fill = "rgba(245, 242, 220, 0.94)") => {
        stampCtx.fillStyle = fill;
        stampCtx.strokeText(txt, x, y);
        stampCtx.fillText(txt, x, y);
      };

      // Top-left: REC / PLAY + Channel Code
      const topLeftText = recording
        ? `REC  ${def ? def.code : "CH-00"}`
        : `PLAY ►  ${def ? def.code : "CH-00"}`;
      if (recording) {
        const dotR = Math.max(4, fs * 0.28);
        const blinkOn = Math.floor(nowMs / 480) % 2 === 0;
        if (blinkOn) {
          stampCtx.fillStyle = "#e6392e";
          stampCtx.beginPath();
          stampCtx.arc(padX + dotR, padY + fs * 0.5, dotR, 0, Math.PI * 2);
          stampCtx.fill();
        }
        drawText(topLeftText, padX + dotR * 2.8, padY);
      } else {
        drawText(topLeftText, padX, padY);
      }

      // Top-right: SP + Battery icon
      const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
      const topRightText = `SP  ${ratioCfg.hud}`;
      const trW = stampCtx.measureText(topRightText).width;
      const batW = Math.round(fs * 1.35);
      const batH = Math.round(fs * 0.68);
      const batX = w - padX - batW;
      const batY = padY + Math.round((fs - batH) * 0.5);
      drawText(topRightText, batX - trW - fs * 0.6, padY);

      stampCtx.strokeStyle = "rgba(245, 242, 220, 0.9)";
      stampCtx.lineWidth = Math.max(1.5, fs * 0.09);
      stampCtx.strokeRect(batX, batY, batW, batH);
      stampCtx.fillStyle = "rgba(245, 242, 220, 0.9)";
      stampCtx.fillRect(batX + batW, batY + batH * 0.25, Math.max(2, fs * 0.14), batH * 0.5);
      stampCtx.fillRect(batX + 3, batY + 3, (batW - 6) * 0.72, batH - 6);

      // Bottom-left: Era Date + Live Time / Recording Timecode
      const dateStr = getFormattedEraDate(appState.stampEra);
      let timeStr = "";
      if (recording) {
        const elapsed = Math.max(0, Date.now() - recStartTime);
        const hh = String(Math.floor(elapsed / 3600000)).padStart(2, "0");
        const mm = String(Math.floor((elapsed % 3600000) / 60000)).padStart(2, "0");
        const ss = String(Math.floor((elapsed % 60000) / 1000)).padStart(2, "0");
        const ff = String(Math.floor(((elapsed % 1000) / 1000) * 30)).padStart(2, "0");
        timeStr = `${hh}:${mm}:${ss}:${ff}`;
      } else {
        const d = new Date();
        timeStr = d.toTimeString().slice(0, 8);
      }

      stampCtx.textBaseline = "bottom";
      drawText(timeStr, padX, h - padY - fs * 1.25);
      drawText(dateStr, padX, h - padY);
      stampCtx.restore();

      return stampCanvas;
    }

    function clearImportedMedia() {
      if (!importedMedia) return;
      if (importedMedia.kind === "video" && importedMedia.el) {
        try {
          importedMedia.el.pause();
          importedMedia.el.src = "";
        } catch {
          // Ignore cleanup errors
        }
      }
      if (importedMedia.url) {
        URL.revokeObjectURL(importedMedia.url);
      }
      importedMedia = null;
    }

    function exitImportMode(restartCamera = true) {
      if (isRecordingNow()) stopRecording();
      clearImportedMedia();
      if (restartCamera) {
        startCamera();
      }
      updateHudDisplay();
    }

    function loadImportedMedia(file) {
      if (!file) return;
      if (isRecordingNow()) stopRecording();
      stopCameraTracks();
      clearImportedMedia();

      const url = URL.createObjectURL(file);
      const isVideo = file.type && file.type.startsWith("video/");

      if (isVideo) {
        const vid = document.createElement("video");
        vid.src = url;
        vid.playsInline = true;
        vid.loop = true;
        vid.muted = true;
        vid.crossOrigin = "anonymous";
        vid.addEventListener(
          "loadeddata",
          () => {
            importedMedia = { kind: "video", el: vid, url, name: file.name };
            sourceMode = "import";
            fieldPrimed = false;
            hideOverlay();
            vid.play().catch(() => {});
            if (importBannerEl) importBannerEl.hidden = false;
            if (importBannerLabelEl) importBannerLabelEl.textContent = `DECK VIDEO · ${file.name}`;
            if (importSaveBtn) importSaveBtn.textContent = "Record Filtered";
            setCaptureMode("video");
            if (window.Limina && typeof window.Limina.setTab === "function") {
              window.Limina.setTab("camera");
            }
            updatePreferenceControls();
            notify("Video loaded into Tape Deck — pick any shader & tap Record!", "success", 3200);
          },
          { once: true }
        );
        vid.addEventListener(
          "error",
          () => {
            URL.revokeObjectURL(url);
            notify("Could not load that video file.", "danger");
          },
          { once: true }
        );
      } else {
        const img = new Image();
        img.onload = () => {
          // Pre-scale huge phone photos (12MP-48MP) once onto a GPU-friendly canvas
          // so WebGL uploads & samples fast without texture-cache thrashing.
          const natW = img.naturalWidth || 1;
          const natH = img.naturalHeight || 1;
          const gpuMax = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
          const maxTexEdge = Math.min(2048, gpuMax);
          let scaledW = natW;
          let scaledH = natH;
          if (Math.max(natW, natH) > maxTexEdge) {
            const ratio = maxTexEdge / Math.max(natW, natH);
            scaledW = Math.max(2, Math.round((natW * ratio) / 2) * 2);
            scaledH = Math.max(2, Math.round((natH * ratio) / 2) * 2);
          }

          let mediaSource = img;
          let retainedUrl = url;
          try {
            const offscreen = document.createElement("canvas");
            offscreen.width = scaledW;
            offscreen.height = scaledH;
            const offCtx = offscreen.getContext("2d");
            if (offCtx) {
              offCtx.drawImage(img, 0, 0, scaledW, scaledH);
              mediaSource = offscreen;
              URL.revokeObjectURL(url);
              retainedUrl = null;
            }
          } catch {
            // Fall back to raw Image if canvas draw fails
          }

          importedMedia = {
            kind: "image",
            el: mediaSource,
            width: scaledW,
            height: scaledH,
            url: retainedUrl,
            name: file.name
          };
          sourceMode = "import";
          fieldPrimed = false;
          hideOverlay();
          if (importBannerEl) importBannerEl.hidden = false;
          if (importBannerLabelEl) importBannerLabelEl.textContent = `DECK PHOTO · ${file.name}`;
          if (importSaveBtn) importSaveBtn.textContent = "Export PNG";
          setCaptureMode("photo");
          if (window.Limina && typeof window.Limina.setTab === "function") {
            window.Limina.setTab("camera");
          }
          updatePreferenceControls();
          notify("Photo loaded into Tape Deck — browse any shader & tap Export!", "success", 3200);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          notify("Could not load that image file.", "danger");
        };
        img.src = url;
      }
    }

    function triggerGlitchKick(announce = false) {
      glitchKickUntil = performance.now() + GLITCH_KICK_MS;
      if (activeRecAudioFx && typeof activeRecAudioFx.triggerGlitchBurst === "function") {
        activeRecAudioFx.triggerGlitchBurst();
      }
      if (glitchKickBtn) {
        glitchKickBtn.classList.remove("is-kicking");
        void glitchKickBtn.offsetWidth;
        glitchKickBtn.classList.add("is-kicking");
      }
      if (announce) {
        notify("Glitch kick triggered!", "info", 1100);
      }
    }

    async function applyTorchState(enabled, announce = false) {
      appState.torchEnabled = Boolean(enabled);
      saveState();

      if (sourceMode === "camera" && appState.facingMode === "environment" && currentStream) {
        const videoTrack = currentStream.getVideoTracks()[0];
        const caps =
          videoTrack && typeof videoTrack.getCapabilities === "function"
            ? videoTrack.getCapabilities()
            : null;
        if (caps && caps.torch) {
          try {
            await videoTrack.applyConstraints({ advanced: [{ torch: appState.torchEnabled }] });
            if (announce) {
              notify(appState.torchEnabled ? "Rear camera torch ON." : "Rear camera torch OFF.", "info", 1800);
            }
          } catch {
            appState.torchEnabled = false;
            saveState();
            if (announce) notify("Could not toggle hardware torch on this lens.", "warning", 2400);
          }
        } else if (appState.torchEnabled && announce) {
          notify("Hardware torch isn't exposed by Safari here — Front Screen Flash still works for selfies.", "info", 3200);
        }
      } else if (announce) {
        notify(
          appState.torchEnabled
            ? "Front Screen Flash ON — illuminates screen when taking photos."
            : "Flash / Torch OFF.",
          "info",
          2000
        );
      }
      updatePreferenceControls();
    }

    // -----------------------------------------------------------------------
    // Render Loop (Aspect Ratio Center-Crop + Authentic 29.97i / 59.94 Fields)
    // -----------------------------------------------------------------------
    function computeTargetGeometry(srcW, srcH, maxEdgeOverride = 1920) {
      const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
      if (!ratioCfg.ratio) {
        // Cap live preview (e.g. 1080px) vs full-res export (1920px) for locked 60fps mobile WebGL
        const maxEdge = maxEdgeOverride || 1920;
        if (Math.max(srcW, srcH) > maxEdge) {
          const scale = maxEdge / Math.max(srcW, srcH);
          return {
            outW: Math.round((srcW * scale) / 2) * 2,
            outH: Math.round((srcH * scale) / 2) * 2,
            coverX: 1.0,
            coverY: 1.0
          };
        }
        return { outW: srcW, outH: srcH, coverX: 1.0, coverY: 1.0 };
      }

      const res = RESOLUTIONS[appState.resolution] || RESOLUTIONS["1080p"];
      const targetAspect = ratioCfg.ratio;
      let outW;
      let outH;

      if (targetAspect >= 1) {
        outH = res.base;
        outW = Math.round((outH * targetAspect) / 2) * 2;
      } else {
        outW = res.base;
        outH = Math.round((outW / targetAspect) / 2) * 2;
      }

      if (maxEdgeOverride && Math.max(outW, outH) > maxEdgeOverride) {
        const s = maxEdgeOverride / Math.max(outW, outH);
        outW = Math.max(2, Math.round((outW * s) / 2) * 2);
        outH = Math.max(2, Math.round((outH * s) / 2) * 2);
      }

      const srcAspect = srcW / Math.max(srcH, 1);
      let coverX = 1.0;
      let coverY = 1.0;
      if (srcAspect > targetAspect) {
        coverX = targetAspect / srcAspect;
      } else if (srcAspect < targetAspect) {
        coverY = srcAspect / targetAspect;
      }

      return { outW, outH, coverX, coverY };
    }

    function render(now) {
      const recording = isRecordingNow();

      if (renderActive || recording) {
        const fpsCfg = FRAME_RATES[appState.frameRate] || FRAME_RATES["60p"];
        const frameIntervalMs = 1000 / fpsCfg.renderHz;
        const dueForTick = !lastFieldTimestamp || (now - lastFieldTimestamp) >= (frameIntervalMs - 1.2);

        if (dueForTick || pendingSnapshot) {
          let sourceElement = null;
          let srcW = 0;
          let srcH = 0;
          let isStaticImage = false;

          const inFxCompact = Boolean(stageEl && stageEl.classList.contains("is-compact"));
          if (inFxCompact && fxSamplePreview && !recording && !pendingSnapshot) {
            sourceElement = getFxSampleCanvas();
            srcW = sourceElement.width;
            srcH = sourceElement.height;
            isStaticImage = true;
          } else if (sourceMode === "camera" && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
            sourceElement = video;
            srcW = video.videoWidth;
            srcH = video.videoHeight;
          } else if (sourceMode === "signal") {
            sourceElement = testSignal.draw(now);
            srcW = sourceElement.width;
            srcH = sourceElement.height;
          } else if (sourceMode === "import" && importedMedia) {
            if (importedMedia.kind === "image" && importedMedia.el) {
              const w = importedMedia.width || importedMedia.el.naturalWidth || importedMedia.el.width || 0;
              const h = importedMedia.height || importedMedia.el.naturalHeight || importedMedia.el.height || 0;
              if (w > 0 && h > 0) {
                sourceElement = importedMedia.el;
                srcW = w;
                srcH = h;
                isStaticImage = true;
              }
            } else if (importedMedia.kind === "video" && importedMedia.el.readyState >= 2 && importedMedia.el.videoWidth > 0) {
              sourceElement = importedMedia.el;
              srcW = importedMedia.el.videoWidth;
              srcH = importedMedia.el.videoHeight;
            }
          }

          if (sourceElement) {
            if (dueForTick) {
              lastFieldTimestamp = now;
              fieldParity = fieldParity === 0 ? 1 : 0;
            }

            // Static imported photos render interactive preview at crisp 1080px max edge
            // for locked 60fps shader scrubbing, and render full 1920px on Export PNG!
            const maxEdge = isStaticImage && !pendingSnapshot && !recording ? 1080 : 1920;
            const geom = computeTargetGeometry(srcW, srcH, maxEdge);
            if (canvas.width !== geom.outW || canvas.height !== geom.outH) {
              canvas.width = geom.outW;
              canvas.height = geom.outH;
              gl.viewport(0, 0, canvas.width, canvas.height);
            }

            const rawCompare = Boolean(inFxCompact && fxHoldRaw && !recording && !pendingSnapshot && filters.raw);
            const filterId = rawCompare ? "raw" : appState.activeFilter;
            const compiled = getCompiledFilter(filterId);
            if (!compiled) {
              window.requestAnimationFrame(render);
              return;
            }
            const vals = rawCompare ? { uExposure: 1.0 } : appState.values[filterId];

            const curTex = fieldTextures[fieldParity];
            const prevTex = fieldTextures[1 - fieldParity];

            const wantsFilmPass =
              !rawCompare &&
              (appState.filmLut > 0 || appState.filmHalation > 0.001 || appState.filmGrain > 0.001);
            const filmProg = wantsFilmPass ? getFilmPostProgram() : null;
            const useFilmPass = Boolean(filmProg && ensureFilmFbo(canvas.width, canvas.height));

            gl.bindFramebuffer(gl.FRAMEBUFFER, useFilmPass ? filmFbo : null);
            gl.viewport(0, 0, canvas.width, canvas.height);

            gl.useProgram(compiled.program);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
            gl.enableVertexAttribArray(compiled.posLoc);
            gl.vertexAttribPointer(compiled.posLoc, 2, gl.FLOAT, false, 0, 0);

            // Upload static imported photos to GPU ONCE (!fieldPrimed) instead of 60x/sec!
            if (!fieldPrimed || (dueForTick && !isStaticImage)) {
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, curTex);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceElement);

              if (!fieldPrimed) {
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, prevTex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceElement);
                fieldPrimed = true;
              }
            }

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, curTex);
            gl.uniform1i(compiled.uniforms.uTexture, 0);

            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, prevTex);
            gl.uniform1i(compiled.uniforms.uPrevTexture, 1);

            const glitchStrength =
              glitchKickUntil > now
                ? Math.max(0, Math.min(1, (glitchKickUntil - now) / GLITCH_KICK_MS))
                : 0.0;

            const usingFxSample = Boolean(inFxCompact && fxSamplePreview && !recording && !pendingSnapshot);
            gl.uniform1f(compiled.uniforms.uTime, now * 0.001 + 10.0);
            gl.uniform1f(
              compiled.uniforms.uMirror,
              !usingFxSample && sourceMode === "camera" && appState.facingMode === "user" ? 1.0 : 0.0
            );
            gl.uniform1f(
              compiled.uniforms.uZoom,
              usingFxSample ? 1.0 : Math.max(1.0, zoomLevel / Math.max(1.0, appliedHardwareZoom))
            );
            gl.uniform2f(compiled.uniforms.uCoverScale, geom.coverX, geom.coverY);
            gl.uniform1f(compiled.uniforms.uInterlace, fpsCfg.interlace ? 1.0 : 0.0);
            gl.uniform1f(compiled.uniforms.uFieldParity, fieldParity);
            if (compiled.uniforms.uGlitchKick) {
              gl.uniform1f(compiled.uniforms.uGlitchKick, glitchStrength);
            }
            gl.uniform2f(compiled.uniforms.uResolution, canvas.width, canvas.height);

            for (const ctrl of filters[filterId].controls) {
              const loc = compiled.uniforms[ctrl.uniform];
              if (!loc) continue;
              if (ctrl.type === "color") {
                const rgb = hexToRgb01(vals[ctrl.uniform]);
                gl.uniform3f(loc, rgb[0], rgb[1], rgb[2]);
              } else {
                gl.uniform1f(loc, vals[ctrl.uniform]);
              }
            }

            gl.drawArrays(gl.TRIANGLES, 0, 6);

            if (useFilmPass) {
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              gl.viewport(0, 0, canvas.width, canvas.height);
              gl.useProgram(filmProg.program);
              gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
              gl.enableVertexAttribArray(filmProg.posLoc);
              gl.vertexAttribPointer(filmProg.posLoc, 2, gl.FLOAT, false, 0, 0);
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, filmTex);
              gl.uniform1i(filmProg.uniforms.uSceneTex, 0);
              gl.uniform2f(filmProg.uniforms.uResolution, canvas.width, canvas.height);
              gl.uniform1f(filmProg.uniforms.uTime, now * 0.001 + 10.0);
              gl.uniform1f(filmProg.uniforms.uFilmLut, appState.filmLut);
              gl.uniform1f(filmProg.uniforms.uFilmLutStrength, appState.filmLutStrength);
              gl.uniform1f(filmProg.uniforms.uFilmHalation, appState.filmHalation);
              gl.uniform1f(filmProg.uniforms.uFilmGrain, appState.filmGrain);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
            }

            if (recording && recordingUsesStamp) {
              drawStampedFrame(now);
            }

            if (pendingSnapshot) {
              const cb = pendingSnapshot;
              pendingSnapshot = null;
              const targetCanvas = appState.burnStamp ? drawStampedFrame(now) : canvas;
              targetCanvas.toBlob((blob) => cb(blob), "image/png");
            }
          }
        }
      }

      window.requestAnimationFrame(render);
    }

    // -----------------------------------------------------------------------
    // Share / Download & Session Tapes Gallery
    // -----------------------------------------------------------------------
    async function shareOrDownload(blob, filename, mimeType) {
      const file = new File([blob], filename, { type: mimeType });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: filename });
          return "shared";
        } catch (err) {
          if (err && err.name === "AbortError") return "cancelled";
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return "downloaded";
    }

    function formatDuration(ms) {
      const totalSec = Math.max(0, Math.floor(ms / 1000));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const secs = String(totalSec % 60).padStart(2, "0");
      return `${mins}:${secs}`;
    }

    function setOpenTray(trayName) {
      openTray =
        trayName === "effects" || trayName === "format" || trayName === "film" ? trayName : null;
      if (effectsTrayEl) effectsTrayEl.hidden = openTray !== "effects";
      if (formatTrayEl) formatTrayEl.hidden = openTray !== "format";
      if (filmTrayEl) filmTrayEl.hidden = openTray !== "film";
      if (effectsToggleBtn) {
        const open = openTray === "effects";
        effectsToggleBtn.classList.toggle("is-open", open);
        effectsToggleBtn.setAttribute("aria-expanded", String(open));
      }
      if (formatToggleBtn) {
        const open = openTray === "format";
        formatToggleBtn.classList.toggle("is-open", open);
        formatToggleBtn.setAttribute("aria-expanded", String(open));
      }
      if (railFilmBtn) {
        const open = openTray === "film";
        railFilmBtn.classList.toggle("is-open", open);
        railFilmBtn.setAttribute("aria-expanded", String(open));
      }
    }

    const filmLutBtns = Array.from(document.querySelectorAll("[data-film-lut]"));

    function updateFilmRailState() {
      const lutIdx = appState.filmLut || 0;
      const anyActive = lutIdx > 0 || appState.filmHalation > 0.001 || appState.filmGrain > 0.001;
      if (railFilmBtn) {
        railFilmBtn.classList.toggle("is-film-on", anyActive);
        railFilmBtn.classList.toggle("is-off", !anyActive);
      }
      if (railFilmLabel) {
        if (lutIdx > 0) railFilmLabel.textContent = FILM_LUT_LABELS[lutIdx] || "Film";
        else if (anyActive) railFilmLabel.textContent = "Film On";
        else railFilmLabel.textContent = "Film";
      }
    }

    function updateFilmControlsUI() {
      const lutIdx = appState.filmLut || 0;
      const mixPct = Math.round((appState.filmLutStrength || 0) * 100);
      const haloPct = Math.round((appState.filmHalation || 0) * 100);
      const grainPct = Math.round((appState.filmGrain || 0) * 100);

      for (const btn of filmLutBtns) {
        const active = parseInt(btn.getAttribute("data-film-lut"), 10) === lutIdx;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      }

      if (filmLutMixRow) filmLutMixRow.hidden = lutIdx === 0;
      if (filmLutStrengthInput) filmLutStrengthInput.value = String(mixPct);
      if (filmLutStrengthVal) filmLutStrengthVal.textContent = `${mixPct}%`;
      if (filmHalationInput) filmHalationInput.value = String(haloPct);
      if (filmHalationVal) filmHalationVal.textContent = `${haloPct}%`;
      if (filmGrainInput) filmGrainInput.value = String(grainPct);
      if (filmGrainVal) filmGrainVal.textContent = `${grainPct}%`;
      updateFilmRailState();
    }

    function updateLatestThumb() {
      // Tapes tab in bottom nav displays the session count badge directly.
    }

    function updateTapesStorageMeta() {
      if (!tapesStorageMetaEl) return;
      const totalBytes = sessionTapes.reduce((sum, item) => sum + ((item.blob && item.blob.size) || 0), 0);
      const db = window.LiminaTapesDB;
      const formatted = db ? db.formatBytes(totalBytes) : `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`;
      if (sessionTapes.length === 0) {
        tapesStorageMetaEl.textContent = db && db.isSupported()
          ? "Saved locally on device (IndexedDB)"
          : "Stored in active session memory";
      } else {
        tapesStorageMetaEl.textContent = `${sessionTapes.length} tape${sessionTapes.length === 1 ? "" : "s"} · ${formatted} saved locally`;
      }
    }

    function renderTapesGallery() {
      if (tapesBadgeEl) {
        tapesBadgeEl.textContent = String(sessionTapes.length);
        tapesBadgeEl.hidden = sessionTapes.length === 0;
      }
      if (clearTapesBtn) {
        clearTapesBtn.hidden = sessionTapes.length === 0;
      }
      updateTapesStorageMeta();
      updateLatestThumb(false);

      if (!tapesListEl || !tapesEmptyEl) return;

      tapesEmptyEl.hidden = sessionTapes.length > 0;
      tapesListEl.innerHTML = "";

      for (const item of sessionTapes) {
        const card = document.createElement("article");
        card.className = "tape-card";

        const mediaWrap = document.createElement("div");
        mediaWrap.className = "tape-card__media";

        if (item.kind === "video") {
          const vid = document.createElement("video");
          vid.src = item.url;
          if (item.posterUrl) vid.poster = item.posterUrl;
          vid.controls = true;
          vid.playsInline = true;
          vid.preload = "metadata";
          mediaWrap.appendChild(vid);
        } else {
          const img = document.createElement("img");
          img.src = item.url;
          img.alt = item.filename;
          mediaWrap.appendChild(img);
        }

        const meta = document.createElement("div");
        meta.className = "tape-card__meta";
        const sizeStr =
          window.LiminaTapesDB && item.blob
            ? ` &bull; ${window.LiminaTapesDB.formatBytes(item.blob.size)}`
            : "";
        meta.innerHTML = `
          <div>
            <span class="tag-badge" style="margin-bottom: 0.25rem;">${item.filterName}</span>
            <div class="tape-card__title">${item.filename}</div>
            <div class="tape-card__sub">${item.kind === "video" ? item.duration : "PNG Photo"} &bull; ${item.timestamp}${sizeStr}</div>
          </div>
        `;

        const actions = document.createElement("div");
        actions.className = "btn-group";
        actions.style.marginTop = "0.6rem";

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn--primary";
        saveBtn.style.flex = "1";
        saveBtn.textContent = "Share / Save";
        saveBtn.addEventListener("click", async () => {
          const res = await shareOrDownload(item.blob, item.filename, item.mimeType);
          if (res === "downloaded") notify(`Saved ${item.filename}`, "success");
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn--ghost";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", () => {
          const idx = sessionTapes.findIndex((t) => t.id === item.id);
          if (idx !== -1) {
            URL.revokeObjectURL(sessionTapes[idx].url);
            if (sessionTapes[idx].posterUrl) URL.revokeObjectURL(sessionTapes[idx].posterUrl);
            sessionTapes.splice(idx, 1);
            if (window.LiminaTapesDB) window.LiminaTapesDB.deleteTape(item.id);
            renderTapesGallery();
          }
        });

        if (item.kind === "photo") {
          const editLink = document.createElement("a");
          editLink.href = `./darkroom/?tape=${encodeURIComponent(item.id)}`;
          editLink.className = "btn";
          editLink.textContent = "Darkroom";
          actions.append(saveBtn, editLink, delBtn);
        } else {
          actions.append(saveBtn, delBtn);
        }
        meta.appendChild(actions);
        card.append(mediaWrap, meta);
        tapesListEl.appendChild(card);
      }
    }

    function addSessionTape({ kind, blob, filename, mimeType, duration, posterUrl = null, posterBlob = null }) {
      const def = filters[appState.activeFilter];
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const timestamp = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const record = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
        kind,
        blob,
        posterBlob,
        url,
        posterUrl,
        filename,
        mimeType,
        duration,
        timestamp,
        filterName: def ? def.name : appState.activeFilter,
        createdAt: Date.now()
      };

      sessionTapes.unshift(record);
      if (window.LiminaTapesDB) {
        window.LiminaTapesDB.saveTape(record);
      }

      renderTapesGallery();
      updateLatestThumb(true);
    }

    async function hydrateTapesFromDB() {
      if (!window.LiminaTapesDB) return;
      const saved = await window.LiminaTapesDB.loadTapes();
      if (!saved || saved.length === 0) return;

      for (const row of saved) {
        if (!row || !row.blob) continue;
        if (sessionTapes.some((t) => t.id === row.id)) continue;
        sessionTapes.push({
          id: row.id,
          kind: row.kind,
          blob: row.blob,
          posterBlob: row.posterBlob || null,
          url: URL.createObjectURL(row.blob),
          posterUrl: row.posterBlob ? URL.createObjectURL(row.posterBlob) : null,
          filename: row.filename,
          mimeType: row.mimeType,
          duration: row.duration || "00:00",
          timestamp: row.timestamp || "",
          filterName: row.filterName || "Limina",
          createdAt: row.createdAt || 0
        });
      }
      sessionTapes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderTapesGallery();
    }

    // -----------------------------------------------------------------------
    // Video Recording (Start / Stop)
    // -----------------------------------------------------------------------
    function pickSupportedMimeType() {
      if (typeof MediaRecorder === "undefined") return "";
      const candidates = [
        "video/mp4;codecs=avc1",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm"
      ];
      for (const mime of candidates) {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      }
      return "";
    }

    function stopRecordingAudioFx() {
      if (activeRecAudioFx) {
        try {
          activeRecAudioFx.stop();
        } catch {
          // Ignore cleanup errors
        }
        activeRecAudioFx = null;
      }
    }

    function startRecording(fromPhotoHold = false) {
      if (isRecordingNow()) return;

      if (sourceMode === "idle") {
        notify("Start the camera or enable Test Signal before recording.", "warning");
        return;
      }

      if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
        notify("Video recording is not supported in this browser.", "danger");
        return;
      }

      stopRecordingAudioFx();

      const fpsCfg = FRAME_RATES[appState.frameRate] || FRAME_RATES["60p"];
      recordingUsesStamp = Boolean(appState.burnStamp);
      let captureSourceCanvas = canvas;
      if (recordingUsesStamp) {
        drawStampedFrame(performance.now());
        captureSourceCanvas = stampCanvas;
      }
      const canvasStream = captureSourceCanvas.captureStream(fpsCfg.captureFps);
      const audioFx = window.LiminaAudioFX;
      const wantsProcessedAudio = Boolean(
        audioFx && (appState.audioFxEnabled || appState.ambientEnabled)
      );

      if (wantsProcessedAudio) {
        try {
          activeRecAudioFx = audioFx.createRecordingAudio(currentStream, appState.activeFilter, {
            micEnabled: appState.audioEnabled && sourceMode === "camera",
            fxEnabled: appState.audioFxEnabled,
            distortionLevel: appState.distortionLevel,
            ambientEnabled: appState.ambientEnabled,
            ambientLevel: appState.ambientLevel
          });
        } catch {
          activeRecAudioFx = null;
        }
        updateAudioProfileUI();
      }

      if (activeRecAudioFx && activeRecAudioFx.track) {
        canvasStream.addTrack(activeRecAudioFx.track);
      } else if (currentStream && appState.audioEnabled) {
        currentStream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
      }

      const mimeType = pickSupportedMimeType();
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";
      recordedChunks = [];
      recPosterUrl = null;
      recPosterBlob = null;

      try {
        mediaRecorder = mimeType
          ? new MediaRecorder(canvasStream, { mimeType })
          : new MediaRecorder(canvasStream);
      } catch (err) {
        recordingUsesStamp = false;
        stopRecordingAudioFx();
        notify(`Could not start recorder: ${err.message}`, "danger");
        return;
      }

      // Grab a poster frame for the thumbnail preview on the next rendered WebGL frame
      pendingSnapshot = (blob) => {
        if (blob) {
          recPosterBlob = blob;
          recPosterUrl = URL.createObjectURL(blob);
        }
      };

      startedFromPhotoHold = fromPhotoHold;
      const startedAt = Date.now();
      recStartTime = startedAt;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        recordingUsesStamp = false;
        stopRecordingAudioFx();
        const finalMime = mimeType || (mediaRecorder && mediaRecorder.mimeType) || "video/webm";
        const blob = new Blob(recordedChunks, { type: finalMime });
        const filename = `limina-${appState.activeFilter}-${Date.now()}.${ext}`;
        const duration = formatDuration(Date.now() - startedAt);
        const poster = recPosterUrl;
        const posterBlob = recPosterBlob;
        recPosterUrl = null;
        recPosterBlob = null;

        addSessionTape({
          kind: "video",
          blob,
          filename,
          mimeType: finalMime,
          duration,
          posterUrl: poster,
          posterBlob
        });

        if (startedFromPhotoHold) {
          captureMode = "photo";
          startedFromPhotoHold = false;
        }
        updateCaptureModeUI();

        notify(`Clip recorded (${duration})`, "success", 4200, {
          label: "Share / Save",
          onClick: async () => {
            const res = await shareOrDownload(blob, filename, finalMime);
            if (res === "downloaded") notify(`Saved ${filename}`, "success", 2000);
          }
        });
      };

      mediaRecorder.start();
      updateCaptureModeUI();

      if (hudRecTimeEl) hudRecTimeEl.textContent = "REC 00:00";
      recTimerInterval = window.setInterval(() => {
        if (hudRecTimeEl) {
          hudRecTimeEl.textContent = `REC ${formatDuration(Date.now() - recStartTime)}`;
        }
      }, 250);
    }

    function stopRecording() {
      if (!isRecordingNow()) return;
      window.clearInterval(recTimerInterval);
      recTimerInterval = null;
      mediaRecorder.stop();
      updateCaptureModeUI();
    }

    function toggleRecording() {
      if (isRecordingNow()) {
        stopRecording();
      } else {
        startRecording(false);
      }
    }

    // -----------------------------------------------------------------------
    // Self-Timer & Photo Snapshot (Default quick-tap shutter action)
    // -----------------------------------------------------------------------
    function cancelSelfTimer() {
      if (selfTimerInterval) {
        window.clearInterval(selfTimerInterval);
        selfTimerInterval = null;
      }
      if (timerCountdownEl) timerCountdownEl.hidden = true;
    }

    function runWithSelfTimer(actionFn) {
      if (selfTimerInterval) {
        cancelSelfTimer();
        notify("Self-timer cancelled.", "info", 1400);
        return;
      }
      const secs = Number(appState.selfTimer) || 0;
      if (secs <= 0 || isRecordingNow()) {
        actionFn();
        return;
      }

      let remaining = secs;
      if (timerCountdownNumEl) timerCountdownNumEl.textContent = String(remaining);
      if (timerCountdownEl) timerCountdownEl.hidden = false;

      selfTimerInterval = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          cancelSelfTimer();
          actionFn();
        } else if (timerCountdownNumEl) {
          timerCountdownNumEl.textContent = String(remaining);
        }
      }, 1000);
    }

    function performSnapshotCapture() {
      if (flashEl) {
        flashEl.classList.remove("is-flashing", "is-screen-flash");
        void flashEl.offsetWidth;
        flashEl.classList.add("is-flashing");
      }

      pendingSnapshot = (blob) => {
        if (!blob) {
          notify("Unable to capture photo.", "danger");
          return;
        }
        const filename = `limina-${appState.activeFilter}-${Date.now()}.png`;
        addSessionTape({
          kind: "photo",
          blob,
          filename,
          mimeType: "image/png",
          duration: "00:00"
        });

        // Actionable toast gives iOS Safari a fresh user gesture for native Share Sheet!
        notify("Photo captured!", "success", 3800, {
          label: "Share / Save",
          onClick: async () => {
            const res = await shareOrDownload(blob, filename, "image/png");
            if (res === "downloaded") notify(`Saved ${filename}`, "success", 2000);
          }
        });
      };
    }

    function captureSnapshot() {
      if (sourceMode === "idle") {
        notify("Start the camera or enable Test Signal first.", "warning");
        return;
      }

      // Front camera screen-flash illuminates the face briefly before grabbing the frame
      if (sourceMode === "camera" && appState.facingMode === "user" && appState.torchEnabled && flashEl) {
        flashEl.classList.remove("is-flashing");
        flashEl.classList.add("is-screen-flash");
        window.setTimeout(() => {
          performSnapshotCapture();
        }, 260);
        return;
      }

      performSnapshotCapture();
    }

    // -----------------------------------------------------------------------
    // Mobile Shutter Interaction:
    // - Default (Photo mode): Quick tap -> Take photo
    //                         Hold 360ms -> Start hands-free video recording
    //                         Tap again -> Stop video recording
    // - Video mode:           Tap -> Start / Stop video recording
    // -----------------------------------------------------------------------
    function clearHoldTimer() {
      if (holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      if (shutterBtn) shutterBtn.classList.remove("is-holding");
    }

    if (shutterBtn) {
      shutterBtn.addEventListener("contextmenu", (event) => event.preventDefault());

      shutterBtn.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        // Unlock Web Audio synchronously inside user gesture for iOS Safari
        if (window.LiminaAudioFX && (appState.audioFxEnabled || appState.ambientEnabled)) {
          window.LiminaAudioFX.unlock();
        }
        activePointerId = event.pointerId;
        holdTriggeredRecording = false;

        try {
          shutterBtn.setPointerCapture(event.pointerId);
        } catch {
          // Ignore if pointer capture isn't supported
        }

        // If already recording, wait for pointerup to stop cleanly
        if (isRecordingNow()) return;

        // In Photo mode (default), arm the hold-to-record timer with radial progress ring
        if (captureMode === "photo") {
          shutterBtn.classList.add("is-holding");
          holdTimer = window.setTimeout(() => {
            holdTimer = null;
            shutterBtn.classList.remove("is-holding");
            holdTriggeredRecording = true;
            startRecording(true);
          }, HOLD_TO_RECORD_MS);
        }
      });

      shutterBtn.addEventListener("pointerup", (event) => {
        if (activePointerId !== null && event.pointerId !== activePointerId) return;
        activePointerId = null;

        try {
          shutterBtn.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore
        }

        // If the hold just started recording, keep recording hands-free until next tap!
        if (holdTriggeredRecording) {
          holdTriggeredRecording = false;
          return;
        }

        // If currently recording, tapping stops recording
        if (isRecordingNow()) {
          clearHoldTimer();
          stopRecording();
          return;
        }

        // Released before hold threshold -> Quick tap!
        clearHoldTimer();
        if (captureMode === "photo") {
          runWithSelfTimer(captureSnapshot);
        } else {
          runWithSelfTimer(() => startRecording(false));
        }
      });

      shutterBtn.addEventListener("pointercancel", () => {
        activePointerId = null;
        clearHoldTimer();
        holdTriggeredRecording = false;
      });

      // Keyboard accessibility fallback (Space / Enter)
      shutterBtn.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (isRecordingNow()) {
          stopRecording();
        } else if (captureMode === "photo") {
          runWithSelfTimer(captureSnapshot);
        } else {
          runWithSelfTimer(() => startRecording(false));
        }
      });
    }

    // -----------------------------------------------------------------------
    // Thin Interactive Vertical Zoom Bar (Direct Drag + Hardware/WebGL uZoom)
    // -----------------------------------------------------------------------
    function wakeZoomPill(autoFade = true) {
      if (!zoomPillEl) return;
      zoomPillEl.classList.add("is-active");
      window.clearTimeout(zoomFadeTimer);
      if (autoFade) {
        zoomFadeTimer = window.setTimeout(() => {
          zoomPillEl.classList.remove("is-active");
        }, 1600);
      }
    }

    function applyZoomLevel(nextZoom, keepAwake = true) {
      const clamped = Math.min(4.0, Math.max(1.0, Number(nextZoom) || 1.0));
      zoomLevel = clamped;
      const pct = ((clamped - 1.0) / 3.0) * 100;
      const isZoomed = clamped > 1.02;

      if (zoomPillEl) {
        zoomPillEl.classList.toggle("is-zoomed", isZoomed);
        zoomPillEl.setAttribute("aria-valuenow", clamped.toFixed(2));
        zoomPillEl.setAttribute("aria-valuetext", `${clamped.toFixed(1)}x`);
      }
      if (zoomBarFillEl) {
        zoomBarFillEl.style.height = `${pct.toFixed(1)}%`;
      }
      if (zoomResetBtn) {
        zoomResetBtn.textContent = `${clamped.toFixed(1)}×`;
      }

      // Use native optical/sensor zoom when supported; WebGL uZoom smoothly covers the remainder
      appliedHardwareZoom = 1.0;
      if (sourceMode === "camera" && currentStream) {
        const videoTrack = currentStream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          try {
            const caps = videoTrack.getCapabilities();
            if (caps && caps.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number") {
              const targetHw = Math.min(caps.zoom.max, Math.max(caps.zoom.min, clamped));
              appliedHardwareZoom = targetHw / Math.max(caps.zoom.min, 1.0);
              videoTrack.applyConstraints({ advanced: [{ zoom: targetHw }] }).catch(() => {
                appliedHardwareZoom = 1.0;
              });
            }
          } catch {
            appliedHardwareZoom = 1.0;
          }
        }
      }

      if (keepAwake) wakeZoomPill(true);
    }

    if (zoomPillEl) {
      let zoomPointerId = null;
      let startX = 0;
      let startY = 0;
      let movedDuringDrag = false;

      function zoomFromPointerEvent(event) {
        const rect = zoomPillEl.getBoundingClientRect();
        let frac = 0;
        if (document.body.classList.contains("ui-lock-ccw")) {
          // Rotated -90deg: bar top is physical left, bar bottom is physical right
          frac = (rect.right - event.clientX) / Math.max(rect.width, 1);
        } else if (document.body.classList.contains("ui-lock-cw")) {
          // Rotated +90deg: bar top is physical right, bar bottom is physical left
          frac = (event.clientX - rect.left) / Math.max(rect.width, 1);
        } else {
          // Normal vertical bar: bottom = 1.0x, top = 4.0x
          frac = (rect.bottom - event.clientY) / Math.max(rect.height, 1);
        }
        const clampedFrac = Math.min(1, Math.max(0, frac));
        return 1.0 + clampedFrac * 3.0;
      }

      zoomPillEl.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        zoomPointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        movedDuringDrag = false;
        try {
          zoomPillEl.setPointerCapture(event.pointerId);
        } catch {
          // Ignore if unsupported
        }
        wakeZoomPill(false);
        applyZoomLevel(zoomFromPointerEvent(event), false);
      });

      zoomPillEl.addEventListener("pointermove", (event) => {
        if (zoomPointerId === null || event.pointerId !== zoomPointerId) return;
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > 6) {
          movedDuringDrag = true;
        }
        applyZoomLevel(zoomFromPointerEvent(event), false);
      });

      function endZoomDrag(event) {
        if (zoomPointerId === null || (event && event.pointerId !== zoomPointerId)) return;
        zoomPointerId = null;
        try {
          zoomPillEl.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore
        }
        wakeZoomPill(true);
      }

      zoomPillEl.addEventListener("pointerup", endZoomDrag);
      zoomPillEl.addEventListener("pointercancel", endZoomDrag);

      // Double-tap resets zoom cleanly back to 1.0x
      zoomPillEl.addEventListener("dblclick", () => {
        if (!movedDuringDrag) applyZoomLevel(1.0, true);
      });

      zoomPillEl.addEventListener("keydown", (event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowRight") {
          event.preventDefault();
          applyZoomLevel(zoomLevel + 0.2, true);
        } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
          event.preventDefault();
          applyZoomLevel(zoomLevel - 0.2, true);
        } else if (event.key === "Home" || event.key === "Escape") {
          event.preventDefault();
          applyZoomLevel(1.0, true);
        }
      });
    }

    // -----------------------------------------------------------------------
    // Mode Tabs, Rail Controls & Settings Event Listeners
    // -----------------------------------------------------------------------
    if (modePhotoBtn) {
      modePhotoBtn.addEventListener("click", () => setCaptureMode("photo"));
    }

    if (modeVideoBtn) {
      modeVideoBtn.addEventListener("click", () => setCaptureMode("video"));
    }

    if (retryCamBtn) {
      retryCamBtn.addEventListener("click", () => startCamera());
    }

    if (signalBtn) {
      signalBtn.addEventListener("click", () => enableTestSignal(true));
    }

    if (flipBtn) {
      flipBtn.addEventListener("click", () => {
        appState.facingMode = appState.facingMode === "environment" ? "user" : "environment";
        applyZoomLevel(1.0, false);
        saveState();
        if (sourceMode === "camera") {
          startCamera();
        } else {
          notify(`Lens set to ${appState.facingMode === "user" ? "Front" : "Rear"} camera.`, "info", 1800);
        }
      });
    }

    function toggleHud() {
      appState.showHud = !appState.showHud;
      if (!appState.showHud) setOpenTray(null);
      saveState();
      updatePreferenceControls();
    }

    if (effectsToggleBtn) {
      effectsToggleBtn.addEventListener("click", () => {
        setOpenTray(openTray === "effects" ? null : "effects");
      });
    }

    if (formatToggleBtn) {
      formatToggleBtn.addEventListener("click", () => {
        setOpenTray(openTray === "format" ? null : "format");
      });
    }

    if (railFilmBtn) {
      railFilmBtn.addEventListener("click", () => {
        setOpenTray(openTray === "film" ? null : "film");
      });
    }

    for (const btn of filmLutBtns) {
      btn.addEventListener("click", () => {
        appState.filmLut = Math.max(0, Math.min(4, parseInt(btn.getAttribute("data-film-lut"), 10) || 0));
        updateFilmControlsUI();
        saveState();
      });
    }

    if (filmLutStrengthInput) {
      filmLutStrengthInput.addEventListener("input", () => {
        appState.filmLutStrength = Math.max(0, Math.min(1, parseFloat(filmLutStrengthInput.value) / 100));
        if (filmLutStrengthVal) filmLutStrengthVal.textContent = `${Math.round(appState.filmLutStrength * 100)}%`;
      });
      filmLutStrengthInput.addEventListener("change", saveState);
    }

    if (filmHalationInput) {
      filmHalationInput.addEventListener("input", () => {
        appState.filmHalation = Math.max(0, Math.min(1, parseFloat(filmHalationInput.value) / 100));
        if (filmHalationVal) filmHalationVal.textContent = `${Math.round(appState.filmHalation * 100)}%`;
        updateFilmRailState();
      });
      filmHalationInput.addEventListener("change", saveState);
    }

    if (filmGrainInput) {
      filmGrainInput.addEventListener("input", () => {
        appState.filmGrain = Math.max(0, Math.min(1, parseFloat(filmGrainInput.value) / 100));
        if (filmGrainVal) filmGrainVal.textContent = `${Math.round(appState.filmGrain * 100)}%`;
        updateFilmRailState();
      });
      filmGrainInput.addEventListener("change", saveState);
    }

    if (filmResetBtn) {
      filmResetBtn.addEventListener("click", () => {
        appState.filmLut = 0;
        appState.filmLutStrength = 0.85;
        appState.filmHalation = 0.0;
        appState.filmGrain = 0.0;
        updateFilmControlsUI();
        saveState();
        notify("Camera Film LUT, Halation & Grain reset.", "info", 1800);
      });
    }

    // Tap directly on the video canvas to dismiss an open tray, or double-tap for Glitch Kick
    canvas.addEventListener("click", () => {
      if (openTray) {
        setOpenTray(null);
        return;
      }
      if (appState.doubleTapGlitch) {
        const now = Date.now();
        if (now - lastCanvasTapAt < 340) {
          lastCanvasTapAt = 0;
          triggerGlitchKick(false);
        } else {
          lastCanvasTapAt = now;
        }
      }
    });

    // Two-finger Pinch-to-Zoom on the live viewfinder canvas
    canvas.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length === 2) {
          const dx = event.touches[0].clientX - event.touches[1].clientX;
          const dy = event.touches[0].clientY - event.touches[1].clientY;
          pinchStartDist = Math.hypot(dx, dy);
          pinchStartZoom = zoomLevel;
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      "touchmove",
      (event) => {
        if (event.touches.length === 2 && pinchStartDist > 12) {
          event.preventDefault();
          const dx = event.touches[0].clientX - event.touches[1].clientX;
          const dy = event.touches[0].clientY - event.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const ratio = dist / pinchStartDist;
          applyZoomLevel(pinchStartZoom * ratio, true);
        }
      },
      { passive: false }
    );

    canvas.addEventListener(
      "touchend",
      (event) => {
        if (event.touches.length < 2) {
          pinchStartDist = 0;
        }
      },
      { passive: true }
    );

    if (timerCountdownEl) {
      timerCountdownEl.addEventListener("click", () => {
        cancelSelfTimer();
        notify("Self-timer cancelled.", "info", 1400);
      });
    }

    if (glitchKickBtn) {
      glitchKickBtn.addEventListener("click", () => triggerGlitchKick(false));
    }

    function applyAspectRatio(ratioKey, announce = true) {
      if (!ASPECT_RATIOS[ratioKey]) return;
      appState.aspectRatio = ratioKey;
      saveState();
      updatePreferenceControls();
      if (announce) notify(`Aspect ratio: ${ASPECT_RATIOS[ratioKey].label}`, "info", 1800);
    }

    function applyFrameRate(fpsKey, announce = true) {
      if (!FRAME_RATES[fpsKey]) return;
      appState.frameRate = fpsKey;
      fieldPrimed = false;
      lastFieldTimestamp = 0;
      saveState();
      updatePreferenceControls();
      if (sourceMode === "camera") startCamera();
      if (announce) notify(`Frame rate: ${FRAME_RATES[fpsKey].label}`, "info", 2000);
    }

    function applyResolution(resKey, announce = true) {
      if (!RESOLUTIONS[resKey]) return;
      appState.resolution = resKey;
      saveState();
      updatePreferenceControls();
      if (sourceMode === "camera") startCamera();
      if (announce) notify(`Resolution: ${RESOLUTIONS[resKey].label}`, "info", 1800);
    }

    document.querySelectorAll("[data-quick-ratio]").forEach((btn) => {
      btn.addEventListener("click", () => applyAspectRatio(btn.getAttribute("data-quick-ratio"), false));
    });

    document.querySelectorAll("[data-quick-fps]").forEach((btn) => {
      btn.addEventListener("click", () => applyFrameRate(btn.getAttribute("data-quick-fps"), false));
    });

    document.querySelectorAll("[data-quick-res]").forEach((btn) => {
      btn.addEventListener("click", () => applyResolution(btn.getAttribute("data-quick-res"), false));
    });

    let attachingMicPromise = null;

    async function toggleAudio() {
      appState.audioEnabled = !appState.audioEnabled;
      updatePreferenceControls();
      saveState();

      if (sourceMode !== "camera" || !currentStream) return;

      const audioTracks = currentStream.getAudioTracks();
      if (audioTracks.length > 0) {
        // Instant 0ms hardware-free mute/unmute without restarting the camera video stream
        audioTracks.forEach((track) => {
          track.enabled = appState.audioEnabled;
        });
        return;
      }

      // If camera originally started muted without an audio track, lazily attach mic only
      if (
        appState.audioEnabled &&
        !attachingMicPromise &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function"
      ) {
        attachingMicPromise = navigator.mediaDevices
          .getUserMedia({ audio: true })
          .then((micStream) => {
            if (!currentStream || sourceMode !== "camera") {
              micStream.getTracks().forEach((t) => t.stop());
              return;
            }
            micStream.getAudioTracks().forEach((track) => {
              track.enabled = appState.audioEnabled;
              currentStream.addTrack(track);
            });
          })
          .catch(() => {
            appState.audioEnabled = false;
            updatePreferenceControls();
            saveState();
            notify("Microphone permission denied.", "warning", 2200);
          })
          .finally(() => {
            attachingMicPromise = null;
          });
      }
    }

    function cycleAudioFxMode() {
      if (window.LiminaAudioFX) window.LiminaAudioFX.unlock();
      const fx = Boolean(appState.audioFxEnabled);
      const amb = Boolean(appState.ambientEnabled);
      if (!fx && !amb) {
        appState.audioFxEnabled = true;
        appState.ambientEnabled = false;
      } else if (fx && !amb) {
        appState.audioFxEnabled = false;
        appState.ambientEnabled = true;
      } else if (!fx && amb) {
        appState.audioFxEnabled = true;
        appState.ambientEnabled = true;
      } else {
        appState.audioFxEnabled = false;
        appState.ambientEnabled = false;
      }
      saveState();
      updatePreferenceControls();

      const prof = window.LiminaAudioFX ? window.LiminaAudioFX.getProfile(appState.activeFilter) : null;
      const modeLabel =
        appState.audioFxEnabled && appState.ambientEnabled
          ? `Audio FX + Ambient (${prof ? prof.name : "Preset"})`
          : appState.audioFxEnabled
            ? `Voice Distortion On (${prof ? prof.name : "Preset"})`
            : appState.ambientEnabled
              ? `Preset Ambient On (${prof ? prof.name : "Preset"})`
              : "Recorded Audio FX Off (Clean Mic)";
      notify(modeLabel, "info", 2200);
    }

    if (railHudBtn) railHudBtn.addEventListener("click", toggleHud);
    if (prefHudBtn) prefHudBtn.addEventListener("click", toggleHud);

    if (railMicBtn) railMicBtn.addEventListener("click", toggleAudio);
    if (prefAudioBtn) prefAudioBtn.addEventListener("click", toggleAudio);

    if (railAudioFxBtn) railAudioFxBtn.addEventListener("click", cycleAudioFxMode);

    if (prefAudioFxBtn) {
      prefAudioFxBtn.addEventListener("click", () => {
        if (window.LiminaAudioFX) window.LiminaAudioFX.unlock();
        appState.audioFxEnabled = !appState.audioFxEnabled;
        saveState();
        updatePreferenceControls();
        notify(
          appState.audioFxEnabled ? "Preset voice distortion enabled for video." : "Preset voice distortion disabled.",
          "info",
          2000
        );
      });
    }

    if (prefAmbientBtn) {
      prefAmbientBtn.addEventListener("click", () => {
        if (window.LiminaAudioFX) window.LiminaAudioFX.unlock();
        appState.ambientEnabled = !appState.ambientEnabled;
        saveState();
        updatePreferenceControls();
        notify(
          appState.ambientEnabled ? "Preset background ambient enabled for video." : "Preset background ambient disabled.",
          "info",
          2000
        );
      });
    }

    if (prefDistortionSlider) {
      prefDistortionSlider.addEventListener("input", () => {
        const pct = Math.max(0, Math.min(100, parseInt(prefDistortionSlider.value, 10) || 0));
        appState.distortionLevel = pct / 100;
        if (prefDistortionVal) prefDistortionVal.textContent = `${pct}%`;
        saveState();
      });
    }

    if (prefAmbientLevelSlider) {
      prefAmbientLevelSlider.addEventListener("input", () => {
        const pct = Math.max(0, Math.min(100, parseInt(prefAmbientLevelSlider.value, 10) || 0));
        appState.ambientLevel = pct / 100;
        if (prefAmbientLevelVal) prefAmbientLevelVal.textContent = `${pct}%`;
        if (window.LiminaAudioFX) window.LiminaAudioFX.updatePreviewLevel(appState.ambientLevel);
        saveState();
      });
    }

    // Expanded Studio Tools (Burger Menu, Settings, Media Import & Custom Looks)
    function closeNavDrawerIfOpen() {
      const closeBtn = document.getElementById("drawer-close-btn");
      const drawer = document.getElementById("nav-drawer");
      if (drawer && drawer.classList.contains("is-open") && closeBtn) {
        closeBtn.click();
      }
    }

    function toggleBurnStamp() {
      appState.burnStamp = !appState.burnStamp;
      saveState();
      updatePreferenceControls();
      notify(
        appState.burnStamp
          ? `Burn-In Camcorder Stamp ON (${getFormattedEraDate(appState.stampEra)})`
          : "Burn-In Camcorder Stamp OFF",
        "info",
        2000
      );
    }

    function setStampEra(eraId, announce = true) {
      if (!STAMP_ERAS.some((e) => e.id === eraId)) return;
      appState.stampEra = eraId;
      saveState();
      updatePreferenceControls();
      if (announce) {
        const meta = STAMP_ERAS.find((e) => e.id === eraId);
        notify(`Stamp Era: ${meta ? meta.label : eraId}`, "info", 1800);
      }
    }

    function setSelfTimer(secs, announce = true) {
      const num = TIMER_OPTIONS.includes(Number(secs)) ? Number(secs) : 0;
      appState.selfTimer = num;
      saveState();
      updatePreferenceControls();
      if (announce) {
        notify(num ? `Self-Timer set to ${num}s.` : "Self-Timer OFF.", "info", 1700);
      }
    }

    if (prefBurnStampBtn) prefBurnStampBtn.addEventListener("click", toggleBurnStamp);
    if (drawerStampBtn) drawerStampBtn.addEventListener("click", toggleBurnStamp);

    if (prefStampEraSelect) {
      prefStampEraSelect.addEventListener("change", () => setStampEra(prefStampEraSelect.value, true));
    }
    if (drawerEraBtn) {
      drawerEraBtn.addEventListener("click", () => {
        const idx = STAMP_ERAS.findIndex((e) => e.id === appState.stampEra);
        const next = STAMP_ERAS[(idx + 1) % STAMP_ERAS.length];
        setStampEra(next.id, true);
      });
    }

    if (prefTimerSelect) {
      prefTimerSelect.addEventListener("change", () => setSelfTimer(parseInt(prefTimerSelect.value, 10), true));
    }
    if (drawerTimerBtn) {
      drawerTimerBtn.addEventListener("click", () => {
        const idx = TIMER_OPTIONS.indexOf(appState.selfTimer);
        const next = TIMER_OPTIONS[(idx + 1) % TIMER_OPTIONS.length];
        setSelfTimer(next, true);
      });
    }

    if (drawerTorchBtn) {
      drawerTorchBtn.addEventListener("click", () => applyTorchState(!appState.torchEnabled, true));
    }

    if (drawerGridBtn) {
      drawerGridBtn.addEventListener("click", () => {
        appState.showGrid = !appState.showGrid;
        saveState();
        updatePreferenceControls();
        notify(appState.showGrid ? "Viewfinder 3×3 Grid ON." : "Viewfinder Grid OFF.", "info", 1600);
      });
    }

    if (drawerGlitchBtn) {
      drawerGlitchBtn.addEventListener("click", () => {
        closeNavDrawerIfOpen();
        if (window.Limina && typeof window.Limina.setTab === "function") {
          window.Limina.setTab("camera");
        }
        window.setTimeout(() => triggerGlitchKick(false), 180);
      });
    }

    if (drawerDblGlitchBtn) {
      drawerDblGlitchBtn.addEventListener("click", () => {
        appState.doubleTapGlitch = !appState.doubleTapGlitch;
        saveState();
        updatePreferenceControls();
        notify(
          appState.doubleTapGlitch
            ? "Double-tap viewfinder to fire Glitch Kick ON."
            : "Double-tap Glitch Kick OFF.",
          "info",
          2000
        );
      });
    }

    // Save Custom Look modal inside FX Lab
    if (saveLookBtn) {
      saveLookBtn.addEventListener("click", () => {
        if (saveLookNameInput) {
          const def = filters[appState.activeFilter];
          saveLookNameInput.value = `My ${def ? def.shortName || def.name : "Look"}`;
        }
        if (window.Limina && window.Limina.modal) {
          window.Limina.modal.open("save-look-modal");
          window.setTimeout(() => {
            if (saveLookNameInput) {
              saveLookNameInput.focus();
              saveLookNameInput.select();
            }
          }, 40);
        }
      });
    }

    if (saveLookForm) {
      saveLookForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const rawName = saveLookNameInput ? saveLookNameInput.value.trim() : "";
        const name = rawName || `${filters[appState.activeFilter].name} Custom`;
        appState.customLooks.unshift({
          id: `look-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          name: name.slice(0, 32),
          filterId: appState.activeFilter,
          values: { ...appState.values[appState.activeFilter] }
        });
        saveState();
        renderSavedLooks();
        if (window.Limina && window.Limina.modal) {
          window.Limina.modal.close("save-look-modal");
        }
        notify(`Saved custom look "${name.slice(0, 32)}"!`, "success", 2200);
      });
    }

    if (fxPreviewAmbientBtn) {
      fxPreviewAmbientBtn.addEventListener("click", () => {
        const audioFx = window.LiminaAudioFX;
        if (!audioFx) return;
        audioFx.unlock();
        audioFx.togglePreviewAmbient(appState.activeFilter, appState.ambientLevel);
        updateAudioProfileUI();
      });
    }

    if (resetFilterBtn) {
      resetFilterBtn.addEventListener("click", () => {
        const id = appState.activeFilter;
        for (const ctrl of filters[id].controls) {
          appState.values[id][ctrl.uniform] = ctrl.default;
        }
        renderFilterSliders();
        saveState();
        notify(`Reset ${filters[id].name} sliders.`, "info", 1800);
      });
    }

    if (resetAllBtn) {
      resetAllBtn.addEventListener("click", () => {
        for (const [id, def] of Object.entries(filters)) {
          appState.values[id] = {};
          for (const ctrl of def.controls) {
            appState.values[id][ctrl.uniform] = ctrl.default;
          }
        }
        renderFilterSliders();
        saveState();
        notify("All filter presets restored to defaults.", "info", 2000);
      });
    }

    if (prefRatioSelect) {
      prefRatioSelect.addEventListener("change", () => applyAspectRatio(prefRatioSelect.value, true));
    }

    if (prefFpsSelect) {
      prefFpsSelect.addEventListener("change", () => applyFrameRate(prefFpsSelect.value, true));
    }

    if (prefResSelect) {
      prefResSelect.addEventListener("change", () => applyResolution(prefResSelect.value, true));
    }

    if (devSignalBtn) {
      devSignalBtn.addEventListener("click", () => {
        if (sourceMode === "signal") {
          startCamera();
        } else {
          enableTestSignal(true);
        }
      });
    }

    if (clearTapesBtn) {
      clearTapesBtn.addEventListener("click", () => {
        sessionTapes.forEach((t) => {
          URL.revokeObjectURL(t.url);
          if (t.posterUrl) URL.revokeObjectURL(t.posterUrl);
        });
        sessionTapes.length = 0;
        if (window.LiminaTapesDB) window.LiminaTapesDB.clearAll();
        renderTapesGallery();
        notify("Cleared saved tapes.", "info", 1800);
      });
    }

    // -----------------------------------------------------------------------
    // View Visibility Coordination
    // -----------------------------------------------------------------------
    if (fxSubtabPresetsBtn) {
      fxSubtabPresetsBtn.addEventListener("click", () => setFxSubtab("presets"));
    }
    if (fxSubtabSlidersBtn) {
      fxSubtabSlidersBtn.addEventListener("click", () => setFxSubtab("sliders"));
    }
    if (fxSampleBtn) {
      fxSampleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setFxSamplePreview(!fxSamplePreview);
      });
    }
    if (fxHoldRawBtn) {
      const setRawHold = (on) => {
        fxHoldRaw = on;
        fxHoldRawBtn.classList.toggle("is-active", on);
        fxHoldRawBtn.setAttribute("aria-pressed", String(on));
      };
      fxHoldRawBtn.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        setRawHold(true);
      });
      fxHoldRawBtn.addEventListener("pointerup", () => setRawHold(false));
      fxHoldRawBtn.addEventListener("pointerleave", () => setRawHold(false));
      fxHoldRawBtn.addEventListener("pointercancel", () => setRawHold(false));
    }

    function setStageMode(tabId) {
      if (!stageEl) return;
      const showStage = tabId === "camera" || tabId === "fx";
      stageEl.hidden = !showStage;
      stageEl.classList.toggle("is-compact", tabId === "fx");
      renderActive = showStage;
      if (tabId !== "fx") {
        fxHoldRaw = false;
        if (fxHoldRawBtn) {
          fxHoldRawBtn.classList.remove("is-active");
          fxHoldRawBtn.setAttribute("aria-pressed", "false");
        }
        if (fxSamplePreview) {
          fieldPrimed = false;
          if (sourceMode === "idle") {
            showOverlay("Signal Standby", "Grant camera permission, or load the synthetic Liminal test signal to preview shaders.");
          }
        }
        if (window.LiminaAudioFX && window.LiminaAudioFX.isPreviewing()) {
          window.LiminaAudioFX.stopPreview();
          updateAudioProfileUI();
        }
      } else if (fxSamplePreview) {
        fieldPrimed = false;
        hideOverlay();
      }
    }

    function ensureStarted() {
      if (!hasAttemptedStart && sourceMode === "idle") {
        startCamera();
      }
    }

    // Initial UI render + load IndexedDB Tapes + kick off animation loop
    renderCategoryPills();
    renderFilterSelectors();
    renderSavedLooks();
    renderFilterSliders();
    renderTapesGallery();
    hydrateTapesFromDB();
    updatePreferenceControls();
    updateFilmControlsUI();
    updateCaptureModeUI();
    window.requestAnimationFrame(render);

    window.LiminaCamera = {
      startCamera,
      stopCamera: () => {
        renderActive = false;
        cancelSelfTimer();
        stopRecordingAudioFx();
        if (window.LiminaAudioFX) window.LiminaAudioFX.stopPreview();
        clearImportedMedia();
        stopCameraTracks();
      },
      ensureStarted,
      enableTestSignal,
      selectFilter,
      setCaptureMode,
      setZoom: (z) => applyZoomLevel(z, true),
      triggerGlitchKick,
      toggleRecording,
      captureSnapshot,
      setStageMode,
      getState: () => ({ ...appState, sourceMode, captureMode, zoomLevel })
    };
  }

  document.addEventListener("DOMContentLoaded", initCameraStudio);
})();
