// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / WebGL2 + WebGL1
// ☆ File Name: js/darkroom.js
// ☆ Date: 2026-12-04
// ☆
// ☆ Description: Dedicated Limina Darkroom // 3D photo grading
// ☆              engine combining multi-pass WebGL2 3D LUTs
// ☆              (33³ + .CUBE), monotone cubic spline tone
// ☆              curves, separable Gaussian halation, film
// ☆              grain, live 256-bin RGB/Luma scope, all 29
// ☆              Limina shaders, burn-in camcorder stamp, and
// ☆              IndexedDB Tapes + native Share Sheet export.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  // Sync & toggle theme with main Limina app
  const THEME_ICONS = {
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>'
  };

  function applyDarkroomTheme(theme, persist = false) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "light" ? "#f3efe2" : "#121519");
    const iconEl = document.getElementById("dr-theme-icon");
    if (iconEl) iconEl.innerHTML = resolved === "dark" ? THEME_ICONS.sun : THEME_ICONS.moon;
    if (persist) {
      try {
        window.localStorage.setItem("limina-mobile-theme", resolved);
      } catch {
        // Ignore storage errors
      }
    }
  }

  try {
    const savedTheme = window.localStorage.getItem("limina-mobile-theme");
    applyDarkroomTheme(savedTheme === "light" ? "light" : "dark", false);
  } catch {
    applyDarkroomTheme("dark", false);
  }

  // Detect PC / desktop workstation environment while keeping mobile Darkroom 100% intact
  const isDesktopEnv = (() => {
    const fine = Boolean(window.matchMedia && window.matchMedia("(pointer: fine)").matches);
    const coarse = Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    return (fine && !coarse && window.innerWidth >= 861) || window.innerWidth >= 1024;
  })();

  const backLabelEl = document.getElementById("dr-back-label");
  if (backLabelEl && isDesktopEnv) {
    backLabelEl.textContent = "Limina";
  }

  const LUT_SIZE = 33;

  function defaultState() {
    return {
      exposure: 0.0,
      contrast: 1.04,
      temp: 0,
      tint: 0,
      saturation: 1.0,
      vignette: 0.18,
      lutIndex: 1, // Kodak Portra 400
      lutStrength: 0.85,
      halationAmt: 0.32,
      halationThresh: 0.72,
      grainAmt: 0.24,
      grainSize: 1.35,
      stockSpeed: 400,
      splitEnabled: false,
      splitPos: 0.5,
      holdRaw: false,
      zoom: 1.0,
      panX: 0,
      panY: 0,
      burnStamp: false,
      stampEra: "real",
      stampLabel: "PLAY ►",
      stampTag: "SP",
      stampCustomDate: "",
      stampShowTime: true,
      stampShowBattery: true,
      stampShowCode: true,
      stampColor: "white",
      stampScale: 1.0,
      watermark: {
        enabled: false,
        x: 0.86,
        y: 0.86,
        scale: 0.18,
        opacity: 0.88,
        rotation: 0,
        blend: "source-over",
        builtin: null,
        name: ""
      },
      activeShaderId: null, // Optional Limina 29-shader overlay
      shaderValues: {},
      atmo: window.LiminaAtmoEngine
        ? window.LiminaAtmoEngine.createDefaultParams("none")
        : { version: 1, presetId: "none", enabled: false }
    };
  }

  const state = defaultState();

  function defaultCurves() {
    return {
      rgb: [{ x: 0, y: 0 }, { x: 0.25, y: 0.24 }, { x: 0.75, y: 0.77 }, { x: 1, y: 1 }],
      r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      b: [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    };
  }

  let curves = defaultCurves();
  let activeCurveChannel = "rgb";
  let draggingPointIdx = -1;
  let lastCurveTapTime = 0;
  let lastCurveTapIdx = -1;

  // Contact sheet items: { id, name, width, height, previewSource, exportSource, thumbUrl, fromTape }
  const rollItems = [];
  let activeRollId = null;

  const lutCatalog = [
    { name: "BYPASS", tex: null },
    { name: "PORTRA 400", tex: null },
    { name: "CINESTILL 800T", tex: null },
    { name: "VELVIA 50", tex: null },
    { name: "ILFORD HP5", tex: null },
    { name: "CUSTOM .CUBE", tex: null }
  ];

  // DOM References
  const displayCanvas = document.getElementById("dr-canvas");
  const displayCtx = displayCanvas.getContext("2d");
  const canvasWrap = document.getElementById("canvas-transform-wrap");
  const canvasStage = document.getElementById("canvas-stage");
  const splitLine = document.getElementById("split-line");
  const histCanvas = document.getElementById("histogram-canvas");
  const histCtx = histCanvas.getContext("2d");
  const curveCanvas = document.getElementById("curve-canvas");
  const curveCtx = curveCanvas.getContext("2d");
  const toastEl = document.getElementById("dr-toast");
  const emptyStageEl = document.getElementById("dr-empty-stage");
  const hudFpsEl = document.getElementById("hud-fps");
  const hudResEl = document.getElementById("hud-res");
  const hudLutEl = document.getElementById("hud-lut");
  const hudZoomPill = document.getElementById("hud-zoom-pill");
  const hudZoomEl = document.getElementById("hud-zoom");
  const dropOverlayEl = document.getElementById("dr-drop-overlay");
  const btnUndo = document.getElementById("btn-undo");
  const btnRedo = document.getElementById("btn-redo");
  const shortcutsModalEl = document.getElementById("dr-shortcuts-modal");
  const sunReticleEl = document.getElementById("atmo-sun-reticle");
  const sunReticleLabelEl = document.getElementById("atmo-sun-reticle-label");
  const atmoFmtBadgeEl = document.getElementById("atmo-fmt-badge");
  const atmoControlsModEl = document.getElementById("atmo-controls-module");
  const atmoActiveTitleEl = document.getElementById("atmo-active-title");
  const atmoGroup7amEl = document.getElementById("atmo-group-7am");
  const atmoGroupNocturneEl = document.getElementById("atmo-group-nocturne");
  const atmoGroup3amEl = document.getElementById("atmo-group-3am");
  const atmoGroupZerogEl = document.getElementById("atmo-group-zerog");
  const atmoGroupMonsoonEl = document.getElementById("atmo-group-monsoon");
  const atmoSunCoordsEl = document.getElementById("val-sunPos");
  const atmoSavedListEl = document.getElementById("atmo-saved-list");
  let showSunReticle = true;
  let activeInspectorTab = "grade";
  let isAtmoDragging = false;
  let draggingSunReticle = false;
  const wmReticleEl = document.getElementById("dr-wm-reticle");
  let showWmHandle = true;
  let draggingWmReticle = false;
  let watermarkImage = null;
  let watermarkDataUrl = null;

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  // =========================================================================
  // 1. WEBGL2 MULTI-PASS DARKROOM ENGINE (OFFSCREEN)
  // =========================================================================
  const glCanvas = document.createElement("canvas");
  const gl = glCanvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true
  });

  if (!gl) {
    showToast("WebGL2 is unavailable in this browser.");
    return;
  }

  // Desktop GPUs safely support 4096px master exports; mobile stays capped at 2400px for iOS RAM safety
  const maxGlTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
  const MAX_EXPORT_EDGE = isDesktopEnv && maxGlTexSize >= 4096 ? 4096 : 2400;
  const optResOriginalEl = document.getElementById("opt-res-original");
  if (optResOriginalEl) {
    optResOriginalEl.textContent = `Original / Max (up to ${MAX_EXPORT_EDGE}px)`;
  }

  const VS_QUAD = `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 a_pos;
    out vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FS_GRADE_LUT = `#version 300 es
    precision highp float;
    precision highp sampler3D;
    in vec2 v_uv;
    out vec4 fragColor;

    uniform sampler2D u_image;
    uniform sampler2D u_curveTex;
    uniform sampler3D u_lut3D;
    uniform float u_exposure;
    uniform float u_contrast;
    uniform float u_temp;
    uniform float u_tint;
    uniform float u_saturation;
    uniform float u_lutStrength;
    uniform int u_flipY;

    vec3 applyTempTint(vec3 col, float temp, float tint) {
      float t = temp * 0.0022;
      float n = tint * 0.0022;
      col.r *= (1.0 + t + n * 0.35);
      col.g *= (1.0 - n * 0.65);
      col.b *= (1.0 - t + n * 0.35);
      return col;
    }

    void main() {
      vec2 uv = v_uv;
      if (u_flipY == 1) uv.y = 1.0 - uv.y;

      vec3 col = texture(u_image, uv).rgb;
      col *= exp2(u_exposure);
      col = applyTempTint(col, u_temp, u_tint);
      col = (col - 0.42) * u_contrast + 0.42;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, u_saturation);
      col = clamp(col, 0.0, 1.0);

      col.r = texture(u_curveTex, vec2(col.r, 0.5)).r;
      col.g = texture(u_curveTex, vec2(col.g, 0.5)).g;
      col.b = texture(u_curveTex, vec2(col.b, 0.5)).b;

      float scale = (33.0 - 1.0) / 33.0;
      float offset = 0.5 / 33.0;
      vec3 lutCoord = clamp(col, 0.0, 1.0) * scale + offset;
      vec3 graded = texture(u_lut3D, lutCoord).rgb;

      col = mix(col, graded, u_lutStrength);
      fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  const FS_HALATION_EXTRACT = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_gradedTex;
    uniform vec2 u_srcTexel;
    uniform float u_threshold;

    vec3 extractSample(vec2 uv) {
      vec3 col = texture(u_gradedTex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
      float peak = max(col.r, max(col.g, col.b));
      float knee = smoothstep(u_threshold, min(1.0, u_threshold + 0.22), peak);
      return col * knee * vec3(1.25, 0.24, 0.06);
    }

    void main() {
      // 4-tap bilinear box pre-filter prevents thin wires/struts from aliasing during downsample
      vec2 o = u_srcTexel * 0.75;
      vec3 scatter = (
        extractSample(v_uv + vec2(-o.x, -o.y)) +
        extractSample(v_uv + vec2( o.x, -o.y)) +
        extractSample(v_uv + vec2(-o.x,  o.y)) +
        extractSample(v_uv + vec2( o.x,  o.y))
      ) * 0.25;
      fragColor = vec4(scatter, 1.0);
    }
  `;

  const FS_BLUR = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;
    uniform sampler2D u_tex;
    uniform vec2 u_direction;
    void main() {
      // Nyquist-safe 9-tap separable Gaussian (step <= 1.5 texels per cascade -> zero parallel ghost echoes)
      float w0 = 0.22702703;
      float w1 = 0.19459459;
      float w2 = 0.12162162;
      float w3 = 0.05405405;
      float w4 = 0.01621622;
      vec3 sum = texture(u_tex, v_uv).rgb * w0;
      sum += (texture(u_tex, clamp(v_uv + u_direction * 1.0, 0.001, 0.999)).rgb + texture(u_tex, clamp(v_uv - u_direction * 1.0, 0.001, 0.999)).rgb) * w1;
      sum += (texture(u_tex, clamp(v_uv + u_direction * 2.0, 0.001, 0.999)).rgb + texture(u_tex, clamp(v_uv - u_direction * 2.0, 0.001, 0.999)).rgb) * w2;
      sum += (texture(u_tex, clamp(v_uv + u_direction * 3.0, 0.001, 0.999)).rgb + texture(u_tex, clamp(v_uv - u_direction * 3.0, 0.001, 0.999)).rgb) * w3;
      sum += (texture(u_tex, clamp(v_uv + u_direction * 4.0, 0.001, 0.999)).rgb + texture(u_tex, clamp(v_uv - u_direction * 4.0, 0.001, 0.999)).rgb) * w4;
      fragColor = vec4(sum, 1.0);
    }
  `;

  const FS_COMPOSITE = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 fragColor;

    uniform sampler2D u_rawTex;
    uniform sampler2D u_gradedTex;
    uniform sampler2D u_halationTex;
    uniform float u_halationAmt;
    uniform float u_grainAmt;
    uniform float u_grainSize;
    uniform float u_vignette;
    uniform float u_time;
    uniform vec2 u_resolution;
    uniform int u_splitEnabled;
    uniform float u_splitPos;
    uniform int u_holdRaw;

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
      vec2 rawUv = vec2(v_uv.x, 1.0 - v_uv.y);
      vec3 rawCol = texture(u_rawTex, rawUv).rgb;

      if (u_holdRaw == 1 || (u_splitEnabled == 1 && v_uv.x < u_splitPos)) {
        fragColor = vec4(rawCol, 1.0);
        return;
      }

      vec3 col = texture(u_gradedTex, v_uv).rgb;
      vec3 halo = texture(u_halationTex, v_uv).rgb * (u_halationAmt * 1.85);
      col = 1.0 - (1.0 - col) * (1.0 - clamp(halo, 0.0, 0.95));

      if (u_grainAmt > 0.001) {
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float midtoneWeight = mix(0.35, 1.0, sin(clamp(luma, 0.0, 1.0) * 3.14159265));
        // Resolution-independent grain normalized to a 900px reference height (true WYSIWYG)
        float refAspect = u_resolution.x / max(1.0, u_resolution.y);
        vec2 grainCoord = (v_uv * vec2(refAspect, 1.0) * 900.0) / max(0.5, u_grainSize);
        float tSeed = fract(u_time * 0.13) * 100.0;
        float gLuma = (valueNoise(grainCoord, tSeed) - 0.5) * 2.0;
        vec3 gChroma = (hash33(vec3(floor(grainCoord), tSeed)) - 0.5) * 0.45;
        col += (vec3(gLuma) + gChroma) * (u_grainAmt * 0.24) * midtoneWeight;
      }

      if (u_vignette > 0.001) {
        vec2 centered = (v_uv - 0.5) * vec2(u_resolution.x / max(1.0, u_resolution.y), 1.0);
        float vig = smoothstep(0.45, 1.25, length(centered));
        col *= (1.0 - vig * u_vignette * 0.72);
      }

      fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  function createProgram(vsSrc, fsSrc) {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    return prog;
  }

  const progGrade = createProgram(VS_QUAD, FS_GRADE_LUT);
  const progExtract = createProgram(VS_QUAD, FS_HALATION_EXTRACT);
  const progBlur = createProgram(VS_QUAD, FS_BLUR);
  const progComposite = createProgram(VS_QUAD, FS_COMPOSITE);

  const quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  const quadVBO = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // Shared Linear Half-Float (RGBA16F) Atmospheric Post-Processing Engine
  const atmoEngine = window.LiminaAtmoEngine ? window.LiminaAtmoEngine.create(gl, quadVAO) : null;
  if (atmoFmtBadgeEl) {
    const caps = atmoEngine ? atmoEngine.getCapabilities() : null;
    atmoFmtBadgeEl.textContent = caps && caps.ready ? caps.format : "UNAVAILABLE";
  }

  window.addEventListener("pagehide", () => {
    if (atmoEngine) atmoEngine.dispose();
  });
  glCanvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (atmoEngine) atmoEngine.dispose();
  });

  function createRenderTarget(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex, width: w, height: h };
  }

  let rtGraded = null;
  let rtHaloA = null;
  let rtHaloB = null;
  let sourceTexture = null;

  function ensureFBOs(w, h) {
    if (rtGraded && rtGraded.width === w && rtGraded.height === h) return;
    if (rtGraded) {
      gl.deleteFramebuffer(rtGraded.fbo); gl.deleteTexture(rtGraded.tex);
      gl.deleteFramebuffer(rtHaloA.fbo); gl.deleteTexture(rtHaloA.tex);
      gl.deleteFramebuffer(rtHaloB.fbo); gl.deleteTexture(rtHaloB.tex);
    }
    rtGraded = createRenderTarget(w, h);
    // Resolution-normalized halation buffer (<= 480px long edge): guarantees 1:1 WYSIWYG spread
    // across preview & 4096px master exports and prevents texel-skip ghost stripes completely
    const maxEdge = Math.max(w, h);
    const haloScale = Math.min(0.5, 480 / Math.max(1, maxEdge));
    const hw = Math.max(2, Math.round(w * haloScale));
    const hh = Math.max(2, Math.round(h * haloScale));
    rtHaloA = createRenderTarget(hw, hh);
    rtHaloB = createRenderTarget(hw, hh);
  }

  const curveTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, curveTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // =========================================================================
  // 2. OPTIONAL LIMINA 29-SHADER WEBGL1 POST-PASS (REUSES window.LIMINA_FILTERS)
  // =========================================================================
  const fxCanvas = document.createElement("canvas");
  const fxGl = fxCanvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false });
  const liminaFilters = window.LIMINA_FILTERS || {};
  const compiledLimina = {};
  let fxQuadBuf = null;
  let fxTex = null;
  let fxVertShader = null;

  if (fxGl) {
    fxVertShader = fxGl.createShader(fxGl.VERTEX_SHADER);
    fxGl.shaderSource(
      fxVertShader,
      `attribute vec2 aPosition;
       varying vec2 vTexCoord;
       void main() {
         vec2 uv = aPosition * 0.5 + 0.5;
         vTexCoord = vec2(uv.x, 1.0 - uv.y);
         gl_Position = vec4(aPosition, 0.0, 1.0);
       }`
    );
    fxGl.compileShader(fxVertShader);

    fxQuadBuf = fxGl.createBuffer();
    fxGl.bindBuffer(fxGl.ARRAY_BUFFER, fxQuadBuf);
    fxGl.bufferData(fxGl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), fxGl.STATIC_DRAW);

    fxTex = fxGl.createTexture();
    fxGl.bindTexture(fxGl.TEXTURE_2D, fxTex);
    fxGl.texParameteri(fxGl.TEXTURE_2D, fxGl.TEXTURE_WRAP_S, fxGl.CLAMP_TO_EDGE);
    fxGl.texParameteri(fxGl.TEXTURE_2D, fxGl.TEXTURE_WRAP_T, fxGl.CLAMP_TO_EDGE);
    fxGl.texParameteri(fxGl.TEXTURE_2D, fxGl.TEXTURE_MIN_FILTER, fxGl.LINEAR);
    fxGl.texParameteri(fxGl.TEXTURE_2D, fxGl.TEXTURE_MAG_FILTER, fxGl.LINEAR);
  }

  for (const [id, def] of Object.entries(liminaFilters)) {
    state.shaderValues[id] = {};
    for (const c of def.controls) state.shaderValues[id][c.uniform] = c.default;
  }

  function hexToRgb01(hex) {
    const clean = String(hex || "#ffffff").replace("#", "").trim();
    if (clean.length === 6) {
      return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255
      ];
    }
    return [1, 1, 1];
  }

  function getCompiledLimina(filterId) {
    if (!fxGl || !liminaFilters[filterId]) return null;
    if (compiledLimina[filterId]) return compiledLimina[filterId];
    const def = liminaFilters[filterId];
    const frag = fxGl.createShader(fxGl.FRAGMENT_SHADER);
    fxGl.shaderSource(frag, def.fragmentShader);
    fxGl.compileShader(frag);
    if (!fxGl.getShaderParameter(frag, fxGl.COMPILE_STATUS)) return null;

    const prog = fxGl.createProgram();
    fxGl.attachShader(prog, fxVertShader);
    fxGl.attachShader(prog, frag);
    fxGl.linkProgram(prog);
    if (!fxGl.getProgramParameter(prog, fxGl.LINK_STATUS)) return null;

    const uniforms = {
      uTexture: fxGl.getUniformLocation(prog, "uTexture"),
      uPrevTexture: fxGl.getUniformLocation(prog, "uPrevTexture"),
      uTime: fxGl.getUniformLocation(prog, "uTime"),
      uResolution: fxGl.getUniformLocation(prog, "uResolution"),
      uInterlace: fxGl.getUniformLocation(prog, "uInterlace"),
      uFieldParity: fxGl.getUniformLocation(prog, "uFieldParity"),
      uGlitchKick: fxGl.getUniformLocation(prog, "uGlitchKick")
    };
    for (const c of def.controls) {
      uniforms[c.uniform] = fxGl.getUniformLocation(prog, c.uniform);
    }
    compiledLimina[filterId] = {
      prog,
      posLoc: fxGl.getAttribLocation(prog, "aPosition"),
      uniforms
    };
    return compiledLimina[filterId];
  }

  function runLiminaShaderPass(srcCanvas, filterId, timeSec) {
    const compiled = getCompiledLimina(filterId);
    if (!compiled || !fxGl) return srcCanvas;
    if (fxCanvas.width !== srcCanvas.width || fxCanvas.height !== srcCanvas.height) {
      fxCanvas.width = srcCanvas.width;
      fxCanvas.height = srcCanvas.height;
      fxGl.viewport(0, 0, fxCanvas.width, fxCanvas.height);
    }

    fxGl.useProgram(compiled.prog);
    fxGl.bindBuffer(fxGl.ARRAY_BUFFER, fxQuadBuf);
    fxGl.enableVertexAttribArray(compiled.posLoc);
    fxGl.vertexAttribPointer(compiled.posLoc, 2, fxGl.FLOAT, false, 0, 0);

    fxGl.activeTexture(fxGl.TEXTURE0);
    fxGl.bindTexture(fxGl.TEXTURE_2D, fxTex);
    fxGl.texImage2D(fxGl.TEXTURE_2D, 0, fxGl.RGBA, fxGl.RGBA, fxGl.UNSIGNED_BYTE, srcCanvas);
    fxGl.uniform1i(compiled.uniforms.uTexture, 0);
    fxGl.uniform1i(compiled.uniforms.uPrevTexture, 0);
    fxGl.uniform1f(compiled.uniforms.uTime, timeSec + 10.0);
    // Pass a normalized visual reference resolution so bloom/bleed/grain match preview 1:1
    const refScale = 900.0 / Math.max(1.0, fxCanvas.height);
    fxGl.uniform2f(compiled.uniforms.uResolution, fxCanvas.width * refScale, 900.0);
    fxGl.uniform1f(compiled.uniforms.uInterlace, 0.0);
    fxGl.uniform1f(compiled.uniforms.uFieldParity, 0.0);
    if (compiled.uniforms.uGlitchKick) fxGl.uniform1f(compiled.uniforms.uGlitchKick, 0.0);

    const vals = state.shaderValues[filterId] || {};
    for (const ctrl of liminaFilters[filterId].controls) {
      const loc = compiled.uniforms[ctrl.uniform];
      if (!loc) continue;
      if (ctrl.type === "color") {
        const rgb = hexToRgb01(vals[ctrl.uniform]);
        fxGl.uniform3f(loc, rgb[0], rgb[1], rgb[2]);
      } else {
        fxGl.uniform1f(loc, vals[ctrl.uniform]);
      }
    }

    fxGl.drawArrays(fxGl.TRIANGLES, 0, 6);
    return fxCanvas;
  }

  // =========================================================================
  // 3. 3D LUT GENERATOR & .CUBE PARSER
  // =========================================================================
  function upload3DLUT(size, floatDataRGB) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    const rgba = new Uint8Array(size * size * size * 4);
    for (let i = 0, j = 0; i < floatDataRGB.length; i += 3, j += 4) {
      rgba[j] = Math.max(0, Math.min(255, Math.round(floatDataRGB[i] * 255)));
      rgba[j + 1] = Math.max(0, Math.min(255, Math.round(floatDataRGB[i + 1] * 255)));
      rgba[j + 2] = Math.max(0, Math.min(255, Math.round(floatDataRGB[i + 2] * 255)));
      rgba[j + 3] = 255;
    }
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function buildPreset3DLUT(presetId) {
    const N = LUT_SIZE;
    const data = new Float32Array(N * N * N * 3);
    let idx = 0;
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          let rf = r / (N - 1);
          let gf = g / (N - 1);
          let bf = b / (N - 1);
          const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;

          if (presetId === 1) {
            // Kodak Portra 400
            rf = rf * 0.96 + 0.032;
            gf = gf * 0.95 + 0.026;
            bf = bf * 0.92 + 0.030;
            const hi = smoothstep(0.45, 1.0, luma);
            rf += hi * 0.055;
            gf += hi * 0.032;
            bf -= hi * 0.035;
            rf /= 1.0 + 0.08 * Math.max(0, rf - 0.7);
            gf /= 1.0 + 0.08 * Math.max(0, gf - 0.7);
          } else if (presetId === 2) {
            // CineStill 800T
            const sh = 1.0 - smoothstep(0.0, 0.52, luma);
            const hi = smoothstep(0.55, 1.0, luma);
            rf = smoothstep(-0.04, 1.02, rf * 1.04 - sh * 0.045 + hi * 0.065);
            gf = smoothstep(-0.04, 1.02, gf * 1.02 + sh * 0.025 + hi * 0.015);
            bf = smoothstep(-0.04, 1.02, bf * 1.05 + sh * 0.075 - hi * 0.045);
          } else if (presetId === 3) {
            // Fuji Velvia 50
            const sc = (v) => v + 0.14 * Math.sin(v * Math.PI * 2.0) * -0.5;
            rf = sc(rf); gf = sc(gf); bf = sc(bf);
            const l2 = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
            rf = (l2 + (rf - l2) * 1.38) * 0.97;
            gf = l2 + (gf - l2) * 1.36;
            bf = l2 + (bf - l2) * 1.42 + 0.02 * (1.0 - l2);
          } else if (presetId === 4) {
            // Ilford HP5 B&W
            let mono = 0.34 * rf + 0.54 * gf + 0.12 * bf;
            mono = (Math.pow(Math.max(0, mono), 0.94) - 0.45) * 1.24 + 0.46;
            rf = mono * 1.015 + 0.012;
            gf = mono * 1.00 + 0.010;
            bf = mono * 0.965 + 0.008;
          }

          data[idx++] = Math.max(0, Math.min(1, rf));
          data[idx++] = Math.max(0, Math.min(1, gf));
          data[idx++] = Math.max(0, Math.min(1, bf));
        }
      }
    }
    return upload3DLUT(N, data);
  }

  for (let i = 0; i < 5; i++) lutCatalog[i].tex = buildPreset3DLUT(i);

  function parseCubeFile(text, fileName) {
    const lines = text.split(/\r?\n/);
    let size = 33;
    const rgbValues = [];
    let title = fileName.replace(/\.cube$/i, "").toUpperCase();

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("TITLE")) {
        const m = line.match(/"([^"]+)"/);
        if (m) title = m[1].toUpperCase();
        continue;
      }
      if (line.startsWith("LUT_3D_SIZE")) {
        size = parseInt(line.split(/\s+/)[1], 10);
        continue;
      }
      if (/^[A-Z_]+/.test(line)) continue;
      const parts = line.split(/\s+/);
      if (parts.length >= 3) {
        const r = parseFloat(parts[0]);
        const g = parseFloat(parts[1]);
        const b = parseFloat(parts[2]);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) rgbValues.push(r, g, b);
      }
    }

    const expected = size * size * size * 3;
    if (rgbValues.length < expected) {
      throw new Error(`Invalid .CUBE LUT (expected ${expected / 3} entries)`);
    }

    const tex = upload3DLUT(size, new Float32Array(rgbValues.slice(0, expected)));
    if (lutCatalog[5].tex) gl.deleteTexture(lutCatalog[5].tex);
    lutCatalog[5] = { name: title.slice(0, 18), tex };

    const pill = document.getElementById("custom-lut-pill");
    if (pill) pill.hidden = false;
    const nameEl = document.getElementById("custom-lut-name");
    if (nameEl) nameEl.textContent = lutCatalog[5].name;
    selectLutPreset(5);
    if (typeof pushHistory === "function") pushHistory();
    showToast(`Loaded 3D LUT: ${lutCatalog[5].name} (${size}³)`);
  }

  // =========================================================================
  // 4. MONOTONE CUBIC SPLINE TONE CURVE
  // =========================================================================
  function evaluateSplineLUT(points) {
    const pts = [...points].sort((a, b) => a.x - b.x);
    const n = pts.length;
    const lut = new Float32Array(256);
    if (n < 2) {
      for (let i = 0; i < 256; i++) lut[i] = i / 255;
      return lut;
    }

    const dx = new Float32Array(n - 1);
    const dy = new Float32Array(n - 1);
    const m = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-5, pts[i + 1].x - pts[i].x);
      dy[i] = pts[i + 1].y - pts[i].y;
      m[i] = dy[i] / dx[i];
    }

    const c1 = new Float32Array(n);
    c1[0] = m[0];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) {
        c1[i] = 0;
      } else {
        const common = dx[i - 1] + dx[i];
        c1[i] = (3 * common) / ((common + dx[i]) / m[i - 1] + (common + dx[i - 1]) / m[i]);
      }
    }
    c1[n - 1] = m[n - 2];

    const c2 = new Float32Array(n - 1);
    const c3 = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      const invDx = 1 / dx[i];
      const common = c1[i] + c1[i + 1] - 2 * m[i];
      c2[i] = (m[i] - c1[i] - common) * invDx;
      c3[i] = common * invDx * invDx;
    }

    for (let i = 0; i < 256; i++) {
      const x = i / 255;
      if (x <= pts[0].x) lut[i] = pts[0].y;
      else if (x >= pts[n - 1].x) lut[i] = pts[n - 1].y;
      else {
        let seg = 0;
        while (seg < n - 2 && x > pts[seg + 1].x) seg++;
        const diff = x - pts[seg].x;
        lut[i] = Math.max(0, Math.min(1, pts[seg].y + diff * (c1[seg] + diff * (c2[seg] + diff * c3[seg]))));
      }
    }
    return lut;
  }

  function updateCurveTextureAndCanvas() {
    const rgbLut = evaluateSplineLUT(curves.rgb);
    const rLut = evaluateSplineLUT(curves.r);
    const gLut = evaluateSplineLUT(curves.g);
    const bLut = evaluateSplineLUT(curves.b);

    const texData = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      const rIdx = Math.min(255, Math.max(0, Math.round(rLut[i] * 255)));
      const gIdx = Math.min(255, Math.max(0, Math.round(gLut[i] * 255)));
      const bIdx = Math.min(255, Math.max(0, Math.round(bLut[i] * 255)));
      texData[i * 4] = Math.round(rgbLut[rIdx] * 255);
      texData[i * 4 + 1] = Math.round(rgbLut[gIdx] * 255);
      texData[i * 4 + 2] = Math.round(rgbLut[bIdx] * 255);
      texData[i * 4 + 3] = 255;
    }

    gl.bindTexture(gl.TEXTURE_2D, curveTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, texData);
    drawCurveEditorUI(rgbLut, rLut, gLut, bLut);
    requestRender();
  }

  function drawCurveEditorUI(rgbLut, rLut, gLut, bLut) {
    const w = curveCanvas.width;
    const h = curveCanvas.height;
    curveCtx.clearRect(0, 0, w, h);

    curveCtx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    curveCtx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = (w / 4) * i;
      const gy = (h / 4) * i;
      curveCtx.beginPath(); curveCtx.moveTo(gx, 0); curveCtx.lineTo(gx, h); curveCtx.stroke();
      curveCtx.beginPath(); curveCtx.moveTo(0, gy); curveCtx.lineTo(w, gy); curveCtx.stroke();
    }

    curveCtx.strokeStyle = "rgba(148, 163, 184, 0.28)";
    curveCtx.setLineDash([4, 4]);
    curveCtx.beginPath(); curveCtx.moveTo(0, h); curveCtx.lineTo(w, 0); curveCtx.stroke();
    curveCtx.setLineDash([]);

    const drawPath = (lutArr, color, width, alpha) => {
      curveCtx.save();
      curveCtx.globalAlpha = alpha;
      curveCtx.strokeStyle = color;
      curveCtx.lineWidth = width;
      curveCtx.beginPath();
      for (let i = 0; i < 256; i++) {
        const px = (i / 255) * w;
        const py = (1 - lutArr[i]) * h;
        if (i === 0) curveCtx.moveTo(px, py);
        else curveCtx.lineTo(px, py);
      }
      curveCtx.stroke();
      curveCtx.restore();
    };

    if (activeCurveChannel !== "r") drawPath(rLut, "#ff4d4d", 1.2, 0.3);
    if (activeCurveChannel !== "g") drawPath(gLut, "#4ade80", 1.2, 0.3);
    if (activeCurveChannel !== "b") drawPath(bLut, "#38bdf8", 1.2, 0.3);
    if (activeCurveChannel !== "rgb") drawPath(rgbLut, "#eed038", 1.2, 0.3);

    const chColors = { rgb: "#eed038", r: "#ff4d4d", g: "#4ade80", b: "#38bdf8" };
    const chLuts = { rgb: rgbLut, r: rLut, g: gLut, b: bLut };
    const activeColor = chColors[activeCurveChannel];
    drawPath(chLuts[activeCurveChannel], activeColor, 2.2, 1.0);

    const pts = curves[activeCurveChannel];
    for (let i = 0; i < pts.length; i++) {
      const cx = pts[i].x * w;
      const cy = (1 - pts[i].y) * h;
      curveCtx.fillStyle = "#121519";
      curveCtx.strokeStyle = activeColor;
      curveCtx.lineWidth = 2;
      curveCtx.beginPath();
      curveCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      curveCtx.fill();
      curveCtx.stroke();
    }
  }

  // =========================================================================
  // 5. CONTACT SHEET, PRE-SCALING & DEMO NEGATIVES
  // =========================================================================
  function scaleToCanvas(source, maxEdge) {
    const sw = source.naturalWidth || source.width || 1;
    const sh = source.naturalHeight || source.height || 1;
    let tw = sw;
    let th = sh;
    if (Math.max(sw, sh) > maxEdge) {
      const s = maxEdge / Math.max(sw, sh);
      tw = Math.max(2, Math.round((sw * s) / 2) * 2);
      th = Math.max(2, Math.round((sh * s) / 2) * 2);
    }
    const c = document.createElement("canvas");
    c.width = tw;
    c.height = th;
    c.getContext("2d").drawImage(source, 0, 0, tw, th);
    return c;
  }

  function addRollItem(name, source, opts = {}) {
    const natW = source.naturalWidth || source.width || 1;
    const natH = source.naturalHeight || source.height || 1;
    // Fast 1440px preview source + high-res export master (4096px desktop / 2400px mobile)
    const previewSource = scaleToCanvas(source, 1440);
    const exportSource = Math.max(natW, natH) > MAX_EXPORT_EDGE ? scaleToCanvas(source, MAX_EXPORT_EDGE) : source;
    const thumbC = scaleToCanvas(previewSource, 160);

    const item = {
      id: opts.id || `roll_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      width: exportSource.naturalWidth || exportSource.width || natW,
      height: exportSource.naturalHeight || exportSource.height || natH,
      previewSource,
      exportSource,
      thumbUrl: thumbC.toDataURL("image/jpeg", 0.75),
      fromTape: Boolean(opts.fromTape)
    };
    if (opts.prepend) rollItems.unshift(item);
    else rollItems.push(item);

    renderFilmstrip();
    if (opts.activate || !activeRollId) activateRollItem(item.id);
    return item;
  }

  function removeRollItem(id) {
    const idx = rollItems.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const wasActive = activeRollId === id;
    rollItems.splice(idx, 1);

    if (rollItems.length === 0) {
      activeRollId = null;
      if (hudResEl) hudResEl.textContent = "--";
      updateExportResReadout();
      renderFilmstrip();
      return;
    }

    if (wasActive) {
      const next = rollItems[Math.min(idx, rollItems.length - 1)];
      activateRollItem(next.id);
    } else {
      renderFilmstrip();
    }
  }

  function renderFilmstrip() {
    const track = document.getElementById("filmstrip-track");
    const countEl = document.getElementById("filmstrip-count");
    if (!track) return;
    track.innerHTML = "";
    if (countEl) {
      countEl.textContent = `CONTACT SHEET // ${rollItems.length} NEGATIVE${rollItems.length === 1 ? "" : "S"}`;
    }
    if (emptyStageEl) emptyStageEl.hidden = rollItems.length > 0;

    for (const item of rollItems) {
      const card = document.createElement("div");
      card.className = "thumb-card" + (item.id === activeRollId ? " active" : "");
      card.title = `${item.name} (${item.width}×${item.height})`;

      const imgEl = document.createElement("img");
      imgEl.src = item.thumbUrl;
      imgEl.alt = item.name;

      const labelEl = document.createElement("div");
      labelEl.className = "thumb-label";
      labelEl.textContent = item.name;

      card.append(imgEl, labelEl);

      if (!item.fromTape) {
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "thumb-remove-btn";
        rmBtn.textContent = "×";
        rmBtn.title = "Remove from Contact Sheet";
        rmBtn.setAttribute("aria-label", `Remove ${item.name} from Contact Sheet`);
        rmBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          removeRollItem(item.id);
        });
        card.appendChild(rmBtn);
      }

      card.addEventListener("click", () => activateRollItem(item.id));
      track.appendChild(card);
    }
  }

  function uploadSourceToGPU(srcEl) {
    if (!sourceTexture) sourceTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, srcEl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function activateRollItem(id) {
    const item = rollItems.find((r) => r.id === id);
    if (!item) return;
    activeRollId = id;
    uploadSourceToGPU(item.previewSource);
    if (state.atmo && state.atmo.presetId === "7am" && state.atmo.sunAutoDetected) {
      runAutoSunDetect(false);
    }
    fitCanvasToStage(item.previewSource.width, item.previewSource.height);
    if (hudResEl) hudResEl.textContent = `${item.width}×${item.height}`;
    updateExportResReadout();
    renderFilmstrip();
  }

  function fitCanvasToStage(srcW, srcH) {
    const rect = canvasStage.getBoundingClientRect();
    const maxW = Math.max(200, rect.width - 28);
    const maxH = Math.max(160, rect.height - 44);
    const scale = Math.min(maxW / srcW, maxH / srcH, 1.0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(2, Math.round(srcW * scale * dpr));
    const targetH = Math.max(2, Math.round(srcH * scale * dpr));

    glCanvas.width = targetW;
    glCanvas.height = targetH;
    displayCanvas.width = targetW;
    displayCanvas.height = targetH;
    displayCanvas.style.width = `${Math.round(srcW * scale)}px`;
    displayCanvas.style.height = `${Math.round(srcH * scale)}px`;

    ensureFBOs(targetW, targetH);
    resetPanZoom();
    requestRender();
  }

  function resetPanZoom() {
    state.zoom = 1.0;
    state.panX = 0;
    state.panY = 0;
    applyCanvasTransform();
  }

  function applyCanvasTransform() {
    canvasWrap.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
    if (hudZoomPill && hudZoomEl) {
      const zoomed = Math.abs(state.zoom - 1.0) > 0.02;
      hudZoomPill.hidden = !zoomed;
      hudZoomEl.textContent = `${Math.round(state.zoom * 100)}%`;
    }
  }

  function generateDemoNegatives() {
    // Demo 1: Neon Night Street (ideal for Halation + CineStill 800T + Backrooms/Cyberpunk)
    const c1 = document.createElement("canvas");
    c1.width = 1200; c1.height = 800;
    const g1 = c1.getContext("2d");
    const sky = g1.createLinearGradient(0, 0, 0, 540);
    sky.addColorStop(0, "#070b14"); sky.addColorStop(0.55, "#111b2e"); sky.addColorStop(1, "#1e2436");
    g1.fillStyle = sky; g1.fillRect(0, 0, 1200, 800);
    const bldgs = [[30, 195, 160, 345], [205, 135, 145, 405], [370, 230, 180, 310], [670, 155, 165, 385], [855, 115, 150, 425], [1020, 210, 160, 330]];
    bldgs.forEach(([bx, by, bw, bh], i) => {
      g1.fillStyle = i % 2 === 0 ? "#0c111c" : "#101624";
      g1.fillRect(bx, by, bw, bh);
      for (let wy = by + 18; wy < by + bh - 30; wy += 26) {
        for (let wx = bx + 14; wx < bx + bw - 20; wx += 24) {
          if (((wx * 7 + wy * 13) % 11) < 4) {
            g1.fillStyle = (wx + wy) % 3 === 0 ? "rgba(255,214,140,0.55)" : "rgba(120,210,255,0.35)";
            g1.fillRect(wx, wy, 12, 15);
          }
        }
      }
    });
    const road = g1.createLinearGradient(0, 530, 0, 800);
    road.addColorStop(0, "#0b0e15"); road.addColorStop(1, "#161b26");
    g1.fillStyle = road; g1.fillRect(0, 530, 1200, 270);
    const lamps = [
      { x: 250, y: 215, r: 18, col: "#fff6e5", halo: "#ff7b29" },
      { x: 585, y: 275, r: 14, col: "#ffffff", halo: "#ff3b1f" },
      { x: 830, y: 205, r: 20, col: "#fff8eb", halo: "#ff8c3a" },
      { x: 960, y: 260, r: 16, col: "#e0fbff", halo: "#00c8ff" }
    ];
    lamps.forEach((lp) => {
      const rad = g1.createRadialGradient(lp.x, lp.y, 1, lp.x, lp.y, lp.r * 5.2);
      rad.addColorStop(0, "#ffffff"); rad.addColorStop(0.24, lp.col); rad.addColorStop(0.55, lp.halo); rad.addColorStop(1, "rgba(0,0,0,0)");
      g1.fillStyle = rad; g1.beginPath(); g1.arc(lp.x, lp.y, lp.r * 5.2, 0, Math.PI * 2); g1.fill();
    });
    addRollItem("DEMO_NEON_800T", c1);

    // Demo 2: Golden Hour Canyon (ideal for Portra 400 / Velvia 50 / Dreamcore)
    const c2 = document.createElement("canvas");
    c2.width = 1200; c2.height = 800;
    const g2 = c2.getContext("2d");
    const sky2 = g2.createLinearGradient(0, 0, 0, 490);
    sky2.addColorStop(0, "#19437d"); sky2.addColorStop(0.48, "#4c7fb8"); sky2.addColorStop(0.78, "#e39f64"); sky2.addColorStop(1, "#ffcf7a");
    g2.fillStyle = sky2; g2.fillRect(0, 0, 1200, 800);
    const sun = g2.createRadialGradient(885, 360, 8, 885, 360, 210);
    sun.addColorStop(0, "#ffffff"); sun.addColorStop(0.2, "#fff2bd"); sun.addColorStop(0.55, "rgba(255,178,72,0.45)"); sun.addColorStop(1, "rgba(255,178,72,0)");
    g2.fillStyle = sun; g2.fillRect(620, 130, 500, 450);
    const poly = (pts, fill) => {
      g2.fillStyle = fill; g2.beginPath(); g2.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g2.lineTo(pts[i][0], pts[i][1]);
      g2.closePath(); g2.fill();
    };
    poly([[0, 480], [0, 355], [160, 330], [260, 385], [420, 365], [560, 420], [1200, 395], [1200, 510]], "#784856");
    poly([[0, 595], [0, 420], [220, 405], [340, 465], [615, 435], [810, 355], [1005, 355], [1110, 435], [1200, 420], [1200, 615]], "#b85835");
    poly([[0, 800], [0, 535], [315, 510], [585, 555], [915, 495], [1200, 525], [1200, 800]], "#45231d");
    addRollItem("DEMO_CANYON_400", c2);
  }

  // =========================================================================
  // 6. MULTI-PASS RENDERER, CAMCORDER STAMP & FAST 128×128 HISTOGRAM
  // =========================================================================
  const STAMP_COLORS = {
    white: { fill: "rgba(245, 242, 220, 0.94)", stroke: "rgba(8, 10, 14, 0.88)" },
    amber: { fill: "rgba(255, 148, 42, 0.96)", stroke: "rgba(24, 10, 4, 0.88)" },
    green: { fill: "rgba(110, 255, 154, 0.94)", stroke: "rgba(4, 18, 10, 0.88)" },
    gold: { fill: "rgba(255, 224, 150, 0.96)", stroke: "rgba(18, 12, 8, 0.88)" }
  };

  function getFormattedEraDate(era) {
    if (era === "custom") {
      return (state.stampCustomDate || "").trim() || "LIMINA // 3D";
    }
    if (era === "glitched") return "ERR // ?? ?? ????";
    const now = new Date();
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const dd = String(now.getDate()).padStart(2, "0");
    return `${months[now.getMonth()]} ${dd} ${era === "real" ? now.getFullYear() : era}`;
  }

  function drawBurnInStamp(ctx, w, h) {
    const minDim = Math.min(w, h);
    const scale = Math.max(0.7, Math.min(1.6, Number(state.stampScale) || 1.0));
    const fs = Math.max(14, Math.round(minDim * 0.036 * scale));
    const padX = Math.round(w * 0.045);
    const padY = Math.round(h * 0.045);
    const code = state.activeShaderId && liminaFilters[state.activeShaderId]
      ? liminaFilters[state.activeShaderId].code
      : "DR-3D";
    const pal = STAMP_COLORS[state.stampColor] || STAMP_COLORS.white;

    ctx.save();
    ctx.font = `700 ${fs}px "SFMono-Regular", Consolas, Menlo, monospace`;
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2.2, fs * 0.14);
    ctx.strokeStyle = pal.stroke;
    ctx.fillStyle = pal.fill;

    const put = (txt, x, y) => {
      if (!txt) return;
      ctx.strokeText(txt, x, y);
      ctx.fillText(txt, x, y);
    };

    const lbl = (state.stampLabel || "").trim();
    const tlText = lbl && state.stampShowCode
      ? `${lbl}  ${code}`
      : lbl || (state.stampShowCode ? code : "");
    if (tlText) put(tlText, padX, padY);

    const spText = (state.stampTag || "").trim();
    const batW = Math.round(fs * 1.35);
    const batH = Math.round(fs * 0.68);
    const batX = w - padX - batW;
    const batY = padY + Math.round((fs - batH) * 0.5);

    if (spText) {
      const trW = ctx.measureText(spText).width;
      const tagX = state.stampShowBattery ? batX - trW - fs * 0.6 : w - padX - trW;
      put(spText, tagX, padY);
    }

    if (state.stampShowBattery) {
      ctx.strokeStyle = pal.fill;
      ctx.lineWidth = Math.max(1.5, fs * 0.09);
      ctx.strokeRect(batX, batY, batW, batH);
      ctx.fillStyle = pal.fill;
      ctx.fillRect(batX + batW, batY + batH * 0.25, Math.max(2, fs * 0.14), batH * 0.5);
      ctx.fillRect(batX + 3, batY + 3, (batW - 6) * 0.72, batH - 6);
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = Math.max(2.2, fs * 0.14);
    }

    ctx.textBaseline = "bottom";
    if (state.stampShowTime) {
      put(new Date().toTimeString().slice(0, 8), padX, h - padY - fs * 1.25);
    }
    put(getFormattedEraDate(state.stampEra), padX, h - padY);
    ctx.restore();
  }

  function drawWatermarkOverlay(ctx, w, h) {
    const wm = state.watermark;
    if (!wm || !wm.enabled || !watermarkImage || !watermarkImage.complete || !watermarkImage.naturalWidth) return;
    const minDim = Math.min(w, h);
    const targetLong = Math.max(8, minDim * Math.max(0.05, Math.min(0.95, wm.scale || 0.18)));
    const natW = watermarkImage.naturalWidth;
    const natH = watermarkImage.naturalHeight;
    const scaleFactor = targetLong / Math.max(natW, natH);
    const drawW = natW * scaleFactor;
    const drawH = natH * scaleFactor;

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1.0, wm.opacity || 0.88));
    ctx.globalCompositeOperation = wm.blend || "source-over";
    ctx.translate((wm.x || 0.5) * w, (wm.y || 0.5) * h);
    ctx.rotate(((wm.rotation || 0) * Math.PI) / 180);
    ctx.drawImage(watermarkImage, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    ctx.restore();
  }

  function renderWebGL2Pipeline(targetW, targetH, timeSec, allowSplit, interactive = false) {
    if (!sourceTexture) return;
    ensureFBOs(targetW, targetH);

    // Optional Upstream Atmospheric Render Graph (RGBA16F -> sRGB before Grade/LUT/Grain)
    const atmoTex =
      atmoEngine && state.atmo && state.atmo.enabled && state.atmo.presetId !== "none"
        ? atmoEngine.render(sourceTexture, targetW, targetH, state.atmo, { interactive })
        : null;
    if (!atmoTex && atmoEngine && (!state.atmo || state.atmo.presetId === "none")) {
      // Ensure pooled RGBA16F buffers stay freed when bypassed
      atmoEngine.render(sourceTexture, targetW, targetH, state.atmo, { interactive: false });
    }

    gl.bindVertexArray(quadVAO);

    // Pass 1: Primary Developer + 1D Spline Curve + 33^3 3D LUT
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtGraded.fbo);
    gl.viewport(0, 0, targetW, targetH);
    gl.useProgram(progGrade);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atmoTex || sourceTexture);
    gl.uniform1i(gl.getUniformLocation(progGrade, "u_image"), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, curveTexture);
    gl.uniform1i(gl.getUniformLocation(progGrade, "u_curveTex"), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, lutCatalog[state.lutIndex].tex);
    gl.uniform1i(gl.getUniformLocation(progGrade, "u_lut3D"), 2);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_exposure"), state.exposure);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_contrast"), state.contrast);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_temp"), state.temp);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_tint"), state.tint);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_saturation"), state.saturation);
    gl.uniform1f(gl.getUniformLocation(progGrade, "u_lutStrength"), state.lutStrength);
    gl.uniform1i(gl.getUniformLocation(progGrade, "u_flipY"), atmoTex ? 0 : 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2A: Pre-Filtered Halation Highlight Extract
    const hw = rtHaloA.width;
    const hh = rtHaloA.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtHaloA.fbo);
    gl.viewport(0, 0, hw, hh);
    gl.useProgram(progExtract);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rtGraded.tex);
    gl.uniform1i(gl.getUniformLocation(progExtract, "u_gradedTex"), 0);
    gl.uniform2f(gl.getUniformLocation(progExtract, "u_srcTexel"), 1.0 / Math.max(1, targetW), 1.0 / Math.max(1, targetH));
    gl.uniform1f(gl.getUniformLocation(progExtract, "u_threshold"), state.halationThresh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2B: 2-Stage Cascaded Separable Gaussian Blur (1.0-texel fine + 2.0-texel wide -> zero echo stripes)
    const tx = 1.0 / Math.max(1, hw);
    const ty = 1.0 / Math.max(1, hh);
    const uBlurTexLoc = gl.getUniformLocation(progBlur, "u_tex");
    const uBlurDirLoc = gl.getUniformLocation(progBlur, "u_direction");
    gl.useProgram(progBlur);
    gl.uniform1i(uBlurTexLoc, 0);

    // Cascade 1: Tight 1.0-texel H + V (zero texel skipping!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtHaloB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtHaloA.tex);
    gl.uniform2f(uBlurDirLoc, tx, 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, rtHaloA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtHaloB.tex);
    gl.uniform2f(uBlurDirLoc, 0.0, ty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Cascade 2: Wide 2.0-texel H + V over already-smooth Cascade 1 (silky cinema halation)
    gl.bindFramebuffer(gl.FRAMEBUFFER, rtHaloB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtHaloA.tex);
    gl.uniform2f(uBlurDirLoc, tx * 2.0, 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, rtHaloA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, rtHaloB.tex);
    gl.uniform2f(uBlurDirLoc, 0.0, ty * 2.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 3: Final Darkroom Composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targetW, targetH);
    gl.useProgram(progComposite);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.uniform1i(gl.getUniformLocation(progComposite, "u_rawTex"), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rtGraded.tex);
    gl.uniform1i(gl.getUniformLocation(progComposite, "u_gradedTex"), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rtHaloA.tex);
    gl.uniform1i(gl.getUniformLocation(progComposite, "u_halationTex"), 2);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_halationAmt"), state.halationAmt);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_grainAmt"), state.grainAmt);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_grainSize"), state.grainSize);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_vignette"), state.vignette);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_time"), timeSec);
    gl.uniform2f(gl.getUniformLocation(progComposite, "u_resolution"), targetW, targetH);
    const useSplitInGL = allowSplit && state.splitEnabled && !state.activeShaderId;
    gl.uniform1i(gl.getUniformLocation(progComposite, "u_splitEnabled"), useSplitInGL ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(progComposite, "u_splitPos"), state.splitPos);
    gl.uniform1i(gl.getUniformLocation(progComposite, "u_holdRaw"), allowSplit && state.holdRaw && !state.activeShaderId ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function compositeFrameToTarget(targetCanvas, targetCtx, w, h, timeSec, allowSplit, interactive = false) {
    const item = rollItems.find((r) => r.id === activeRollId);
    if (!item) return;

    renderWebGL2Pipeline(w, h, timeSec, allowSplit, interactive);

    let gradedCanvas = glCanvas;
    if (state.activeShaderId && !(allowSplit && state.holdRaw)) {
      gradedCanvas = runLiminaShaderPass(glCanvas, state.activeShaderId, timeSec);
    }

    if (allowSplit && state.holdRaw) {
      targetCtx.drawImage(item.previewSource, 0, 0, w, h);
    } else if (allowSplit && state.splitEnabled && state.activeShaderId) {
      const splitX = Math.round(w * state.splitPos);
      targetCtx.drawImage(gradedCanvas, 0, 0, w, h);
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(0, 0, splitX, h);
      targetCtx.clip();
      targetCtx.drawImage(item.previewSource, 0, 0, w, h);
      targetCtx.restore();
    } else {
      targetCtx.drawImage(gradedCanvas, 0, 0, w, h);
    }

    if (!(allowSplit && state.holdRaw)) {
      drawWatermarkOverlay(targetCtx, w, h);
    }

    if (state.burnStamp && !(allowSplit && state.holdRaw)) {
      drawBurnInStamp(targetCtx, w, h);
    }
  }

  // Ultra-fast 128×128 sampled Histogram Scope (zero mobile GPU stall!)
  const histSampleCanvas = document.createElement("canvas");
  histSampleCanvas.width = 128;
  histSampleCanvas.height = 128;
  const histSampleCtx = histSampleCanvas.getContext("2d", { willReadFrequently: true });
  let lastHistTime = 0;

  function updateHistogram(now, force = false) {
    if (!force && now - lastHistTime < 100) return;
    lastHistTime = now;
    if (!displayCanvas.width || !displayCanvas.height) return;

    histSampleCtx.drawImage(displayCanvas, 0, 0, 128, 128);
    const data = histSampleCtx.getImageData(0, 0, 128, 128).data;

    const binsR = new Uint32Array(256);
    const binsG = new Uint32Array(256);
    const binsB = new Uint32Array(256);
    const binsL = new Uint32Array(256);
    let maxBin = 1;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = (r * 54 + g * 183 + b * 19) >> 8;
      binsR[r]++; binsG[g]++; binsB[b]++; binsL[l]++;
      if (binsR[r] > maxBin) maxBin = binsR[r];
      if (binsG[g] > maxBin) maxBin = binsG[g];
      if (binsB[b] > maxBin) maxBin = binsB[b];
      if (binsL[l] > maxBin) maxBin = binsL[l];
    }

    const cw = histCanvas.width;
    const ch = histCanvas.height;
    histCtx.clearRect(0, 0, cw, ch);
    histCtx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    histCtx.lineWidth = 1;
    for (let x = 1; x < 4; x++) {
      const gx = (cw / 4) * x;
      histCtx.beginPath(); histCtx.moveTo(gx, 0); histCtx.lineTo(gx, ch); histCtx.stroke();
    }

    const drawCh = (bins, strokeCol, fillCol) => {
      histCtx.beginPath();
      histCtx.moveTo(0, ch);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * cw;
        const norm = Math.min(1, bins[i] / (maxBin * 0.78));
        histCtx.lineTo(x, ch - norm * (ch - 5));
      }
      histCtx.lineTo(cw, ch);
      histCtx.closePath();
      histCtx.fillStyle = fillCol; histCtx.fill();
      histCtx.strokeStyle = strokeCol; histCtx.lineWidth = 1.2; histCtx.stroke();
    };

    histCtx.globalCompositeOperation = "lighter";
    drawCh(binsR, "rgba(255,75,75,0.85)", "rgba(255,75,75,0.22)");
    drawCh(binsG, "rgba(74,222,128,0.85)", "rgba(74,222,128,0.22)");
    drawCh(binsB, "rgba(56,189,248,0.85)", "rgba(56,189,248,0.22)");
    histCtx.globalCompositeOperation = "source-over";
    drawCh(binsL, "rgba(238,208,56,0.65)", "rgba(238,208,56,0.08)");
  }

  let frameCount = 0;
  let lastFpsTick = performance.now();
  let renderDirty = true;
  let rafScheduled = false;
  let lastRenderTimeSec = 0;

  function needsContinuousLoop() {
    return Boolean(state.activeShaderId && !state.holdRaw);
  }

  function requestRender() {
    renderDirty = true;
    if (!rafScheduled) {
      rafScheduled = true;
      window.requestAnimationFrame(renderLoop);
    }
  }

  function renderLoop(now) {
    rafScheduled = false;
    const continuous = needsContinuousLoop();
    if (sourceTexture && displayCanvas.width > 0 && displayCanvas.height > 0 && (renderDirty || continuous)) {
      renderDirty = false;
      if (continuous) lastRenderTimeSec = now * 0.001;
      compositeFrameToTarget(displayCanvas, displayCtx, displayCanvas.width, displayCanvas.height, lastRenderTimeSec, true, isAtmoDragging);
      updateHistogram(now, !continuous && !isAtmoDragging);
    }

    if (continuous) {
      frameCount++;
      if (now - lastFpsTick >= 500) {
        const fps = Math.round((frameCount * 1000) / (now - lastFpsTick));
        if (hudFpsEl) hudFpsEl.textContent = `${fps} FPS`;
        frameCount = 0;
        lastFpsTick = now;
      }
      rafScheduled = true;
      window.requestAnimationFrame(renderLoop);
    } else {
      frameCount = 0;
      lastFpsTick = now;
      if (hudFpsEl) hudFpsEl.textContent = isAtmoDragging ? "LIVE" : "READY";
    }
  }

  // =========================================================================
  // 7. CONFIGURABLE RESOLUTION EXPORT & LIMINA TAPES (INDEXEDDB) SAVE
  // =========================================================================
  const exportResSelect = document.getElementById("export-resolution");
  const exportFmtSelect = document.getElementById("export-format");
  const exportResValEl = document.getElementById("val-exportRes");
  const exportShareBtn = document.getElementById("btn-export-share");

  function computeExportDimensions(item) {
    if (!item) return { outW: 0, outH: 0, mode: "original" };
    const mode = (exportResSelect && exportResSelect.value) || "original";
    if (mode === "preview" && displayCanvas.width > 0 && displayCanvas.height > 0) {
      return { outW: displayCanvas.width, outH: displayCanvas.height, mode };
    }
    const maxMap = { "480": 640, "720": 1280, "1080": 1920, original: MAX_EXPORT_EDGE };
    const maxEdge = maxMap[mode] || MAX_EXPORT_EDGE;
    const natMax = Math.max(item.width, item.height);
    if (natMax <= maxEdge) {
      return { outW: item.width, outH: item.height, mode };
    }
    const s = maxEdge / natMax;
    return {
      outW: Math.max(2, Math.round((item.width * s) / 2) * 2),
      outH: Math.max(2, Math.round((item.height * s) / 2) * 2),
      mode
    };
  }

  function updateExportResReadout() {
    const item = rollItems.find((r) => r.id === activeRollId);
    const isPng = !exportFmtSelect || exportFmtSelect.value === "image/png";
    const fmtLabel = isPng ? "Lossless PNG" : "JPG 95%";
    if (!item) {
      if (exportResValEl) exportResValEl.textContent = "--";
      if (exportShareBtn) exportShareBtn.textContent = `Export ${fmtLabel}`;
      return;
    }
    const dims = computeExportDimensions(item);
    if (exportResValEl) exportResValEl.textContent = `${dims.outW}×${dims.outH}`;
    if (exportShareBtn) exportShareBtn.textContent = `Export ${fmtLabel} • ${dims.outW}×${dims.outH}`;
  }

  if (exportResSelect) {
    exportResSelect.addEventListener("change", updateExportResReadout);
  }
  if (exportFmtSelect) {
    exportFmtSelect.addEventListener("change", updateExportResReadout);
  }

  async function renderFullResBlob(overrideMime) {
    const item = rollItems.find((r) => r.id === activeRollId);
    if (!item) return null;

    const mime = overrideMime || (exportFmtSelect && exportFmtSelect.value) || "image/png";
    const ext = mime === "image/png" ? "png" : "jpg";
    const baseName = item.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-");
    const filename = `${baseName}-darkroom.${ext}`;

    const dims = computeExportDimensions(item);
    const outW = dims.outW;
    const outH = dims.outH;

    const prevW = glCanvas.width;
    const prevH = glCanvas.height;

    // Upload matching source (previewSource for 1:1 WYSIWYG, exportSource for higher-res masters)
    const srcForRender = dims.mode === "preview" ? item.previewSource : item.exportSource;
    uploadSourceToGPU(srcForRender);
    glCanvas.width = outW;
    glCanvas.height = outH;

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext("2d");

    compositeFrameToTarget(outCanvas, outCtx, outW, outH, performance.now() * 0.001, false, false);

    const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, mime, 0.95));

    // Restore fast preview texture & FBO size immediately
    uploadSourceToGPU(item.previewSource);
    glCanvas.width = prevW;
    glCanvas.height = prevH;
    ensureFBOs(prevW, prevH);

    return blob ? { blob, filename, mime, width: outW, height: outH } : null;
  }

  async function shareOrDownloadMaster() {
    const item = rollItems.find((r) => r.id === activeRollId);
    const dims = computeExportDimensions(item);
    showToast(item ? `Rendering ${dims.outW}×${dims.outH} export...` : "Rendering export...");
    const res = await renderFullResBlob();
    if (!res) {
      showToast("No photo loaded to export.");
      return;
    }

    // Desktop Chromium: Native OS Save As dialog when available
    if (isDesktopEnv && typeof window.showSaveFilePicker === "function") {
      try {
        const isPng = res.mime === "image/png";
        const handle = await window.showSaveFilePicker({
          suggestedName: res.filename,
          types: [
            {
              description: isPng ? "PNG Lossless Image" : "JPEG Image",
              accept: isPng ? { "image/png": [".png"] } : { "image/jpeg": [".jpg", ".jpeg"] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(res.blob);
        await writable.close();
        showToast(`Saved ${handle.name || res.filename} (${res.width}×${res.height})`);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") {
          showToast("Export cancelled.");
          return;
        }
      }
    }

    // Mobile Share Sheet (iOS / Android)
    const file = new File([res.blob], res.filename, { type: res.mime });
    if (!isDesktopEnv && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: res.filename });
        showToast(`Shared ${res.filename} (${res.width}×${res.height})`);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    const url = URL.createObjectURL(res.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Saved ${res.filename} (${res.width}×${res.height})`);
  }

  async function copyGradedImageToClipboard() {
    if (!navigator.clipboard || typeof navigator.clipboard.write !== "function" || typeof window.ClipboardItem === "undefined") {
      showToast("Clipboard image copy isn't supported in this browser — use Export instead.");
      return;
    }
    const item = rollItems.find((r) => r.id === activeRollId);
    if (!item) {
      showToast("No photo loaded to copy.");
      return;
    }
    showToast("Rendering PNG for clipboard...");
    const res = await renderFullResBlob("image/png");
    if (!res) {
      showToast("Could not render image.");
      return;
    }
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": res.blob })]);
      showToast(`Copied ${res.width}×${res.height} PNG to clipboard`);
    } catch {
      showToast("Clipboard permission denied — use Export instead.");
    }
  }

  async function saveMasterToTapes() {
    if (!window.LiminaTapesDB) {
      showToast("Local Tapes database unavailable.");
      return;
    }
    showToast("Saving full-res master to Limina Tapes...");
    const res = await renderFullResBlob();
    if (!res) {
      showToast("No photo loaded.");
      return;
    }

    const shaderLabel =
      state.activeShaderId && liminaFilters[state.activeShaderId]
        ? `Darkroom + ${liminaFilters[state.activeShaderId].name}`
        : `Darkroom • ${lutCatalog[state.lutIndex].name}`;

    const ok = await window.LiminaTapesDB.saveTape({
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      kind: "photo",
      blob: res.blob,
      posterBlob: null,
      filename: res.filename,
      mimeType: res.mime,
      duration: "00:00",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      filterName: shaderLabel,
      createdAt: Date.now()
    });

    showToast(ok ? `Saved to Limina Tapes (${res.width}×${res.height})` : "Could not save to Tapes.");
  }

  // =========================================================================
  // 8. UNDO / REDO HISTORY & UI BINDINGS
  // =========================================================================
  const MAX_HISTORY = 40;
  const historyStack = [];
  let historyIdx = -1;
  let restoringHistory = false;

  const SLIDER_DEFAULTS = {
    "ctrl-lutStrength": 85,
    "ctrl-halationAmt": 32,
    "ctrl-halationThresh": 0.72,
    "ctrl-grainAmt": 24,
    "ctrl-grainSize": 1.35,
    "ctrl-exposure": 0,
    "ctrl-contrast": 1.04,
    "ctrl-temp": 0,
    "ctrl-tint": 0,
    "ctrl-saturation": 1.0,
    "ctrl-vignette": 18
  };

  function captureSnapshot() {
    return JSON.stringify({
      exposure: state.exposure,
      contrast: state.contrast,
      temp: state.temp,
      tint: state.tint,
      saturation: state.saturation,
      vignette: state.vignette,
      lutIndex: state.lutIndex,
      lutStrength: state.lutStrength,
      halationAmt: state.halationAmt,
      halationThresh: state.halationThresh,
      grainAmt: state.grainAmt,
      grainSize: state.grainSize,
      stockSpeed: state.stockSpeed,
      burnStamp: state.burnStamp,
      stampEra: state.stampEra,
      stampLabel: state.stampLabel,
      stampTag: state.stampTag,
      stampCustomDate: state.stampCustomDate,
      stampShowTime: state.stampShowTime,
      stampShowBattery: state.stampShowBattery,
      stampShowCode: state.stampShowCode,
      stampColor: state.stampColor,
      stampScale: state.stampScale,
      watermark: state.watermark,
      activeShaderId: state.activeShaderId,
      shaderValues: state.shaderValues,
      atmo: state.atmo,
      curves
    });
  }

  function updateHistoryButtons() {
    if (btnUndo) btnUndo.disabled = historyIdx <= 0;
    if (btnRedo) btnRedo.disabled = historyIdx < 0 || historyIdx >= historyStack.length - 1;
  }

  function pushHistory() {
    if (restoringHistory) return;
    const snap = captureSnapshot();
    if (historyIdx >= 0 && historyStack[historyIdx] === snap) return;
    historyStack.splice(historyIdx + 1);
    historyStack.push(snap);
    if (historyStack.length > MAX_HISTORY) {
      historyStack.shift();
    }
    historyIdx = historyStack.length - 1;
    updateHistoryButtons();
  }

  function restoreSnapshot(snapJson) {
    if (!snapJson) return;
    restoringHistory = true;
    try {
      const snap = JSON.parse(snapJson);
      state.exposure = snap.exposure;
      state.contrast = snap.contrast;
      state.temp = snap.temp;
      state.tint = snap.tint;
      state.saturation = snap.saturation;
      state.vignette = snap.vignette;
      state.lutIndex = snap.lutIndex;
      state.lutStrength = snap.lutStrength;
      state.halationAmt = snap.halationAmt;
      state.halationThresh = snap.halationThresh;
      state.grainAmt = snap.grainAmt;
      state.grainSize = snap.grainSize;
      state.stockSpeed = snap.stockSpeed;
      state.burnStamp = snap.burnStamp;
      state.stampEra = snap.stampEra;
      if (snap.stampLabel !== undefined) state.stampLabel = snap.stampLabel;
      if (snap.stampTag !== undefined) state.stampTag = snap.stampTag;
      if (snap.stampCustomDate !== undefined) state.stampCustomDate = snap.stampCustomDate;
      if (snap.stampShowTime !== undefined) state.stampShowTime = snap.stampShowTime;
      if (snap.stampShowBattery !== undefined) state.stampShowBattery = snap.stampShowBattery;
      if (snap.stampShowCode !== undefined) state.stampShowCode = snap.stampShowCode;
      if (snap.stampColor) state.stampColor = snap.stampColor;
      if (snap.stampScale !== undefined) state.stampScale = snap.stampScale;
      if (snap.watermark) state.watermark = { ...state.watermark, ...snap.watermark };
      state.activeShaderId = snap.activeShaderId;
      state.shaderValues = snap.shaderValues || state.shaderValues;
      if (snap.atmo && window.LiminaAtmoEngine) {
        state.atmo = window.LiminaAtmoEngine.cloneParams(snap.atmo);
      }
      curves = snap.curves || defaultCurves();

      const setSlider = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = val;
        el.dispatchEvent(new Event("input"));
      };
      setSlider("ctrl-lutStrength", Math.round(state.lutStrength * 100));
      setSlider("ctrl-halationAmt", Math.round(state.halationAmt * 100));
      setSlider("ctrl-halationThresh", state.halationThresh);
      setSlider("ctrl-grainAmt", Math.round(state.grainAmt * 100));
      setSlider("ctrl-grainSize", state.grainSize);
      setSlider("ctrl-exposure", state.exposure);
      setSlider("ctrl-contrast", state.contrast);
      setSlider("ctrl-temp", state.temp);
      setSlider("ctrl-tint", state.tint);
      setSlider("ctrl-saturation", state.saturation);
      setSlider("ctrl-vignette", Math.round(state.vignette * 100));

      document.querySelectorAll("#stock-speed-group .seg-btn").forEach((b) => {
        b.classList.toggle("active", parseInt(b.dataset.speed, 10) === state.stockSpeed);
      });

      const sBtn = document.getElementById("dr-stamp-toggle");
      const sEra = document.getElementById("dr-stamp-era");
      if (sBtn) {
        sBtn.textContent = state.burnStamp ? "On" : "Off";
        sBtn.classList.toggle("primary", state.burnStamp);
        sBtn.setAttribute("aria-pressed", String(state.burnStamp));
      }
      if (sEra) sEra.value = state.stampEra;

      selectLutPreset(state.lutIndex);
      if (typeof syncAtmoUI === "function") syncAtmoUI();
      if (typeof syncStampUI === "function") syncStampUI();
      if (typeof syncWatermarkUI === "function") syncWatermarkUI();
      updateCurveTextureAndCanvas();
      renderLiminaShaderUI();
      renderLiminaShaderSliders();
    } finally {
      restoringHistory = false;
      updateHistoryButtons();
    }
  }

  function undoEdit() {
    if (historyIdx <= 0) return;
    historyIdx--;
    restoreSnapshot(historyStack[historyIdx]);
    showToast("Undo");
  }

  function redoEdit() {
    if (historyIdx < 0 || historyIdx >= historyStack.length - 1) return;
    historyIdx++;
    restoreSnapshot(historyStack[historyIdx]);
    showToast("Redo");
  }

  if (btnUndo) btnUndo.addEventListener("click", undoEdit);
  if (btnRedo) btnRedo.addEventListener("click", redoEdit);

  // Inspector tabs
  function switchInspectorTab(target) {
    activeInspectorTab = target || "grade";
    document.querySelectorAll("[data-dr-tab]").forEach((b) => {
      const active = b.getAttribute("data-dr-tab") === target;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-dr-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-dr-panel") !== target;
    });
    if (typeof updateSunReticlePosition === "function") updateSunReticlePosition();
    if (typeof updateWatermarkReticlePosition === "function") updateWatermarkReticlePosition();
  }

  document.querySelectorAll("[data-dr-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchInspectorTab(btn.getAttribute("data-dr-tab")));
  });

  function bindSlider(id, stateKey, cfg) {
    const el = document.getElementById(id);
    const valEl = document.getElementById("val-" + stateKey);
    if (!el || !valEl) return;
    el.addEventListener("input", () => {
      const num = parseFloat(el.value);
      state[stateKey] = cfg.scale ? num * cfg.scale : num;
      valEl.textContent = cfg.fmt(num);
      requestRender();
    });
    el.addEventListener("change", () => pushHistory());

    // Double-click slider or its label to reset single control to default
    const resetSingle = () => {
      if (!(id in SLIDER_DEFAULTS)) return;
      el.value = SLIDER_DEFAULTS[id];
      el.dispatchEvent(new Event("input"));
      pushHistory();
      showToast(`Reset ${stateKey}`);
    };
    el.addEventListener("dblclick", resetSingle);
    const row = el.closest(".control-row");
    const lbl = row && row.querySelector(".control-label");
    if (lbl) {
      lbl.title = "Double-click to reset";
      lbl.addEventListener("dblclick", resetSingle);
    }
  }

  bindSlider("ctrl-lutStrength", "lutStrength", { scale: 0.01, fmt: (v) => `${Math.round(v)}%` });
  bindSlider("ctrl-halationAmt", "halationAmt", { scale: 0.01, fmt: (v) => `${Math.round(v)}%` });
  bindSlider("ctrl-halationThresh", "halationThresh", { fmt: (v) => v.toFixed(2) });
  bindSlider("ctrl-grainAmt", "grainAmt", { scale: 0.01, fmt: (v) => `${Math.round(v)}%` });
  bindSlider("ctrl-grainSize", "grainSize", { fmt: (v) => `${v.toFixed(2)}x` });
  bindSlider("ctrl-exposure", "exposure", { fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}` });
  bindSlider("ctrl-contrast", "contrast", { fmt: (v) => v.toFixed(2) });
  bindSlider("ctrl-temp", "temp", { fmt: (v) => `${v > 0 ? "+" : ""}${Math.round(v)}` });
  bindSlider("ctrl-tint", "tint", { fmt: (v) => `${v > 0 ? "+" : ""}${Math.round(v)}` });
  bindSlider("ctrl-saturation", "saturation", { fmt: (v) => v.toFixed(2) });
  bindSlider("ctrl-vignette", "vignette", { scale: 0.01, fmt: (v) => `${Math.round(v)}%` });

  function selectLutPreset(idx) {
    state.lutIndex = idx;
    document.querySelectorAll(".lut-pill[data-lut]").forEach((btn) => {
      btn.classList.toggle("active", parseInt(btn.dataset.lut, 10) === idx);
    });
    updateHudLabel();
    requestRender();
  }

  function updateHudLabel() {
    if (!hudLutEl) return;
    const atmoTag =
      state.atmo && state.atmo.enabled && state.atmo.presetId === "7am"
        ? "7 AM"
        : state.atmo && state.atmo.enabled && state.atmo.presetId === "nocturne-mist"
          ? "NOCTURNE"
          : state.atmo && state.atmo.enabled && state.atmo.presetId === "3am"
            ? "3 AM"
            : state.atmo && state.atmo.enabled && state.atmo.presetId === "zero-g"
              ? "ZERO-G"
              : state.atmo && state.atmo.enabled && state.atmo.presetId === "monsoon"
                ? "MONSOON"
                : "";
    const baseTag =
      state.activeShaderId && liminaFilters[state.activeShaderId]
        ? liminaFilters[state.activeShaderId].shortName.toUpperCase()
        : lutCatalog[state.lutIndex].name;
    hudLutEl.textContent = atmoTag ? `${atmoTag} · ${baseTag}` : baseTag;
  }

  document.querySelectorAll(".lut-pill[data-lut]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectLutPreset(parseInt(btn.dataset.lut, 10));
      pushHistory();
    });
  });

  // =========================================================================
  // 8B. ATMOSPHERIC ENGINE (RGBA16F) UI, SUN RETICLE & JSON PRESETS
  // =========================================================================
  const ATMO_STORAGE_KEY = "limina-darkroom-atmo-presets-v1";

  function updateSunReticlePosition() {
    if (!state.atmo) return;
    const [sx, sy] = state.atmo.sunPosition || [0.5, 0.22];
    const isOffFrame = sx < 0.0 || sx > 1.0 || sy < 0.0 || sy > 1.0;
    const sunOn = state.atmo.sunVisible !== false;

    if (atmoSunCoordsEl) {
      const modeTag = isOffFrame
        ? "OFF-FRAME"
        : !sunOn
          ? "RAYS ONLY"
          : state.atmo.sunAutoDetected
            ? "AUTO"
            : "MANUAL";
      atmoSunCoordsEl.textContent = `${modeTag} ${Math.round(sx * 100)}% · ${Math.round(sy * 100)}%`;
    }
    if (sunReticleEl) {
      const visible =
        state.atmo.enabled &&
        state.atmo.presetId === "7am" &&
        activeInspectorTab === "atmo" &&
        showSunReticle &&
        !state.holdRaw &&
        !state.splitEnabled;
      sunReticleEl.hidden = !visible;
      // Keep handle clamped inside canvas edges when dragged off-frame so user can always grab it back
      const clampedX = Math.max(0.03, Math.min(0.97, sx));
      const clampedY = Math.max(0.03, Math.min(0.97, sy));
      sunReticleEl.style.left = `${clampedX * 100}%`;
      sunReticleEl.style.top = `${clampedY * 100}%`;
      sunReticleEl.classList.toggle("is-offframe", isOffFrame);
      sunReticleEl.classList.toggle("is-no-sun", !sunOn);
      if (isOffFrame) {
        const angleDeg = (Math.atan2(sy - clampedY, sx - clampedX) * 180) / Math.PI;
        sunReticleEl.style.setProperty("--off-angle", `${angleDeg.toFixed(1)}deg`);
      }
    }
    if (sunReticleLabelEl) {
      if (isOffFrame) {
        sunReticleLabelEl.textContent = sunOn ? "OFF-FRAME" : "OFF · RAYS";
      } else if (!sunOn) {
        sunReticleLabelEl.textContent = "RAYS ONLY";
      } else {
        sunReticleLabelEl.textContent = state.atmo.sunAutoDetected ? "SUN · AUTO" : "SUN";
      }
    }
  }

  function runAutoSunDetect(announce = true) {
    if (!atmoEngine || !sourceTexture || !state.atmo) return;
    const pos = atmoEngine.detectSunAnchor(sourceTexture);
    state.atmo.sunPosition = pos;
    state.atmo.sunAutoDetected = true;
    updateSunReticlePosition();
    requestRender();
    if (announce) {
      showToast(`Auto Sun detected (${Math.round(pos[0] * 100)}%, ${Math.round(pos[1] * 100)}%)`);
    }
  }

  function syncAtmoUI() {
    const a = state.atmo;
    if (!a) return;
    const activeId = a.enabled ? a.presetId : "none";

    document.querySelectorAll("[data-atmo-preset]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-atmo-preset") === activeId);
    });

    if (atmoControlsModEl) atmoControlsModEl.hidden = activeId === "none";
    if (atmoGroup7amEl) atmoGroup7amEl.hidden = activeId !== "7am";
    if (atmoGroupNocturneEl) atmoGroupNocturneEl.hidden = activeId !== "nocturne-mist";
    if (atmoGroup3amEl) atmoGroup3amEl.hidden = activeId !== "3am";
    if (atmoGroupZerogEl) atmoGroupZerogEl.hidden = activeId !== "zero-g";
    if (atmoGroupMonsoonEl) atmoGroupMonsoonEl.hidden = activeId !== "monsoon";
    if (atmoActiveTitleEl) {
      atmoActiveTitleEl.textContent =
        activeId === "7am"
          ? "7 AM • Dawn Atmosphere"
          : activeId === "nocturne-mist"
            ? "Nocturne Mist • Pro-Mist 800T"
            : activeId === "3am"
              ? "3 AM • Deep Petrol Fog"
              : activeId === "zero-g"
                ? "ZERO-G • Cleanroom Aqua & Rose"
                : "MONSOON • Wet Neon & Matte Indigo";
    }

    const setPct = (inputId, valId, norm) => {
      const pct = Math.round((norm || 0) * 100);
      const inp = document.getElementById(inputId);
      const val = document.getElementById(valId);
      if (inp) inp.value = String(pct);
      if (val) val.textContent = `${pct}%`;
    };

    // 7 AM sliders
    setPct("ctrl-atmo-mistDensity", "val-atmo-mistDensity", a.mistDensity);
    setPct("ctrl-atmo-rayIntensity", "val-atmo-rayIntensity", a.rayIntensity);
    setPct("ctrl-atmo-bloomIntensity7", "val-atmo-bloomIntensity7", a.bloomIntensity);
    setPct("ctrl-atmo-bloomRadius7", "val-atmo-bloomRadius7", a.bloomRadius);
    setPct("ctrl-atmo-dawnWarmth", "val-atmo-dawnWarmth", a.dawnWarmth);
    setPct("ctrl-atmo-shadowFloor7", "val-atmo-shadowFloor7", a.shadowFloor);

    // Nocturne Mist sliders
    setPct("ctrl-atmo-bloomIntensityN", "val-atmo-bloomIntensityN", a.bloomIntensity);
    setPct("ctrl-atmo-bloomRadiusN", "val-atmo-bloomRadiusN", a.bloomRadius);
    setPct("ctrl-atmo-gradeStrengthN", "val-atmo-gradeStrengthN", a.gradeStrength);
    setPct("ctrl-atmo-halationStrength", "val-atmo-halationStrength", a.halationStrength);
    setPct("ctrl-atmo-lensSoftness", "val-atmo-lensSoftness", a.lensSoftness);
    setPct("ctrl-atmo-shadowFloorN", "val-atmo-shadowFloorN", a.shadowFloor);

    // 3 AM sliders
    setPct("ctrl-atmo-mistDensity3", "val-atmo-mistDensity3", a.mistDensity);
    setPct("ctrl-atmo-bloomIntensity3", "val-atmo-bloomIntensity3", a.bloomIntensity);
    setPct("ctrl-atmo-bloomRadius3", "val-atmo-bloomRadius3", a.bloomRadius);
    setPct("ctrl-atmo-gradeStrength3", "val-atmo-gradeStrength3", a.gradeStrength);
    setPct("ctrl-atmo-neonPop3", "val-atmo-neonPop3", a.neonPop);
    setPct("ctrl-atmo-shadowFloor3", "val-atmo-shadowFloor3", a.shadowFloor);

    // ZERO-G sliders
    setPct("ctrl-atmo-bloomIntensityZ", "val-atmo-bloomIntensityZ", a.bloomIntensity);
    setPct("ctrl-atmo-bloomRadiusZ", "val-atmo-bloomRadiusZ", a.bloomRadius);
    setPct("ctrl-atmo-gradeStrengthZ", "val-atmo-gradeStrengthZ", a.gradeStrength);
    setPct("ctrl-atmo-neonPopZ", "val-atmo-neonPopZ", a.neonPop);
    setPct("ctrl-atmo-shadowFloorZ", "val-atmo-shadowFloorZ", a.shadowFloor);
    setPct("ctrl-atmo-lensSoftnessZ", "val-atmo-lensSoftnessZ", a.lensSoftness);

    // MONSOON sliders
    setPct("ctrl-atmo-halationStrengthM", "val-atmo-halationStrengthM", a.halationStrength);
    setPct("ctrl-atmo-bloomIntensityM", "val-atmo-bloomIntensityM", a.bloomIntensity);
    setPct("ctrl-atmo-gradeStrengthM", "val-atmo-gradeStrengthM", a.gradeStrength);
    setPct("ctrl-atmo-shadowFloorM", "val-atmo-shadowFloorM", a.shadowFloor);
    setPct("ctrl-atmo-mistDensityM", "val-atmo-mistDensityM", a.mistDensity);
    setPct("ctrl-atmo-neonPopM", "val-atmo-neonPopM", a.neonPop);

    // Sun Disc toggle button state
    const btnSunVis = document.getElementById("btn-atmo-toggle-sun");
    if (btnSunVis) {
      const sunOn = a.sunVisible !== false;
      btnSunVis.classList.toggle("active", sunOn);
      btnSunVis.setAttribute("aria-pressed", String(sunOn));
    }

    // Pass toggle chips
    const passes = a.passes || {};
    document.querySelectorAll("[data-atmo-pass]").forEach((btn) => {
      const key = btn.getAttribute("data-atmo-pass");
      const on = passes[key] !== false;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    });

    updateSunReticlePosition();
    updateHudLabel();
    requestRender();
  }

  function selectAtmoPreset(presetId, announce = true) {
    if (!window.LiminaAtmoEngine) return;
    state.atmo = window.LiminaAtmoEngine.createDefaultParams(presetId);
    if (presetId === "7am" && sourceTexture) {
      runAutoSunDetect(false);
    } else if (presetId === "none" && atmoEngine) {
      atmoEngine.dispose();
    }
    syncAtmoUI();
    pushHistory();
    if (announce) {
      const label = presetId === "7am"
        ? "7 AM Dawn"
        : presetId === "nocturne-mist"
          ? "Nocturne Mist"
          : presetId === "3am"
            ? "3 AM Deep Fog"
            : presetId === "zero-g"
              ? "ZERO-G Cleanroom"
              : presetId === "monsoon"
                ? "MONSOON Wet Neon"
                : "None (Bypass)";
      showToast(`Atmosphere: ${label}`);
    }
  }

  document.querySelectorAll("[data-atmo-preset]").forEach((btn) => {
    btn.addEventListener("click", () => selectAtmoPreset(btn.getAttribute("data-atmo-preset"), true));
  });

  function bindAtmoSlider(inputId, valId, propKey, defaultPresetKey) {
    const el = document.getElementById(inputId);
    const valEl = document.getElementById(valId);
    if (!el || !valEl) return;

    el.addEventListener("pointerdown", () => { isAtmoDragging = true; });
    const endDrag = () => {
      if (!isAtmoDragging) return;
      isAtmoDragging = false;
      requestRender();
    };
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);

    el.addEventListener("input", () => {
      const pct = Math.max(0, Math.min(100, parseFloat(el.value) || 0));
      state.atmo[propKey] = pct * 0.01;
      if (propKey === "dawnWarmth" && state.atmo.presetId === "7am") {
        state.atmo.gradeStrength = 0.25 + 0.75 * (pct * 0.01);
      }
      valEl.textContent = `${Math.round(pct)}%`;
      requestRender();
    });

    el.addEventListener("change", () => {
      isAtmoDragging = false;
      requestRender();
      pushHistory();
    });

    const resetSingle = () => {
      if (!window.LiminaAtmoEngine) return;
      const defs = window.LiminaAtmoEngine.PRESET_DEFAULTS[defaultPresetKey] || window.LiminaAtmoEngine.PRESET_DEFAULTS.none;
      const defVal = defs[propKey] || 0;
      el.value = String(Math.round(defVal * 100));
      el.dispatchEvent(new Event("input"));
      pushHistory();
      showToast(`Reset ${propKey}`);
    };
    el.addEventListener("dblclick", resetSingle);
    const row = el.closest(".control-row");
    const lbl = row && row.querySelector(".control-label");
    if (lbl) {
      lbl.title = "Double-click to reset";
      lbl.addEventListener("dblclick", resetSingle);
    }
  }

  bindAtmoSlider("ctrl-atmo-mistDensity", "val-atmo-mistDensity", "mistDensity", "7am");
  bindAtmoSlider("ctrl-atmo-rayIntensity", "val-atmo-rayIntensity", "rayIntensity", "7am");
  bindAtmoSlider("ctrl-atmo-bloomIntensity7", "val-atmo-bloomIntensity7", "bloomIntensity", "7am");
  bindAtmoSlider("ctrl-atmo-bloomRadius7", "val-atmo-bloomRadius7", "bloomRadius", "7am");
  bindAtmoSlider("ctrl-atmo-dawnWarmth", "val-atmo-dawnWarmth", "dawnWarmth", "7am");
  bindAtmoSlider("ctrl-atmo-shadowFloor7", "val-atmo-shadowFloor7", "shadowFloor", "7am");

  bindAtmoSlider("ctrl-atmo-bloomIntensityN", "val-atmo-bloomIntensityN", "bloomIntensity", "nocturne-mist");
  bindAtmoSlider("ctrl-atmo-bloomRadiusN", "val-atmo-bloomRadiusN", "bloomRadius", "nocturne-mist");
  bindAtmoSlider("ctrl-atmo-gradeStrengthN", "val-atmo-gradeStrengthN", "gradeStrength", "nocturne-mist");
  bindAtmoSlider("ctrl-atmo-halationStrength", "val-atmo-halationStrength", "halationStrength", "nocturne-mist");
  bindAtmoSlider("ctrl-atmo-lensSoftness", "val-atmo-lensSoftness", "lensSoftness", "nocturne-mist");
  bindAtmoSlider("ctrl-atmo-shadowFloorN", "val-atmo-shadowFloorN", "shadowFloor", "nocturne-mist");

  bindAtmoSlider("ctrl-atmo-mistDensity3", "val-atmo-mistDensity3", "mistDensity", "3am");
  bindAtmoSlider("ctrl-atmo-bloomIntensity3", "val-atmo-bloomIntensity3", "bloomIntensity", "3am");
  bindAtmoSlider("ctrl-atmo-bloomRadius3", "val-atmo-bloomRadius3", "bloomRadius", "3am");
  bindAtmoSlider("ctrl-atmo-gradeStrength3", "val-atmo-gradeStrength3", "gradeStrength", "3am");
  bindAtmoSlider("ctrl-atmo-neonPop3", "val-atmo-neonPop3", "neonPop", "3am");
  bindAtmoSlider("ctrl-atmo-shadowFloor3", "val-atmo-shadowFloor3", "shadowFloor", "3am");

  bindAtmoSlider("ctrl-atmo-bloomIntensityZ", "val-atmo-bloomIntensityZ", "bloomIntensity", "zero-g");
  bindAtmoSlider("ctrl-atmo-bloomRadiusZ", "val-atmo-bloomRadiusZ", "bloomRadius", "zero-g");
  bindAtmoSlider("ctrl-atmo-gradeStrengthZ", "val-atmo-gradeStrengthZ", "gradeStrength", "zero-g");
  bindAtmoSlider("ctrl-atmo-neonPopZ", "val-atmo-neonPopZ", "neonPop", "zero-g");
  bindAtmoSlider("ctrl-atmo-shadowFloorZ", "val-atmo-shadowFloorZ", "shadowFloor", "zero-g");
  bindAtmoSlider("ctrl-atmo-lensSoftnessZ", "val-atmo-lensSoftnessZ", "lensSoftness", "zero-g");

  bindAtmoSlider("ctrl-atmo-halationStrengthM", "val-atmo-halationStrengthM", "halationStrength", "monsoon");
  bindAtmoSlider("ctrl-atmo-bloomIntensityM", "val-atmo-bloomIntensityM", "bloomIntensity", "monsoon");
  bindAtmoSlider("ctrl-atmo-gradeStrengthM", "val-atmo-gradeStrengthM", "gradeStrength", "monsoon");
  bindAtmoSlider("ctrl-atmo-shadowFloorM", "val-atmo-shadowFloorM", "shadowFloor", "monsoon");
  bindAtmoSlider("ctrl-atmo-mistDensityM", "val-atmo-mistDensityM", "mistDensity", "monsoon");
  bindAtmoSlider("ctrl-atmo-neonPopM", "val-atmo-neonPopM", "neonPop", "monsoon");

  document.querySelectorAll("[data-atmo-pass]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-atmo-pass");
      if (!state.atmo || !state.atmo.passes) return;
      state.atmo.passes[key] = !(state.atmo.passes[key] !== false);
      syncAtmoUI();
      pushHistory();
    });
  });

  const btnResetAtmo = document.getElementById("btn-reset-atmo");
  if (btnResetAtmo) {
    btnResetAtmo.addEventListener("click", () => {
      if (!state.atmo || state.atmo.presetId === "none") return;
      selectAtmoPreset(state.atmo.presetId, false);
      showToast("Atmospheric preset reset to defaults");
    });
  }

  const btnAutoSun = document.getElementById("btn-atmo-auto-sun");
  if (btnAutoSun) {
    btnAutoSun.addEventListener("click", () => {
      runAutoSunDetect(true);
      pushHistory();
    });
  }

  const btnToggleSun = document.getElementById("btn-atmo-toggle-sun");
  if (btnToggleSun) {
    btnToggleSun.addEventListener("click", () => {
      if (!state.atmo) return;
      state.atmo.sunVisible = !(state.atmo.sunVisible !== false);
      syncAtmoUI();
      pushHistory();
      showToast(state.atmo.sunVisible ? "Sun disc glow enabled" : "Sun disc hidden — God rays only");
    });
  }

  const btnToggleReticle = document.getElementById("btn-atmo-toggle-reticle");
  if (btnToggleReticle) {
    btnToggleReticle.addEventListener("click", () => {
      showSunReticle = !showSunReticle;
      btnToggleReticle.classList.toggle("active", showSunReticle);
      btnToggleReticle.setAttribute("aria-pressed", String(showSunReticle));
      updateSunReticlePosition();
    });
  }

  // Interactive Draggable Sun-Origin Canvas Reticle (7 AM)
  if (sunReticleEl) {
    sunReticleEl.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      draggingSunReticle = true;
      isAtmoDragging = true;
      sunReticleEl.classList.add("is-dragging");
      sunReticleEl.setPointerCapture(e.pointerId);
    });

    sunReticleEl.addEventListener("pointermove", (e) => {
      if (!draggingSunReticle || !state.atmo) return;
      const rect = displayCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const u = Math.max(-0.6, Math.min(1.6, (e.clientX - rect.left) / rect.width));
      const v = Math.max(-0.6, Math.min(1.4, (e.clientY - rect.top) / rect.height));
      state.atmo.sunPosition = [u, v];
      state.atmo.sunAutoDetected = false;
      updateSunReticlePosition();
      requestRender();
    });

    const endSunDrag = () => {
      if (!draggingSunReticle) return;
      draggingSunReticle = false;
      isAtmoDragging = false;
      sunReticleEl.classList.remove("is-dragging");
      requestRender();
      pushHistory();
    };
    sunReticleEl.addEventListener("pointerup", endSunDrag);
    sunReticleEl.addEventListener("pointercancel", endSunDrag);
    sunReticleEl.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      runAutoSunDetect(true);
      pushHistory();
    });
  }

  // Custom Atmospheric Preset Serialization (localStorage + JSON Export/Import)
  function loadSavedAtmoPresets() {
    try {
      const raw = window.localStorage.getItem(ATMO_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveAtmoPresetsList(list) {
    try {
      window.localStorage.setItem(ATMO_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore quota errors
    }
  }

  function renderAtmoSavedPresets() {
    if (!atmoSavedListEl) return;
    const list = loadSavedAtmoPresets();
    atmoSavedListEl.innerHTML = "";
    for (const entry of list) {
      const chip = document.createElement("div");
      chip.className = "atmo-saved-chip";
      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.textContent = entry.name;
      applyBtn.title = `Load ${entry.name} (${entry.params.presetId})`;
      applyBtn.addEventListener("click", () => {
        if (!window.LiminaAtmoEngine) return;
        state.atmo = window.LiminaAtmoEngine.cloneParams(entry.params);
        if (state.atmo.presetId === "7am" && state.atmo.sunAutoDetected && sourceTexture) {
          runAutoSunDetect(false);
        }
        syncAtmoUI();
        pushHistory();
        showToast(`Applied Atmo preset "${entry.name}"`);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "atmo-saved-chip__del";
      delBtn.textContent = "×";
      delBtn.setAttribute("aria-label", `Delete ${entry.name}`);
      delBtn.addEventListener("click", () => {
        const next = loadSavedAtmoPresets().filter((x) => x.id !== entry.id);
        saveAtmoPresetsList(next);
        renderAtmoSavedPresets();
      });

      chip.append(applyBtn, delBtn);
      atmoSavedListEl.appendChild(chip);
    }
  }

  const btnAtmoSave = document.getElementById("btn-atmo-save-preset");
  const atmoPresetNameInput = document.getElementById("input-atmo-preset-name");
  function saveCurrentAtmoPreset() {
    if (!state.atmo || state.atmo.presetId === "none") {
      showToast("Select an Atmospheric preset first to save a custom look.");
      return;
    }
    const defMap = {
      "7am": "7 AM Custom",
      "zero-g": "ZERO-G Custom",
      "nocturne-mist": "Nocturne Custom",
      "3am": "3 AM Custom",
      monsoon: "MONSOON Custom"
    };
    const typed = atmoPresetNameInput ? atmoPresetNameInput.value.trim() : "";
    const name = (typed || defMap[state.atmo.presetId] || "Custom Atmo").slice(0, 28);
    const list = loadSavedAtmoPresets();
    list.unshift({
      id: `atmo_${Date.now()}`,
      name,
      params: window.LiminaAtmoEngine.cloneParams(state.atmo)
    });
    saveAtmoPresetsList(list.slice(0, 16));
    if (atmoPresetNameInput) atmoPresetNameInput.value = "";
    renderAtmoSavedPresets();
    showToast(`Saved "${name}"`);
  }
  if (btnAtmoSave) {
    btnAtmoSave.addEventListener("click", saveCurrentAtmoPreset);
  }
  if (atmoPresetNameInput) {
    atmoPresetNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveCurrentAtmoPreset();
      }
    });
  }

  const btnAtmoExportJson = document.getElementById("btn-atmo-export-json");
  if (btnAtmoExportJson) {
    btnAtmoExportJson.addEventListener("click", () => {
      const payload = JSON.stringify(state.atmo, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `limina-atmo-${state.atmo.presetId || "preset"}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      showToast("Exported Atmospheric JSON preset");
    });
  }

  const atmoJsonInput = document.getElementById("input-atmo-json");
  const btnAtmoImportJson = document.getElementById("btn-atmo-import-json");
  if (btnAtmoImportJson && atmoJsonInput) {
    btnAtmoImportJson.addEventListener("click", () => {
      atmoJsonInput.value = "";
      atmoJsonInput.click();
    });
    atmoJsonInput.addEventListener("change", async () => {
      const file = atmoJsonInput.files && atmoJsonInput.files[0];
      if (!file || !window.LiminaAtmoEngine) return;
      try {
        const parsed = JSON.parse(await file.text());
        const params = parsed && parsed.params ? parsed.params : parsed;
        if (!params || (params.presetId !== "7am" && params.presetId !== "nocturne-mist" && params.presetId !== "none")) {
          throw new Error("Invalid Limina Atmospheric JSON preset");
        }
        state.atmo = window.LiminaAtmoEngine.cloneParams(params);
        if (state.atmo.presetId === "7am" && state.atmo.sunAutoDetected && sourceTexture) {
          runAutoSunDetect(false);
        }
        syncAtmoUI();
        pushHistory();
        showToast(`Imported Atmo JSON (${state.atmo.presetId})`);
      } catch (err) {
        showToast(err.message || "Could not import JSON preset");
      }
    });
  }

  // Limina 29-Shader Panel inside Darkroom
  let activeShaderCat = "all";
  const shaderCatsEl = document.getElementById("dr-shader-cats");
  const shaderGridEl = document.getElementById("dr-shader-grid");
  const shaderCtrlModEl = document.getElementById("dr-shader-controls-module");
  const shaderCtrlEl = document.getElementById("dr-shader-controls");
  const shaderActiveNameEl = document.getElementById("dr-shader-active-name");

  function renderLiminaShaderUI() {
    if (!shaderCatsEl || !shaderGridEl) return;
    const cats = (window.LIMINA_FILTER_CATEGORIES || [{ id: "all", label: "All" }]).filter(
      (c) => c.id !== "favorites"
    );
    shaderCatsEl.innerHTML = "";
    for (const cat of cats) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `dr-cat-pill${cat.id === activeShaderCat ? " is-active" : ""}`;
      b.textContent = cat.label;
      b.addEventListener("click", () => {
        activeShaderCat = cat.id;
        renderLiminaShaderUI();
      });
      shaderCatsEl.appendChild(b);
    }

    shaderGridEl.innerHTML = "";
    for (const [id, def] of Object.entries(liminaFilters)) {
      if (id === "raw") continue;
      if (activeShaderCat !== "all" && def.category !== activeShaderCat) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lut-pill${state.activeShaderId === id ? " active" : ""}`;
      btn.innerHTML = `<span>${def.name}</span><span class="lut-code">${def.code}</span>`;
      btn.addEventListener("click", () => {
        state.activeShaderId = state.activeShaderId === id ? null : id;
        renderLiminaShaderUI();
        renderLiminaShaderSliders();
        updateHudLabel();
        requestRender();
        pushHistory();
      });
      shaderGridEl.appendChild(btn);
    }
  }

  function renderLiminaShaderSliders() {
    if (!shaderCtrlModEl || !shaderCtrlEl) return;
    const id = state.activeShaderId;
    if (!id || !liminaFilters[id]) {
      shaderCtrlModEl.hidden = true;
      return;
    }
    const def = liminaFilters[id];
    const vals = state.shaderValues[id];
    shaderCtrlModEl.hidden = false;
    if (shaderActiveNameEl) shaderActiveNameEl.textContent = `${def.code} · ${def.name}`;
    shaderCtrlEl.innerHTML = "";

    for (const ctrl of def.controls) {
      if (ctrl.type === "color") {
        const row = document.createElement("label");
        row.className = "dr-color-row";
        const lbl = document.createElement("span");
        lbl.className = "control-label";
        lbl.textContent = ctrl.label;
        const inp = document.createElement("input");
        inp.type = "color";
        inp.className = "dr-color-input";
        inp.value = vals[ctrl.uniform];
        inp.addEventListener("input", () => { vals[ctrl.uniform] = inp.value; requestRender(); });
        inp.addEventListener("change", () => pushHistory());
        row.append(lbl, inp);
        shaderCtrlEl.appendChild(row);
        continue;
      }

      const row = document.createElement("div");
      row.className = "control-row";
      const meta = document.createElement("div");
      meta.className = "control-meta";
      const lbl = document.createElement("span");
      lbl.className = "control-label";
      lbl.textContent = ctrl.label.toUpperCase();
      lbl.title = "Double-click to reset";
      const valSpan = document.createElement("span");
      valSpan.className = "control-val";
      valSpan.textContent = Number(vals[ctrl.uniform]).toFixed(2);
      meta.append(lbl, valSpan);

      const slider = document.createElement("input");
      slider.type = "range";
      slider.className = "hw-slider";
      slider.min = ctrl.min;
      slider.max = ctrl.max;
      slider.step = ctrl.step;
      slider.value = vals[ctrl.uniform];
      slider.addEventListener("input", () => {
        const num = parseFloat(slider.value);
        vals[ctrl.uniform] = num;
        valSpan.textContent = num.toFixed(2);
        requestRender();
      });
      slider.addEventListener("change", () => pushHistory());

      const resetShaderCtrl = () => {
        slider.value = ctrl.default;
        slider.dispatchEvent(new Event("input"));
        pushHistory();
        showToast(`Reset ${ctrl.label}`);
      };
      slider.addEventListener("dblclick", resetShaderCtrl);
      lbl.addEventListener("dblclick", resetShaderCtrl);

      row.append(meta, slider);
      shaderCtrlEl.appendChild(row);
    }
  }

  document.getElementById("btn-clear-shader").addEventListener("click", () => {
    state.activeShaderId = null;
    renderLiminaShaderUI();
    renderLiminaShaderSliders();
    updateHudLabel();
    requestRender();
    pushHistory();
  });

  document.getElementById("btn-reset-shader").addEventListener("click", () => {
    const id = state.activeShaderId;
    if (!id || !liminaFilters[id]) return;
    for (const c of liminaFilters[id].controls) state.shaderValues[id][c.uniform] = c.default;
    renderLiminaShaderSliders();
    requestRender();
    pushHistory();
    showToast(`Reset ${liminaFilters[id].name} sliders`);
  });

  // .CUBE LUT import
  document.getElementById("btn-load-cube").addEventListener("click", () => {
    document.getElementById("input-cube-lut").click();
  });

  document.getElementById("input-cube-lut").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      parseCubeFile(await file.text(), file.name);
    } catch (err) {
      showToast(err.message || "Failed to parse .CUBE file");
    }
    e.target.value = "";
  });

  // Film Stock Speed presets
  document.querySelectorAll("#stock-speed-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#stock-speed-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const speed = parseInt(btn.dataset.speed, 10);
      state.stockSpeed = speed;
      const gAmt = document.getElementById("ctrl-grainAmt");
      const gSize = document.getElementById("ctrl-grainSize");
      if (speed === 100) { gAmt.value = 10; gSize.value = 0.85; }
      else if (speed === 400) { gAmt.value = 24; gSize.value = 1.35; }
      else { gAmt.value = 42; gSize.value = 1.85; }
      gAmt.dispatchEvent(new Event("input"));
      gSize.dispatchEvent(new Event("input"));
      pushHistory();
    });
  });

  // Tone Curve interactions (touch + mouse)
  document.querySelectorAll(".ch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".ch-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCurveChannel = btn.dataset.ch;
      updateCurveTextureAndCanvas();
    });
  });

  function getCurvePointerNorm(e) {
    const rect = curveCanvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
    };
  }

  curveCanvas.addEventListener("pointerdown", (e) => {
    curveCanvas.setPointerCapture(e.pointerId);
    const pt = getCurvePointerNorm(e);
    const pts = curves[activeCurveChannel];

    let nearestIdx = -1;
    let nearestDist = 0.085;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pt.x, pts[i].y - pt.y);
      if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
    }

    const now = Date.now();
    if (nearestIdx !== -1) {
      // Double-tap interior point to delete
      if (nearestIdx === lastCurveTapIdx && now - lastCurveTapTime < 350 && nearestIdx > 0 && nearestIdx < pts.length - 1) {
        pts.splice(nearestIdx, 1);
        lastCurveTapIdx = -1;
        draggingPointIdx = -1;
        updateCurveTextureAndCanvas();
        pushHistory();
        return;
      }
      lastCurveTapIdx = nearestIdx;
      lastCurveTapTime = now;
      draggingPointIdx = nearestIdx;
    } else if (pts.length < 10) {
      pts.push(pt);
      pts.sort((a, b) => a.x - b.x);
      draggingPointIdx = pts.indexOf(pt);
      lastCurveTapIdx = draggingPointIdx;
      lastCurveTapTime = now;
      updateCurveTextureAndCanvas();
    }
  });

  curveCanvas.addEventListener("pointermove", (e) => {
    if (draggingPointIdx === -1) return;
    const pt = getCurvePointerNorm(e);
    const pts = curves[activeCurveChannel];
    if (draggingPointIdx === 0) {
      pts[0].x = 0; pts[0].y = pt.y;
    } else if (draggingPointIdx === pts.length - 1) {
      pts[pts.length - 1].x = 1; pts[pts.length - 1].y = pt.y;
    } else {
      const minX = pts[draggingPointIdx - 1].x + 0.025;
      const maxX = pts[draggingPointIdx + 1].x - 0.025;
      pts[draggingPointIdx].x = Math.max(minX, Math.min(maxX, pt.x));
      pts[draggingPointIdx].y = pt.y;
    }
    updateCurveTextureAndCanvas();
  });

  curveCanvas.addEventListener("pointerup", () => {
    if (draggingPointIdx !== -1) pushHistory();
    draggingPointIdx = -1;
  });
  curveCanvas.addEventListener("pointercancel", () => { draggingPointIdx = -1; });

  document.getElementById("btn-reset-curve").addEventListener("click", () => {
    curves[activeCurveChannel] = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    updateCurveTextureAndCanvas();
    pushHistory();
    showToast(`Reset ${activeCurveChannel.toUpperCase()} tone curve`);
  });

  // Reset All
  document.getElementById("btn-reset-all").addEventListener("click", () => {
    const keepShaderVals = state.shaderValues;
    Object.assign(state, defaultState());
    state.shaderValues = keepShaderVals;
    curves = defaultCurves();

    for (const [id, defVal] of Object.entries(SLIDER_DEFAULTS)) {
      const el = document.getElementById(id);
      if (el) {
        el.value = defVal;
        el.dispatchEvent(new Event("input"));
      }
    }

    selectLutPreset(1);
    if (window.LiminaAtmoEngine) {
      state.atmo = window.LiminaAtmoEngine.createDefaultParams("none");
      if (atmoEngine) atmoEngine.dispose();
      syncAtmoUI();
    }
    if (typeof syncStampUI === "function") syncStampUI();
    if (typeof syncWatermarkUI === "function") syncWatermarkUI();
    updateCurveTextureAndCanvas();
    renderLiminaShaderUI();
    renderLiminaShaderSliders();
    splitLine.style.display = "none";
    document.getElementById("btn-split-toggle").classList.remove("active");
    resetPanZoom();
    pushHistory();
    showToast("All Darkroom controls reset");
  });

  // Split-Screen Comparison, Hold: RAW & Pan/Pinch-Zoom
  const btnSplit = document.getElementById("btn-split-toggle");
  btnSplit.addEventListener("click", () => {
    state.splitEnabled = !state.splitEnabled;
    btnSplit.classList.toggle("active", state.splitEnabled);
    splitLine.style.display = state.splitEnabled ? "block" : "none";
    splitLine.style.left = `${state.splitPos * 100}%`;
    updateSunReticlePosition();
    if (typeof updateWatermarkReticlePosition === "function") updateWatermarkReticlePosition();
    requestRender();
  });

  let draggingSplit = false;
  splitLine.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    draggingSplit = true;
    splitLine.setPointerCapture(e.pointerId);
  });
  splitLine.addEventListener("pointermove", (e) => {
    if (!draggingSplit) return;
    const rect = displayCanvas.getBoundingClientRect();
    state.splitPos = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    splitLine.style.left = `${state.splitPos * 100}%`;
    requestRender();
  });
  splitLine.addEventListener("pointerup", () => { draggingSplit = false; });

  const btnHoldRaw = document.getElementById("btn-hold-raw");
  const setRaw = (on) => {
    state.holdRaw = on;
    btnHoldRaw.classList.toggle("active", on);
    updateSunReticlePosition();
    if (typeof updateWatermarkReticlePosition === "function") updateWatermarkReticlePosition();
    requestRender();
  };
  btnHoldRaw.addEventListener("pointerdown", () => setRaw(true));
  btnHoldRaw.addEventListener("pointerup", () => setRaw(false));
  btnHoldRaw.addEventListener("pointerleave", () => setRaw(false));
  btnHoldRaw.addEventListener("pointercancel", () => setRaw(false));

  document.getElementById("btn-reset-zoom").addEventListener("click", resetPanZoom);

  // Stage pan + wheel zoom + 2-finger pinch-to-zoom
  let panning = false;
  let panStartX = 0, panStartY = 0, basePanX = 0, basePanY = 0;
  let pinchDist = 0, pinchBaseZoom = 1;

  canvasStage.addEventListener("wheel", (e) => {
    e.preventDefault();
    state.zoom = Math.max(0.7, Math.min(5.0, state.zoom * (e.deltaY < 0 ? 1.1 : 0.91)));
    applyCanvasTransform();
  }, { passive: false });

  canvasStage.addEventListener("pointerdown", (e) => {
    if (draggingSplit || draggingSunReticle || draggingWmReticle || e.target.closest("button") || e.target.closest("#split-line") || e.target.closest("#atmo-sun-reticle") || e.target.closest("#dr-wm-reticle")) return;
    panning = true;
    panStartX = e.clientX; panStartY = e.clientY;
    basePanX = state.panX; basePanY = state.panY;
  });
  window.addEventListener("pointermove", (e) => {
    if (!panning) return;
    state.panX = basePanX + (e.clientX - panStartX);
    state.panY = basePanY + (e.clientY - panStartY);
    applyCanvasTransform();
  });
  window.addEventListener("pointerup", () => { panning = false; });

  canvasStage.addEventListener("dblclick", (e) => {
    if (draggingSplit || draggingSunReticle || draggingWmReticle || e.target.closest("button") || e.target.closest("#split-line") || e.target.closest("#atmo-sun-reticle") || e.target.closest("#dr-wm-reticle")) return;
    if (Math.abs(state.zoom - 1.0) > 0.05) {
      resetPanZoom();
    } else {
      state.zoom = 2.0;
      state.panX = 0;
      state.panY = 0;
      applyCanvasTransform();
    }
  });

  canvasStage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) {
      panning = false;
      pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      pinchBaseZoom = state.zoom;
    }
  }, { passive: true });

  canvasStage.addEventListener("touchmove", (e) => {
    if (e.touches.length === 2 && pinchDist > 12) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      state.zoom = Math.max(0.7, Math.min(5.0, pinchBaseZoom * (d / pinchDist)));
      applyCanvasTransform();
    }
  }, { passive: false });

  canvasStage.addEventListener("touchend", (e) => {
    if (e.touches.length < 2) pinchDist = 0;
  }, { passive: true });

  // Filmstrip toggle
  const btnToggleStrip = document.getElementById("btn-toggle-strip");
  btnToggleStrip.addEventListener("click", () => {
    const drawer = document.getElementById("filmstrip-drawer");
    drawer.classList.toggle("collapsed");
    btnToggleStrip.textContent = drawer.classList.contains("collapsed") ? "SHOW" : "HIDE";
    const item = rollItems.find((r) => r.id === activeRollId);
    if (item) window.setTimeout(() => fitCanvasToStage(item.previewSource.width, item.previewSource.height), 40);
  });

  // =========================================================================
  // 8C. CUSTOM BURN-IN CAMCORDER STAMP & SINGLE STREAMLINED PNG WATERMARK
  // =========================================================================
  const STAMP_STORAGE_KEY = "limina-darkroom-stamp-v1";
  const WM_STORAGE_KEY = "limina-darkroom-watermark-v1";
  const BUILTIN_WATERMARKS = {
    limina: { url: "../assets/logo.png?v=62", name: "Limina Emblem" },
    pss: { url: "../assets/paper-saucer-logo.png?v=62", name: "Paper Saucer Softworks" },
    sakura: { url: "../assets/gold-sakura.png?v=62", name: "Gold Sakura" }
  };

  const stampBtn = document.getElementById("dr-stamp-toggle");
  const stampGroupEl = document.getElementById("dr-stamp-custom-group");
  const stampEraSel = document.getElementById("dr-stamp-era");
  const stampCustomDateRow = document.getElementById("dr-stamp-custom-date-row");
  const stampCustomDateInp = document.getElementById("dr-stamp-custom-date");
  const stampLabelInp = document.getElementById("dr-stamp-label");
  const stampTagInp = document.getElementById("dr-stamp-tag");
  const btnStampTime = document.getElementById("btn-stamp-time");
  const btnStampBattery = document.getElementById("btn-stamp-battery");
  const btnStampCode = document.getElementById("btn-stamp-code");
  const ctrlStampScale = document.getElementById("ctrl-stampScale");
  const valStampScale = document.getElementById("val-stampScale");

  function persistStampPrefs() {
    try {
      window.localStorage.setItem(
        STAMP_STORAGE_KEY,
        JSON.stringify({
          stampEra: state.stampEra,
          stampLabel: state.stampLabel,
          stampTag: state.stampTag,
          stampCustomDate: state.stampCustomDate,
          stampShowTime: state.stampShowTime,
          stampShowBattery: state.stampShowBattery,
          stampShowCode: state.stampShowCode,
          stampColor: state.stampColor,
          stampScale: state.stampScale
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function hydrateStampPrefs() {
    try {
      const raw = window.localStorage.getItem(STAMP_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.stampEra) state.stampEra = saved.stampEra;
      if (typeof saved.stampLabel === "string") state.stampLabel = saved.stampLabel;
      if (typeof saved.stampTag === "string") state.stampTag = saved.stampTag;
      if (typeof saved.stampCustomDate === "string") state.stampCustomDate = saved.stampCustomDate;
      if (typeof saved.stampShowTime === "boolean") state.stampShowTime = saved.stampShowTime;
      if (typeof saved.stampShowBattery === "boolean") state.stampShowBattery = saved.stampShowBattery;
      if (typeof saved.stampShowCode === "boolean") state.stampShowCode = saved.stampShowCode;
      if (saved.stampColor && STAMP_COLORS[saved.stampColor]) state.stampColor = saved.stampColor;
      if (Number.isFinite(Number(saved.stampScale))) {
        state.stampScale = Math.max(0.7, Math.min(1.6, Number(saved.stampScale)));
      }
    } catch {
      // Ignore parse errors
    }
  }

  function syncStampUI() {
    if (stampBtn) {
      stampBtn.textContent = state.burnStamp ? "On" : "Off";
      stampBtn.classList.toggle("primary", state.burnStamp);
      stampBtn.setAttribute("aria-pressed", String(state.burnStamp));
    }
    if (stampGroupEl) stampGroupEl.hidden = !state.burnStamp;
    if (stampEraSel) stampEraSel.value = state.stampEra;
    if (stampCustomDateRow) stampCustomDateRow.hidden = state.stampEra !== "custom";
    if (stampCustomDateInp) stampCustomDateInp.value = state.stampCustomDate || "";
    if (stampLabelInp) stampLabelInp.value = state.stampLabel !== undefined ? state.stampLabel : "PLAY ►";
    if (stampTagInp) stampTagInp.value = state.stampTag !== undefined ? state.stampTag : "SP";
    if (btnStampTime) {
      btnStampTime.classList.toggle("active", Boolean(state.stampShowTime));
      btnStampTime.setAttribute("aria-pressed", String(Boolean(state.stampShowTime)));
    }
    if (btnStampBattery) {
      btnStampBattery.classList.toggle("active", Boolean(state.stampShowBattery));
      btnStampBattery.setAttribute("aria-pressed", String(Boolean(state.stampShowBattery)));
    }
    if (btnStampCode) {
      btnStampCode.classList.toggle("active", Boolean(state.stampShowCode));
      btnStampCode.setAttribute("aria-pressed", String(Boolean(state.stampShowCode)));
    }
    document.querySelectorAll("[data-stamp-color]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-stamp-color") === state.stampColor);
    });
    if (ctrlStampScale) ctrlStampScale.value = String(state.stampScale || 1.0);
    if (valStampScale) valStampScale.textContent = `${(state.stampScale || 1.0).toFixed(2)}x`;
  }

  if (stampBtn) {
    stampBtn.addEventListener("click", () => {
      state.burnStamp = !state.burnStamp;
      syncStampUI();
      requestRender();
      pushHistory();
    });
  }
  if (stampEraSel) {
    stampEraSel.addEventListener("change", () => {
      state.stampEra = stampEraSel.value;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (stampCustomDateInp) {
    stampCustomDateInp.addEventListener("input", () => {
      state.stampCustomDate = stampCustomDateInp.value;
      persistStampPrefs();
      requestRender();
    });
    stampCustomDateInp.addEventListener("change", () => pushHistory());
  }
  if (stampLabelInp) {
    stampLabelInp.addEventListener("input", () => {
      state.stampLabel = stampLabelInp.value;
      persistStampPrefs();
      requestRender();
    });
    stampLabelInp.addEventListener("change", () => pushHistory());
  }
  if (stampTagInp) {
    stampTagInp.addEventListener("input", () => {
      state.stampTag = stampTagInp.value;
      persistStampPrefs();
      requestRender();
    });
    stampTagInp.addEventListener("change", () => pushHistory());
  }
  if (btnStampTime) {
    btnStampTime.addEventListener("click", () => {
      state.stampShowTime = !state.stampShowTime;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (btnStampBattery) {
    btnStampBattery.addEventListener("click", () => {
      state.stampShowBattery = !state.stampShowBattery;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (btnStampCode) {
    btnStampCode.addEventListener("click", () => {
      state.stampShowCode = !state.stampShowCode;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  }
  document.querySelectorAll("[data-stamp-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = btn.getAttribute("data-stamp-color");
      if (!STAMP_COLORS[col]) return;
      state.stampColor = col;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  });
  if (ctrlStampScale) {
    ctrlStampScale.addEventListener("input", () => {
      state.stampScale = Math.max(0.7, Math.min(1.6, parseFloat(ctrlStampScale.value) || 1.0));
      if (valStampScale) valStampScale.textContent = `${state.stampScale.toFixed(2)}x`;
      persistStampPrefs();
      requestRender();
    });
    ctrlStampScale.addEventListener("change", () => pushHistory());
    ctrlStampScale.addEventListener("dblclick", () => {
      state.stampScale = 1.0;
      syncStampUI();
      persistStampPrefs();
      requestRender();
      pushHistory();
    });
  }

  // Single Streamlined PNG Watermark / Sticker Controls
  const wmFileInput = document.getElementById("input-watermark-png");
  const btnWmUpload = document.getElementById("btn-wm-upload");
  const btnWmClear = document.getElementById("btn-wm-clear");
  const btnWmToggleHandle = document.getElementById("btn-wm-toggle-handle");
  const wmControlsEl = document.getElementById("dr-wm-controls");
  const valWmPos = document.getElementById("val-wmPos");
  const ctrlWmScale = document.getElementById("ctrl-wmScale");
  const valWmScale = document.getElementById("val-wmScale");
  const ctrlWmOpacity = document.getElementById("ctrl-wmOpacity");
  const valWmOpacity = document.getElementById("val-wmOpacity");
  const ctrlWmRotation = document.getElementById("ctrl-wmRotation");
  const valWmRotation = document.getElementById("val-wmRotation");
  const selWmBlend = document.getElementById("dr-wm-blend");

  function persistWatermarkPrefs() {
    try {
      const wm = state.watermark;
      if (!wm || !wm.enabled) {
        window.localStorage.removeItem(WM_STORAGE_KEY);
        return;
      }
      const payload = {
        x: wm.x,
        y: wm.y,
        scale: wm.scale,
        opacity: wm.opacity,
        rotation: wm.rotation,
        blend: wm.blend,
        builtin: wm.builtin || null,
        name: wm.name || "",
        // Cache custom PNG dataURL up to ~1.2 MB so personal watermarks persist cleanly across reloads
        dataUrl: !wm.builtin && watermarkDataUrl && watermarkDataUrl.length < 1600000 ? watermarkDataUrl : null
      };
      window.localStorage.setItem(WM_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore localStorage quota limits for huge PNGs
    }
  }

  function updateWatermarkReticlePosition() {
    const wm = state.watermark;
    const active = Boolean(wm && wm.enabled && watermarkImage);
    if (valWmPos && wm) {
      valWmPos.textContent = `${Math.round(wm.x * 100)}% · ${Math.round(wm.y * 100)}%`;
    }
    if (wmReticleEl) {
      const visible =
        active &&
        activeInspectorTab === "export" &&
        showWmHandle &&
        !state.holdRaw &&
        !state.splitEnabled;
      wmReticleEl.hidden = !visible;
      if (wm) {
        wmReticleEl.style.left = `${Math.max(2, Math.min(98, wm.x * 100))}%`;
        wmReticleEl.style.top = `${Math.max(2, Math.min(98, wm.y * 100))}%`;
      }
    }
  }

  function syncWatermarkUI() {
    const wm = state.watermark;
    const active = Boolean(wm && wm.enabled && watermarkImage);
    if (wmControlsEl) wmControlsEl.hidden = !active;
    if (btnWmClear) btnWmClear.hidden = !active;
    if (btnWmToggleHandle) {
      btnWmToggleHandle.hidden = !active;
      btnWmToggleHandle.classList.toggle("active", showWmHandle);
      btnWmToggleHandle.setAttribute("aria-pressed", String(showWmHandle));
    }
    if (btnWmUpload) {
      btnWmUpload.textContent = active ? `Replace PNG (${(wm.name || "Custom").slice(0, 14)})` : "+ Load PNG Watermark";
    }
    document.querySelectorAll("[data-wm-builtin]").forEach((btn) => {
      btn.classList.toggle("active", active && wm.builtin === btn.getAttribute("data-wm-builtin"));
    });
    if (ctrlWmScale) ctrlWmScale.value = String(Math.round((wm.scale || 0.18) * 100));
    if (valWmScale) valWmScale.textContent = `${Math.round((wm.scale || 0.18) * 100)}%`;
    if (ctrlWmOpacity) ctrlWmOpacity.value = String(Math.round((wm.opacity || 0.88) * 100));
    if (valWmOpacity) valWmOpacity.textContent = `${Math.round((wm.opacity || 0.88) * 100)}%`;
    if (ctrlWmRotation) ctrlWmRotation.value = String(Math.round(wm.rotation || 0));
    if (valWmRotation) valWmRotation.textContent = `${Math.round(wm.rotation || 0)}°`;
    if (selWmBlend) selWmBlend.value = wm.blend || "source-over";
    updateWatermarkReticlePosition();
  }

  function loadWatermarkSource(srcUrl, opts = {}) {
    const img = new Image();
    img.onload = () => {
      watermarkImage = img;
      watermarkDataUrl = opts.dataUrl || null;
      state.watermark.enabled = true;
      state.watermark.builtin = opts.builtin || null;
      state.watermark.name = opts.name || "Watermark";
      syncWatermarkUI();
      persistWatermarkPrefs();
      requestRender();
      if (opts.recordHistory !== false) pushHistory();
      if (opts.announce) showToast(`Watermark loaded: ${state.watermark.name}`);
    };
    img.onerror = () => {
      if (opts.announce) showToast("Could not load PNG watermark.");
    };
    img.src = srcUrl;
  }

  function hydrateSavedWatermark() {
    try {
      const raw = window.localStorage.getItem(WM_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved) return;
      state.watermark.x = Number.isFinite(saved.x) ? Math.max(0.03, Math.min(0.97, saved.x)) : 0.86;
      state.watermark.y = Number.isFinite(saved.y) ? Math.max(0.03, Math.min(0.97, saved.y)) : 0.86;
      state.watermark.scale = Number.isFinite(saved.scale) ? Math.max(0.06, Math.min(0.85, saved.scale)) : 0.18;
      state.watermark.opacity = Number.isFinite(saved.opacity) ? Math.max(0.05, Math.min(1.0, saved.opacity)) : 0.88;
      state.watermark.rotation = Number.isFinite(saved.rotation) ? Math.max(-180, Math.min(180, saved.rotation)) : 0;
      state.watermark.blend = saved.blend || "source-over";
      if (saved.builtin && BUILTIN_WATERMARKS[saved.builtin]) {
        const b = BUILTIN_WATERMARKS[saved.builtin];
        loadWatermarkSource(b.url, { builtin: saved.builtin, name: b.name, recordHistory: false, announce: false });
      } else if (saved.dataUrl) {
        loadWatermarkSource(saved.dataUrl, { dataUrl: saved.dataUrl, name: saved.name || "Custom PNG", recordHistory: false, announce: false });
      }
    } catch {
      // Ignore parse errors
    }
  }

  if (btnWmUpload && wmFileInput) {
    btnWmUpload.addEventListener("click", () => {
      wmFileInput.value = "";
      wmFileInput.click();
    });
    wmFileInput.addEventListener("change", () => {
      const file = wmFileInput.files && wmFileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          loadWatermarkSource(reader.result, {
            dataUrl: reader.result,
            builtin: null,
            name: file.name.replace(/\.[^.]+$/, ""),
            announce: true
          });
        }
      };
      reader.readAsDataURL(file);
    });
  }

  document.querySelectorAll("[data-wm-builtin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-wm-builtin");
      const b = BUILTIN_WATERMARKS[key];
      if (!b) return;
      if (state.watermark.enabled && state.watermark.builtin === key) {
        state.watermark.enabled = false;
        state.watermark.builtin = null;
        watermarkImage = null;
        watermarkDataUrl = null;
        syncWatermarkUI();
        persistWatermarkPrefs();
        requestRender();
        pushHistory();
        showToast("Watermark removed");
        return;
      }
      loadWatermarkSource(b.url, { builtin: key, name: b.name, announce: true });
    });
  });

  if (btnWmClear) {
    btnWmClear.addEventListener("click", () => {
      state.watermark.enabled = false;
      state.watermark.builtin = null;
      state.watermark.name = "";
      watermarkImage = null;
      watermarkDataUrl = null;
      syncWatermarkUI();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
      showToast("Watermark removed");
    });
  }

  if (btnWmToggleHandle) {
    btnWmToggleHandle.addEventListener("click", () => {
      showWmHandle = !showWmHandle;
      syncWatermarkUI();
    });
  }

  const WM_SNAPS = {
    tl: [0.14, 0.14],
    tr: [0.86, 0.14],
    center: [0.5, 0.5],
    bl: [0.14, 0.86],
    br: [0.86, 0.86]
  };
  document.querySelectorAll("[data-wm-snap]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pos = WM_SNAPS[btn.getAttribute("data-wm-snap")];
      if (!pos) return;
      state.watermark.x = pos[0];
      state.watermark.y = pos[1];
      updateWatermarkReticlePosition();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  });

  if (ctrlWmScale) {
    ctrlWmScale.addEventListener("input", () => {
      const pct = Math.max(6, Math.min(85, parseFloat(ctrlWmScale.value) || 18));
      state.watermark.scale = pct * 0.01;
      if (valWmScale) valWmScale.textContent = `${Math.round(pct)}%`;
      persistWatermarkPrefs();
      requestRender();
    });
    ctrlWmScale.addEventListener("change", () => pushHistory());
    ctrlWmScale.addEventListener("dblclick", () => {
      state.watermark.scale = 0.18;
      syncWatermarkUI();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (ctrlWmOpacity) {
    ctrlWmOpacity.addEventListener("input", () => {
      const pct = Math.max(5, Math.min(100, parseFloat(ctrlWmOpacity.value) || 88));
      state.watermark.opacity = pct * 0.01;
      if (valWmOpacity) valWmOpacity.textContent = `${Math.round(pct)}%`;
      persistWatermarkPrefs();
      requestRender();
    });
    ctrlWmOpacity.addEventListener("change", () => pushHistory());
    ctrlWmOpacity.addEventListener("dblclick", () => {
      state.watermark.opacity = 0.88;
      syncWatermarkUI();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (ctrlWmRotation) {
    ctrlWmRotation.addEventListener("input", () => {
      const deg = Math.max(-180, Math.min(180, parseFloat(ctrlWmRotation.value) || 0));
      state.watermark.rotation = deg;
      if (valWmRotation) valWmRotation.textContent = `${Math.round(deg)}°`;
      persistWatermarkPrefs();
      requestRender();
    });
    ctrlWmRotation.addEventListener("change", () => pushHistory());
    ctrlWmRotation.addEventListener("dblclick", () => {
      state.watermark.rotation = 0;
      syncWatermarkUI();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  }
  if (selWmBlend) {
    selWmBlend.addEventListener("change", () => {
      state.watermark.blend = selWmBlend.value || "source-over";
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  }

  if (wmReticleEl) {
    wmReticleEl.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      draggingWmReticle = true;
      wmReticleEl.classList.add("is-dragging");
      wmReticleEl.setPointerCapture(e.pointerId);
    });
    wmReticleEl.addEventListener("pointermove", (e) => {
      if (!draggingWmReticle) return;
      const rect = displayCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      state.watermark.x = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / rect.width));
      state.watermark.y = Math.max(0.03, Math.min(0.97, (e.clientY - rect.top) / rect.height));
      updateWatermarkReticlePosition();
      requestRender();
    });
    const endWmDrag = () => {
      if (!draggingWmReticle) return;
      draggingWmReticle = false;
      wmReticleEl.classList.remove("is-dragging");
      persistWatermarkPrefs();
      pushHistory();
    };
    wmReticleEl.addEventListener("pointerup", endWmDrag);
    wmReticleEl.addEventListener("pointercancel", endWmDrag);
    wmReticleEl.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      state.watermark.x = 0.5;
      state.watermark.y = 0.5;
      updateWatermarkReticlePosition();
      persistWatermarkPrefs();
      requestRender();
      pushHistory();
    });
  }

  if (exportShareBtn) exportShareBtn.addEventListener("click", shareOrDownloadMaster);
  document.getElementById("btn-save-to-tapes").addEventListener("click", saveMasterToTapes);
  const btnCopyImage = document.getElementById("btn-copy-image");
  if (btnCopyImage) btnCopyImage.addEventListener("click", copyGradedImageToClipboard);

  // Open Photo(s) & Open Folder (PC Batch Contact Sheet)
  const photoInput = document.getElementById("input-photo-multi");
  const folderInput = document.getElementById("input-folder-fallback");
  const openPhotoPicker = () => { photoInput.value = ""; photoInput.click(); };
  document.getElementById("btn-open-photo").addEventListener("click", openPhotoPicker);
  document.getElementById("btn-empty-open").addEventListener("click", openPhotoPicker);

  const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;

  function isImageFile(file) {
    if (!file) return false;
    return (file.type && file.type.startsWith("image/")) || IMAGE_EXT_RE.test(file.name || "");
  }

  async function importFilesBatch(files, sourceLabel) {
    const list = Array.from(files || []);
    if (list.length === 0) return;

    const cubeFiles = list.filter((f) => /\.cube$/i.test(f.name || ""));
    const imgFiles = list.filter(isImageFile);

    for (const cf of cubeFiles) {
      try {
        parseCubeFile(await cf.text(), cf.name);
      } catch (err) {
        showToast(err.message || "Failed to parse .CUBE file");
      }
    }

    if (imgFiles.length === 0) return;
    let firstItem = null;
    let loadedCount = 0;
    for (const file of imgFiles) {
      const loaded = await loadImageBlob(file, file.name.toUpperCase(), { prepend: true, activate: false });
      if (loaded) {
        if (!firstItem) firstItem = loaded;
        loadedCount++;
      }
    }
    if (firstItem) {
      activateRollItem(firstItem.id);
      if (sourceLabel) {
        showToast(`Loaded ${loadedCount} photo${loadedCount === 1 ? "" : "s"} ${sourceLabel}`);
      } else {
        showToast(`Opened ${loadedCount === 1 ? imgFiles[0].name : `${loadedCount} photos`}`);
      }
    }
  }

  async function openFolderPicker() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: "read" });
        const collected = [];
        for await (const entry of dirHandle.values()) {
          if (entry.kind === "file" && IMAGE_EXT_RE.test(entry.name)) {
            const file = await entry.getFile();
            collected.push(file);
          }
        }
        collected.sort((a, b) => a.name.localeCompare(b.name));
        if (collected.length === 0) {
          showToast(`No supported images found in "${dirHandle.name}"`);
          return;
        }
        await importFilesBatch(collected, `from "${dirHandle.name}"`);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    if (folderInput) {
      folderInput.value = "";
      folderInput.click();
    }
  }

  const btnOpenFolder = document.getElementById("btn-open-folder");
  const btnEmptyFolder = document.getElementById("btn-empty-folder");
  if (btnOpenFolder) btnOpenFolder.addEventListener("click", openFolderPicker);
  if (btnEmptyFolder) btnEmptyFolder.addEventListener("click", openFolderPicker);
  if (folderInput) {
    folderInput.addEventListener("change", async () => {
      const imgs = Array.from(folderInput.files || [])
        .filter(isImageFile)
        .sort((a, b) => a.name.localeCompare(b.name));
      if (imgs.length === 0) {
        showToast("No supported images found in selected folder.");
        return;
      }
      await importFilesBatch(imgs, "from folder");
    });
  }

  // Drag & Drop (Photos + .CUBE 3D LUTs)
  let dragDepth = 0;
  function setDropOverlayVisible(on) {
    if (dropOverlayEl) dropOverlayEl.hidden = !on;
  }

  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    dragDepth++;
    setDropOverlayVisible(true);
  });

  window.addEventListener("dragover", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  window.addEventListener("dragleave", (e) => {
    if (dragDepth <= 0) return;
    dragDepth--;
    if (dragDepth === 0) setDropOverlayVisible(false);
  });

  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragDepth = 0;
    setDropOverlayVisible(false);
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length > 0) {
      await importFilesBatch(files, "via Drag & Drop");
    }
  });

  // Clipboard Paste (Ctrl+V / Cmd+V)
  window.addEventListener("paste", async (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
          const loaded = await loadImageBlob(file, `CLIPBOARD_${stamp}.PNG`, { prepend: true, activate: true });
          if (loaded) showToast("Pasted image from clipboard");
          return;
        }
      }
    }
  });

  // Theme Toggle Button (PC top bar & T hotkey)
  function toggleDarkroomTheme() {
    const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const next = cur === "dark" ? "light" : "dark";
    applyDarkroomTheme(next, true);
    showToast(next === "light" ? "Theme: Fluorescent Light" : "Theme: Tape Dark");
  }
  const btnThemeToggle = document.getElementById("btn-theme-toggle");
  if (btnThemeToggle) btnThemeToggle.addEventListener("click", toggleDarkroomTheme);

  // Keyboard Shortcuts Modal & PC Hotkeys
  function setShortcutsModalOpen(open) {
    if (!shortcutsModalEl) return;
    shortcutsModalEl.hidden = !open;
  }

  const btnShortcuts = document.getElementById("btn-shortcuts");
  const btnCloseShortcuts = document.getElementById("btn-close-shortcuts");
  if (btnShortcuts) btnShortcuts.addEventListener("click", () => setShortcutsModalOpen(shortcutsModalEl && shortcutsModalEl.hidden));
  if (btnCloseShortcuts) btnCloseShortcuts.addEventListener("click", () => setShortcutsModalOpen(false));
  if (shortcutsModalEl) {
    shortcutsModalEl.addEventListener("click", (e) => {
      if (e.target === shortcutsModalEl) setShortcutsModalOpen(false);
    });
  }

  function stepRollPhoto(delta) {
    if (rollItems.length < 2) return;
    const curIdx = rollItems.findIndex((r) => r.id === activeRollId);
    const nextIdx = (curIdx + delta + rollItems.length) % rollItems.length;
    activateRollItem(rollItems[nextIdx].id);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && shortcutsModalEl && !shortcutsModalEl.hidden) {
      e.preventDefault();
      setShortcutsModalOpen(false);
      return;
    }

    const activeEl = document.activeElement;
    const tag = activeEl ? activeEl.tagName.toLowerCase() : "";
    const inTextControl = tag === "textarea" || tag === "select" || (tag === "input" && activeEl.type !== "range");
    if (inTextControl) return;

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod) {
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undoEdit();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redoEdit();
      } else if (key === "s") {
        e.preventDefault();
        shareOrDownloadMaster();
      } else if (key === "c") {
        const sel = window.getSelection ? window.getSelection().toString() : "";
        if (!sel) {
          e.preventDefault();
          copyGradedImageToClipboard();
        }
      }
      return;
    }

    if (e.altKey) return;

    if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
      e.preventDefault();
      setShortcutsModalOpen(shortcutsModalEl && shortcutsModalEl.hidden);
      return;
    }

    if (shortcutsModalEl && !shortcutsModalEl.hidden) return;

    if (e.code === "Space" || e.key === "\\") {
      if (tag === "button" && e.code === "Space") return;
      e.preventDefault();
      setRaw(true);
    } else if (key === "s") {
      e.preventDefault();
      btnSplit.click();
    } else if (key === "f" || key === "0") {
      e.preventDefault();
      resetPanZoom();
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      state.zoom = Math.min(5.0, state.zoom * 1.15);
      applyCanvasTransform();
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      state.zoom = Math.max(0.7, state.zoom * 0.87);
      applyCanvasTransform();
    } else if (e.key === "ArrowLeft" || e.key === "[") {
      if (tag === "input") return;
      e.preventDefault();
      stepRollPhoto(-1);
    } else if (e.key === "ArrowRight" || e.key === "]") {
      if (tag === "input") return;
      e.preventDefault();
      stepRollPhoto(1);
    } else if (key === "h") {
      e.preventDefault();
      btnToggleStrip.click();
    } else if (key === "t") {
      e.preventDefault();
      toggleDarkroomTheme();
    } else if (key === "1") {
      switchInspectorTab("grade");
    } else if (key === "2") {
      switchInspectorTab("film");
    } else if (key === "3") {
      switchInspectorTab("atmo");
    } else if (key === "4") {
      switchInspectorTab("shaders");
    } else if (key === "5") {
      switchInspectorTab("export");
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space" || e.key === "\\") {
      if (state.holdRaw) setRaw(false);
    }
  });

  async function loadImageBlob(blob, name, opts = {}) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const item = addRollItem(name, img, opts);
        URL.revokeObjectURL(url);
        resolve(item);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  photoInput.addEventListener("change", async () => {
    await importFilesBatch(photoInput.files);
  });

  window.addEventListener("resize", () => {
    const item = rollItems.find((r) => r.id === activeRollId);
    if (item) {
      fitCanvasToStage(item.previewSource.width, item.previewSource.height);
      updateExportResReadout();
    }
  });

  // =========================================================================
  // 9. BOOTSTRAP: HYDRATE SAVED LIMINA TAPES PHOTOS OR LOAD DEMO NEGATIVES
  // =========================================================================
  async function boot() {
    hydrateStampPrefs();
    hydrateSavedWatermark();
    updateCurveTextureAndCanvas();
    syncAtmoUI();
    syncStampUI();
    syncWatermarkUI();
    renderAtmoSavedPresets();
    renderLiminaShaderUI();
    renderLiminaShaderSliders();

    const params = new URLSearchParams(window.location.search);
    const requestedTapeId = params.get("tape");

    let loadedTapesCount = 0;
    if (window.LiminaTapesDB) {
      const tapes = await window.LiminaTapesDB.loadTapes();
      const photos = tapes.filter((t) => t && t.kind === "photo" && t.blob);
      for (const p of photos) {
        await loadImageBlob(p.blob, p.filename || "LIMINA_PHOTO.PNG", {
          id: p.id,
          fromTape: true,
          activate: false
        });
        loadedTapesCount++;
      }
    }

    if (loadedTapesCount === 0) {
      generateDemoNegatives();
    }

    if (requestedTapeId && rollItems.some((r) => r.id === requestedTapeId)) {
      activateRollItem(requestedTapeId);
      showToast("Loaded Limina Tape into Darkroom");
    } else if (rollItems.length > 0) {
      activateRollItem(rollItems[0].id);
    }

    pushHistory();
    requestRender();

    // First-visit mobile notice: remind phone visitors that Darkroom // 3D is best used on a computer
    const MOBILE_NOTICE_KEY = "limina-darkroom-mobile-notice-v1";
    const mobileNoticeEl = document.getElementById("dr-mobile-notice-modal");
    if (!isDesktopEnv && mobileNoticeEl) {
      let seen = false;
      try {
        seen = window.localStorage.getItem(MOBILE_NOTICE_KEY) === "1";
      } catch {
        seen = false;
      }
      if (!seen) {
        const dismissNotice = () => {
          mobileNoticeEl.hidden = true;
          try {
            window.localStorage.setItem(MOBILE_NOTICE_KEY, "1");
          } catch {
            // Ignore storage errors
          }
        };
        const btnContinue = document.getElementById("btn-mobile-notice-continue");
        const btnClose = document.getElementById("btn-close-mobile-notice");
        const btnCopy = document.getElementById("btn-mobile-notice-copy");
        if (btnContinue) btnContinue.addEventListener("click", dismissNotice);
        if (btnClose) btnClose.addEventListener("click", dismissNotice);
        mobileNoticeEl.addEventListener("click", (e) => {
          if (e.target === mobileNoticeEl) dismissNotice();
        });
        if (btnCopy) {
          btnCopy.addEventListener("click", async () => {
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(window.location.href);
                showToast("Darkroom link copied for PC");
              } else {
                showToast("Share or bookmark this URL on your PC");
              }
            } catch {
              showToast("Share or bookmark this URL on your PC");
            }
          });
        }
        mobileNoticeEl.hidden = false;
      }
    }
  }

  boot();
})();
