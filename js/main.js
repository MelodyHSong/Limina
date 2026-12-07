// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+)
// ☆ File Name: js/main.js
// ☆ Date: 2026-11-30
// ☆
// ☆ Description: Zero-dependency mobile web app runtime providing desktop
// ☆              browser detection & warning gate, passcode-locked dev
// ☆              options & testing modals, Limina Tape Dark / Fluorescent
// ☆              theme toggle, tabbed mobile navigation, modals & toasts.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  // =========================================================================
  // ☆ 1. App Configuration
  // =========================================================================
  const APP_CONFIG = {
    version: "2.2.0",             // Must match version.json "version"
    build: "2026-12-07.52",       // Must match version.json "build"
    enforceMobileOnly: true,      // Display warning gate on desktop browsers
    desktopMinWidth: 900,         // Width threshold (px) for desktop screens
    allowDesktopOverride: true,   // Set to false in production to hide preview button
    requireDevPasscode: true,     // Require obfuscated .env passcode for dev options & test modals
    devMaxAttempts: 5,            // Failed attempts before temporary cooldown
    devCooldownMs: 15000,         // Cooldown duration (ms) after max attempts
    defaultTheme: "dark",         // "dark" (#121519 Tape Dark) or "light" (#f3efe2 Fluorescent)
    defaultTab: "camera",
    lockUIOrientationByDefault: true,
    themeStorageKey: "limina-mobile-theme",
    orientationLockStorageKey: "limina-lock-ui-orientation",
    devSessionStorageKey: "limina-dev-unlocked"
  };

  // Runtime state
  const state = {
    activeTab: APP_CONFIG.defaultTab,
    desktopCameraActive: false,
    drawerOpen: false,
    theme: APP_CONFIG.defaultTheme,
    lockUIOrientation: APP_CONFIG.lockUIOrientationByDefault,
    devUnlocked: false,
    devFailedAttempts: 0,
    devLockedUntil: 0,
    pendingDevAction: null,
    cooldownTimerId: null
  };

  // Theme icons (Sun shown in dark mode to switch to light; Moon shown in light mode)
  const THEME_ICONS = {
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>'
  };

  const EYE_ICONS = {
    show: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
    hide: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>'
  };

  const LOCK_ICONS = {
    locked: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    unlocked: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path>'
  };

  // =========================================================================
  // ☆ 2. Safe Storage Helpers
  // =========================================================================
  function safeGetStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSetStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage errors in restricted/private contexts
    }
  }

  function safeGetSession(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSetSession(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // Ignore session storage errors in restricted contexts
    }
  }

  function safeRemoveSession(key) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore session storage errors
    }
  }

  function isDevUnlocked() {
    return !APP_CONFIG.requireDevPasscode || state.devUnlocked;
  }

  // =========================================================================
  // ☆ 3. Desktop Browser Detection & Warning Gate
  // =========================================================================
  function detectDeviceEnvironment() {
    const ua = navigator.userAgent || "";
    const uaDataMobile = Boolean(navigator.userAgentData && navigator.userAgentData.mobile);
    const mobileUARegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isTouchIPad = navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1;
    const isMobileUA = uaDataMobile || mobileUARegex || isTouchIPad;

    const hasCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    const hasFinePointer = window.matchMedia("(pointer: fine)").matches;
    const touchPoints = navigator.maxTouchPoints || 0;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const shortestSide = Math.min(width, height);

    // Use shortest viewport dimension so rotating a mobile device to landscape
    // (where width can exceed 900px) never falsely trips the desktop gate.
    const isMobile = isMobileUA || (hasCoarsePointer && shortestSide < APP_CONFIG.desktopMinWidth);
    const isDesktop = !isMobile;

    return {
      isMobile,
      isDesktop,
      width,
      height,
      touchPoints,
      pointerLabel: hasCoarsePointer ? "Touch / Coarse" : hasFinePointer ? "Mouse / Fine" : "Unknown"
    };
  }

  function updateEnvironmentDiagnostics(env) {
    const viewportText = `${env.width}×${env.height}`;
    const touchText = env.touchPoints > 0 ? `${env.touchPoints} pts` : "None";

    const diagViewport = document.getElementById("diag-viewport");
    const diagPointer = document.getElementById("diag-pointer");
    const diagTouch = document.getElementById("diag-touch");

    if (diagViewport) diagViewport.textContent = `Viewport: ${viewportText}`;
    if (diagPointer) diagPointer.textContent = `Pointer: ${env.pointerLabel}`;
    if (diagTouch) diagTouch.textContent = `Touch: ${touchText}`;

    const statViewport = document.getElementById("stat-viewport");
    const statDevice = document.getElementById("stat-device");
    const statTouch = document.getElementById("stat-touch");

    if (statViewport) statViewport.textContent = viewportText;
    if (statDevice) {
      statDevice.textContent = env.isMobile ? "Mobile" : state.desktopCameraActive ? "PC Studio" : "Desktop";
    }
    if (statTouch) statTouch.textContent = env.touchPoints > 0 ? "Enabled" : "Pointer";
  }

  function evaluateDesktopGate() {
    const gate = document.getElementById("desktop-gate");
    const devLockBtn = document.getElementById("desktop-dev-lock-btn");
    const devBar = document.getElementById("dev-preview-bar");
    const appShell = document.getElementById("app-shell");

    const env = detectDeviceEnvironment();
    updateEnvironmentDiagnostics(env);

    if (!gate || !appShell) return env;

    if (env.isMobile) {
      state.desktopCameraActive = false;
    }

    if (devLockBtn) {
      devLockBtn.hidden = !APP_CONFIG.allowDesktopOverride;
    }

    const inDesktopStudio = env.isDesktop && state.desktopCameraActive;
    const shouldShowLanding = APP_CONFIG.enforceMobileOnly && env.isDesktop && !inDesktopStudio;

    gate.hidden = !shouldShowLanding;
    appShell.hidden = shouldShowLanding;
    document.body.classList.toggle("is-locked", shouldShowLanding || state.drawerOpen);
    document.body.classList.toggle("is-desktop-preview", inDesktopStudio);

    if (devBar) {
      devBar.hidden = !inDesktopStudio;
    }

    // Keep portrait UI orientation lock synchronized on resize / rotation
    applyOrientationLock(env);

    // Start the camera only once the camera studio shell is actually visible
    if (!shouldShowLanding && window.LiminaCamera && typeof window.LiminaCamera.ensureStarted === "function") {
      window.LiminaCamera.ensureStarted();
    }

    return env;
  }

  function initDesktopGateControls() {
    const launchCameraBtn = document.getElementById("desktop-launch-camera-btn");
    const exitCameraBtn = document.getElementById("desktop-exit-camera-btn");
    const devLockBtn = document.getElementById("desktop-dev-lock-btn");
    const exitPreviewBtn = document.getElementById("dev-exit-preview-btn");
    const copyUrlBtn = document.getElementById("desktop-copy-url-btn");
    const landingThemeBtn = document.getElementById("landing-theme-btn");

    if (launchCameraBtn) {
      launchCameraBtn.addEventListener("click", () => {
        state.desktopCameraActive = true;
        setActiveTab("camera");
        evaluateDesktopGate();
      });
    }

    if (exitCameraBtn) {
      exitCameraBtn.addEventListener("click", () => {
        if (window.LiminaCamera && typeof window.LiminaCamera.stopCamera === "function") {
          window.LiminaCamera.stopCamera();
        }
        state.desktopCameraActive = false;
        evaluateDesktopGate();
      });
    }

    if (devLockBtn) {
      devLockBtn.addEventListener("click", () => {
        if (!APP_CONFIG.allowDesktopOverride) return;
        requestDevAccess("portal");
      });
    }

    if (exitPreviewBtn) {
      exitPreviewBtn.addEventListener("click", () => {
        lockDevMode({ silent: true });
        toast("Developer portal locked.", { type: "info" });
      });
    }

    if (landingThemeBtn) {
      landingThemeBtn.addEventListener("click", () => {
        setTheme(state.theme === "dark" ? "light" : "dark");
      });
    }

    if (copyUrlBtn) {
      copyUrlBtn.addEventListener("click", async () => {
        const copied = await copyText(window.location.href);
        if (copied) {
          const original = copyUrlBtn.textContent;
          copyUrlBtn.textContent = "Link Copied!";
          window.setTimeout(() => {
            copyUrlBtn.textContent = original;
          }, 2000);
        }
      });
    }

    window.addEventListener("resize", evaluateDesktopGate, { passive: true });
    window.addEventListener("orientationchange", () => {
      window.setTimeout(evaluateDesktopGate, 120);
    }, { passive: true });
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.addEventListener === "function") {
      window.screen.orientation.addEventListener("change", () => {
        window.setTimeout(evaluateDesktopGate, 120);
      });
    }
    evaluateDesktopGate();
  }

  // =========================================================================
  // ☆ 3.5 Developer Passcode Lock & Protected Controls / Testing Modals
  // =========================================================================
  function applyDevModeUI() {
    const unlocked = isDevUnlocked();

    document.querySelectorAll("[data-dev-only]").forEach((el) => {
      el.hidden = !unlocked;
    });

    document.querySelectorAll("[data-dev-locked]").forEach((el) => {
      el.hidden = unlocked;
    });

    const drawerChip = document.getElementById("drawer-dev-chip");
    if (drawerChip) {
      drawerChip.textContent = unlocked ? "Unlocked" : "Locked";
      drawerChip.classList.toggle("is-unlocked", unlocked);
    }

    const devLockBtn = document.getElementById("desktop-dev-lock-btn");
    const devLockIcon = document.getElementById("desktop-dev-lock-icon");
    if (devLockBtn) {
      devLockBtn.classList.toggle("is-unlocked", unlocked);
      devLockBtn.setAttribute("aria-label", unlocked ? "Open Developer Portal (Unlocked)" : "Developer Portal Login");
      devLockBtn.title = unlocked ? "Developer Portal (Unlocked)" : "Developer Portal";
    }
    if (devLockIcon) {
      devLockIcon.innerHTML = unlocked ? LOCK_ICONS.unlocked : LOCK_ICONS.locked;
    }

    const devBadge = document.getElementById("pc-camera-dev-badge");
    const lockDevBarBtn = document.getElementById("dev-exit-preview-btn");
    if (devBadge) devBadge.hidden = !unlocked;
    if (lockDevBarBtn) lockDevBarBtn.hidden = !unlocked;

    const gateToggleBtn = document.getElementById("dev-toggle-gate-btn");
    if (gateToggleBtn) {
      gateToggleBtn.textContent = APP_CONFIG.enforceMobileOnly ? "Enabled" : "Disabled";
    }
  }

  function showPasscodeError(message) {
    const errorEl = document.getElementById("dev-passcode-error");
    if (!errorEl) return;
    if (!message) {
      errorEl.hidden = true;
      errorEl.textContent = "";
    } else {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  function shakePasscodeModal() {
    const dialog = document.getElementById("dev-passcode-modal");
    if (!dialog) return;
    dialog.classList.remove("is-shaking");
    void dialog.offsetWidth;
    dialog.classList.add("is-shaking");
  }

  function updateCooldownUI() {
    const submitBtn = document.getElementById("dev-passcode-submit");
    const input = document.getElementById("dev-passcode-input");
    const remainingMs = state.devLockedUntil - Date.now();

    if (remainingMs > 0) {
      const secs = Math.ceil(remainingMs / 1000);
      showPasscodeError(`Too many attempts. Try again in ${secs}s.`);
      if (submitBtn) submitBtn.disabled = true;
      if (input) input.disabled = true;
      return true;
    }

    if (state.cooldownTimerId) {
      window.clearInterval(state.cooldownTimerId);
      state.cooldownTimerId = null;
    }
    if (submitBtn) submitBtn.disabled = false;
    if (input) input.disabled = false;
    return false;
  }

  function runDevAction(action) {
    if (action === "portal" || action === "preview") {
      state.desktopCameraActive = true;
      evaluateDesktopGate();
      if (state.drawerOpen) setDrawerOpen(false);
      setActiveTab("settings");
      window.setTimeout(() => {
        const panel = document.getElementById("utilities");
        if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      toast("Developer portal unlocked.", { type: "success" });
    } else if (action && action.startsWith("modal:")) {
      const targetModalId = action.slice("modal:".length);
      modal.open(targetModalId);
    } else if (action === "panel") {
      if (state.drawerOpen) setDrawerOpen(false);
      setActiveTab("settings");
      window.setTimeout(() => {
        const panel = document.getElementById("utilities");
        if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 40);
    }
  }

  function requestDevAccess(action = "panel") {
    if (isDevUnlocked()) {
      runDevAction(action);
      return;
    }

    state.pendingDevAction = action;
    const input = document.getElementById("dev-passcode-input");
    const toggleBtn = document.getElementById("dev-passcode-toggle");

    if (input) {
      input.value = "";
      input.type = "password";
    }
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", "false");
      toggleBtn.setAttribute("aria-label", "Show passcode");
      const svg = toggleBtn.querySelector("svg");
      if (svg) svg.innerHTML = EYE_ICONS.show;
    }

    if (!updateCooldownUI()) {
      showPasscodeError("");
    }

    modal.open("dev-passcode-modal");

    if (input && !input.disabled) {
      window.setTimeout(() => input.focus(), 40);
    }
  }

  function lockDevMode(options = {}) {
    state.devUnlocked = false;
    state.pendingDevAction = null;
    APP_CONFIG.enforceMobileOnly = true;
    safeRemoveSession(APP_CONFIG.devSessionStorageKey);

    // Close any open dev-protected testing modals immediately
    document.querySelectorAll("dialog[data-dev-modal-dialog]").forEach((dialog) => {
      if (dialog.open) modal.close(dialog.id);
    });

    applyDevModeUI();
    evaluateDesktopGate();

    if (!options.silent) {
      toast("Developer options & test modals locked.", { type: "info" });
    }
  }

  function initDevLock() {
    if (safeGetSession(APP_CONFIG.devSessionStorageKey) === "1") {
      state.devUnlocked = true;
    }

    const form = document.getElementById("dev-passcode-form");
    const input = document.getElementById("dev-passcode-input");
    const toggleBtn = document.getElementById("dev-passcode-toggle");
    const lockBtn = document.getElementById("dev-lock-btn");
    const gateToggleBtn = document.getElementById("dev-toggle-gate-btn");
    const clearStorageBtn = document.getElementById("dev-clear-storage-btn");
    const passcodeModal = document.getElementById("dev-passcode-modal");

    document.querySelectorAll("[data-dev-unlock]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-dev-unlock") || "panel";
        requestDevAccess(action);
      });
    });

    // Guarded dev testing modal triggers
    document.querySelectorAll("[data-dev-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modalId = btn.getAttribute("data-dev-modal");
        if (!modalId) return;
        if (!isDevUnlocked()) {
          requestDevAccess(`modal:${modalId}`);
          return;
        }
        modal.open(modalId);
      });
    });

    if (toggleBtn && input) {
      toggleBtn.addEventListener("click", () => {
        const revealing = input.type === "password";
        input.type = revealing ? "text" : "password";
        toggleBtn.setAttribute("aria-pressed", String(revealing));
        toggleBtn.setAttribute("aria-label", revealing ? "Hide passcode" : "Show passcode");
        const svg = toggleBtn.querySelector("svg");
        if (svg) svg.innerHTML = revealing ? EYE_ICONS.hide : EYE_ICONS.show;
        input.focus();
      });
    }

    if (passcodeModal) {
      passcodeModal.addEventListener("close", () => {
        if (input) input.value = "";
        state.pendingDevAction = null;
      });
    }

    if (form && input) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();

        if (updateCooldownUI()) {
          shakePasscodeModal();
          return;
        }

        const candidate = input.value;
        const verifier =
          window.LiminaDevLock && typeof window.LiminaDevLock.verify === "function"
            ? window.LiminaDevLock.verify
            : null;

        if (!verifier) {
          showPasscodeError("Verifier unavailable. Run scripts/sync-passcode.mjs.");
          shakePasscodeModal();
          return;
        }

        if (verifier(candidate)) {
          const action = state.pendingDevAction || "panel";
          state.devFailedAttempts = 0;
          state.devLockedUntil = 0;
          state.devUnlocked = true;
          safeSetSession(APP_CONFIG.devSessionStorageKey, "1");

          input.value = "";
          showPasscodeError("");
          modal.close("dev-passcode-modal");
          applyDevModeUI();
          evaluateDesktopGate();

          if (action !== "portal" && action !== "preview") {
            toast("Developer options unlocked.", { type: "success" });
          }
          runDevAction(action);
        } else {
          state.devFailedAttempts += 1;
          const remaining = APP_CONFIG.devMaxAttempts - state.devFailedAttempts;

          if (remaining <= 0) {
            state.devFailedAttempts = 0;
            state.devLockedUntil = Date.now() + APP_CONFIG.devCooldownMs;
            input.value = "";
            updateCooldownUI();
            if (state.cooldownTimerId) window.clearInterval(state.cooldownTimerId);
            state.cooldownTimerId = window.setInterval(() => {
              if (!updateCooldownUI()) {
                showPasscodeError("");
                if (input) input.focus();
              }
            }, 500);
          } else {
            showPasscodeError(`Invalid passcode (${remaining} attempt${remaining === 1 ? "" : "s"} left).`);
            input.select();
          }

          shakePasscodeModal();
        }
      });
    }

    if (lockBtn) {
      lockBtn.addEventListener("click", () => lockDevMode());
    }

    if (gateToggleBtn) {
      gateToggleBtn.addEventListener("click", () => {
        if (!isDevUnlocked()) return;
        APP_CONFIG.enforceMobileOnly = !APP_CONFIG.enforceMobileOnly;
        applyDevModeUI();
        evaluateDesktopGate();
        toast(
          APP_CONFIG.enforceMobileOnly
            ? "Desktop warning gate enabled."
            : "Desktop warning gate bypassed for session.",
          { type: "warning" }
        );
      });
    }

    if (clearStorageBtn) {
      clearStorageBtn.addEventListener("click", () => {
        if (!isDevUnlocked()) return;
        try {
          window.localStorage.clear();
        } catch {
          // Ignore storage errors
        }
        setTheme(APP_CONFIG.defaultTheme);
        toast("Local app storage cleared.", { type: "info" });
      });
    }

    applyDevModeUI();
  }

  // =========================================================================
  // ☆ 4. Limina Tape Dark / Fluorescent Light Theme Switcher
  // =========================================================================
  function setTheme(themeName) {
    const normalized = themeName === "light" ? "light" : "dark";
    state.theme = normalized;

    document.documentElement.setAttribute("data-theme", normalized);
    safeSetStorage(APP_CONFIG.themeStorageKey, normalized);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", normalized === "light" ? "#f3efe2" : "#121519");
    }

    const toggleBtn = document.getElementById("theme-toggle-btn");
    const themeIcon = document.getElementById("theme-icon");
    const statTheme = document.getElementById("stat-theme");

    if (toggleBtn) {
      const isLight = normalized === "light";
      toggleBtn.setAttribute("aria-pressed", String(isLight));
      toggleBtn.setAttribute(
        "aria-label",
        isLight ? "Switch to Tape Dark theme" : "Switch to Fluorescent light theme"
      );
    }

    if (themeIcon) {
      themeIcon.innerHTML = normalized === "light" ? THEME_ICONS.moon : THEME_ICONS.sun;
    }

    const landingThemeIcon = document.getElementById("landing-theme-icon");
    if (landingThemeIcon) {
      landingThemeIcon.innerHTML = normalized === "light" ? THEME_ICONS.moon : THEME_ICONS.sun;
    }

    if (statTheme) {
      statTheme.textContent = normalized === "light" ? "Fluorescent" : "Tape Dark";
    }
  }

  function toggleTheme() {
    const next = state.theme === "dark" ? "light" : "dark";
    setTheme(next);
    toast(
      next === "dark" ? "Switched to Tape Dark theme" : "Switched to Fluorescent theme",
      { type: "info", duration: 2200 }
    );
  }

  function initThemeToggle() {
    const saved = safeGetStorage(APP_CONFIG.themeStorageKey);
    setTheme(saved || APP_CONFIG.defaultTheme);

    const toggleBtn = document.getElementById("theme-toggle-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", toggleTheme);
    }
  }

  // =========================================================================
  // ☆ 5. Mobile Tab View Switcher & Slide-Over Navigation Drawer
  // =========================================================================
  function setActiveTab(tabId) {
    const validPanels = Array.from(document.querySelectorAll("[data-tab-panel]"));
    const matchExists = validPanels.some((p) => p.getAttribute("data-tab-panel") === tabId);
    const resolved = matchExists ? tabId : APP_CONFIG.defaultTab;
    state.activeTab = resolved;

    validPanels.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-tab-panel") !== resolved;
    });

    document.body.classList.toggle("tab-camera", resolved === "camera");
    document.body.classList.toggle("tab-fx", resolved === "fx");

    document.querySelectorAll("[data-tab-link]").forEach((link) => {
      const isMatch = link.getAttribute("data-tab-link") === resolved;
      link.classList.toggle("is-active", isMatch);
      if (isMatch) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    if (window.LiminaCamera && typeof window.LiminaCamera.setStageMode === "function") {
      window.LiminaCamera.setStageMode(resolved);
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setDrawerOpen(open) {
    const drawer = document.getElementById("nav-drawer");
    const backdrop = document.getElementById("drawer-backdrop");
    const openBtn = document.getElementById("drawer-open-btn");
    const closeBtn = document.getElementById("drawer-close-btn");

    state.drawerOpen = Boolean(open);

    if (drawer) {
      drawer.classList.toggle("is-open", state.drawerOpen);
      drawer.setAttribute("aria-hidden", String(!state.drawerOpen));
    }
    if (backdrop) {
      backdrop.classList.toggle("is-open", state.drawerOpen);
      backdrop.setAttribute("aria-hidden", String(!state.drawerOpen));
    }
    if (openBtn) {
      openBtn.setAttribute("aria-expanded", String(state.drawerOpen));
    }

    const gate = document.getElementById("desktop-gate");
    const gateVisible = gate && !gate.hidden;
    document.body.classList.toggle("is-locked", state.drawerOpen || gateVisible);

    if (state.drawerOpen && closeBtn) {
      closeBtn.focus();
    } else if (!state.drawerOpen && openBtn) {
      openBtn.focus();
    }
  }

  function initNavigation() {
    const openBtn = document.getElementById("drawer-open-btn");
    const closeBtn = document.getElementById("drawer-close-btn");
    const backdrop = document.getElementById("drawer-backdrop");

    if (openBtn) openBtn.addEventListener("click", () => setDrawerOpen(true));
    if (closeBtn) closeBtn.addEventListener("click", () => setDrawerOpen(false));
    if (backdrop) backdrop.addEventListener("click", () => setDrawerOpen(false));

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.drawerOpen) {
        setDrawerOpen(false);
      }
    });

    document.querySelectorAll("[data-tab-link]").forEach((el) => {
      el.addEventListener("click", (event) => {
        const targetTab = el.getAttribute("data-tab-link");
        if (!targetTab) return;
        event.preventDefault();
        if (state.drawerOpen) setDrawerOpen(false);
        setActiveTab(targetTab);
      });
    });

    setActiveTab(APP_CONFIG.defaultTab);
  }

  // =========================================================================
  // ☆ 6. Reusable UI Helpers: Toast, Modal & Copy-to-Clipboard
  // =========================================================================
  function toast(message, options = {}) {
    const { type = "info", duration = 3200, action = null } = options;
    const region = document.getElementById("toast-region");
    if (!region) return;

    const item = document.createElement("div");
    item.className = `toast toast--${type}`;

    const textSpan = document.createElement("span");
    textSpan.className = "toast__text";
    textSpan.textContent = message;
    item.appendChild(textSpan);

    if (action && action.label && typeof action.onClick === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast__action";
      btn.textContent = action.label;
      btn.addEventListener("click", () => {
        action.onClick();
        item.remove();
      });
      item.appendChild(btn);
    }

    region.appendChild(item);

    window.setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add("is-leaving");
      window.setTimeout(() => item.remove(), 220);
    }, duration);
  }

  const modal = {
    open(id) {
      const dialog = document.getElementById(id);
      if (!dialog) return;

      // Enforce dev passcode lock on all testing / dev-only modals
      if (dialog.hasAttribute("data-dev-modal-dialog") && !isDevUnlocked()) {
        requestDevAccess(`modal:${id}`);
        return;
      }

      if (state.drawerOpen) setDrawerOpen(false);
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    },
    close(id) {
      const dialog = id
        ? document.getElementById(id)
        : document.querySelector("dialog[open]");
      if (!dialog) return;
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  };

  async function copyText(text) {
    if (!text) return false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to legacy textarea fallback
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const succeeded = document.execCommand("copy");
      textarea.remove();
      return succeeded;
    } catch {
      return false;
    }
  }

  function initUIHelpers() {
    document.querySelectorAll("[data-modal-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modal.open(btn.getAttribute("data-modal-open"));
      });
    });

    document.querySelectorAll("[data-modal-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parentDialog = btn.closest("dialog");
        modal.close(parentDialog ? parentDialog.id : undefined);
      });
    });

    document.querySelectorAll("dialog.modal").forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          modal.close(dialog.id);
        }
      });
    });

    const modalConfirmBtn = document.getElementById("modal-confirm-btn");
    if (modalConfirmBtn) {
      modalConfirmBtn.addEventListener("click", () => {
        modal.close("demo-modal");
        toast("Dev test modal confirmed.", { type: "success" });
      });
    }

    const toastDemoMessages = {
      info: "Limina viewfinder HUD ready.",
      success: "Preset saved to tape memory!",
      warning: "Low-light noise boost active — check exposure.",
      danger: "REC alert — check camera permissions."
    };

    document.querySelectorAll("[data-toast-demo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isDevUnlocked()) {
          requestDevAccess("panel");
          return;
        }
        const type = btn.getAttribute("data-toast-demo") || "info";
        toast(toastDemoMessages[type] || toastDemoMessages.info, { type });
      });
    });

    document.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetId = btn.getAttribute("data-copy-target");
        const targetEl = targetId ? document.getElementById(targetId) : null;
        if (!targetEl) return;

        const copied = await copyText(targetEl.textContent || "");
        if (copied) {
          const original = btn.textContent;
          btn.textContent = "Copied!";
          btn.classList.add("is-copied");
          toast("Snippet copied to clipboard!", { type: "success", duration: 2000 });
          window.setTimeout(() => {
            btn.textContent = original;
            btn.classList.remove("is-copied");
          }, 1800);
        } else {
          toast("Unable to access clipboard in this browser.", { type: "danger" });
        }
      });
    });

    const demoForm = document.getElementById("demo-form");
    if (demoForm) {
      demoForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!isDevUnlocked()) {
          requestDevAccess("panel");
          return;
        }
        const formData = new FormData(demoForm);
        const name = String(formData.get("project_name") || "Untitled Tape").trim();
        toast(`Dev test form submitted: "${name}"`, { type: "success" });
      });
    }
  }

  // =========================================================================
  // ☆ 6.5 Save as Web App (PWA Install / Add to Home Screen)
  // =========================================================================
  let deferredInstallPrompt = null;

  function isStandaloneApp() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtonUI() {
    const installBtn = document.getElementById("install-pwa-btn");
    const installDesc = document.getElementById("install-pwa-desc");
    if (!installBtn) return;

    if (isStandaloneApp()) {
      installBtn.textContent = "Installed";
      installBtn.disabled = true;
      installBtn.classList.remove("btn--primary");
      if (installDesc) {
        installDesc.textContent = "Limina is running as an installed home-screen web app.";
      }
      return;
    }

    installBtn.disabled = false;
    installBtn.classList.add("btn--primary");
    installBtn.textContent = deferredInstallPrompt ? "Install App" : "Add to Home";
  }

  function initPwaInstall() {
    const installBtn = document.getElementById("install-pwa-btn");

    // Register lightweight service worker over HTTPS / localhost so Chromium fires beforeinstallprompt
    if (
      "serviceWorker" in navigator &&
      window.isSecureContext &&
      window.location.protocol !== "file:"
    ) {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          swRegistration = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            flagUpdateAvailable({ version: "new build", build: `sw-wait-${Date.now()}` });
          }
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                flagUpdateAvailable({ version: "new build", build: `sw-${Date.now()}` });
              }
            });
          });
        })
        .catch(() => {
          // Non-fatal if service worker registration is blocked
        });
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButtonUI();
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      updateInstallButtonUI();
      toast("Limina saved to your home screen!", { type: "success" });
    });

    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (isStandaloneApp()) {
          toast("Limina is already installed on your home screen.", { type: "info" });
          return;
        }

        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          try {
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === "accepted") {
              toast("Installing Limina to your home screen...", { type: "success" });
            }
          } catch {
            // Fall through
          }
          deferredInstallPrompt = null;
          updateInstallButtonUI();
          return;
        }

        // Highlight the matching mobile platform instructions inside the install modal
        const ua = navigator.userAgent || "";
        const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1);
        const iosBox = document.getElementById("install-steps-ios");
        const androidBox = document.getElementById("install-steps-android");
        if (iosBox) iosBox.classList.toggle("is-recommended", isIOS);
        if (androidBox) androidBox.classList.toggle("is-recommended", !isIOS);

        modal.open("install-pwa-modal");
      });
    }

    updateInstallButtonUI();
  }

  // =========================================================================
  // ☆ 6.6 App Version & Update Checker (version.json + Service Worker)
  // =========================================================================
  let swRegistration = null;
  let pendingUpdateInfo = null;
  let lastNotifiedBuild = null;
  let lastUpdateCheckAt = 0;

  function renderUpdateUI(checking = false) {
    const statusEl = document.getElementById("pref-update-status");
    const btnEl = document.getElementById("pref-update-btn");
    const dotEl = document.getElementById("settings-update-dot");

    if (dotEl) {
      dotEl.hidden = !pendingUpdateInfo;
    }

    if (checking) {
      if (statusEl) statusEl.textContent = "Checking for updates...";
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "Checking";
      }
      return;
    }

    if (pendingUpdateInfo) {
      const nextLabel = pendingUpdateInfo.version
        ? pendingUpdateInfo.version.startsWith("v")
          ? pendingUpdateInfo.version
          : `v${pendingUpdateInfo.version}`
        : "New version";
      if (statusEl) {
        statusEl.textContent = `Update ready (${nextLabel}) • Tap to reload`;
      }
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "Update";
        btnEl.classList.add("btn--primary");
      }
    } else {
      if (statusEl) {
        statusEl.textContent = `v${APP_CONFIG.version} • Up to date`;
      }
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "Check";
        btnEl.classList.remove("btn--primary");
      }
    }
  }

  function flagUpdateAvailable(remoteInfo, forceToast = false) {
    pendingUpdateInfo = remoteInfo || { version: "new", build: String(Date.now()) };
    renderUpdateUI(false);

    const buildKey = pendingUpdateInfo.build || pendingUpdateInfo.version;
    if (forceToast || buildKey !== lastNotifiedBuild) {
      lastNotifiedBuild = buildKey;
      const verTag =
        pendingUpdateInfo.version && pendingUpdateInfo.version !== "new build"
          ? ` (${pendingUpdateInfo.version.startsWith("v") ? pendingUpdateInfo.version : `v${pendingUpdateInfo.version}`})`
          : "";
      toast(`Update available${verTag} — Settings › Update`, {
        type: "warning",
        duration: 6000,
        action: {
          label: "Settings",
          onClick: () => {
            setActiveTab("settings");
            window.setTimeout(() => {
              const row = document.getElementById("pref-update-row");
              if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 60);
          }
        }
      });
    }
  }

  async function checkForAppUpdate(options = {}) {
    const { manual = false } = options;
    if (window.location.protocol === "file:") {
      if (manual) toast("Update checks require HTTP/HTTPS hosting.", { type: "info" });
      return false;
    }

    if (navigator.onLine === false) {
      renderUpdateUI(false);
      if (manual) {
        toast("You're offline — connect to check for updates.", { type: "info", duration: 2600 });
      }
      return false;
    }

    const now = Date.now();
    if (!manual && now - lastUpdateCheckAt < 60000) return Boolean(pendingUpdateInfo);
    lastUpdateCheckAt = now;

    if (manual) renderUpdateUI(true);

    try {
      const resp = await fetch(`./version.json?t=${now}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const remote = await resp.json();

      const hasNewVersion =
        (remote.version && remote.version !== APP_CONFIG.version) ||
        (remote.build && remote.build !== APP_CONFIG.build);

      if (hasNewVersion) {
        // Quietly precache the new offline shell into waiting SW (never forces takeover)
        if (swRegistration && typeof swRegistration.update === "function") {
          swRegistration.update().catch(() => { });
        }
        flagUpdateAvailable(remote, manual);
        return true;
      }

      if (manual && swRegistration && typeof swRegistration.update === "function") {
        swRegistration.update().catch(() => { });
      }

      pendingUpdateInfo = null;
      renderUpdateUI(false);
      if (manual) {
        toast(`Limina v${APP_CONFIG.version} is up to date.`, { type: "success", duration: 2400 });
      }
      return false;
    } catch {
      renderUpdateUI(false);
      if (manual) {
        toast("Couldn't reach update server right now.", { type: "warning", duration: 2600 });
      }
      return false;
    }
  }

  function waitForWaitingWorker(reg, timeoutMs = 2500) {
    if (!reg) return Promise.resolve(null);
    if (reg.waiting) return Promise.resolve(reg.waiting);

    return new Promise((resolve) => {
      let settled = false;
      const done = (worker) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(worker || null);
      };
      const timer = window.setTimeout(() => done(reg.waiting || null), timeoutMs);

      const watchInstalling = (worker) => {
        if (!worker) return;
        if (worker.state === "installed") {
          done(reg.waiting || worker);
          return;
        }
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed") {
            done(reg.waiting || worker);
          } else if (worker.state === "redundant") {
            done(reg.waiting || null);
          }
        });
      };

      reg.addEventListener("updatefound", () => watchInstalling(reg.installing), { once: true });

      if (reg.installing) {
        watchInstalling(reg.installing);
      } else if (typeof reg.update === "function") {
        reg.update()
          .then(() => {
            if (reg.waiting) done(reg.waiting);
            else if (reg.installing) watchInstalling(reg.installing);
          })
          .catch(() => done(null));
      } else {
        done(null);
      }
    });
  }

  async function applyAppUpdate() {
    if (navigator.onLine === false) {
      toast("Connect to the internet to download the update.", { type: "warning", duration: 2800 });
      return;
    }

    const btnEl = document.getElementById("pref-update-btn");
    const statusEl = document.getElementById("pref-update-status");
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "Updating...";
    }
    if (statusEl) statusEl.textContent = "Downloading & activating latest build...";

    // Cleanly release hardware camera tracks & pause WebGL before reloading (prevents iOS WebKit freezes)
    try {
      if (window.LiminaCamera && typeof window.LiminaCamera.stopCamera === "function") {
        window.LiminaCamera.stopCamera();
      }
    } catch {
      // Proceed even if camera is idle
    }

    try {
      const waiting = await waitForWaitingWorker(swRegistration, 2500);
      if (waiting) {
        // Activate the already-precached waiting SW and wait briefly for controller handoff
        await new Promise((resolve) => {
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 1200);
          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.addEventListener("controllerchange", finish, { once: true });
          }
          waiting.postMessage({ type: "SKIP_WAITING" });
        });
      } else {
        // Fallback when no waiting SW exists: clear caches & prime fresh HTML (capped at 1.5s)
        const fallbackPrep = (async () => {
          if ("caches" in window) {
            const keys = await window.caches.keys();
            await Promise.all(keys.map((k) => window.caches.delete(k)));
          }
          await fetch("./", { cache: "reload" });
        })().catch(() => { });
        await Promise.race([fallbackPrep, new Promise((r) => window.setTimeout(r, 1500))]);
      }
    } catch {
      // Reload regardless so user is never stuck
    }

    window.location.reload();
  }

  function initUpdateChecker() {
    // Strip transient ?_u cache-buster query param after an update reload
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("_u")) {
        url.searchParams.delete("_u");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore URL errors
    }

    const updateBtn = document.getElementById("pref-update-btn");
    if (updateBtn) {
      updateBtn.addEventListener("click", () => {
        if (pendingUpdateInfo) {
          applyAppUpdate();
        } else {
          checkForAppUpdate({ manual: true });
        }
      });
    }

    const simUpdateBtn = document.getElementById("dev-sim-update-btn");
    if (simUpdateBtn) {
      simUpdateBtn.addEventListener("click", () => {
        if (!isDevUnlocked()) {
          requestDevAccess("panel");
          return;
        }
        flagUpdateAvailable({ version: "1.2.0-preview", build: `sim-${Date.now()}` }, true);
      });
    }

    renderUpdateUI(false);

    // Check shortly after startup (keeps initial camera boot snappy)
    window.setTimeout(() => checkForAppUpdate({ manual: false }), 1500);

    // Re-check when returning to the PWA from background (essential for iOS)
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkForAppUpdate({ manual: false });
      }
    });
  }

  // =========================================================================
  // ☆ 6.75 Portrait UI Orientation Lock (Native Lock + Counter-Rotation)
  // Prevents the mobile UI from rotating when the user tilts their phone
  // sideways, while keeping the live WebGL camera upright & recording in
  // true widescreen landscape.
  // =========================================================================
  function getScreenOrientationAngle() {
    if (
      window.screen &&
      window.screen.orientation &&
      typeof window.screen.orientation.angle === "number"
    ) {
      return window.screen.orientation.angle;
    }
    if (typeof window.orientation === "number") {
      return window.orientation;
    }
    return window.innerWidth > window.innerHeight ? 90 : 0;
  }

  function tryNativeOrientationLock() {
    if (!window.screen || !window.screen.orientation) return;
    try {
      if (state.lockUIOrientation && typeof window.screen.orientation.lock === "function") {
        const res = window.screen.orientation.lock("portrait-primary");
        if (res && typeof res.catch === "function") res.catch(() => { });
      } else if (!state.lockUIOrientation && typeof window.screen.orientation.unlock === "function") {
        window.screen.orientation.unlock();
      }
    } catch {
      // iOS Safari and non-fullscreen browser tabs ignore native lock;
      // counter-rotation fallback handles those automatically.
    }
  }

  function applyOrientationLock(envOverride) {
    const env = envOverride || detectDeviceEnvironment();
    const isLandscapeViewport = window.innerWidth > window.innerHeight;
    const shouldCounterRotate =
      state.lockUIOrientation &&
      env.isMobile &&
      !state.desktopPreviewActive &&
      isLandscapeViewport;

    document.body.classList.remove("ui-lock-active", "ui-lock-ccw", "ui-lock-cw");

    if (shouldCounterRotate) {
      // Snap rotated shell dimensions to even integers to avoid subpixel blur on iOS WebKit
      const evenH = Math.floor(window.innerWidth / 2) * 2;
      const evenW = Math.floor(window.innerHeight / 2) * 2;
      document.documentElement.style.setProperty("--ui-lock-w", `${evenW}px`);
      document.documentElement.style.setProperty("--ui-lock-h", `${evenH}px`);

      const angle = getScreenOrientationAngle();
      // angle === 90: tilted counterclockwise (top/notch on left) -> rotate UI -90deg
      // angle === 270 / -90: tilted clockwise (top/notch on right) -> rotate UI +90deg
      const isClockwise = angle === 270 || angle === -90;
      document.body.classList.add("ui-lock-active", isClockwise ? "ui-lock-cw" : "ui-lock-ccw");
    } else {
      document.documentElement.style.removeProperty("--ui-lock-w");
      document.documentElement.style.removeProperty("--ui-lock-h");
    }

    const lockBtn = document.getElementById("pref-orientation-lock-btn");
    if (lockBtn) {
      lockBtn.textContent = state.lockUIOrientation ? "Locked" : "Free";
      lockBtn.setAttribute("aria-pressed", String(state.lockUIOrientation));
    }
  }

  function setOrientationLock(enabled, announce = false) {
    state.lockUIOrientation = Boolean(enabled);
    safeSetStorage(APP_CONFIG.orientationLockStorageKey, state.lockUIOrientation ? "1" : "0");
    tryNativeOrientationLock();
    applyOrientationLock();
    if (announce) {
      toast(
        state.lockUIOrientation
          ? "UI orientation locked — controls stay fixed when tilted."
          : "UI orientation unlocked — adaptive landscape layout active.",
        { type: "info", duration: 2400 }
      );
    }
  }

  function initOrientationLock() {
    const saved = safeGetStorage(APP_CONFIG.orientationLockStorageKey);
    if (saved === "0") {
      state.lockUIOrientation = false;
    } else if (saved === "1") {
      state.lockUIOrientation = true;
    } else {
      state.lockUIOrientation = APP_CONFIG.lockUIOrientationByDefault;
    }

    const lockBtn = document.getElementById("pref-orientation-lock-btn");
    if (lockBtn) {
      lockBtn.addEventListener("click", () => {
        setOrientationLock(!state.lockUIOrientation, true);
      });
    }

    tryNativeOrientationLock();
    // Retry native lock once on first touch for browsers requiring user activation
    document.addEventListener("pointerdown", tryNativeOrientationLock, { once: true, passive: true });
    applyOrientationLock();
  }

  // =========================================================================
  // ☆ 7. Public Helper Namespace & Bootstrap
  // =========================================================================
  const api = {
    config: APP_CONFIG,
    toast,
    modal,
    copyText,
    setTheme,
    toggleTheme,
    setTab: setActiveTab,
    setOrientationLock,
    checkDevice: evaluateDesktopGate,
    updates: {
      check: () => checkForAppUpdate({ manual: true }),
      apply: applyAppUpdate,
      getAvailable: () => pendingUpdateInfo
    },
    dev: {
      isUnlocked: isDevUnlocked,
      promptUnlock: requestDevAccess,
      lock: lockDevMode
    }
  };

  window.MHS = api;
  window.Limina = api;

  function initViewportSettle() {
    // On iOS Safari & standalone PWA cold launch, WebKit can briefly report a
    // clipped initial viewport height until the splash/toolbar finishes settling.
    // In standalone mode, CSS 100lvh fills the full physical screen from frame 0;
    // in mobile browser tabs, --app-vh tracks visualViewport.height dynamically.
    const isStandalone = () =>
      Boolean(
        window.navigator.standalone ||
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
      );

    let lastVh = 0;
    const settle = () => {
      if (isStandalone()) {
        document.documentElement.style.removeProperty("--app-vh");
      } else {
        const vvH = window.visualViewport ? Math.round(window.visualViewport.height) : 0;
        const h = vvH > 0 ? vvH : window.innerHeight;
        if (h > 0 && h !== lastVh) {
          lastVh = h;
          document.documentElement.style.setProperty("--app-vh", `${h}px`);
        }
      }
      if (state.activeTab === "camera" || state.activeTab === "fx") {
        window.scrollTo(0, 0);
      }
      applyOrientationLock();
    };

    settle();
    window.requestAnimationFrame(() => {
      settle();
      window.requestAnimationFrame(settle);
    });
    window.setTimeout(settle, 120);
    window.setTimeout(settle, 350);
    window.setTimeout(settle, 650);
    window.addEventListener("pageshow", settle);
    window.addEventListener("resize", settle, { passive: true });
    window.addEventListener("orientationchange", () => window.setTimeout(settle, 120), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", settle);
      window.visualViewport.addEventListener("scroll", settle);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initThemeToggle();
    initNavigation();
    initUIHelpers();
    initPwaInstall();
    initUpdateChecker();
    initOrientationLock();
    initViewportSettle();
    initDevLock();
    initDesktopGateControls();
  });
})();
