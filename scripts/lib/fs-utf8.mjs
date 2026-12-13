import fs from 'node:fs';
import path from 'node:path';

export function writeUtf8(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const str = String(content).replace(/^\uFEFF/, '');
  fs.writeFileSync(filePath, Buffer.from(str, 'utf8'));
}

export function writeJsonUtf8(filePath, data, indent = 2) {
  writeUtf8(filePath, JSON.stringify(data, null, indent) + '\n');
}

export function readUtf8(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return raw.replace(/^\uFEFF/, '');
}

export function readJsonUtf8(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  const text = readUtf8(filePath).trim();
  if (!text) return fallback;
  return JSON.parse(text);
}

export function writeBinary(filePath, buffer) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

export function normalizeUrlPath(urlPath) {
  return ('/' + String(urlPath || '').trim()).replace(/\/+/g, '/');
}

export function buildCanonicalUrl(siteUrl, urlPath) {
  const base = String(siteUrl).replace(/\/+$/, '');
  const rel = normalizeUrlPath(urlPath);
  return base + rel;
}
