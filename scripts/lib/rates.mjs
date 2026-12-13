import { readJsonUtf8, writeJsonUtf8 } from './fs-utf8.mjs';

export const ECB_DAILY_XML_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

const CURRENCY_SYMBOLS = {
  USD: '$',
  CAD: 'CA$',
  EUR: '€',
  GBP: '£',
  AUD: 'A$',
  NZD: 'NZ$',
  CHF: 'CHF '
};

export function parseEcbXml(xmlText) {
  const timeMatch = xmlText.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/i);
  if (!timeMatch) {
    throw new Error('Could not find <Cube time="YYYY-MM-DD"> in ECB XML');
  }
  const date = timeMatch[1];
  const rates = { EUR: 1 };
  const cubeRegex = /currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/gi;
  let match;
  while ((match = cubeRegex.exec(xmlText)) !== null) {
    const code = match[1].toUpperCase();
    const rate = Number(match[2]);
    if (Number.isFinite(rate) && rate > 0) {
      rates[code] = rate;
    }
  }
  const required = ['USD', 'CAD', 'GBP', 'AUD', 'NZD', 'CHF'];
  for (const req of required) {
    if (!rates[req]) {
      throw new Error(`ECB XML missing required currency: ${req}`);
    }
  }
  return { date, rates };
}

export async function updateEcbRates(ratesFilePath, fetchImpl = globalThis.fetch) {
  const existing = readJsonUtf8(ratesFilePath, {
    base: 'EUR',
    date: '2026-12-12',
    source: 'ECB',
    rates: {
      EUR: 1,
      USD: 1.0801,
      CAD: 1.5412,
      GBP: 0.83413,
      AUD: 1.6444,
      NZD: 2.0117,
      CHF: 0.9223
    }
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let res;
    try {
      res = await fetchImpl(ECB_DAILY_XML_URL, {
        headers: {
          'User-Agent': 'DingerScout/1.0 (+https://dingerscout.com)',
          'Accept': 'application/xml,text/xml,*/*'
        },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const xml = await res.text();
    const parsed = parseEcbXml(xml);
    const mergedRates = { ...(existing?.rates || {}), ...parsed.rates, EUR: 1 };
    const updated = {
      base: 'EUR',
      date: parsed.date,
      source: 'ECB',
      rates: mergedRates
    };
    writeJsonUtf8(ratesFilePath, updated);
    return { updated: true, data: updated };
  } catch (err) {
    return {
      updated: false,
      error: err?.message || String(err),
      data: existing
    };
  }
}

export function convertCurrency(amount, fromCurrency, toCurrency, ratesData) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return NaN;
  const from = String(fromCurrency || 'USD').toUpperCase();
  const to = String(toCurrency || 'USD').toUpperCase();
  if (from === to) return num;

  const rates = ratesData?.rates || ratesData || {};
  const fromRate = from === 'EUR' ? 1 : Number(rates[from]);
  const toRate = to === 'EUR' ? 1 : Number(rates[to]);
  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return num;
  }
  return (num / fromRate) * toRate;
}

export function roundUsd(val) {
  return Math.round(Number(val) * 100) / 100;
}

export function formatMoney(amount, currency = 'USD', { wholeIfClean = false } = {}) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '';
  const code = String(currency || 'USD').toUpperCase();
  const sym = CURRENCY_SYMBOLS[code] || `${code} `;
  const rounded = Math.round(num * 100) / 100;
  const isWhole = wholeIfClean && Math.abs(rounded - Math.round(rounded)) < 0.005;
  return sym + rounded.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2
  });
}
