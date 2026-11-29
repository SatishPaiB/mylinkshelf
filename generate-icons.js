/**
 * Generates MyLinkShelf PNG icons.
 * Design: indigo gradient rounded square, white oval ring (chain link) + white shelf bar.
 * Shapes are drawn with signed-distance-field anti-aliasing for crisp edges at every size.
 * Uses only Node.js built-ins — no npm dependencies.
 * Run: node generate-icons.js
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── CRC32 ─────────────────────────────────────────────────────────────────────
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32(n) {
  return Buffer.from([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  return Buffer.concat([u32(data.length), t, data, u32(crc32(Buffer.concat([t, data])))]);
}

// ── SDF helpers ───────────────────────────────────────────────────────────────

/**
 * Signed distance to a rounded rectangle.
 * Returns negative inside, 0 on edge, positive outside.
 */
function sdfRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.min(Math.max(dx, dy), 0) +
    Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2) - r;
}

/**
 * Approximate signed distance to an oval (ellipse) ring outline.
 * Accurate enough for modest eccentricities (rx/ry ≤ 2).
 */
function sdfOvalRing(px, py, cx, cy, rx, ry, strokeW) {
  const nx = (px - cx) / rx;
  const ny = (py - cy) / ry;
  const d = (Math.sqrt(nx * nx + ny * ny) - 1) * Math.min(rx, ry);
  return Math.abs(d) - strokeW * 0.5;
}

/**
 * Signed distance to a filled ellipse.
 */
function sdfEllipse(px, py, cx, cy, rx, ry) {
  const nx = (px - cx) / rx;
  const ny = (py - cy) / ry;
  return (Math.sqrt(nx * nx + ny * ny) - 1) * Math.min(rx, ry);
}

/** Anti-aliased coverage from an SDF value (0 = outside, 1 = inside). */
function cov(sdf) {
  return Math.max(0, Math.min(1, 0.5 - sdf));
}

// ── Icon renderer ─────────────────────────────────────────────────────────────

function makePng(size) {
  const S = size;

  // — Background (indigo gradient rounded square) —
  const bgCX = S * 0.5, bgCY = S * 0.5;
  const bgHW = S * 0.5 - 0.5, bgHH = S * 0.5 - 0.5;
  const bgR  = S * 0.1875;

  // — Subtle top glow (white ellipse, 7% opacity) —
  const glowCX = S * 0.5, glowCY = S * 0.165;
  const glowRX = S * 0.41, glowRY = S * 0.22;

  // — Oval ring (chain link) —
  const rCX = S * 0.5,  rCY = S * 0.406;
  const rRX = S * 0.3125, rRY = S * 0.203;
  const rW  = S * 0.109;

  // — Shelf bar —
  const sCX = S * 0.5,  sCY = S * 0.754;
  const sHW = S * 0.367, sHH = S * 0.065;
  const sR  = sHH * 0.9;

  // RGBA scanlines: 1 filter byte + 4 bytes per pixel
  const rowSize = 1 + S * 4;
  const raw = Buffer.alloc(rowSize * S, 0);

  for (let y = 0; y < S; y++) {
    const base = y * rowSize;
    raw[base] = 0x00; // filter: None

    for (let x = 0; x < S; x++) {
      const px = x + 0.5, py = y + 0.5; // sample at pixel centre

      const bgA = cov(sdfRoundedRect(px, py, bgCX, bgCY, bgHW, bgHH, bgR));
      if (bgA < 0.004) continue; // transparent corner — Buffer already zero

      // Gradient: indigo-600 (#4f46e5) → indigo-800 (#3730a3)
      const t = py / S;
      let r = (0x4f + (0x37 - 0x4f) * t) / 255;
      let g = (0x46 + (0x30 - 0x46) * t) / 255;
      let b = (0xe5 + (0xa3 - 0xe5) * t) / 255;

      // Top glow (white, 7%)
      const glowA = cov(sdfEllipse(px, py, glowCX, glowCY, glowRX, glowRY)) * 0.07;
      r += (1 - r) * glowA;
      g += (1 - g) * glowA;
      b += (1 - b) * glowA;

      // Ring (white)
      const ringA = cov(sdfOvalRing(px, py, rCX, rCY, rRX, rRY, rW));
      r += (1 - r) * ringA;
      g += (1 - g) * ringA;
      b += (1 - b) * ringA;

      // Shelf (white)
      const shelfA = cov(sdfRoundedRect(px, py, sCX, sCY, sHW, sHH, sR));
      r += (1 - r) * shelfA;
      g += (1 - g) * shelfA;
      b += (1 - b) * shelfA;

      const off = base + 1 + x * 4;
      raw[off]     = Math.round(r * 255);
      raw[off + 1] = Math.round(g * 255);
      raw[off + 2] = Math.round(b * 255);
      raw[off + 3] = Math.round(bgA * 255); // rounded corners via alpha
    }
  }

  // Build RGBA PNG (color type 6)
  const PNG_SIG  = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData = Buffer.concat([
    u32(S), u32(S),
    Buffer.from([8, 6, 0, 0, 0]), // 8-bit depth, RGBA, deflate, no filter, no interlace
  ]);

  return Buffer.concat([
    PNG_SIG,
    chunk('IHDR', ihdrData),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── Generate ──────────────────────────────────────────────────────────────────

const outDir = join(__dirname, 'src', 'assets', 'icons');
mkdirSync(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = makePng(size);
  const outPath = join(outDir, `icon-${size}.png`);
  writeFileSync(outPath, png);
  console.log(`Written: ${outPath} (${png.length} bytes)`);
}

console.log('Done.');
