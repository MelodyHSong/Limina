#!/usr/bin/env node
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (Node.js ESM)
// ☆ File Name: scripts/sync-passcode.mjs
// ☆ Date: 2026-11-30
// ☆
// ☆ Description: Reads the dev passcode from local .env,
// ☆              derives a salted stretched SHA-256 verifier,
// ☆              obfuscates the verifier bytes, and writes
// ☆              js/dev-lock.js without storing plaintext.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const envPath = path.join(rootDir, ".env");
const outPath = path.join(rootDir, "js", "dev-lock.js");

const ROUNDS = 2048;

function parseEnvPasscode(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing .env file at ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    // Supports both `PASS: value` and `PASS=value`
    const match = line.match(/^(?:DEV_)?PASS\s*[:=]\s*(.+)$/);
    if (match) {
      let val = match[1].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val.length > 0) return val;
    }
  }

  throw new Error("Could not find PASS entry in .env (expected `PASS: <code >` or `PASS=<code >`).");
}

function stretchedSha256(input, saltHex, rounds) {
  let buf = crypto
    .createHash("sha256")
    .update(`${saltHex}::${input}`, "utf8")
    .digest();

  for (let i = 1; i < rounds; i++) {
    buf = crypto
      .createHash("sha256")
      .update(buf)
      .update(saltHex, "utf8")
      .digest();
  }
  return buf;
}

function xorBytes(dataBuf, maskBuf) {
  const out = new Uint8Array(dataBuf.length);
  for (let i = 0; i < dataBuf.length; i++) {
    out[i] = dataBuf[i] ^ maskBuf[i % maskBuf.length];
  }
  return out;
}

function toHexChunks(bytes, chunkSize = 8) {
  const hex = Buffer.from(bytes).toString("hex");
  const chunks = [];
  for (let i = 0; i < hex.length; i += chunkSize) {
    chunks.push(hex.slice(i, i + chunkSize));
  }
  return chunks;
}

const passcode = parseEnvPasscode(envPath);
const saltBuf = crypto.randomBytes(16);
const maskBuf = crypto.randomBytes(16);
const saltHex = saltBuf.toString("hex");
const digestBuf = stretchedSha256(passcode, saltHex, ROUNDS);

const obfSalt = toHexChunks(xorBytes(saltBuf, maskBuf), 8);
const obfDigest = toHexChunks(xorBytes(digestBuf, maskBuf), 8);
const maskChunks = toHexChunks(maskBuf, 8);

const output = `// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+)
// ☆ File Name: js/dev-lock.js
// ☆
// ☆ Description: Auto-generated obfuscated developer passcode
// ☆              verifier (salted, stretched SHA-256).
// ☆              Plaintext lives ONLY in local .env (gitignored).
// ☆              Regenerate via: node scripts/sync-passcode.mjs
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  // Obfuscated verifier payload (no plaintext secret stored)
  const _k = ${JSON.stringify(maskChunks)};
  const _s = ${JSON.stringify(obfSalt)};
  const _d = ${JSON.stringify(obfDigest)};
  const _r = ${ROUNDS};

  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
  }

  function unmask(chunks, maskBytes) {
    const raw = hexToBytes(chunks.join(""));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] ^ maskBytes[i % maskBytes.length];
    }
    return out;
  }

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const enc = unescape(encodeURIComponent(str));
    const out = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) out[i] = enc.charCodeAt(i);
    return out;
  }

  function concatBytes(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // Zero-dependency SHA-256 (works in HTTPS, localhost, LAN HTTP & file://)
  const K256 = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256(msgBytes) {
    const bitLen = msgBytes.length * 8;
    const padLen = ((msgBytes.length + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(padLen);
    buf.set(msgBytes);
    buf[msgBytes.length] = 0x80;

    const view = new DataView(buf.buffer);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Uint32Array(64);

    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, h0, false);
    outView.setUint32(4, h1, false);
    outView.setUint32(8, h2, false);
    outView.setUint32(12, h3, false);
    outView.setUint32(16, h4, false);
    outView.setUint32(20, h5, false);
    outView.setUint32(24, h6, false);
    outView.setUint32(28, h7, false);
    return out;
  }

  function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a[i] ^ b[i];
    }
    return diff === 0;
  }

  function verify(candidate) {
    if (typeof candidate !== "string" || candidate.length === 0) return false;

    const maskBytes = hexToBytes(_k.join(""));
    const saltBytes = unmask(_s, maskBytes);
    const expected = unmask(_d, maskBytes);
    const saltHexBytes = utf8ToBytes(bytesToHex(saltBytes));

    let digest = sha256(utf8ToBytes(bytesToHex(saltBytes) + "::" + candidate));
    for (let i = 1; i < _r; i++) {
      digest = sha256(concatBytes(digest, saltHexBytes));
    }

    return constantTimeEqual(digest, expected);
  }

  window.LiminaDevLock = Object.freeze({ verify });
})();
`;

fs.writeFileSync(outPath, output, "utf8");
console.log("Synced obfuscated dev passcode verifier -> js/dev-lock.js");
