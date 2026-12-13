import path from 'node:path';
import { readJsonUtf8, writeJsonUtf8 } from './fs-utf8.mjs';

export const MAX_CONCURRENT_STORES = 4;
export const PAGE_DELAY_MS = 900;
export const MAX_PAGES_PER_STORE = 100;
export const BACKUP_MAX_AGE_MS = 72 * 60 * 60 * 1000;
export const REQUEST_TIMEOUT_MS = 20000;
export const DEFAULT_SKIP_HANDLES = ['^copy-of-', '-copy$', 'draft', 'test-product'];

export class CurrencyMismatchError extends Error {
  constructor(message, expected, received) {
    super(message);
    this.name = 'CurrencyMismatchError';
    this.expected = expected;
    this.received = received;
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function stripHtmlToText(html, maxLen = 1500) {
  if (!html) return '';
  const cleaned = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&ndash;|&#8211;/gi, '-')
    .replace(/&mdash;|&#8212;|\u2014/gi, '-')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 31 && n < 65535 && n !== 8212 ? String.fromCharCode(n) : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLen);
}

export function extractSetCookieHeaders(headers) {
  if (!headers) return [];
  if (typeof headers.getSetCookie === 'function') {
    const list = headers.getSetCookie();
    if (Array.isArray(list) && list.length > 0) return list;
  }
  const single = typeof headers.get === 'function' ? headers.get('set-cookie') : null;
  return single ? [single] : [];
}

export function extractCartCurrencyFromCookies(setCookieHeaders) {
  let detected = null;
  for (const header of setCookieHeaders) {
    const regex = /(?:^|[,;\s])cart_currency=([A-Za-z]{3})(?=[,;\s]|$)/gi;
    let m;
    while ((m = regex.exec(String(header))) !== null) {
      if (m[1]) {
        detected = m[1].toUpperCase();
      }
    }
  }
  return detected;
}

export function cleanInlineTitle(title) {
  return String(title || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;|&#8212;|\u2014/gi, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compileSkipMatcher(skipHandles) {
  const exact = new Set();
  const regexes = [];
  const merged = [...DEFAULT_SKIP_HANDLES, ...(Array.isArray(skipHandles) ? skipHandles : [])];
  for (const raw of merged) {
    const pat = String(raw || '').trim();
    if (!pat) continue;
    if (pat.toLowerCase().startsWith('re:')) {
      regexes.push(new RegExp(pat.slice(3), 'i'));
    } else if (pat.startsWith('^') || pat.endsWith('$')) {
      regexes.push(new RegExp(pat, 'i'));
    } else {
      exact.add(pat.toLowerCase());
    }
  }
  return (handle) => {
    const h = String(handle || '').trim();
    if (!h) return false;
    if (exact.has(h.toLowerCase())) return true;
    return regexes.some((re) => re.test(h));
  };
}

export function normalizeImageUrl(src) {
  if (!src || typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return 'https:' + trimmed;
  return trimmed;
}

export function slimShopifyProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const rawImages = Array.isArray(raw.images) ? raw.images : [];
  const imageById = new Map();
  for (const img of rawImages) {
    const src = normalizeImageUrl(img?.src);
    if (img?.id && src) {
      imageById.set(img.id, src);
    }
  }

  const chosenImages = [];
  const chosenSrcSet = new Set();

  const pushImage = (img) => {
    if (!img || chosenImages.length >= 3) return;
    const src = normalizeImageUrl(img.src);
    if (!src || chosenSrcSet.has(src)) return;
    chosenSrcSet.add(src);
    chosenImages.push({
      id: img.id ?? null,
      src,
      alt: img.alt ? String(img.alt).replace(/\u2014/g, '-').trim().slice(0, 140) : '',
      variant_ids: Array.isArray(img.variant_ids) ? img.variant_ids : []
    });
  };

  if (rawImages.length > 0) pushImage(rawImages[0]);
  for (const img of rawImages) {
    if (Array.isArray(img?.variant_ids) && img.variant_ids.length > 0) {
      pushImage(img);
    }
  }
  for (const img of rawImages) {
    pushImage(img);
  }

  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof raw.tags === 'string'
      ? raw.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

  const options = Array.isArray(raw.options)
    ? raw.options.map((opt) => ({
        name: String(opt?.name || '').trim(),
        position: Number(opt?.position || 1),
        values: Array.isArray(opt?.values) ? opt.values.map((v) => String(v).trim()) : []
      }))
    : [];

  const variants = Array.isArray(raw.variants)
    ? raw.variants.map((v) => {
        const featSrc = normalizeImageUrl(v?.featured_image?.src) || (v?.image_id ? imageById.get(v.image_id) : null) || null;
        return {
          id: v?.id ?? null,
          title: String(v?.title || '').replace(/\u2014/g, '-').trim(),
          option1: v?.option1 != null ? String(v.option1).replace(/\u2014/g, '-').trim() : null,
          option2: v?.option2 != null ? String(v.option2).replace(/\u2014/g, '-').trim() : null,
          option3: v?.option3 != null ? String(v.option3).replace(/\u2014/g, '-').trim() : null,
          price: v?.price != null ? String(v.price).trim() : '0',
          compare_at_price: v?.compare_at_price != null && v?.compare_at_price !== '' ? String(v.compare_at_price).trim() : null,
          available: Boolean(v?.available),
          image_src: featSrc
        };
      })
    : [];

  return {
    id: raw.id,
    title: cleanInlineTitle(raw.title),
    handle: String(raw.handle || '').trim(),
    vendor: String(raw.vendor || '').trim(),
    product_type: String(raw.product_type || '').trim(),
    tags,
    options,
    variants,
    images: chosenImages,
    body_text: stripHtmlToText(raw.body_html || raw.body_text || '', 1500)
  };
}

async function fetchStorePage(store, page, fetchImpl, timeoutMs = REQUEST_TIMEOUT_MS) {
  const expectedCurrency = String(store.currency).toUpperCase();
  const url = `https://${store.domain}/products.json?limit=250&page=${page}&currency=${encodeURIComponent(expectedCurrency)}`;

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: {
          'User-Agent': 'DingerScout/1.0 (+https://dingerscout.com; price comparison)',
          'Accept': 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cookie': `cart_currency=${expectedCurrency}`
        },
        redirect: 'follow',
        signal: controller.signal
      });
      clearTimeout(timer);

      const setCookies = extractSetCookieHeaders(res.headers);
      const cookieCurrency = extractCartCurrencyFromCookies(setCookies);
      if (cookieCurrency && cookieCurrency !== expectedCurrency) {
        throw new CurrencyMismatchError(
          `Currency mismatch on ${store.domain} (page ${page}): expected ${expectedCurrency}, got Set-Cookie cart_currency=${cookieCurrency}`,
          expectedCurrency,
          cookieCurrency
        );
      }

      if (res.status === 403 || res.status === 401 || res.status === 404) {
        throw new Error(`HTTP ${res.status} on ${store.domain} page ${page}`);
      }

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`Transient HTTP ${res.status} on ${store.domain} page ${page}`);
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} on ${store.domain} page ${page}`);
      }

      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Invalid JSON response on ${store.domain} page ${page}`);
      }

      if (!parsed || !Array.isArray(parsed.products)) {
        throw new Error(`Missing "products" array on ${store.domain} page ${page}`);
      }

      return { products: parsed.products, cookieCurrency };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (
        err instanceof CurrencyMismatchError ||
        /HTTP 40[134]|Invalid JSON/.test(err?.message || '') ||
        attempt === 2
      ) {
        throw err;
      }
      await sleep(2200 * attempt);
    }
  }
  throw lastErr;
}

export async function downloadStoreCatalog(store, options = {}) {
  const {
    cacheDir,
    fetchImpl = globalThis.fetch,
    pageDelayMs = PAGE_DELAY_MS,
    maxPages = MAX_PAGES_PER_STORE,
    backupMaxAgeMs = BACKUP_MAX_AGE_MS,
    nowMs = Date.now()
  } = options;

  const expectedCurrency = String(store.currency).toUpperCase();
  const isSkippedHandle = compileSkipMatcher(store.skipHandles);
  const cacheFile = cacheDir ? path.join(cacheDir, `${store.id}.json`) : null;

  try {
    const slimProducts = [];
    const seenIds = new Set();
    let page = 1;
    let pagesFetched = 0;
    let stopReason = 'empty_page';

    while (page <= maxPages) {
      if (page > 1 && pageDelayMs > 0) {
        await sleep(pageDelayMs);
      }

      const { products } = await fetchStorePage(store, page, fetchImpl);
      pagesFetched = page;

      if (products.length === 0) {
        stopReason = 'empty_page';
        break;
      }

      let newCountOnPage = 0;
      for (const rawProd of products) {
        const pid = rawProd?.id ?? rawProd?.handle;
        if (pid != null && !seenIds.has(pid)) {
          newCountOnPage++;
        }
      }

      if (newCountOnPage === 0) {
        stopReason = 'duplicate_page_ids';
        break;
      }

      for (const rawProd of products) {
        const pid = rawProd?.id ?? rawProd?.handle;
        if (pid != null && seenIds.has(pid)) continue;
        if (pid != null) seenIds.add(pid);

        const rawHandle = String(rawProd?.handle || '').trim();
        if (rawHandle && isSkippedHandle(rawHandle)) continue;

        const slim = slimShopifyProduct(rawProd);
        if (slim && slim.handle && slim.title) {
          slimProducts.push(slim);
        }
      }

      page++;
      if (page > maxPages) {
        stopReason = 'max_pages_reached';
      }
    }

    const fetchedAt = new Date(nowMs).toISOString();
    const payload = {
      storeId: store.id,
      domain: store.domain,
      currency: expectedCurrency,
      fetchedAt,
      pagesFetched,
      stopReason,
      rawProductCount: slimProducts.length,
      products: slimProducts
    };

    if (cacheFile) {
      writeJsonUtf8(cacheFile, payload);
    }

    return {
      ok: true,
      status: 'ok',
      usingBackup: false,
      storeId: store.id,
      currency: expectedCurrency,
      fetchedAt,
      lastSuccessAt: fetchedAt,
      pagesFetched,
      stopReason,
      products: slimProducts,
      error: null
    };
  } catch (err) {
    const errorMsg = err?.message || String(err);

    if (cacheFile) {
      const cached = readJsonUtf8(cacheFile, null);
      if (
        cached &&
        String(cached.currency || '').toUpperCase() === expectedCurrency &&
        Array.isArray(cached.products) &&
        cached.fetchedAt
      ) {
        const ageMs = nowMs - Date.parse(cached.fetchedAt);
        if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= backupMaxAgeMs) {
          const filteredCached = cached.products.filter(
            (p) => !isSkippedHandle(p?.handle)
          );
          return {
            ok: true,
            status: 'cached',
            usingBackup: true,
            storeId: store.id,
            currency: expectedCurrency,
            fetchedAt: new Date(nowMs).toISOString(),
            lastSuccessAt: cached.fetchedAt,
            pagesFetched: cached.pagesFetched || 0,
            stopReason: 'backup_72h',
            products: filteredCached,
            error: errorMsg
          };
        }
      }
    }

    return {
      ok: false,
      status: 'failed',
      usingBackup: false,
      storeId: store.id,
      currency: expectedCurrency,
      fetchedAt: new Date(nowMs).toISOString(),
      lastSuccessAt: null,
      pagesFetched: 0,
      stopReason: 'error',
      products: [],
      error: errorMsg
    };
  }
}

export async function runWithConcurrency(items, concurrency, workerFn) {
  const limit = Math.max(1, Math.min(concurrency || MAX_CONCURRENT_STORES, MAX_CONCURRENT_STORES));
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await workerFn(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
