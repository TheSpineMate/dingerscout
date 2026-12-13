import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { writeBinary } from './fs-utf8.mjs';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeStr, dataBuf) {
  const typeBuf = Buffer.from(typeStr, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuf.length, 0);
  const crcInput = Buffer.concat([typeBuf, dataBuf]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px, py, hx, hy, r) {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

function sdCapsule(px, py, ax, ay, bx, by, radius) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h) - radius;
}

function sdTaperedBat(px, py, ax, ay, bx, by, rA, rB) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  const rad = rA + (rB - rA) * h;
  return Math.hypot(pax - bax * h, pay - bay * h) - rad;
}

function sampleLogoPixel(u, v, aaWidth) {
  const bgR = 9;
  const bgG = 13;
  const bgB = 22;

  const dShield = sdRoundedBox(u, v, 0.88, 0.88, 0.22);
  const shieldAlpha = 1 - smoothstep(-aaWidth, aaWidth, dShield);
  if (shieldAlpha <= 0.001) return [bgR, bgG, bgB, 255];

  const rad = clamp(Math.hypot(u + 0.25, v + 0.25) / 1.4, 0, 1);
  let r = Math.round(20 - rad * 11);
  let g = Math.round(31 - rad * 18);
  let b = Math.round(62 - rad * 36);

  // Subtle Royal Diamond Blue inner rim border (#3B82F6)
  const dBorder = Math.abs(dShield + 0.055) - 0.012;
  const borderMix = (1 - smoothstep(-aaWidth, aaWidth, dBorder)) * 0.34;
  r = Math.round(r * (1 - borderMix) + 59 * borderMix);
  g = Math.round(g * (1 - borderMix) + 130 * borderMix);
  b = Math.round(b * (1 - borderMix) + 246 * borderMix);

  // Subtle diamond outline in center-left background
  const rotU = (u + 0.04) * 0.7071 - (v + 0.02) * 0.7071;
  const rotV = (u + 0.04) * 0.7071 + (v + 0.02) * 0.7071;
  const dDiamond = Math.abs(sdRoundedBox(rotU, rotV, 0.36, 0.36, 0.05)) - 0.028;
  const diaMix = (1 - smoothstep(-aaWidth, aaWidth, dDiamond)) * 0.26;
  r = Math.round(r * (1 - diaMix) + 96 * diaMix);
  g = Math.round(g * (1 - diaMix) + 165 * diaMix);
  b = Math.round(b * (1 - diaMix) + 250 * diaMix);

  // Tapered baseball bat (handle bottom-left -> fat barrel top-right) + knob
  const dBarrel = sdTaperedBat(u, v, -0.38, 0.38, 0.36, -0.36, 0.052, 0.128);
  const dKnob = sdCapsule(u, v, -0.41, 0.35, -0.35, 0.41, 0.068);
  const dBat = Math.min(dBarrel, dKnob);

  const batMix = 1 - smoothstep(-aaWidth, aaWidth, dBat);
  if (batMix > 0) {
    const grad = clamp((v + 0.52) / 1.04, 0, 1);
    const mr = Math.round(96 + (29 - 96) * grad);
    const mg = Math.round(165 + (78 - 165) * grad);
    const mb = Math.round(250 + (216 - 250) * grad);
    r = Math.round(r * (1 - batMix) + mr * batMix);
    g = Math.round(g * (1 - batMix) + mg * batMix);
    b = Math.round(b * (1 - batMix) + mb * batMix);
  }

  // Crisp Emerald dinger baseball launched above the sweet spot (#10B981)
  const dBall = Math.hypot(u + 0.18, v + 0.22) - 0.115;
  const ballMix = 1 - smoothstep(-aaWidth, aaWidth, dBall);
  if (ballMix > 0) {
    r = Math.round(r * (1 - ballMix) + 16 * ballMix);
    g = Math.round(g * (1 - ballMix) + 185 * ballMix);
    b = Math.round(b * (1 - ballMix) + 129 * ballMix);
  }

  const outR = Math.round(bgR * (1 - shieldAlpha) + r * shieldAlpha);
  const outG = Math.round(bgG * (1 - shieldAlpha) + g * shieldAlpha);
  const outB = Math.round(bgB * (1 - shieldAlpha) + b * shieldAlpha);
  return [outR, outG, outB, 255];
}

export function renderLogoRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aaWidth = 2.2 / size;
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const [r, g, b, a] = sampleLogoPixel(u, v, aaWidth);
      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }
  return rgba;
}

export function renderOpaqueAvatarRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aaWidth = 2.2 / size;
  const bgR = 9;
  const bgG = 13;
  const bgB = 22;
  for (let y = 0; y < size; y++) {
    const v = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const [r, g, b, a] = sampleLogoPixel(u, v, aaWidth);
      const mix = a / 255;
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(bgR * (1 - mix) + r * mix);
      rgba[idx + 1] = Math.round(bgG * (1 - mix) + g * mix);
      rgba[idx + 2] = Math.round(bgB * (1 - mix) + b * mix);
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

export function encodePngRgba(width, height, rgbaBuf) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const rawScanlines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    rawScanlines[rowStart] = 0;
    rgbaBuf.copy(rawScanlines, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

export function encodeFaviconIco32(rgba32) {
  const width = 32;
  const height = 32;
  const xorSize = width * height * 4;
  const andRowBytes = 4;
  const andSize = andRowBytes * height;
  const bmpHeaderSize = 40;
  const imageByteSize = bmpHeaderSize + xorSize + andSize;

  const icoHeader = Buffer.alloc(6);
  icoHeader.writeUInt16LE(0, 0);
  icoHeader.writeUInt16LE(1, 2);
  icoHeader.writeUInt16LE(1, 4);

  const dirEntry = Buffer.alloc(16);
  dirEntry[0] = width;
  dirEntry[1] = height;
  dirEntry[2] = 0;
  dirEntry[3] = 0;
  dirEntry.writeUInt16LE(1, 4);
  dirEntry.writeUInt16LE(32, 6);
  dirEntry.writeUInt32LE(imageByteSize, 8);
  dirEntry.writeUInt32LE(6 + 16, 12);

  const dibHeader = Buffer.alloc(bmpHeaderSize);
  dibHeader.writeUInt32LE(bmpHeaderSize, 0);
  dibHeader.writeInt32LE(width, 4);
  dibHeader.writeInt32LE(height * 2, 8);
  dibHeader.writeUInt16LE(1, 12);
  dibHeader.writeUInt16LE(32, 14);
  dibHeader.writeUInt32LE(0, 16);
  dibHeader.writeUInt32LE(xorSize + andSize, 20);

  const xorMask = Buffer.alloc(xorSize);
  const andMask = Buffer.alloc(andSize, 0);
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const sIdx = (srcY * width + x) * 4;
      const dIdx = (y * width + x) * 4;
      xorMask[dIdx] = rgba32[sIdx + 2];
      xorMask[dIdx + 1] = rgba32[sIdx + 1];
      xorMask[dIdx + 2] = rgba32[sIdx];
      xorMask[dIdx + 3] = rgba32[sIdx + 3];
    }
  }

  return Buffer.concat([icoHeader, dirEntry, dibHeader, xorMask, andMask]);
}

export function generateBrandIcons(outDir) {
  const rgba512 = renderLogoRgba(512);
  const logoPng = encodePngRgba(512, 512, rgba512);
  writeBinary(path.join(outDir, 'logo.png'), logoPng);

  const avatarRgba512 = renderOpaqueAvatarRgba(512);
  const avatarPng = encodePngRgba(512, 512, avatarRgba512);
  writeBinary(path.join(outDir, 'avatar-512.png'), avatarPng);
  writeBinary(path.join(outDir, 'DingerScout-avatar.png'), avatarPng);
  writeBinary(path.join(outDir, 'assets', 'dingerscout-avatar-512.png'), avatarPng);

  const siteRootCandidate = path.resolve(outDir, '..');
  const parentProjectDir = path.resolve(siteRootCandidate, '..');
  if (fs.existsSync(path.join(siteRootCandidate, 'site.config.json')) && fs.existsSync(parentProjectDir)) {
    writeBinary(path.join(parentProjectDir, 'DingerScout-avatar.png'), avatarPng);
    writeBinary(path.join(parentProjectDir, 'dingerscout-avatar-512.png'), avatarPng);
  }

  const rgba32 = renderLogoRgba(32);
  const faviconIco = encodeFaviconIco32(rgba32);
  writeBinary(path.join(outDir, 'favicon.ico'), faviconIco);
}
