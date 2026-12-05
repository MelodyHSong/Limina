# Audio FX & Studio Tools

Limina pairs its 29 WebGL shaders with a 100% offline Web Audio engine and tactile camcorder studio utilities — all processed locally with zero external audio files.

---

## Optional Preset Audio FX & Procedural Ambient

By default, **Audio FX is Off** so normal voice recordings remain clean. Cycle modes anytime via the right-rail **Audio FX** button in the viewfinder or inside **Settings**:

| Mode | Microphone Processing | Procedural Ambient Bed |
| :--- | :--- | :--- |
| **FX Off** | Unprocessed clean microphone | Off |
| **Distort** | Per-preset EQ, bandpass, saturation, bit-crush, or cavern echo | Off |
| **Ambient** | Clean microphone | Synthesized preset ambient texture |
| **FX + Amb** | Per-preset DSP distortion | Synthesized preset ambient texture |

### How It Works
- **Zero External Audio Files**: `js/audio-fx.js` synthesizes every ambient texture live using Web Audio oscillators, filtered noise buffers, and modulation (e.g., 60 Hz fluorescent ballast hum for *Backrooms VHS*, cavern water resonance for *Poolrooms*, intercom buzz for *Sublevel CCTV*, RF static for *Signal Static*, 8-bit crunch for *Game Boy*, dreamy pads for *Dreamcore*).
- **Zero Speaker Feedback**: During recording, Audio FX routes strictly into the `MediaStreamDestination` feeding `MediaRecorder` — never back out to your phone's speakers.
- **FX Lab Audition**: Tap **Preview Sound** inside **FX Lab** to hear any shader's synthesized ambient soundscape and tune **Distortion Intensity** & **Ambient Mix Level** sliders in **Settings**.

---

## Burger Menu Studio Tools (`☰`)

Open the slide-over drawer (`☰`) from the Camera top bar for pro found-footage utilities:

1. **Darkroom // 3D Photo Lab**: Jump straight into `/darkroom/` with your saved Tapes hydrated in the Contact Sheet.
2. **Burn-In Camcorder Stamp & Era Dates**:
   - Bakes authentic retro OSD (`REC ●`, `PLAY ►`, `SP`, battery indicator, live timecode, and selectable era date) directly into captured PNGs and recorded MP4/WebM videos.
   - Available eras: **Real Date**, **1996 (Classic VHS)**, **1999 (Y2K Eve)**, **2004 (MiniDV / Flip Phone)**, and **ERR // ?? ?? ????**.
3. **Live Glitch Kick (`uGlitchKick`)**:
   - Trigger a 0.5-second VHS tracking tear & chroma burst paired with a synced Web Audio static crackle — great for dramatic cuts mid-recording (also toggleable via double-tap on the viewfinder).
4. **Self-Timer**: `Off`, `3s`, or `10s` hands-free countdown with visual on-screen timer before snapping a photo or starting video capture.
5. **Torch / Front Screen-Flash**: Engages the rear hardware LED flashlight (where supported) or flashes a bright warm front-screen fill when shooting with the selfie camera.
6. **3×3 Viewfinder Grid & Pinch-to-Zoom**: Classic rule-of-thirds composition guide plus smooth 2-finger pinch zoom (`1.0×`–`4.0×`) alongside the left-edge Vertical Zoom Bar.

---

## Persistent IndexedDB Tapes, Favorites (`★`) & Custom Looks

- **Persistent On-Device Tapes (`js/tapes-db.js`)**: Every snapshot (`PNG`) and video clip (`MP4` / `WebM`) is stored locally in IndexedDB so your tapes survive page reloads and Airplane Mode sessions. Each photo card includes a one-tap **`Darkroom`** button to open it straight in Darkroom // 3D, plus native **Share / Save** and storage usage readout.
- **Favorite Shaders (`★`)**: Star your go-to shaders in **FX Lab** to pin them to the front of the Camera Effects strip and filter by **Favorites**.
- **Saved Custom Looks**: Save any tuned slider + color-picker combination as a named reusable preset in **FX Lab** (stored in `localStorage`).
