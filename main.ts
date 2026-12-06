// news-image-20261206 — a newspaper front page summing up the world news of
// Sunday 6 December 2026. Drawn entirely in code: a small raster canvas, a
// hand-built 5x7 bitmap font, simple drawn illustrations (no photos), and a
// hand-rolled PNG encoder. Standard library only, no network, deterministic.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// Colour helpers: colours are [r, g, b] triples.
// ---------------------------------------------------------------------------
type RGB = [number, number, number];

const PAPER: RGB = [247, 242, 231]; // newsprint cream
const INK: RGB = [24, 24, 22]; // near-black ink
const RED: RGB = [178, 34, 34]; // headline red
const DARKBLUE: RGB = [28, 52, 92];
const SKY: RGB = [135, 190, 220];
const SEA: RGB = [38, 84, 130];
const ORANGE: RGB = [232, 116, 24];
const FLAME: RGB = [244, 178, 36];
const GREY: RGB = [120, 118, 110];
const LIGHTGREY: RGB = [210, 206, 196];
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
const GREEN: RGB = [46, 110, 64];

// ---------------------------------------------------------------------------
// Canvas: a plain RGB framebuffer with filled shapes and a bitmap font.
// ---------------------------------------------------------------------------
class Canvas {
  readonly w: number;
  readonly h: number;
  private px: Uint8Array;

  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fillRect(0, 0, w, h, bg);
  }

  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }

  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c);
    }
  }

  // Horizontal line of given thickness.
  hline(x: number, y: number, w: number, t: number, c: RGB): void {
    this.fillRect(x, y, w, t, c);
  }

  vline(x: number, y: number, h: number, t: number, c: RGB): void {
    this.fillRect(x, y, t, h, c);
  }

  // Bresenham line, thickness 1 (drawn twice offset for thickness 2).
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
    let dx = Math.abs(x1 - x0);
    let dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.fillRect(x, y, t, t, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
      }
    }
  }

  // Filled triangle.
  triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minX = Math.floor(Math.min(x0, x1, x2));
    const maxX = Math.ceil(Math.max(x0, x1, x2));
    const minY = Math.floor(Math.min(y0, y1, y2));
    const maxY = Math.ceil(Math.max(y0, y1, y2));
    const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (d === 0) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
        const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
        const g = 1 - a - b;
        if (a >= 0 && b >= 0 && g >= 0) this.set(x, y, c);
      }
    }
  }

  // Outlined rectangle (border thickness t).
  rect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.fillRect(x, y, w, t, c);
    this.fillRect(x, y + h - t, w, t, c);
    this.fillRect(x, y, t, h, c);
    this.fillRect(x + w - t, y, t, h, c);
  }

  // Raw RGB bytes for the PNG encoder.
  bytes(): Uint8Array {
    return this.px;
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is 7 rows of 5 characters ('#' = ink).
// Uppercase letters, digits and common punctuation. Lowercase maps to the
// same capitals, which suits the all-caps newspaper style used here.
// ---------------------------------------------------------------------------
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "—": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function glyphFor(ch: string): string[] {
  const up = ch.toUpperCase();
  return GLYPHS[up] ?? GLYPHS["?"];
}

// Width of one character cell (glyph + 1px gap) at a given scale.
function charWidth(scale: number): number {
  return 6 * scale;
}

function textWidth(text: string, scale: number): number {
  return text.length * charWidth(scale) - scale;
}

function drawChar(cv: Canvas, ch: string, x: number, y: number, scale: number, c: RGB): void {
  const g = glyphFor(ch);
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (g[r][col] === "1") {
        cv.fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    drawChar(cv, ch, cx, y, scale, c);
    cx += charWidth(scale);
  }
}

function drawTextCentered(cv: Canvas, text: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(cv, text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, c);
}

// Word-wrap plain text to lines that fit maxWidth pixels at the given scale.
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth || cur === "") {
      cur = trial;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// Draw wrapped text; returns the y just below the last line.
function drawParagraph(
  cv: Canvas,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  scale: number,
  c: RGB,
  lineGap = 4,
): number {
  const lines = wrapText(text, maxWidth, scale);
  const lh = 7 * scale + lineGap;
  for (let i = 0; i < lines.length; i++) {
    drawText(cv, lines[i], x, y + i * lh, scale, c);
  }
  return y + lines.length * lh;
}

// ---------------------------------------------------------------------------
// Minimal PNG encoder: 8-bit RGB, no filtering, zlib-compressed IDAT.
// Deterministic: no timestamps, fixed compression level.
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(cv: Canvas): Buffer {
  const w = cv.w;
  const h = cv.h;
  const raw = Buffer.alloc(h * (1 + w * 3));
  const px = Buffer.from(cv.bytes());
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    px.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Drawn illustrations (all original, no photos). Each draws inside a box
// (x, y, w, h) and returns nothing.
// ---------------------------------------------------------------------------

// A small US flag waving over a courthouse colonnade: the Fort Hood story.
function drawFlagAndCourt(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.fillRect(x, y, w, h, SKY);
  // Sun.
  cv.circle(x + w - 34, y + 26, 16, FLAME);
  // Flag on a pole, left.
  const fx = x + 16;
  const fy = y + 14;
  const fw = 118;
  const fh = 62;
  cv.fillRect(fx - 4, fy - 8, 4, fh + 92, INK); // pole
  for (let s = 0; s < 7; s++) {
    const stripe: RGB = s % 2 === 0 ? RED : WHITE;
    cv.fillRect(fx, fy + s * 9, fw, 9, stripe);
  }
  cv.fillRect(fx, fy, 48, 36, DARKBLUE);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      cv.fillRect(fx + 6 + c * 11, fy + 6 + r * 11, 3, 3, WHITE);
    }
  }
  // Courthouse base and columns.
  const baseY = y + h - 46;
  cv.fillRect(x + 10, baseY, w - 20, 14, LIGHTGREY);
  cv.fillRect(x + 10, baseY + 14, w - 20, 6, GREY);
  cv.fillRect(x + 24, y + 96, w - 48, 8, GREY); // pediment base
  cv.triangle(x + 24, y + 96, x + w - 24, y + 96, x + w / 2, y + 74, LIGHTGREY);
  for (let i = 0; i < 5; i++) {
    const cx0 = x + 34 + i * ((w - 68) / 4);
    cv.fillRect(cx0, y + 104, 12, baseY - (y + 104), WHITE);
    cv.fillRect(cx0 - 3, y + 104, 18, 5, WHITE);
    cv.fillRect(cx0 - 3, baseY - 5, 18, 5, WHITE);
  }
  // A single rifle silhouette leaning by the steps, honour-guard style.
  cv.line(x + w - 30, baseY - 4, x + w - 14, baseY - 34, INK, 2);
  cv.line(x + w - 14, baseY - 34, x + w - 22, baseY - 30, INK, 2);
}

// Oil tanker on a burning sea: the Strait of Hormuz story.
function drawTanker(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.fillRect(x, y, w, h, SKY);
  cv.circle(x + w - 30, y + 22, 14, FLAME);
  // Smoke columns.
  for (let i = 0; i < 3; i++) {
    const sx = x + 40 + i * 52;
    cv.circle(sx, y + 26, 12, GREY);
    cv.circle(sx + 10, y + 14, 9, GREY);
  }
  // Tanker hull and deck.
  const hullY = y + h - 52;
  cv.fillRect(x + 18, hullY, w - 36, 26, [40, 40, 42]);
  cv.fillRect(x + 18, hullY - 12, w - 36, 12, [90, 30, 28]);
  cv.fillRect(x + w - 78, hullY - 34, 46, 22, WHITE);
  cv.fillRect(x + w - 70, hullY - 44, 8, 10, INK); // funnel
  // Flames licking from the deck.
  for (let i = 0; i < 4; i++) {
    const fx0 = x + 34 + i * 34;
    cv.triangle(fx0, hullY - 12, fx0 + 14, hullY - 12, fx0 + 7, hullY - 38, ORANGE);
    cv.triangle(fx0 + 4, hullY - 12, fx0 + 11, hullY - 12, fx0 + 7, hullY - 26, FLAME);
  }
  // Sea with waves.
  cv.fillRect(x, hullY + 26, w, h - (hullY + 26 - y), SEA);
  for (let i = 0; i < 5; i++) {
    cv.hline(x + 8 + i * 46, hullY + 34 + (i % 2) * 8, 30, 3, [150, 200, 235]);
  }
}

// A road tunnel mouth with fire inside: the China tunnel fire story.
function drawTunnelFire(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.fillRect(x, y, w, h, [96, 104, 96]); // hillside
  cv.triangle(x, y + h, x + 70, y + 10, x + 150, y + h, [70, 96, 58]);
  cv.triangle(x + w, y + h, x + w - 70, y + 14, x + w - 150, y + h, [70, 96, 58]);
  // Tunnel mouth: dark arch.
  const tx = x + 34;
  const tw = w - 68;
  const ty = y + 18;
  const th = h - 40;
  cv.fillRect(tx, ty, tw, th, [52, 50, 48]);
  cv.fillRect(tx, ty, tw, 10, [80, 78, 74]);
  cv.fillRect(tx, ty, 10, th, [80, 78, 74]);
  cv.fillRect(tx + tw - 10, ty, 10, th, [80, 78, 74]);
  // Flames inside the mouth.
  for (let i = 0; i < 4; i++) {
    const fx0 = tx + 16 + i * ((tw - 32) / 4);
    cv.triangle(fx0, ty + th, fx0 + 22, ty + th, fx0 + 11, ty + th - 46, ORANGE);
    cv.triangle(fx0 + 5, ty + th, fx0 + 17, ty + th, fx0 + 11, ty + th - 28, FLAME);
  }
  // Smoke rolling out.
  cv.circle(tx + tw / 2 - 20, ty + 8, 10, GREY);
  cv.circle(tx + tw / 2 + 8, ty + 2, 8, LIGHTGREY);
  // Road.
  cv.fillRect(x, y + h - 22, w, 22, [58, 58, 58]);
  cv.hline(x + 10, y + h - 12, 26, 4, FLAME);
  cv.hline(x + w / 2 - 13, y + h - 12, 26, 4, WHITE);
  cv.hline(x + w - 36, y + h - 12, 26, 4, FLAME);
}

// Factory with smokestacks and a drone strike burst: the Ukraine story.
function drawPlantStrike(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.fillRect(x, y, w, h, [214, 196, 168]); // dusk sky
  cv.circle(x + 30, y + 24, 14, FLAME);
  // Factory halls (kept inside the box: hall tops no higher than y + 8).
  const baseY = y + h - 26;
  cv.fillRect(x + 14, baseY - 34, 90, 34, [96, 92, 88]);
  cv.triangle(x + 14, baseY - 34, x + 104, baseY - 34, x + 59, baseY - 46, [120, 116, 110]);
  cv.fillRect(x + 116, baseY - 24, 76, 24, [80, 76, 72]);
  // Smokestacks.
  cv.fillRect(x + 200, baseY - 40, 16, 40, [70, 66, 62]);
  cv.fillRect(x + 226, baseY - 34, 14, 34, [70, 66, 62]);
  cv.circle(x + 208, baseY - 46, 7, GREY);
  cv.circle(x + 233, baseY - 40, 6, LIGHTGREY);
  // Windows lit.
  for (let i = 0; i < 4; i++) {
    cv.fillRect(x + 26 + i * 20, baseY - 20, 10, 12, FLAME);
  }
  // Explosion burst above the plant.
  const ex = x + w - 78;
  const ey = y + 40;
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    const x2 = ex + Math.round(Math.cos(ang) * 30);
    const y2 = ey + Math.round(Math.sin(ang) * 30);
    cv.line(ex, ey, x2, y2, ORANGE, 3);
  }
  cv.circle(ex, ey, 14, FLAME);
  cv.circle(ex, ey, 7, [255, 240, 180]);
  // Small drone silhouette, in the sky above the second hall.
  cv.line(x + 130, y + 14, x + 150, y + 14, INK, 2);
  cv.line(x + 140, y + 10, x + 140, y + 18, INK, 2);
  cv.circle(x + 130, y + 14, 3, INK);
  cv.circle(x + 150, y + 14, 3, INK);
  // Ground.
  cv.fillRect(x, baseY, w, h - (baseY - y), [88, 84, 70]);
}

// Tents in rain under storm clouds: the Gaza story.
function drawStormTents(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.fillRect(x, y, w, h, [168, 178, 186]); // grey storm sky
  // Storm clouds.
  cv.circle(x + 44, y + 22, 18, [96, 100, 106]);
  cv.circle(x + 70, y + 16, 22, [110, 114, 120]);
  cv.circle(x + w - 60, y + 20, 20, [96, 100, 106]);
  cv.circle(x + w - 92, y + 14, 16, [110, 114, 120]);
  // Rain streaks.
  for (let i = 0; i < 12; i++) {
    const rx = x + 14 + i * 24;
    const ry = y + 44 + (i % 3) * 12;
    cv.line(rx, ry, rx - 5, ry + 14, [70, 96, 128], 2);
  }
  // Row of tents.
  const baseY = y + h - 18;
  for (let i = 0; i < 4; i++) {
    const tx0 = x + 12 + i * ((w - 24) / 4);
    const tw = (w - 24) / 4 - 10;
    cv.triangle(tx0, baseY, tx0 + tw, baseY, tx0 + tw / 2, baseY - 44, [226, 214, 188]);
    cv.triangle(tx0 + tw * 0.3, baseY, tx0 + tw * 0.7, baseY, tx0 + tw / 2, baseY - 44, [196, 182, 152]);
    cv.fillRect(tx0 + tw / 2 - 6, baseY - 16, 12, 16, INK);
  }
  // Flooded ground.
  cv.fillRect(x, baseY, w, 18, [90, 120, 150]);
  cv.hline(x + 16, baseY + 8, 34, 3, [190, 215, 235]);
  cv.hline(x + w - 60, baseY + 9, 30, 3, [190, 215, 235]);
}

// ---------------------------------------------------------------------------
// Page layout: a newspaper front page, 1024 x 1024.
// ---------------------------------------------------------------------------
const W = 1024;
const H = 1024;
const MARGIN = 28;
const CONTENT_W = W - MARGIN * 2;

function buildPage(): Canvas {
  const cv = new Canvas(W, H, PAPER);

  // ---- Masthead ------------------------------------------------------------
  drawTextCentered(cv, "THE WORLD TODAY", W / 2, 34, 7, INK);
  cv.hline(MARGIN, 118, CONTENT_W, 4, INK);
  drawTextCentered(cv, "SUNDAY 6 DECEMBER 2026", W / 2, 132, 3, RED);
  drawTextCentered(
    cv,
    "THE DAY'S WORLD NEWS IN ONE PAGE",
    W / 2,
    158,
    2,
    INK,
  );
  cv.hline(MARGIN, 188, CONTENT_W, 2, INK);

  // ---- Lead story: Fort Hood ----------------------------------------------
  const leadY = 204;
  const leadH = 252;
  const leadTextW = 600;
  const leadArtX = MARGIN + leadTextW + 16;
  const leadArtW = CONTENT_W - leadTextW - 16;
  drawText(cv, "UNITED STATES", MARGIN, leadY, 2, RED);
  const headline = "U.S. MILITARY EXECUTES FORT HOOD GUNMAN BY FIRING SQUAD";
  drawParagraph(cv, headline, MARGIN, leadY + 24, leadTextW, 4, INK, 6);
  const leadBody =
    "FIRST U.S. MILITARY EXECUTION IN 65 YEARS, AND THE FIRST BY FIRING SQUAD " +
    "SINCE WORLD WAR II. NIDAL HASAN, 56, WAS PRONOUNCED DEAD AT FORT HOOD, " +
    "TEXAS, 17 YEARS AFTER HE KILLED 13 PEOPLE THERE IN 2009. " +
    "PRESIDENT TRUMP CALLED IT AN ACT OF JUSTICE.";
  drawParagraph(cv, leadBody, MARGIN, leadY + 138, leadTextW, 2, INK, 5);
  cv.rect(leadArtX, leadY, leadArtW, leadH, 2, INK);
  drawFlagAndCourt(cv, leadArtX + 2, leadY + 2, leadArtW - 4, leadH - 4);
  drawTextCentered(cv, "FORT HOOD, TEXAS", leadArtX + leadArtW / 2, leadY + leadH - 22, 2, INK);
  cv.hline(MARGIN, leadY + leadH + 12, CONTENT_W, 2, INK);

  // ---- Second row: Hormuz (left) and China tunnel fire (right) ------------
  const row2Y = leadY + leadH + 28;
  const row2H = 218;
  const halfW = Math.floor((CONTENT_W - 20) / 2);
  const rightX = MARGIN + halfW + 20;

  // Hormuz.
  drawText(cv, "MIDDLE EAST", MARGIN, row2Y, 2, RED);
  drawParagraph(
    cv,
    "FIRES ABOARD FIVE TANKERS IN STRAIT OF HORMUZ",
    MARGIN,
    row2Y + 22,
    halfW,
    3,
    INK,
    4,
  );
  const hormuzArtY = row2Y + 22 + 3 * (7 * 3 + 4);
  cv.rect(MARGIN, hormuzArtY, halfW, 84, 2, INK);
  drawTanker(cv, MARGIN + 2, hormuzArtY + 2, halfW - 4, 80);
  drawParagraph(
    cv,
    "EXPLOSIONS AND FIRES HIT FIVE OIL TANKERS; A U.S. F-16 ALSO WENT DOWN.",
    MARGIN,
    hormuzArtY + 92,
    halfW,
    2,
    INK,
    4,
  );

  // China tunnel fire.
  drawText(cv, "CHINA", rightX, row2Y, 2, RED);
  drawParagraph(
    cv,
    "26 KILLED IN EXPRESSWAY TUNNEL FIRE",
    rightX,
    row2Y + 22,
    halfW,
    3,
    INK,
    4,
  );
  cv.rect(rightX, hormuzArtY, halfW, 84, 2, INK);
  drawTunnelFire(cv, rightX + 2, hormuzArtY + 2, halfW - 4, 80);
  drawParagraph(
    cv,
    "A BLAZE IN AN EXPRESSWAY TUNNEL IN EASTERN CHINA KILLED 26 PEOPLE.",
    rightX,
    hormuzArtY + 92,
    halfW,
    2,
    INK,
    4,
  );
  cv.hline(MARGIN, row2Y + row2H + 8, CONTENT_W, 2, INK);

  // ---- Third row: Ukraine (left) and Gaza storm (right) --------------------
  const row3Y = row2Y + row2H + 24;
  const row3H = 218;

  drawText(cv, "UKRAINE WAR", MARGIN, row3Y, 2, RED);
  drawParagraph(
    cv,
    "UKRAINE HITS RUSSIAN CHEMICAL PLANT",
    MARGIN,
    row3Y + 22,
    halfW,
    3,
    INK,
    4,
  );
  const row3ArtY = row3Y + 22 + 2 * (7 * 3 + 4) + 4;
  cv.rect(MARGIN, row3ArtY, halfW, 84, 2, INK);
  drawPlantStrike(cv, MARGIN + 2, row3ArtY + 2, halfW - 4, 80);
  drawParagraph(
    cv,
    "MISSILES AND DRONES STRUCK THE REDKINO PLANT IN TVER REGION OVERNIGHT. " +
      "KYIV SAYS IT MAKES CRUISE MISSILE FUEL.",
    MARGIN,
    row3ArtY + 92,
    halfW,
    2,
    INK,
    4,
  );

  drawText(cv, "GAZA", rightX, row3Y, 2, RED);
  drawParagraph(
    cv,
    "NEW STORM THREATENS GAZA'S TENT CAMPS",
    rightX,
    row3Y + 22,
    halfW,
    3,
    INK,
    4,
  );
  cv.rect(rightX, row3ArtY, halfW, 84, 2, INK);
  drawStormTents(cv, rightX + 2, row3ArtY + 2, halfW - 4, 80);
  drawParagraph(
    cv,
    "ANOTHER STORM BEARS DOWN AFTER EARLIER STORMS HIT 220,000 PEOPLE AND " +
      "DAMAGED 103,000 TENTS.",
    rightX,
    row3ArtY + 92,
    halfW,
    2,
    INK,
    4,
  );

  // ---- Bottom ticker: more of the day --------------------------------------
  const tickY = row3Y + row3H + 14;
  const tickH = 40;
  cv.fillRect(MARGIN, tickY, CONTENT_W, tickH, INK);
  drawText(
    cv,
    "ALSO TODAY:  BITCOIN BELOW $42,000  -  CHINA SATELLITE TEST  -  TRUMP SPEECH",
    MARGIN + 10,
    tickY + 13,
    2,
    WHITE,
  );

  // ---- Footer: the date, again, so the day is unmistakable -----------------
  drawTextCentered(
    cv,
    "ALL EVENTS REPORTED ON SUNDAY 6 DECEMBER 2026",
    W / 2,
    tickY + tickH + 6,
    2,
    RED,
  );

  return cv;
}

// ---------------------------------------------------------------------------
// Entrypoint: write /output/entry.png (or $MAKEFUN_OUTPUT_DIR/entry.png).
// ---------------------------------------------------------------------------
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG(buildPage());
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
