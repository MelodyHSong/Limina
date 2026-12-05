## Summary

<!-- Describe what this pull request changes and why. -->

- Closes #

## Target Branch

> **Note:** Feature and bugfix PRs should target **`dev`**. Only verified release merges go into **`main`**.

- [ ] Targeting `dev`
- [ ] Release merge (`dev` -> `main`)

## Type of Change

- [ ] Bug fix (non-breaking fix)
- [ ] New feature (Live Camera, Darkroom // 3D, Audio FX, or PC Studio)
- [ ] New WebGL shader / 3D LUT preset
- [ ] UI / CSS polish (Tape Dark & Fluorescent Light themes)
- [ ] Documentation / Wiki / Repo maintenance

## Verification Checklist

- [ ] **Zero external dependencies**: Pure HTML5, CSS3, and vanilla ES6+ JS (no npm runtime packages or build steps).
- [ ] **100% On-Device & Offline-First**: No external uploads; works offline in Airplane Mode.
- [ ] **Mobile + PC Tested**: Checked on both mobile viewport (`~390x844`) and desktop (`~1440x900`), and in both **Tape Dark** and **Fluorescent Light** themes.
- [ ] **JavaScript & Markup Checked**: Ran `node --check` on modified `.js` files and verified balanced HTML tags, unique IDs, and CSS braces.
- [ ] **PWA Cache Synced** *(if cached assets changed)*: Incremented `?v=N` and `CACHE_NAME` in `sw.js`, `index.html`, `darkroom/index.html`, `js/main.js`, and `version.json`, keeping directory precache URLs (`"./"` and `"./darkroom/"`) intact for Cloudflare Pages / iOS Safari compatibility.
- [ ] **Secrets & Licensing**: `.env` is NOT committed; proprietary Limina branding/assets notice remains intact alongside the MIT source-code license.

## Screenshots / Recordings (if UI or Shader changed)

<!-- Drag and drop before/after screenshots or clips here. -->
