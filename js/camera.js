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
  const DEFAULT_FORMAT_VERSION = 4;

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

  function createDefaultState(filters) {
    const firstId = filters.backrooms ? "backrooms" : Object.keys(filters)[0] || "backrooms";
    return {
      activeFilter: firstId,
      facingMode: "environment",
      audioEnabled: true,
      audioFxEnabled: false,
      ambientEnabled: false,
      ambientLevel: 0.35,
      showHud: true,
      resolution: "1080p",
      aspectRatio: "full",
      frameRate: "60p",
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
      if (typeof parsed.ambientEnabled !== "boolean") parsed.ambientEnabled = fallback.ambientEnabled;
      if (typeof parsed.ambientLevel !== "number" || Number.isNaN(parsed.ambientLevel)) {
        parsed.ambientLevel = fallback.ambientLevel;
      } else {
        parsed.ambientLevel = Math.max(0, Math.min(1, parsed.ambientLevel));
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
    let recordedChunks = [];
    let recStartTime = 0;
    let recTimerInterval = null;
    let recPosterUrl = null;
    let holdTimer = null;
    let activePointerId = null;
    let holdTriggeredRecording = false;
    let startedFromPhotoHold = false;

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
    const fxActiveNameEl = document.getElementById("fx-active-name");
    const fxActiveDescEl = document.getElementById("fx-active-desc");
    const fxAudioProfileNameEl = document.getElementById("fx-audio-profile-name");
    const fxPreviewAmbientBtn = document.getElementById("fx-preview-ambient-btn");
    const dynamicControlsEl = document.getElementById("dynamicControls");
    const savedBadgeEl = document.getElementById("savedBadge");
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
    const zoomPillEl = document.getElementById("zoom-pill");
    const zoomBarFillEl = document.getElementById("zoom-bar-fill");
    const zoomResetBtn = document.getElementById("zoom-reset-btn");

    // Settings preferences
    const prefHudBtn = document.getElementById("pref-hud-btn");
    const prefAudioBtn = document.getElementById("pref-audio-btn");
    const prefAudioFxBtn = document.getElementById("pref-audiofx-btn");
    const prefAmbientBtn = document.getElementById("pref-ambient-btn");
    const prefAmbientLevelSlider = document.getElementById("pref-ambient-level");
    const prefAmbientLevelVal = document.getElementById("pref-ambient-level-val");
    const prefRatioSelect = document.getElementById("pref-ratio-select");
    const prefFpsSelect = document.getElementById("pref-fps-select");
    const prefResSelect = document.getElementById("pref-resolution-select");
    const devSignalBtn = document.getElementById("dev-toggle-signal-btn");

    // Tapes gallery
    const tapesListEl = document.getElementById("tapes-list");
    const tapesEmptyEl = document.getElementById("tapes-empty");
    const tapesBadgeEl = document.getElementById("tapes-count-badge");
    const clearTapesBtn = document.getElementById("clear-tapes-btn");

    function isRecordingNow() {
      return Boolean(mediaRecorder && mediaRecorder.state === "recording");
    }

    // -----------------------------------------------------------------------
    // Save state helper
    // -----------------------------------------------------------------------
    function saveState() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
        if (savedBadgeEl) {
          savedBadgeEl.classList.add("show");
          window.clearTimeout(saveBadgeTimer);
          saveBadgeTimer = window.setTimeout(() => savedBadgeEl.classList.remove("show"), 950);
        }
      } catch {
        // Ignore storage quota errors
      }
    }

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

    function updateHudDisplay() {
      const def = filters[appState.activeFilter];
      if (stageEl) {
        stageEl.classList.toggle("is-hud-hidden", !appState.showHud);
      }
      if (hudOverlayEl) {
        hudOverlayEl.classList.toggle("is-minimal", !appState.showHud);
      }
      if (hudFilterEl && def) {
        const suffix = sourceMode === "signal" ? " // TEST" : "";
        hudFilterEl.textContent = `${def.code} · ${def.name.toUpperCase()}${suffix}`;
      }
      if (hudDateEl) {
        const now = new Date();
        const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
        const dd = String(now.getDate()).padStart(2, "0");
        hudDateEl.textContent = `${months[now.getMonth()]} ${dd} ${now.getFullYear()}`;
      }
      if (hudFormatEl) {
        const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
        const fpsCfg = FRAME_RATES[appState.frameRate] || FRAME_RATES["60p"];
        hudFormatEl.textContent = `${ratioCfg.hud} · ${fpsCfg.hud}`;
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
    }

    function setCaptureMode(mode) {
      if (isRecordingNow()) return;
      captureMode = mode === "video" ? "video" : "photo";
      updateCaptureModeUI();
    }

    // -----------------------------------------------------------------------
    // Filter Selectors & Dynamic Sliders UI
    // -----------------------------------------------------------------------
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
        for (const [id, def] of Object.entries(filters)) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `filter-chip${id === appState.activeFilter ? " is-active" : ""}`;
          btn.dataset.filterId = id;
          btn.textContent = def.name;
          btn.setAttribute("aria-pressed", String(id === appState.activeFilter));
          btn.addEventListener("click", () => selectFilter(id));
          quickFilterChipsEl.appendChild(btn);
        }
      }

      if (fxFilterCardsEl) {
        fxFilterCardsEl.innerHTML = "";
        for (const [id, def] of Object.entries(filters)) {
          if (activeCategory !== "all" && def.category !== activeCategory) continue;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `fx-preset-card${id === appState.activeFilter ? " is-active" : ""}`;
          btn.dataset.filterId = id;
          btn.innerHTML = `<span class="fx-preset-card__code">${def.code}</span><span class="fx-preset-card__name">${def.name}</span>`;
          btn.setAttribute("aria-pressed", String(id === appState.activeFilter));
          btn.addEventListener("click", () => selectFilter(id));
          fxFilterCardsEl.appendChild(btn);
        }
      }
    }

    function renderFilterSliders(skipQuickColorSync = false) {
      const filterId = appState.activeFilter;
      const filter = filters[filterId];
      const currentVals = appState.values[filterId];

      if (fxActiveNameEl) fxActiveNameEl.textContent = filter.name;
      if (fxActiveDescEl) fxActiveDescEl.textContent = filter.description || "";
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
        updatePreferenceControls();
        return true;
      } catch (playErr) {
        sourceMode = "idle";
        showOverlay("Camera Standby", `Tap Start Camera to begin (${playErr.message}).`);
        updatePreferenceControls();
        return false;
      }
    }

    // -----------------------------------------------------------------------
    // Render Loop (Aspect Ratio Center-Crop + Authentic 29.97i / 59.94 Fields)
    // -----------------------------------------------------------------------
    function computeTargetGeometry(srcW, srcH) {
      const ratioCfg = ASPECT_RATIOS[appState.aspectRatio] || ASPECT_RATIOS.full;
      if (!ratioCfg.ratio) {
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

          if (sourceMode === "camera" && video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
            sourceElement = video;
            srcW = video.videoWidth;
            srcH = video.videoHeight;
          } else if (sourceMode === "signal") {
            sourceElement = testSignal.draw(now);
            srcW = sourceElement.width;
            srcH = sourceElement.height;
          }

          if (sourceElement) {
            if (dueForTick) {
              lastFieldTimestamp = now;
              fieldParity = fieldParity === 0 ? 1 : 0;
            }

            const geom = computeTargetGeometry(srcW, srcH);
            if (canvas.width !== geom.outW || canvas.height !== geom.outH) {
              canvas.width = geom.outW;
              canvas.height = geom.outH;
              gl.viewport(0, 0, canvas.width, canvas.height);
            }

            const filterId = appState.activeFilter;
            const compiled = getCompiledFilter(filterId);
            if (!compiled) {
              window.requestAnimationFrame(render);
              return;
            }
            const vals = appState.values[filterId];

            const curTex = fieldTextures[fieldParity];
            const prevTex = fieldTextures[1 - fieldParity];

            gl.useProgram(compiled.program);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
            gl.enableVertexAttribArray(compiled.posLoc);
            gl.vertexAttribPointer(compiled.posLoc, 2, gl.FLOAT, false, 0, 0);

            if (dueForTick || !fieldPrimed) {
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

            gl.uniform1f(compiled.uniforms.uTime, now * 0.001 + 10.0);
            gl.uniform1f(
              compiled.uniforms.uMirror,
              sourceMode === "camera" && appState.facingMode === "user" ? 1.0 : 0.0
            );
            gl.uniform1f(
              compiled.uniforms.uZoom,
              Math.max(1.0, zoomLevel / Math.max(1.0, appliedHardwareZoom))
            );
            gl.uniform2f(compiled.uniforms.uCoverScale, geom.coverX, geom.coverY);
            gl.uniform1f(compiled.uniforms.uInterlace, fpsCfg.interlace ? 1.0 : 0.0);
            gl.uniform1f(compiled.uniforms.uFieldParity, fieldParity);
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

            if (pendingSnapshot) {
              const cb = pendingSnapshot;
              pendingSnapshot = null;
              canvas.toBlob((blob) => cb(blob), "image/png");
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
      openTray = trayName === "effects" || trayName === "format" ? trayName : null;
      if (effectsTrayEl) effectsTrayEl.hidden = openTray !== "effects";
      if (formatTrayEl) formatTrayEl.hidden = openTray !== "format";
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
    }

    function updateLatestThumb() {
      // Tapes tab in bottom nav displays the session count badge directly.
    }

    function renderTapesGallery() {
      if (tapesBadgeEl) {
        tapesBadgeEl.textContent = String(sessionTapes.length);
        tapesBadgeEl.hidden = sessionTapes.length === 0;
      }
      if (clearTapesBtn) {
        clearTapesBtn.hidden = sessionTapes.length === 0;
      }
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
        meta.innerHTML = `
          <div>
            <span class="tag-badge" style="margin-bottom: 0.25rem;">${item.filterName}</span>
            <div class="tape-card__title">${item.filename}</div>
            <div class="tape-card__sub">${item.kind === "video" ? item.duration : "PNG Photo"} &bull; ${item.timestamp}</div>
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
            renderTapesGallery();
          }
        });

        actions.append(saveBtn, delBtn);
        meta.appendChild(actions);
        card.append(mediaWrap, meta);
        tapesListEl.appendChild(card);
      }
    }

    function addSessionTape({ kind, blob, filename, mimeType, duration, posterUrl = null }) {
      const def = filters[appState.activeFilter];
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const timestamp = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

      sessionTapes.unshift({
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
        kind,
        blob,
        url,
        posterUrl,
        filename,
        mimeType,
        duration,
        timestamp,
        filterName: def ? def.name : appState.activeFilter
      });

      renderTapesGallery();
      updateLatestThumb(true);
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
      const canvasStream = canvas.captureStream(fpsCfg.captureFps);
      const audioFx = window.LiminaAudioFX;
      const wantsProcessedAudio = Boolean(
        audioFx && (appState.audioFxEnabled || appState.ambientEnabled)
      );

      if (wantsProcessedAudio) {
        try {
          activeRecAudioFx = audioFx.createRecordingAudio(currentStream, appState.activeFilter, {
            micEnabled: appState.audioEnabled,
            fxEnabled: appState.audioFxEnabled,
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

      try {
        mediaRecorder = mimeType
          ? new MediaRecorder(canvasStream, { mimeType })
          : new MediaRecorder(canvasStream);
      } catch (err) {
        stopRecordingAudioFx();
        notify(`Could not start recorder: ${err.message}`, "danger");
        return;
      }

      // Grab a poster frame for the thumbnail preview on the next rendered WebGL frame
      pendingSnapshot = (blob) => {
        if (blob) recPosterUrl = URL.createObjectURL(blob);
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
        stopRecordingAudioFx();
        const finalMime = mimeType || (mediaRecorder && mediaRecorder.mimeType) || "video/webm";
        const blob = new Blob(recordedChunks, { type: finalMime });
        const filename = `limina-${appState.activeFilter}-${Date.now()}.${ext}`;
        const duration = formatDuration(Date.now() - startedAt);
        const poster = recPosterUrl;
        recPosterUrl = null;

        addSessionTape({
          kind: "video",
          blob,
          filename,
          mimeType: finalMime,
          duration,
          posterUrl: poster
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
    // Photo Snapshot (Default quick-tap shutter action)
    // -----------------------------------------------------------------------
    function captureSnapshot() {
      if (sourceMode === "idle") {
        notify("Start the camera or enable Test Signal first.", "warning");
        return;
      }

      if (flashEl) {
        flashEl.classList.remove("is-flashing");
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
          captureSnapshot();
        } else {
          startRecording(false);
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
          captureSnapshot();
        } else {
          startRecording(false);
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

    // Tap directly on the video canvas to dismiss an open Effects/Format tray
    canvas.addEventListener("click", () => {
      if (openTray) setOpenTray(null);
    });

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

    function toggleAudio() {
      appState.audioEnabled = !appState.audioEnabled;
      saveState();
      updatePreferenceControls();
      if (sourceMode === "camera") startCamera();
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

    if (prefAmbientLevelSlider) {
      prefAmbientLevelSlider.addEventListener("input", () => {
        const pct = Math.max(0, Math.min(100, parseInt(prefAmbientLevelSlider.value, 10) || 0));
        appState.ambientLevel = pct / 100;
        if (prefAmbientLevelVal) prefAmbientLevelVal.textContent = `${pct}%`;
        if (window.LiminaAudioFX) window.LiminaAudioFX.updatePreviewLevel(appState.ambientLevel);
        saveState();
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
        renderTapesGallery();
        notify("Cleared session tapes.", "info", 1800);
      });
    }

    // -----------------------------------------------------------------------
    // View Visibility Coordination
    // -----------------------------------------------------------------------
    function setStageMode(tabId) {
      if (!stageEl) return;
      const showStage = tabId === "camera" || tabId === "fx";
      stageEl.hidden = !showStage;
      stageEl.classList.toggle("is-compact", tabId === "fx");
      renderActive = showStage;
      if (tabId !== "fx" && window.LiminaAudioFX && window.LiminaAudioFX.isPreviewing()) {
        window.LiminaAudioFX.stopPreview();
        updateAudioProfileUI();
      }
    }

    function ensureStarted() {
      if (!hasAttemptedStart && sourceMode === "idle") {
        startCamera();
      }
    }

    // Initial UI render + kick off animation loop
    renderCategoryPills();
    renderFilterSelectors();
    renderFilterSliders();
    renderTapesGallery();
    updatePreferenceControls();
    updateCaptureModeUI();
    window.requestAnimationFrame(render);

    window.LiminaCamera = {
      startCamera,
      stopCamera: () => {
        renderActive = false;
        stopRecordingAudioFx();
        if (window.LiminaAudioFX) window.LiminaAudioFX.stopPreview();
        stopCameraTracks();
      },
      ensureStarted,
      enableTestSignal,
      selectFilter,
      setCaptureMode,
      setZoom: (z) => applyZoomLevel(z, true),
      toggleRecording,
      captureSnapshot,
      setStageMode,
      getState: () => ({ ...appState, sourceMode, captureMode, zoomLevel })
    };
  }

  document.addEventListener("DOMContentLoaded", initCameraStudio);
})();
