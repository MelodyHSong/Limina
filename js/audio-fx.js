// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / Web Audio API
// ☆ File Name: js/audio-fx.js
// ☆ Date: 2026-12-03
// ☆
// ☆ Description: Zero-dependency, 100% offline Web Audio API
// ☆              engine for Limina Found Footage Camera Studio.
// ☆              Provides per-preset microphone distortion / EQ /
// ☆              echo DSP and procedural background ambient
// ☆              soundscapes mixed directly into recorded videos
// ☆              (never routed to speakers during recording).
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  const AUDIO_PROFILES = {
    // LIMINAL & ANALOG HORROR
    backrooms: {
      name: "Fluorescent Hum + VHS Tape",
      mic: { hp: 130, lp: 4200, midFreq: 950, midGain: 2.5, midQ: 1.0, drive: 0.35, curve: "tape", echoTime: 0.065, echoFeedback: 0.16, echoWet: 0.1 },
      ambient: {
        baseGain: 0.24,
        noiseType: "pink",
        noiseGain: 0.24,
        noiseFilterType: "bandpass",
        noiseFreq: 1600,
        noiseQ: 0.8,
        tones: [
          { freq: 60, type: "sawtooth", gain: 0.11, lp: 420 },
          { freq: 120, type: "triangle", gain: 0.14 },
          { freq: 180, type: "sine", gain: 0.06 }
        ],
        lfoFreq: 0.35,
        lfoDepth: 0.08
      }
    },
    poolrooms: {
      name: "Tiled Cavern Echo + Water Air",
      mic: { hp: 110, lp: 3800, midFreq: 680, midGain: 3.0, midQ: 0.9, drive: 0.15, curve: "tape", echoTime: 0.165, echoFeedback: 0.42, echoWet: 0.38 },
      ambient: {
        baseGain: 0.26,
        noiseType: "pink",
        noiseGain: 0.45,
        noiseFilterType: "lowpass",
        noiseFreq: 620,
        noiseQ: 2.4,
        tones: [
          { freq: 65.4, type: "sine", gain: 0.12 },
          { freq: 130.8, type: "triangle", gain: 0.07, lp: 320 }
        ],
        lfoFreq: 0.18,
        lfoDepth: 0.22
      }
    },
    cctv: {
      name: "Security Intercom + 60Hz Buzz",
      mic: { hp: 340, lp: 2800, midFreq: 1450, midGain: 5.0, midQ: 1.4, drive: 0.52, curve: "grit", echoTime: 0.045, echoFeedback: 0.14, echoWet: 0.08 },
      ambient: {
        baseGain: 0.22,
        noiseType: "white",
        noiseGain: 0.22,
        noiseFilterType: "bandpass",
        noiseFreq: 2100,
        noiseQ: 1.4,
        tones: [
          { freq: 60, type: "sine", gain: 0.15 },
          { freq: 120, type: "sine", gain: 0.08 }
        ],
        lfoFreq: 0.5,
        lfoDepth: 0.06
      }
    },
    analoghorror: {
      name: "Dark VHS Dread + Sub-Drone",
      mic: { hp: 160, lp: 2600, midFreq: 800, midGain: 3.5, midQ: 1.1, drive: 0.72, curve: "fuzz", echoTime: 0.13, echoFeedback: 0.32, echoWet: 0.22 },
      ambient: {
        baseGain: 0.28,
        noiseType: "brown",
        noiseGain: 0.42,
        noiseFilterType: "bandpass",
        noiseFreq: 950,
        noiseQ: 0.7,
        tones: [
          { freq: 46, type: "sawtooth", gain: 0.12, lp: 180 },
          { freq: 48.5, type: "sine", gain: 0.13 },
          { freq: 92, type: "triangle", gain: 0.07, lp: 240 }
        ],
        lfoFreq: 0.14,
        lfoDepth: 0.18
      }
    },
    deadchannel: {
      name: "Broadcast RF Static Snow",
      mic: { hp: 320, lp: 3100, midFreq: 1800, midGain: 4.5, midQ: 1.2, drive: 0.75, curve: "fuzz", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.24,
        noiseType: "white",
        noiseGain: 0.55,
        noiseFilterType: "bandpass",
        noiseFreq: 1950,
        noiseQ: 0.75,
        tones: [
          { freq: 60, type: "sawtooth", gain: 0.08, lp: 260 }
        ],
        lfoFreq: 1.8,
        lfoDepth: 0.15
      }
    },
    bodycam: {
      name: "Clipped Lapel Mic + Wind Floor",
      mic: { hp: 220, lp: 4500, midFreq: 2100, midGain: 4.2, midQ: 1.1, drive: 0.58, curve: "grit", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.18,
        noiseType: "brown",
        noiseGain: 0.42,
        noiseFilterType: "lowpass",
        noiseFreq: 420,
        noiseQ: 0.8,
        tones: [],
        lfoFreq: 0.45,
        lfoDepth: 0.2
      }
    },

    // OPTICS & TACTICAL
    thermal: {
      name: "FLIR Sensor Floor + Comms EQ",
      mic: { hp: 300, lp: 3400, midFreq: 1650, midGain: 3.5, midQ: 1.3, drive: 0.35, curve: "grit", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.2,
        noiseType: "pink",
        noiseGain: 0.22,
        noiseFilterType: "bandpass",
        noiseFreq: 1400,
        noiseQ: 1.2,
        tones: [
          { freq: 100, type: "sine", gain: 0.11 },
          { freq: 200, type: "sine", gain: 0.05 }
        ],
        lfoFreq: 0.25,
        lfoDepth: 0.06
      }
    },
    nightvision: {
      name: "NVG Tube Whine + Tactical Mic",
      mic: { hp: 290, lp: 3600, midFreq: 1700, midGain: 3.8, midQ: 1.2, drive: 0.38, curve: "grit", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.2,
        noiseType: "white",
        noiseGain: 0.18,
        noiseFilterType: "bandpass",
        noiseFreq: 2600,
        noiseQ: 1.6,
        tones: [
          { freq: 118, type: "sine", gain: 0.08 },
          { freq: 2350, type: "sine", gain: 0.022 }
        ],
        lfoFreq: 0.4,
        lfoDepth: 0.05
      }
    },
    aerochrome: {
      name: "1970s 16mm Film Reel + Warm Tape",
      mic: { hp: 110, lp: 5200, midFreq: 750, midGain: 1.8, midQ: 0.9, drive: 0.28, curve: "tape", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.2,
        noiseType: "pink",
        noiseGain: 0.34,
        noiseFilterType: "bandpass",
        noiseFreq: 1100,
        noiseQ: 0.65,
        tones: [
          { freq: 54, type: "sine", gain: 0.07 }
        ],
        lfoFreq: 0.6,
        lfoDepth: 0.1
      }
    },
    wireframe: {
      name: "Vector Comb Echo + Synth Sub",
      mic: { hp: 180, lp: 6200, midFreq: 2200, midGain: 2.5, midQ: 1.4, drive: 0.22, curve: "crush", echoTime: 0.016, echoFeedback: 0.34, echoWet: 0.24 },
      ambient: {
        baseGain: 0.22,
        noiseType: "pink",
        noiseGain: 0.14,
        noiseFilterType: "bandpass",
        noiseFreq: 2400,
        noiseQ: 2.2,
        tones: [
          { freq: 82.4, type: "triangle", gain: 0.12, lp: 260 },
          { freq: 164.8, type: "sine", gain: 0.06 }
        ],
        lfoFreq: 0.22,
        lfoDepth: 0.12
      }
    },

    // RETRO HARDWARE
    gameboy: {
      name: "8-Bit Crunch + Handheld Hum",
      mic: { hp: 340, lp: 3000, midFreq: 1500, midGain: 4.0, midQ: 1.4, drive: 0.72, curve: "crush", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.18,
        noiseType: "white",
        noiseGain: 0.22,
        noiseFilterType: "bandpass",
        noiseFreq: 1800,
        noiseQ: 1.5,
        tones: [
          { freq: 128, type: "square", gain: 0.035, lp: 340 }
        ],
        lfoFreq: 0.8,
        lfoDepth: 0.06
      }
    },
    psx: {
      name: "Low-Bit 22kHz + Console Room",
      mic: { hp: 220, lp: 3600, midFreq: 1200, midGain: 2.5, midQ: 1.1, drive: 0.48, curve: "crush", echoTime: 0.055, echoFeedback: 0.15, echoWet: 0.1 },
      ambient: {
        baseGain: 0.19,
        noiseType: "pink",
        noiseGain: 0.28,
        noiseFilterType: "lowpass",
        noiseFreq: 1400,
        noiseQ: 1.0,
        tones: [
          { freq: 60, type: "sine", gain: 0.09 },
          { freq: 120, type: "sine", gain: 0.05 }
        ],
        lfoFreq: 0.3,
        lfoDepth: 0.08
      }
    },
    flipphone: {
      name: "2004 3GP Phone Mic + GSM Hiss",
      mic: { hp: 380, lp: 3100, midFreq: 1750, midGain: 5.2, midQ: 1.5, drive: 0.62, curve: "crush", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.18,
        noiseType: "white",
        noiseGain: 0.25,
        noiseFilterType: "bandpass",
        noiseFreq: 2000,
        noiseQ: 1.3,
        tones: [
          { freq: 217, type: "sawtooth", gain: 0.025, lp: 500 }
        ],
        lfoFreq: 1.1,
        lfoDepth: 0.14
      }
    },
    crt: {
      name: "Warm CRT Speaker + Tube Hum",
      mic: { hp: 150, lp: 4800, midFreq: 900, midGain: 2.2, midQ: 1.0, drive: 0.3, curve: "tape", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.21,
        noiseType: "pink",
        noiseGain: 0.26,
        noiseFilterType: "bandpass",
        noiseFreq: 2200,
        noiseQ: 1.0,
        tones: [
          { freq: 60, type: "sine", gain: 0.11 },
          { freq: 120, type: "triangle", gain: 0.08 }
        ],
        lfoFreq: 0.25,
        lfoDepth: 0.05
      }
    },
    ascii: {
      name: "Terminal Lo-Fi + Server Fan",
      mic: { hp: 260, lp: 3900, midFreq: 1550, midGain: 3.0, midQ: 1.2, drive: 0.42, curve: "crush", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.2,
        noiseType: "brown",
        noiseGain: 0.36,
        noiseFilterType: "bandpass",
        noiseFreq: 520,
        noiseQ: 0.9,
        tones: [
          { freq: 120, type: "sine", gain: 0.08 }
        ],
        lfoFreq: 0.2,
        lfoDepth: 0.05
      }
    },
    truebw: {
      name: "1-Bit Print Grit + Reel Hiss",
      mic: { hp: 260, lp: 3600, midFreq: 1350, midGain: 3.2, midQ: 1.2, drive: 0.55, curve: "grit", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.2,
        noiseType: "pink",
        noiseGain: 0.34,
        noiseFilterType: "bandpass",
        noiseFreq: 1700,
        noiseQ: 1.1,
        tones: [],
        lfoFreq: 0.7,
        lfoDepth: 0.1
      }
    },

    // AESTHETICS & INTERNET CULTURE
    dreamcore: {
      name: "Nostalgic Halo Echo + Air Pad",
      mic: { hp: 90, lp: 5800, midFreq: 600, midGain: 1.5, midQ: 0.8, drive: 0.14, curve: "tape", echoTime: 0.24, echoFeedback: 0.44, echoWet: 0.36 },
      ambient: {
        baseGain: 0.22,
        noiseType: "pink",
        noiseGain: 0.18,
        noiseFilterType: "lowpass",
        noiseFreq: 950,
        noiseQ: 0.9,
        tones: [
          { freq: 174.61, type: "sine", gain: 0.08 },
          { freq: 261.63, type: "triangle", gain: 0.055, lp: 650 },
          { freq: 329.63, type: "sine", gain: 0.04 }
        ],
        lfoFreq: 0.12,
        lfoDepth: 0.2
      }
    },
    frutigeraero: {
      name: "Glossy Air Sheen + Glass Pad",
      mic: { hp: 85, lp: 9000, midFreq: 3200, midGain: 2.8, midQ: 0.9, drive: 0.06, curve: "tape", echoTime: 0.14, echoFeedback: 0.24, echoWet: 0.18 },
      ambient: {
        baseGain: 0.2,
        noiseType: "pink",
        noiseGain: 0.22,
        noiseFilterType: "bandpass",
        noiseFreq: 1200,
        noiseQ: 1.4,
        tones: [
          { freq: 261.63, type: "sine", gain: 0.07 },
          { freq: 392.0, type: "sine", gain: 0.05 },
          { freq: 523.25, type: "sine", gain: 0.03 }
        ],
        lfoFreq: 0.16,
        lfoDepth: 0.18
      }
    },
    jiraikei: {
      name: "Velvet Tape + Midnight Room",
      mic: { hp: 110, lp: 4800, midFreq: 850, midGain: 2.0, midQ: 0.9, drive: 0.24, curve: "tape", echoTime: 0.11, echoFeedback: 0.24, echoWet: 0.16 },
      ambient: {
        baseGain: 0.21,
        noiseType: "brown",
        noiseGain: 0.36,
        noiseFilterType: "lowpass",
        noiseFreq: 760,
        noiseQ: 0.8,
        tones: [
          { freq: 110, type: "sine", gain: 0.07 },
          { freq: 164.81, type: "sine", gain: 0.04 }
        ],
        lfoFreq: 0.15,
        lfoDepth: 0.14
      }
    },
    vaporwave: {
      name: "Mallsoft Reverb + Sunset Drone",
      mic: { hp: 100, lp: 3800, midFreq: 700, midGain: 2.2, midQ: 0.9, drive: 0.26, curve: "tape", echoTime: 0.28, echoFeedback: 0.48, echoWet: 0.4 },
      ambient: {
        baseGain: 0.23,
        noiseType: "pink",
        noiseGain: 0.2,
        noiseFilterType: "lowpass",
        noiseFreq: 1100,
        noiseQ: 1.0,
        tones: [
          { freq: 130.81, type: "triangle", gain: 0.08, lp: 480 },
          { freq: 196.0, type: "sine", gain: 0.055 },
          { freq: 246.94, type: "sine", gain: 0.04 }
        ],
        lfoFreq: 0.11,
        lfoDepth: 0.22
      }
    },
    weirdcore: {
      name: "Uncanny Drift + Hollow Room",
      mic: { hp: 160, lp: 3600, midFreq: 1100, midGain: -3.5, midQ: 1.4, drive: 0.34, curve: "tape", echoTime: 0.095, echoFeedback: 0.36, echoWet: 0.26 },
      ambient: {
        baseGain: 0.22,
        noiseType: "pink",
        noiseGain: 0.24,
        noiseFilterType: "bandpass",
        noiseFreq: 850,
        noiseQ: 1.6,
        tones: [
          { freq: 73.42, type: "sine", gain: 0.1 },
          { freq: 74.9, type: "sine", gain: 0.09 }
        ],
        lfoFreq: 0.21,
        lfoDepth: 0.18
      }
    },
    y2kchrome: {
      name: "Y2K Camcorder Punch + Air Hum",
      mic: { hp: 140, lp: 6500, midFreq: 2600, midGain: 3.2, midQ: 1.1, drive: 0.25, curve: "grit", echoTime: 0.04, echoFeedback: 0.14, echoWet: 0.1 },
      ambient: {
        baseGain: 0.18,
        noiseType: "pink",
        noiseGain: 0.2,
        noiseFilterType: "bandpass",
        noiseFreq: 1800,
        noiseQ: 1.1,
        tones: [
          { freq: 110, type: "triangle", gain: 0.07, lp: 360 },
          { freq: 220, type: "sine", gain: 0.04 }
        ],
        lfoFreq: 0.35,
        lfoDepth: 0.1
      }
    },
    cyberpunk: {
      name: "Neon Rain Alley + Synth Sub",
      mic: { hp: 130, lp: 5800, midFreq: 2100, midGain: 3.0, midQ: 1.1, drive: 0.4, curve: "grit", echoTime: 0.085, echoFeedback: 0.26, echoWet: 0.18 },
      ambient: {
        baseGain: 0.24,
        noiseType: "pink",
        noiseGain: 0.32,
        noiseFilterType: "bandpass",
        noiseFreq: 1350,
        noiseQ: 0.8,
        tones: [
          { freq: 55, type: "sawtooth", gain: 0.12, lp: 200 },
          { freq: 110, type: "triangle", gain: 0.07, lp: 320 }
        ],
        lfoFreq: 0.18,
        lfoDepth: 0.16
      }
    },
    halftone: {
      name: "Indie Zine Tape + Studio Hiss",
      mic: { hp: 170, lp: 4600, midFreq: 1250, midGain: 2.2, midQ: 1.0, drive: 0.3, curve: "tape", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.18,
        noiseType: "pink",
        noiseGain: 0.3,
        noiseFilterType: "bandpass",
        noiseFreq: 1500,
        noiseQ: 0.9,
        tones: [],
        lfoFreq: 0.3,
        lfoDepth: 0.06
      }
    },
    solarize: {
      name: "Acid Tape Swirl + Warm Drone",
      mic: { hp: 120, lp: 5200, midFreq: 1400, midGain: 2.8, midQ: 1.3, drive: 0.36, curve: "tape", echoTime: 0.185, echoFeedback: 0.42, echoWet: 0.32 },
      ambient: {
        baseGain: 0.22,
        noiseType: "pink",
        noiseGain: 0.2,
        noiseFilterType: "bandpass",
        noiseFreq: 1100,
        noiseQ: 1.6,
        tones: [
          { freq: 98, type: "triangle", gain: 0.1, lp: 360 },
          { freq: 147, type: "sine", gain: 0.06 }
        ],
        lfoFreq: 0.28,
        lfoDepth: 0.24
      }
    },
    kaleidoscope: {
      name: "Mirrored Echo + Ethereal Pulse",
      mic: { hp: 110, lp: 5600, midFreq: 1000, midGain: 1.5, midQ: 1.0, drive: 0.16, curve: "tape", echoTime: 0.145, echoFeedback: 0.46, echoWet: 0.36 },
      ambient: {
        baseGain: 0.22,
        noiseType: "pink",
        noiseGain: 0.16,
        noiseFilterType: "lowpass",
        noiseFreq: 1000,
        noiseQ: 1.2,
        tones: [
          { freq: 146.83, type: "sine", gain: 0.09 },
          { freq: 220.0, type: "sine", gain: 0.06 }
        ],
        lfoFreq: 0.24,
        lfoDepth: 0.22
      }
    },
    monochrome: {
      name: "35mm Optical Track + Film Hiss",
      mic: { hp: 140, lp: 5000, midFreq: 1150, midGain: 2.2, midQ: 1.0, drive: 0.28, curve: "tape", echoTime: 0, echoFeedback: 0, echoWet: 0 },
      ambient: {
        baseGain: 0.19,
        noiseType: "pink",
        noiseGain: 0.32,
        noiseFilterType: "bandpass",
        noiseFreq: 1450,
        noiseQ: 0.85,
        tones: [],
        lfoFreq: 0.4,
        lfoDepth: 0.08
      }
    },
    duotone: {
      name: "Neo-Noir Tape + Low Room Tone",
      mic: { hp: 120, lp: 5400, midFreq: 950, midGain: 2.0, midQ: 1.0, drive: 0.26, curve: "tape", echoTime: 0.075, echoFeedback: 0.18, echoWet: 0.12 },
      ambient: {
        baseGain: 0.2,
        noiseType: "brown",
        noiseGain: 0.34,
        noiseFilterType: "lowpass",
        noiseFreq: 680,
        noiseQ: 0.9,
        tones: [
          { freq: 65.4, type: "sine", gain: 0.07 }
        ],
        lfoFreq: 0.18,
        lfoDepth: 0.1
      }
    },
    raw: {
      name: "Clean Unprocessed Audio",
      isBypass: true,
      mic: null,
      ambient: null
    }
  };

  let sharedCtx = null;
  let noiseBuffers = null;
  let shaperCurves = null;
  let activePreview = null;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new AudioCtx();
      noiseBuffers = null;
    }
    if (sharedCtx.state === "suspended") {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  }

  function unlock() {
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  function getNoiseBuffers(ctx) {
    if (noiseBuffers) return noiseBuffers;
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 3.0);

    const makeBuf = (fillFn) => {
      const buf = ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      fillFn(data, length);
      // Short 15ms crossfade at loop seam so looping is completely click-free
      const fade = Math.min(Math.floor(sampleRate * 0.015), Math.floor(length * 0.05));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[length - fade + i] = data[length - fade + i] * (1 - t) + data[i] * t;
      }
      return buf;
    };

    const white = makeBuf((d, len) => {
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    });

    const pink = makeBuf((d, len) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.085;
        b6 = w * 0.115926;
      }
    });

    const brown = makeBuf((d, len) => {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = Math.max(-1, Math.min(1, last * 2.8));
      }
    });

    noiseBuffers = { white, pink, brown };
    return noiseBuffers;
  }

  function makeCurve(kind, drive) {
    const n = 2048;
    const curve = new Float32Array(n);
    const amount = Math.max(0.01, drive);

    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      if (kind === "crush") {
        const steps = Math.max(4, Math.round(18 - amount * 13));
        const pre = Math.max(-1, Math.min(1, x * (1 + amount * 1.4)));
        curve[i] = Math.round(pre * steps) / steps;
      } else if (kind === "grit") {
        const k = 1 + amount * 14;
        curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
      } else if (kind === "fuzz") {
        const k = 1 + amount * 26;
        curve[i] = Math.tanh(x * k * 0.35);
      } else {
        // Warm soft analog tape saturation
        const k = 1 + amount * 5.5;
        curve[i] = Math.tanh(x * k) / Math.tanh(k);
      }
    }
    return curve;
  }

  function getCurve(kind, drive) {
    if (!shaperCurves) shaperCurves = {};
    const key = `${kind}:${drive.toFixed(2)}`;
    if (!shaperCurves[key]) {
      shaperCurves[key] = makeCurve(kind, drive);
    }
    return shaperCurves[key];
  }

  function getProfile(filterId) {
    return AUDIO_PROFILES[filterId] || AUDIO_PROFILES.raw;
  }

  function buildAmbientBranch(ctx, ambCfg, level, targetNode, cleanupList) {
    if (!ambCfg) return null;
    const safeLevel = Math.max(0, Math.min(1, Number(level) || 0));
    if (safeLevel <= 0.001) return null;

    const bus = ctx.createGain();
    bus.gain.value = (ambCfg.baseGain || 0.2) * safeLevel;

    // Subtle slow LFO breathing on the ambient bus so soundscapes feel alive
    if (ambCfg.lfoFreq && ambCfg.lfoDepth) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = ambCfg.lfoFreq;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = bus.gain.value * ambCfg.lfoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(bus.gain);
      lfo.start();
      cleanupList.push(() => {
        try { lfo.stop(); } catch { /* ignore */ }
        try { lfo.disconnect(); lfoGain.disconnect(); } catch { /* ignore */ }
      });
    }

    // Filtered procedural noise layer (hiss, water air, RF snow, room tone)
    if (ambCfg.noiseType && ambCfg.noiseGain > 0) {
      const bufs = getNoiseBuffers(ctx);
      const src = ctx.createBufferSource();
      src.buffer = bufs[ambCfg.noiseType] || bufs.pink;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = ambCfg.noiseFilterType || "bandpass";
      filter.frequency.value = ambCfg.noiseFreq || 1200;
      filter.Q.value = ambCfg.noiseQ || 1.0;

      const nGain = ctx.createGain();
      nGain.gain.value = ambCfg.noiseGain;

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(bus);
      src.start();

      cleanupList.push(() => {
        try { src.stop(); } catch { /* ignore */ }
        try { src.disconnect(); filter.disconnect(); nGain.disconnect(); } catch { /* ignore */ }
      });
    }

    // Procedural tonal layers (60Hz ballast hum, cavern drones, airy pads)
    if (Array.isArray(ambCfg.tones)) {
      for (const t of ambCfg.tones) {
        const osc = ctx.createOscillator();
        osc.type = t.type || "sine";
        osc.frequency.value = t.freq;

        let tail = osc;
        const localNodes = [osc];
        if (t.lp) {
          const lp = ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = t.lp;
          tail.connect(lp);
          tail = lp;
          localNodes.push(lp);
        }

        const tGain = ctx.createGain();
        tGain.gain.value = t.gain || 0.05;
        tail.connect(tGain);
        tGain.connect(bus);
        localNodes.push(tGain);
        osc.start();

        cleanupList.push(() => {
          try { osc.stop(); } catch { /* ignore */ }
          localNodes.forEach((n) => {
            try { n.disconnect(); } catch { /* ignore */ }
          });
        });
      }
    }

    bus.connect(targetNode);
    cleanupList.push(() => {
      try { bus.disconnect(); } catch { /* ignore */ }
    });
    return bus;
  }

  function buildMicBranch(ctx, micStream, micCfg, applyFx, distortionLevel, targetNode, cleanupList) {
    if (!micStream) return;
    const audioTracks = micStream.getAudioTracks();
    if (!audioTracks || audioTracks.length === 0) return;

    const micOnlyStream = new MediaStream(audioTracks);
    const source = ctx.createMediaStreamSource(micOnlyStream);
    const nodes = [source];

    const intensity = Math.max(0, Math.min(1, Number(distortionLevel)));
    if (!applyFx || !micCfg || intensity <= 0.01) {
      source.connect(targetNode);
      cleanupList.push(() => {
        try { source.disconnect(); } catch { /* ignore */ }
      });
      return;
    }

    let head = source;

    if (micCfg.hp) {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 30 + (micCfg.hp - 30) * intensity;
      head.connect(hp);
      head = hp;
      nodes.push(hp);
    }

    if (micCfg.lp) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 18000 - (18000 - micCfg.lp) * intensity;
      head.connect(lp);
      head = lp;
      nodes.push(lp);
    }

    if (micCfg.midFreq && micCfg.midGain) {
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = micCfg.midFreq;
      mid.gain.value = micCfg.midGain * intensity;
      mid.Q.value = micCfg.midQ || 1.0;
      head.connect(mid);
      head = mid;
      nodes.push(mid);
    }

    const scaledDrive = (micCfg.drive || 0) * (0.25 + 1.05 * intensity);
    if (scaledDrive > 0.02) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = getCurve(micCfg.curve || "tape", scaledDrive);
      shaper.oversample = "2x";
      head.connect(shaper);
      head = shaper;
      nodes.push(shaper);
    }

    // Optional feedback echo (Poolrooms cavern, Dreamcore/Vaporwave wash, Wireframe comb)
    const scaledWet = (micCfg.echoWet || 0) * intensity;
    if (micCfg.echoTime && micCfg.echoTime > 0 && scaledWet > 0.01) {
      const dryGain = ctx.createGain();
      dryGain.gain.value = 1.0;
      head.connect(dryGain);
      dryGain.connect(targetNode);

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = micCfg.echoTime;

      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = 2600;

      const fb = ctx.createGain();
      fb.gain.value = Math.min(0.62, micCfg.echoFeedback || 0.25);

      const wetGain = ctx.createGain();
      wetGain.gain.value = Math.min(0.65, scaledWet);

      head.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(wetGain);
      wetGain.connect(targetNode);

      nodes.push(dryGain, delay, damp, fb, wetGain);
    } else {
      head.connect(targetNode);
    }

    cleanupList.push(() => {
      nodes.forEach((n) => {
        try { n.disconnect(); } catch { /* ignore */ }
      });
    });
  }

  // Creates a processed MediaStreamTrack for MediaRecorder (never routed to speakers)
  function createRecordingAudio(micStream, filterId, options = {}) {
    const {
      micEnabled = true,
      fxEnabled = false,
      distortionLevel = 0.7,
      ambientEnabled = false,
      ambientLevel = 0.35
    } = options;

    stopPreview();

    const profile = getProfile(filterId);
    const shouldProcessFx = Boolean(fxEnabled && !profile.isBypass);
    const shouldPlayAmbient = Boolean(ambientEnabled && !profile.isBypass && profile.ambient);

    if (!shouldProcessFx && !shouldPlayAmbient) {
      return null;
    }

    const ctx = ensureContext();
    if (!ctx || typeof ctx.createMediaStreamDestination !== "function") {
      return null;
    }

    const cleanupList = [];
    const dest = ctx.createMediaStreamDestination();

    // Master peak-safety compressor so recorded audio never clips harshly
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    comp.connect(dest);
    cleanupList.push(() => {
      try { comp.disconnect(); } catch { /* ignore */ }
    });

    if (micEnabled && micStream) {
      buildMicBranch(ctx, micStream, profile.mic, shouldProcessFx, distortionLevel, comp, cleanupList);
    }

    if (shouldPlayAmbient) {
      buildAmbientBranch(ctx, profile.ambient, ambientLevel, comp, cleanupList);
    }

    const track = dest.stream.getAudioTracks()[0] || null;
    if (!track) {
      cleanupList.forEach((fn) => fn());
      return null;
    }

    return {
      track,
      profile,
      triggerGlitchBurst() {
        try {
          const now = ctx.currentTime;
          const bufs = getNoiseBuffers(ctx);
          const src = ctx.createBufferSource();
          src.buffer = bufs.white;
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(1900, now);
          bp.frequency.exponentialRampToValueAtTime(620, now + 0.36);
          bp.Q.value = 1.2;

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.001, now);
          env.gain.linearRampToValueAtTime(0.28, now + 0.025);
          env.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

          src.connect(bp);
          bp.connect(env);
          env.connect(comp);
          src.start(now);
          src.stop(now + 0.4);
          src.onended = () => {
            try { src.disconnect(); bp.disconnect(); env.disconnect(); } catch { /* ignore */ }
          };
        } catch {
          // Ignore transient glitch audio errors
        }
      },
      stop() {
        cleanupList.forEach((fn) => fn());
        try { track.stop(); } catch { /* ignore */ }
      }
    };
  }

  function stopPreview() {
    if (!activePreview) return;
    const prev = activePreview;
    activePreview = null;
    prev.stop();
  }

  function startPreviewAmbient(filterId, level = 0.35) {
    stopPreview();
    const profile = getProfile(filterId);
    if (!profile || profile.isBypass || !profile.ambient) {
      return false;
    }

    const ctx = ensureContext();
    if (!ctx) return false;

    const cleanupList = [];
    const master = ctx.createGain();
    const now = ctx.currentTime;
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(1.0, now + 0.18);
    master.connect(ctx.destination);

    const bus = buildAmbientBranch(ctx, profile.ambient, level, master, cleanupList);
    if (!bus) {
      try { master.disconnect(); } catch { /* ignore */ }
      return false;
    }

    const baseGain = profile.ambient.baseGain || 0.2;
    activePreview = {
      filterId,
      setLevel(nextLevel) {
        const clamped = Math.max(0, Math.min(1, Number(nextLevel) || 0));
        try {
          bus.gain.setTargetAtTime(baseGain * clamped, ctx.currentTime, 0.05);
        } catch { /* ignore */ }
      },
      stop() {
        try {
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(master.gain.value, t);
          master.gain.linearRampToValueAtTime(0.0001, t + 0.12);
        } catch { /* ignore */ }
        window.setTimeout(() => {
          cleanupList.forEach((fn) => fn());
          try { master.disconnect(); } catch { /* ignore */ }
        }, 150);
      }
    };
    return true;
  }

  function togglePreviewAmbient(filterId, level = 0.35) {
    if (activePreview && activePreview.filterId === filterId) {
      stopPreview();
      return false;
    }
    return startPreviewAmbient(filterId, level);
  }

  function updatePreviewLevel(level) {
    if (activePreview && typeof activePreview.setLevel === "function") {
      activePreview.setLevel(level);
    }
  }

  function isPreviewing(filterId) {
    if (!activePreview) return false;
    return filterId ? activePreview.filterId === filterId : true;
  }

  window.LiminaAudioFX = Object.freeze({
    profiles: Object.freeze(AUDIO_PROFILES),
    unlock,
    getProfile,
    createRecordingAudio,
    togglePreviewAmbient,
    updatePreviewLevel,
    stopPreview,
    isPreviewing
  });
})();
