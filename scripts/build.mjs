import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  readUtf8,
  readJsonUtf8,
  writeUtf8,
  writeJsonUtf8,
  normalizeUrlPath,
  buildCanonicalUrl
} from './lib/fs-utf8.mjs';
import { formatMoney, convertCurrency } from './lib/rates.mjs';
import { indexAffiliates, applyStoreAffiliate } from './lib/affiliates.mjs';
import { buildCollections } from './lib/collections.mjs';
import { buildGuides } from './lib/guides.mjs';
import { getProductHistoryMetrics, getTodayUtcDateStr } from './lib/history.mjs';
import { generateBrandIcons } from './lib/icon.mjs';
import {
  dedupAndMergeCatalogProducts,
  syncRedirectsFile,
  writeRedirectStubs,
  enforceUniqueIndexedTitles
} from './lib/dedup-shield.mjs';
import {
  loadReviewsData,
  computeScoutValueVerdict,
  computeNewsletterDealStats,
  buildProductReviewSchema,
  renderCommunitySection,
  renderNewsletterBand,
  injectGuideNewsletter,
  renderPrivacyCommunitySection
} from './lib/community.mjs';
import { buildProductCollectionIndex, renderPdpTieredLinks, renderGuideTierHub } from './lib/tiered-links.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, '..');

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function compactCss(css) {
  return String(css)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,:>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function compactJs(js) {
  return String(js)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//'))
    .join('\n')
    .replace(/;\n/g, ';')
    .replace(/\{\n/g, '{')
    .replace(/\n\}/g, '}');
}

function sha256Short(payload) {
  return crypto.createHash('sha256').update(String(payload), 'utf8').digest('hex').slice(0, 20);
}

function stripEmDash(str) {
  return String(str ?? '')
    .replace(/\s*\u2014\s*/g, ' - ')
    .replace(/[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\uFE0F]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const pluralShop = (n) => `${n} ${n === 1 ? 'shop' : 'shops'}`;
const pluralStore = (n) => `${n} ${n === 1 ? 'store' : 'stores'}`;

function formatSsrPrice(amount, nativeCur, defaultCur, ratesData, opts) {
  const targetCur = String(defaultCur || 'USD').toUpperCase();
  if (!ratesData) return formatMoney(amount, nativeCur, opts);
  const converted = convertCurrency(amount, nativeCur, targetCur, ratesData);
  return formatMoney(converted, targetCur, opts);
}

function buildShopifyImgTag(src, alt, { priority = false, id = '', extraData = '' } = {}) {
  if (!src) {
    return `<div class="card-placeholder">${escapeHtml(alt || 'Product image')}</div>`;
  }
  const isShopifyCdn = /cdn\.shopify\.com|\/cdn\/shop\//i.test(src);
  let srcsetAttr = '';
  if (isShopifyCdn && !/[?&]width=\d+/i.test(src)) {
    const sep = src.includes('?') ? '&' : '?';
    const w320 = `${src}${sep}width=320`;
    const w640 = `${src}${sep}width=640`;
    srcsetAttr = ` srcset="${escapeHtml(w320)} 320w, ${escapeHtml(w640)} 640w" sizes="(max-width: 640px) 46vw, 300px"`;
  }
  const loadAttr = priority
    ? 'fetchpriority="high" decoding="async"'
    : 'loading="lazy" decoding="async"';
  const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
  const dataAttr = extraData ? ` ${extraData}` : '';
  return `<img${idAttr} src="${escapeHtml(src)}"${srcsetAttr} alt="${escapeHtml(alt || '')}" width="320" height="320" ${loadAttr}${dataAttr}>`;
}

function renderBreadcrumbJsonLd(siteUrl, crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: stripEmDash(c.name),
      item: buildCanonicalUrl(siteUrl, c.path)
    }))
  };
}

function renderItemListJsonLd(siteUrl, products, maxItems = 24) {
  const indexableProducts = products.filter((p) => p.isCompared);
  const slice = indexableProducts.slice(0, maxItems);
  if (slice.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: indexableProducts.length,
    itemListElement: slice.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: buildCanonicalUrl(siteUrl, `/p/${p.slug}/`),
      name: stripEmDash(p.title)
    }))
  };
}

function renderBreadcrumbsHtml(crumbs) {
  if (!crumbs || crumbs.length <= 1) return '';
  const parts = crumbs.map((c, idx) => {
    if (idx === crumbs.length - 1) return `<span>${escapeHtml(stripEmDash(c.name))}</span>`;
    return `<a href="${escapeHtml(normalizeUrlPath(c.path))}">${escapeHtml(stripEmDash(c.name))}</a><span>/</span>`;
  });
  return `<nav class="breadcrumbs" aria-label="Breadcrumb">${parts.join(' ')}</nav>`;
}

const CAT_SHORT_MAP = {
  'bbcor-bats': 'BBCOR (-3) Bat',
  'usssa-bats': 'USSSA Bat',
  'usa-bats': 'USA & Wood Bat',
  'fastpitch-bats': 'Fastpitch Bat',
  'fielding-gloves': 'Fielding Glove'
};

const AGE_LABELS = {
  adult: 'Adult / High School',
  'senior-league': 'Senior League',
  jbb: 'Junior Big Barrel',
  youth: 'Youth'
};

const ZONE_LABELS = {
  us: 'USA',
  ca: 'Canada',
  uk: 'UK',
  eu: 'Europe',
  au: 'Australia'
};

const SVGS = {
  search: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.8 7-11a7 7 0 1 0-14 0c0 5.2 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  arrowRight: '<svg class="zone-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
  'bbcor-bats': '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.5 3.5a2.1 2.1 0 0 1 2 3L9 18l-3.5 2.5L4 19l2.5-3.5L18.5 3.5z"/><path d="M3.2 18.2l2.6 2.6"/><circle cx="17" cy="17" r="3"/></svg>',
  'usssa-bats': '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 3a2.2 2.2 0 0 1 2 3.2L9.4 17.8 5.5 20.5 3.5 18.5l2.7-3.9L17.8 3.2A2 2 0 0 1 19 3z"/><path d="M13 6l5 5"/><path d="M5 12l2-2"/></svg>',
  'usa-bats': '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 8-8 10-8-10 8-8z"/><path d="M8.5 11.5L15.5 11.5"/><path d="M12 7.5v8"/></svg>',
  'fastpitch-bats': '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M7.5 6.5c2 2 2 9 0 11"/><path d="M16.5 6.5c-2 2-2 9 0 11"/></svg>',
  'fielding-gloves': '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 13V7.5a1.5 1.5 0 0 1 3 0V11"/><path d="M9 10V5.5a1.5 1.5 0 0 1 3 0V10"/><path d="M12 10V6a1.5 1.5 0 0 1 3 0v4.5"/><path d="M15 10.5V8a1.5 1.5 0 0 1 3 0v6c0 3.6-2.7 6.5-6.2 6.5H10A5.5 5.5 0 0 1 4.5 15v-2.5a1.5 1.5 0 0 1 3 0"/></svg>',
  deals: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.6 3H6a3 3 0 0 0-3 3v6.6a2 2 0 0 0 .6 1.4l7.4 7.4a2 2 0 0 0 2.8 0l6.6-6.6a2 2 0 0 0 0-2.8L14 4.6A2 2 0 0 0 12.6 3z"/><circle cx="7.5" cy="7.5" r="1"/><path d="M10 14l4-4"/></svg>',
  stepClock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  stepVerify: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3L4.5 6v5.6c0 4.9 3.2 9.2 7.5 10.4 4.3-1.2 7.5-5.5 7.5-10.4V6L12 3z"/><path d="M8.8 12.2l2.2 2.2 4.5-4.6"/></svg>',
  stepGlobe: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.5 12h17"/><path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18z"/></svg>'
};

function describeProductProfile(p) {
  if (p.category === 'bbcor-bats') return 'BBCOR .50 Certified (-3)';
  if (p.category === 'usssa-bats') return p.drop ? `USSSA 1.15 BPF (${p.drop})` : 'USSSA 1.15 BPF Travel';
  if (p.category === 'usa-bats') return p.isWoodBat ? 'Pro Maple / Birch / Ash Wood' : (p.drop ? `USA Baseball (${p.drop})` : 'USA Baseball Stamped');
  if (p.category === 'fastpitch-bats') return p.drop ? `Fastpitch (${p.drop} Drop)` : 'Fastpitch Composite';
  const parts = [p.glovePosition || 'Fielding', p.gloveSize || ''].filter(Boolean);
  return parts.join(' · ') || 'Leather Fielding Glove';
}

function summarizeProductInStockSpecs(p) {
  if (!p.inStock) return '';
  if (p.category === 'fielding-gloves') {
    const parts = [];
    if (p.inStockHands?.length) parts.push(p.inStockHands.join('/'));
    if (p.inStockGloveSizes?.length) parts.push(p.inStockGloveSizes.slice(0, 3).join(', '));
    if (p.glovePosition) parts.push(p.glovePosition);
    return parts.join(' · ');
  }
  const parts = [];
  if (p.inStockLengths?.length) parts.push(p.inStockLengths.slice(0, 5).join(', '));
  if (p.drop && p.drop !== 'Wood') parts.push(`Drop ${p.drop}`);
  else if (p.isWoodBat) parts.push('Pro Wood');
  return parts.join(' · ');
}

function renderCompareButton(p, extraClass = '', affiliatesMap = null) {
  const cls = extraClass ? `btn-compare-toggle ${extraClass}` : 'btn-compare-toggle';
  const savingVal = Math.max(p.maxSameSpecSavingPct || 0, p.maxRetailSalePct || 0);
  const bestUrl = p.bestOffer?.url
    ? applyStoreAffiliate(p.bestOffer.url, p.bestOffer.storeId, affiliatesMap)
    : `/p/${p.slug}/`;
  const specSummary = summarizeProductInStockSpecs(p);
  const cleanTitle = stripEmDash(p.title);

  return `<button type="button" class="${cls}"
    data-compare-btn
    data-compare-slug="${escapeHtml(p.slug)}"
    data-compare-title="${escapeHtml(cleanTitle)}"
    data-compare-brand="${escapeHtml(p.brand)}"
    data-compare-cat="${escapeHtml(CAT_SHORT_MAP[p.category] || 'Baseball Gear')}"
    data-compare-age="${escapeHtml(AGE_LABELS[p.ageGroup] || 'Adult')}"
    data-compare-profile="${escapeHtml(describeProductProfile(p))}"
    data-compare-usd="${p.minPriceUsd}"
    data-compare-saving="${savingVal}"
    data-compare-stores="${p.inStockStoreCount}"
    data-compare-beststore="${escapeHtml(p.bestOffer?.storeName || '')}"
    data-compare-besturl="${escapeHtml(bestUrl)}"
    data-compare-instock="${p.inStock ? '1' : '0'}"
    data-compare-specs="${escapeHtml(specSummary)}"
    data-compare-img="${escapeHtml(p.image || '')}">+ Compare</button>`;
}

function renderStatPills(totalCount, comparedCount, minUsd, nounSingular = 'MODEL', nounPlural = 'MODELS') {
  const p1 = `<span class="stat-pill">${totalCount} ${totalCount === 1 ? nounSingular : nounPlural}</span>`;
  const p2 = comparedCount > 0 ? `<span class="stat-pill accent">${comparedCount} MULTI-STORE</span>` : '';
  const p3 = minUsd != null && Number.isFinite(minUsd)
    ? `<span class="stat-pill">FROM <span data-price-amount="${minUsd}" data-price-currency="USD">${escapeHtml(formatMoney(minUsd, 'USD', { wholeIfClean: true }))}</span></span>`
    : '';
  return `<div class="stat-pills">${p1}${p2}${p3}</div>`;
}

function firstProductImage(list, siteUrl) {
  const hit = (list || []).find((p) => p.inStock && p.image) || (list || []).find((p) => p.image);
  return hit?.image || `${String(siteUrl || '').replace(/\/+$/, '')}/logo.png`;
}

function buildBestPriceSubText(offer, totalProductSpecCount) {
  if (!offer || !offer.inStock) return '';
  const bSpecs = (offer.bestPriceSpecs || []).filter((s) => s && s !== 'In stock');
  const hasSpread = (offer.maxPriceNative ?? offer.minPriceNative) > offer.minPriceNative + 0.02;
  const isSingleRare = offer.oneSizeDeal || (bSpecs.length === 1 && (hasSpread || totalProductSpecCount > 1));
  if (isSingleRare && bSpecs.length === 1) {
    return `This price: ${bSpecs[0]} only`;
  }
  if (hasSpread && bSpecs.length > 0 && bSpecs.length <= 3) {
    return `This price: ${bSpecs.join(', ')}`;
  }
  return '';
}

function renderProductCard(p, { priority = false, activeSpecKey = null, affiliatesMap = null, defaultCur = 'USD', ratesData = null } = {}) {
  const compactSpecMap = {};
  for (const [sk, inf] of Object.entries(p.specOffers || {})) {
    compactSpecMap[sk] = [
      inf.minPriceUsd,
      inf.minPriceNative,
      inf.currency,
      inf.inStockStoreCount,
      (inf.inStockMerchantGroupCount || 0) >= 2 ? 1 : 0
    ];
  }

  const compactZoneMap = {};
  for (const z of p.inStockZones || []) {
    const zOffs = (p.offers || []).filter((o) => o.inStock && o.zone === z);
    if (zOffs.length > 0) {
      const bz = zOffs[0];
      const zSt = new Set(zOffs.map((o) => o.storeId)).size;
      const zMg = new Set(zOffs.map((o) => o.merchantGroup || o.storeId)).size;
      const zFr = zSt >= 2 || (bz.maxPriceNative ?? bz.minPriceNative) > bz.minPriceNative + 0.02 ? 1 : 0;
      compactZoneMap[z] = [bz.minPriceUsd, bz.minPriceNative, bz.currency, zSt, zMg >= 2 ? 1 : 0, zFr];
    }
  }

  let zoneSpecsAttr = '';
  const specKeys = Object.keys(compactSpecMap);
  if ((p.inStockZones || []).length > 1 && specKeys.length > 0) {
    const zSpecMap = {};
    for (const z of p.inStockZones) {
      const zOffs = (p.offers || []).filter((o) => o.inStock && o.zone === z);
      const zm = {};
      for (const sk of specKeys) {
        const ci = sk.indexOf(':');
        const k = ci > 0 ? sk.slice(0, ci) : '';
        const val = ci > 0 ? sk.slice(ci + 1) : sk;
        const dim = (k === 'drop' || k === 'gsize') ? 1 : ((k === 'pos' || k === 'mat') ? 2 : 0);
        let bh = null;
        const stS = new Set();
        const mgS = new Set();
        for (const o of zOffs) {
          const hits = (o.variants || []).filter((vt) => vt[dim] === val);
          if (!hits.length) continue;
          stS.add(o.storeId);
          mgS.add(o.merchantGroup || o.storeId);
          for (const vt of hits) {
            if (!bh || vt[4] < bh.usd) bh = { usd: vt[4], nat: vt[3], cur: o.currency };
          }
        }
        if (bh) zm[sk] = [bh.usd, bh.nat, bh.cur, stS.size, mgS.size >= 2 ? 1 : 0];
      }
      zSpecMap[z] = zm;
    }
    zoneSpecsAttr = `\n      data-zone-specs="${escapeHtml(JSON.stringify(zSpecMap))}"`;
  }

  const primaryInStockOffer = p.inStock ? p.offers?.find((o) => o.inStock) : null;
  const defAmount = p.inStockStoreCount === 1 && p.bestOffer ? p.bestOffer.priceNative : p.minPriceUsd;
  const defCur = p.inStockStoreCount === 1 && p.bestOffer ? p.bestOffer.currency : 'USD';
  const defStores = p.inStockStoreCount;
  const defCompared = p.isCompared ? '1' : '0';
  const defFrom = Boolean(
    p.inStock && (
      p.inStockStoreCount >= 2 ||
      (primaryInStockOffer && (primaryInStockOffer.maxPriceNative ?? primaryInStockOffer.minPriceNative) > primaryInStockOffer.minPriceNative + 0.02)
    )
  );

  const spOff = activeSpecKey && p.specOffers ? p.specOffers[activeSpecKey] : null;
  let curStores = defStores;
  let curAmount = defAmount;
  let curCur = defCur;
  let curUsd = p.minPriceUsd;
  let curCompared = defCompared;
  let curFrom = defFrom;

  if (spOff) {
    curStores = spOff.inStockStoreCount;
    curAmount = curStores === 1 ? spOff.minPriceNative : spOff.minPriceUsd;
    curCur = curStores === 1 ? spOff.currency : 'USD';
    curUsd = spOff.minPriceUsd;
    curCompared = (spOff.inStockMerchantGroupCount || 0) >= 2 ? '1' : '0';
    curFrom = curStores >= 2;
  }

  const promoPct = p.maxSameSpecSavingPct >= 5
    ? p.maxSameSpecSavingPct
    : p.maxRetailSalePct >= 10
      ? p.maxRetailSalePct
      : 0;
  const promoBadge = promoPct > 0
    ? `<span class="badge-saving">-${promoPct}%</span>`
    : '';

  const storeLabel = curStores >= 2
    ? `<span class="card-stores">${curStores} shops</span>`
    : curStores === 1
      ? `<span class="card-stores single">1 shop</span>`
      : `<span class="card-stores single">Sold out</span>`;

  const cleanTitle = stripEmDash(p.title);
  const subTag = p.category === 'fielding-gloves'
    ? (p.gloveSize || p.glovePosition || 'Leather')
    : (p.isWoodBat ? 'Wood' : (p.drop || 'Certified'));

  return `
    <article class="product-card"
      data-product-card
      data-title="${escapeHtml(`${cleanTitle} ${p.brand}`.toLowerCase())}"
      data-brand="${escapeHtml(p.brandSlug)}"
      data-age="${escapeHtml(p.ageGroup)}"
      data-zones="${escapeHtml((p.inStockZones || []).join(','))}"
      data-zone-offers="${escapeHtml(JSON.stringify(compactZoneMap))}"
      data-spec-offers="${escapeHtml(JSON.stringify(compactSpecMap))}"${zoneSpecsAttr}
      data-compared="${curCompared}"
      data-price-usd="${curUsd}"
      data-stores="${curStores}"
      data-def-usd="${p.minPriceUsd}"
      data-def-amt="${defAmount}"
      data-def-cur="${escapeHtml(defCur)}"
      data-def-stores="${defStores}"
      data-def-compared="${defCompared}"
      data-def-from="${defFrom ? '1' : '0'}"
      data-saving="${p.maxSameSpecSavingPct || 0}">
      <a href="/p/${escapeHtml(p.slug)}/" class="card-media">
        ${promoBadge}
        ${buildShopifyImgTag(p.image, cleanTitle, { priority })}
      </a>
      <div class="card-body">
        <div class="card-top-row">
          <div class="card-brand">${escapeHtml(p.brand)} · ${escapeHtml(subTag)}</div>
          ${renderCompareButton(p, '', affiliatesMap)}
        </div>
        <a href="/p/${escapeHtml(p.slug)}/"><h3 class="card-title">${escapeHtml(cleanTitle)}</h3></a>
        <div class="card-footer">
          <div class="card-price">
            <small style="${curFrom ? '' : 'display:none'}">from</small>
            <span data-price-amount="${curAmount}" data-price-currency="${escapeHtml(curCur)}">${escapeHtml(formatSsrPrice(curAmount, curCur, defaultCur, ratesData))}</span>
          </div>
          ${storeLabel}
        </div>
      </div>
    </article>`;
}

function renderFilterBar(products) {
  if (products.length < 2) return '';
  const brandsMap = new Map();
  const agesSet = new Set();
  const specsMap = new Map();

  for (const p of products) {
    if (p.brandSlug && p.brand && p.brandSlug !== 'other') brandsMap.set(p.brandSlug, p.brand);
    if (p.ageGroup) agesSet.add(p.ageGroup);
    for (const l of p.inStockLengths || []) specsMap.set(`len:${l}`, `Length: ${l}`);
    for (const d of p.inStockDrops || []) {
      if (d && d !== 'Wood') specsMap.set(`drop:${d}`, `Drop ${d}`);
    }
    for (const h of p.inStockHands || []) specsMap.set(`hand:${h}`, `Throw: ${h}`);
    for (const gs of p.inStockGloveSizes || []) specsMap.set(`gsize:${gs}`, `Glove: ${gs}`);
    for (const pos of p.inStockPositions || []) specsMap.set(`pos:${pos}`, pos);
  }

  const brandOptions = Array.from(brandsMap.entries())
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([slug, name]) => `<option value="${escapeHtml(slug)}">${escapeHtml(name)}</option>`)
    .join('');

  const ageOptions = ['adult', 'senior-league', 'jbb', 'youth']
    .filter((a) => agesSet.has(a))
    .map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(AGE_LABELS[a])}</option>`)
    .join('');

  const specOptions = Array.from(specsMap.entries())
    .map(([val, lbl]) => `<option value="${escapeHtml(val)}">${escapeHtml(lbl)}</option>`)
    .join('');

  return `
    <div class="filter-bar" data-filter-bar>
      <input type="search" data-f-query placeholder="Search model..." aria-label="Filter models">
      ${agesSet.size > 1 ? `<select data-f-age aria-label="Level"><option value="">Level</option>${ageOptions}</select>` : ''}
      ${specOptions ? `<select data-f-spec aria-label="Spec / Size"><option value="">Spec / Size</option>${specOptions}</select>` : ''}
      <select data-f-zone aria-label="Ships From Zone">
        <option value="">All Zones</option>
        <option value="us">USA</option>
        <option value="ca">Canada</option>
        <option value="uk">UK</option>
        <option value="eu">Europe</option>
        <option value="au">Australia</option>
      </select>
      ${brandsMap.size > 1 ? `<select data-f-brand aria-label="Brand"><option value="">Brand</option>${brandOptions}</select>` : ''}
      <select data-f-maxprice aria-label="Max Price">
        <option value="">Max Price</option>
        <option value="150">Under 150</option>
        <option value="250">Under 250</option>
        <option value="350">Under 350</option>
        <option value="450">Under 450</option>
      </select>
      <label class="filter-check">
        <input type="checkbox" data-f-compared>
        2+ Shops
      </label>
      <select data-f-sort aria-label="Sort">
        <option value="stores">Sort: Top Match</option>
        <option value="saving">Biggest Drop</option>
        <option value="price-asc">Price: Low</option>
        <option value="price-desc">Price: High</option>
      </select>
      <span class="filter-count" data-filter-count>${products.length} models</span>
    </div>`;
}

function renderGearDnaCard(p) {
  const isGlove = p.category === 'fielding-gloves';
  const ageLabel = AGE_LABELS[p.ageGroup] || 'Adult';
  const profileText = describeProductProfile(p);
  const specText = summarizeProductInStockSpecs(p) || 'Check live table above';
  const guideHref = isGlove
    ? '/guides/baseball-and-softball-fielding-glove-size-web-guide/'
    : p.category === 'fastpitch-bats'
      ? '/guides/baseball-and-fastpitch-bat-length-drop-sizing-guide/'
      : '/guides/bbcor-vs-usssa-vs-usa-baseball-bat-rules-guide/';
  const guideLabel = isGlove ? 'Glove Size & RHT/LHT Guide →' : 'Bat Stamp & Length Chart →';

  return `
    <section class="dna-card">
      <h2>Quick Pro-Shop Breakdown</h2>
      <div class="dna-grid">
        <div class="dna-item">
          <strong>Level</strong>
          <span>${escapeHtml(ageLabel)}</span>
        </div>
        <div class="dna-item">
          <strong>${isGlove ? 'Pattern & Size' : 'Certification & Drop'}</strong>
          <span>${escapeHtml(profileText)}</span>
        </div>
        <div class="dna-item">
          <strong>Specs in Stock</strong>
          <span>${escapeHtml(specText)}</span>
        </div>
        <div class="dna-item">
          <strong>Sizing Help</strong>
          <span><a href="${guideHref}">${escapeHtml(guideLabel)}</a></span>
        </div>
      </div>
    </section>`;
}

function renderPriceHistorySvg(points) {
  if (!points || points.length < 2) return '';
  const w = 560;
  const h = 110;
  const pad = 14;
  const prices = points.map((pt) => pt.p);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const span = Math.max(maxP - minP, 1);

  const coords = points.map((pt, idx) => {
    const x = pad + (idx / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((pt.p - minP) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="110" role="img" aria-label="Daily lowest USD price trend" style="margin-top:0.65rem;background:#f7f8fc;border:1px solid #e3e7f2;border-radius:12px">
      <polyline fill="none" stroke="#059669" stroke-width="2.5" points="${coords}" />
    </svg>`;
}

function renderLayout({
  config,
  ratesData,
  urlPath,
  title,
  description,
  isIndexable,
  ogImage = '',
  ogType = 'website',
  jsonLdBlocks = [],
  currentNav = '',
  todayDateStr,
  hasGuideLab = false,
  bodyHtml
}) {
  const cleanPath = normalizeUrlPath(urlPath);
  const canonicalUrl = buildCanonicalUrl(config.siteUrl, cleanPath);
  const buildDateStr = todayDateStr || getTodayUtcDateStr();

  const robotsMeta = `\n  <meta name="robots" content="${isIndexable ? 'index,follow' : 'noindex,follow'}">`;
  const canonicalLink = isIndexable ? `\n  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">` : '';
  const impactClean = String(config.impactVerification || '').trim();
  const impactMeta = cleanPath === '/' && impactClean
    ? `\n  <meta name="impact-site-verification" value="${escapeHtml(impactClean)}">`
    : '';
  const cfTokenClean = String(config.cfAnalyticsToken || '').trim();
  const hasValidCfToken = Boolean(cfTokenClean && /^[0-9a-f]+$/i.test(cfTokenClean));
  const cfAnalyticsScript = hasValidCfToken
    ? `\n  <!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${cfTokenClean}"}'></script><!-- End Cloudflare Web Analytics -->`
    : '';
  const ogUrlMeta = isIndexable ? `\n  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">` : '';
  const resolvedOgImage = ogImage || `${config.siteUrl.replace(/\/+$/, '')}/logo.png`;
  const fontsUrl = 'https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&amp;family=Figtree:wght@400;500;600;700&amp;display=swap';
  const heroPreload = cleanPath === '/'
    ? '\n  <link rel="preload" as="image" href="/assets/hero-diamond.jpg" fetchpriority="high">'
    : '';

  const ldScripts = jsonLdBlocks
    .filter(Boolean)
    .map((block) => `\n  <script type="application/ld+json">${escapeJsonForScript(block)}</script>`)
    .join('');

  const currencyOptions = (config.visitorCurrencies || ['USD', 'CAD', 'EUR', 'GBP', 'AUD'])
    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join('');

  const navItems = [
    { path: '/bbcor-bats/', label: 'BBCOR (-3)' },
    { path: '/usssa-bats/', label: 'USSSA' },
    { path: '/usa-bats/', label: 'USA & Wood' },
    { path: '/fastpitch-bats/', label: 'Fastpitch' },
    { path: '/fielding-gloves/', label: 'Gloves' },
    { path: '/deals/', label: 'Deals' }
  ];

  const navHtml = navItems.map((n) => {
    const active = currentNav === n.path ? ' aria-current="page"' : '';
    return `<a href="${escapeHtml(n.path)}"${active}>${escapeHtml(n.label)}</a>`;
  }).join('');

  const interiorSearchHtml = cleanPath !== '/' ? `
        <div class="search-box" data-global-search>
          ${SVGS.search}
          <input type="search" placeholder="Search Hype Fire, A2000, Ghost..." aria-label="Search bats and gloves">
          <div class="search-dropdown" data-search-dropdown></div>
        </div>` : '';

  const cleanPageTitle = stripEmDash(title);
  const cleanPageDesc = stripEmDash(description);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(cleanPageTitle)}</title>
  <meta name="description" content="${escapeHtml(cleanPageDesc)}">${robotsMeta}${canonicalLink}${impactMeta}
  <meta property="og:site_name" content="${escapeHtml(config.siteName)}">
  <meta property="og:title" content="${escapeHtml(cleanPageTitle)}">
  <meta property="og:description" content="${escapeHtml(cleanPageDesc)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">${ogUrlMeta}
  <meta property="og:image" content="${escapeHtml(resolvedOgImage)}">
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="/logo.png">${heroPreload}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preload" as="style" href="${fontsUrl}" onload="this.onload=null;this.rel='stylesheet'">
  <noscript><link rel="stylesheet" href="${fontsUrl}"></noscript>
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/community.css">${hasGuideLab ? '\n  <link rel="stylesheet" href="/assets/guides-ui.css">' : ''}${ldScripts}
  <script>window.__DS_RATES__=${escapeJsonForScript({ date: ratesData?.date || '', rates: ratesData?.rates || {} })};</script>
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <div class="header-left">
        <a href="/" class="brand-logo">
          <img src="/logo.png" alt="${escapeHtml(config.siteName)} logo" width="30" height="30">
          <span>Dinger<em>Scout</em></span>
        </a>
        <nav class="main-nav" aria-label="Primary">${navHtml}</nav>
      </div>
      <div class="header-tools">${interiorSearchHtml}
        <select class="zone-pill-select" data-global-zone aria-label="Shipping zone">
          <option value="">All Zones</option>
          <option value="us">USA</option>
          <option value="ca">Canada</option>
          <option value="uk">UK</option>
          <option value="eu">Europe</option>
          <option value="au">Australia</option>
        </select>
        <select class="currency-select" data-currency-select aria-label="Display currency">${currencyOptions}</select>
      </div>
    </div>
  </header>

  <main${cleanPath === '/' ? ' class="home-main"' : ''}>
    ${bodyHtml}
  </main>

  <div class="compare-bar" id="compare-bar" role="region" aria-label="Head-to-head comparison tray">
    <div class="compare-chips" id="compare-chips"></div>
    <div class="compare-actions">
      <button type="button" class="btn-clear-tape" id="btn-clear-tape">Clear</button>
      <button type="button" class="btn-open-tape" id="btn-open-tape">Select 1 more item</button>
    </div>
  </div>

  <div class="tape-backdrop" id="tape-backdrop" role="dialog" aria-modal="true" aria-label="Head-to-Head Bat and Glove Comparison">
    <div class="tape-modal">
      <div class="tape-header">
        <div>
          <span class="tape-kicker">HEAD-TO-HEAD</span>
          <h2>Which Model Wins?</h2>
        </div>
        <button type="button" class="color-pill" id="btn-close-tape">Close ×</button>
      </div>
      <div id="tape-verdict"></div>
      <div class="tape-grid" id="tape-grid"></div>
    </div>
  </div>

  ${(cleanPath === '/' || cleanPath === '/deals/' || (cleanPath.startsWith('/guides/') && cleanPath !== '/guides/')) ? '' : renderNewsletterBand({ siteId: 'dingerscout', siteName: config.siteName, sportLabel: 'baseball bat and glove', apiUrl: config.communityApiUrl || '', hasZones: true, dealStats: config._dealStats })}

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-col footer-brand-col">
          <a href="/" class="brand-logo footer-logo"><img src="/logo.png" alt="${escapeHtml(config.siteName)} logo" width="26" height="26"><span>Dinger<em>Scout</em></span></a>
          <p class="footer-tagline">Independent baseball &amp; fastpitch gear price comparison across specialist shops.</p>
          <div class="footer-live-pill"><span class="live-dot" aria-hidden="true"></span>Checked 2x daily${config._liveStores ? ` · ${config._liveStores} stores` : ''}${config._liveBrands ? ` · ${config._liveBrands} brands` : ''}</div>
        </div>
        <div class="footer-col">
          <h4>Bats &amp; Gloves</h4>
          <ul>
            ${config.categories.map((c) => `<li><a href="/${escapeHtml(c.id)}/">${escapeHtml(c.name)}</a></li>`).join('')}
            <li><a href="/deals/">Live Bat &amp; Glove Deals</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Buying Guides</h4>
          <ul>
            <li><a href="/guides/bbcor-vs-usssa-vs-usa-baseball-bat-rules-guide/">BBCOR vs. USSSA vs. USA Bat Rules</a></li>
            <li><a href="/guides/baseball-and-fastpitch-bat-length-drop-sizing-guide/">Bat Length &amp; Drop Sizing Chart</a></li>
            <li><a href="/guides/baseball-and-softball-fielding-glove-size-web-guide/">Fielding Glove Size &amp; RHT/LHT Guide</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Transparency</h4>
          <ul>
            <li><a href="/stores/">Tracked Stores &amp; Live Status</a></li>
            <li><a href="/brands/">All Tracked Brands</a></li>
            <li><a href="/about/">About &amp; Methodology</a></li>
            <li><a href="/about/#how-we-make-money">How We Make Money</a></li>
            <li><a href="/privacy/">Privacy Policy</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-disclosure-line"><strong>Reader-Supported:</strong> When you click a "View deal" link and buy from a shop, we may earn a small commission at zero extra cost to you. Commissions <strong>never</strong> change how prices are sorted. Lowest in-stock price always ranks #1. <a href="/about/#how-we-make-money">How we make money</a> · <a href="/privacy/">Zero-cookie privacy</a>.</div>
      <div class="footer-bottom">
        <span>&copy; ${config.year} ${escapeHtml(config.siteName)}. Independent baseball &amp; fastpitch softball price comparison.</span>
        <span>Prices checked <time datetime="${escapeHtml(buildDateStr)}" data-build-date="${escapeHtml(buildDateStr)}">${escapeHtml(buildDateStr)}</time> · ECB FX (${escapeHtml(ratesData?.date || 'latest')})</span>
      </div>
    </div>
  </footer>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/community.js" defer></script>${hasGuideLab ? '\n  <script src="/assets/guides-ui.js" defer></script>' : ''}${cfAnalyticsScript}
</body>
</html>
`;
}

export function buildSite(options = {}) {
  const rootDir = options.rootDir || DEFAULT_ROOT;
  const dataDir = options.dataDir || path.join(rootDir, 'data');
  const outDir = options.outDir || path.join(rootDir, 'dist');
  const cacheDir = options.cacheDir || path.join(rootDir, '.cache');

  const config = {
    ...readJsonUtf8(path.join(rootDir, 'site.config.json')),
    ...(options.configOverrides || {})
  };
  const catalog = readJsonUtf8(path.join(dataDir, 'catalog.json'), { generatedAt: null, stats: {}, products: [] });
  const todayDateStr = options.todayDateStr || (catalog?.generatedAt ? String(catalog.generatedAt).slice(0, 10) : getTodayUtcDateStr());
  const stores = readJsonUtf8(path.join(dataDir, 'stores.json'), []);
  const affiliatesList = readJsonUtf8(path.join(dataDir, 'affiliates.json'), []);
  const affiliatesMap = indexAffiliates(affiliatesList);
  const ratesData = readJsonUtf8(path.join(dataDir, 'rates.json'), { base: 'EUR', date: todayDateStr, rates: { EUR: 1, USD: 1.0801, CAD: 1.5412, GBP: 0.8341, AUD: 1.6444, NZD: 2.0117 } });
  const historyData = readJsonUtf8(path.join(dataDir, 'price-history.json'), { floorDate: config.historyFloorDate, products: {} });
  const storeStatusData = readJsonUtf8(path.join(dataDir, 'store-status.json'), { updatedAt: null, stores: {} });
  const prevLastmod = readJsonUtf8(path.join(dataDir, 'lastmod.json'), {});
  const reviewsData = loadReviewsData(dataDir);

  const defaultCur = String(config.defaultCurrency || 'USD').toUpperCase();
  const cardOpts = (extra = {}) => ({ affiliatesMap, defaultCur, ratesData, ...extra });

  const rawProducts = Array.isArray(catalog.products) ? catalog.products : [];
  const dedupRes = dedupAndMergeCatalogProducts(rawProducts, 'dinger');
  const products = dedupRes.products;
  const activeSlugsSet = new Set(products.map((p) => p.slug));
  const redirectsMap = syncRedirectsFile(path.join(dataDir, 'redirects.json'), dedupRes.newRedirects, activeSlugsSet);
  const comparedProducts = products.filter((p) => p.isCompared);
  const enabledStores = stores.filter((s) => s.enabled !== false);
  const totalStoresCount = enabledStores.length;

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });

  writeUtf8(path.join(outDir, 'assets', 'style.css'), compactCss(readUtf8(path.join(rootDir, 'src', 'style.css'))));
  writeUtf8(path.join(outDir, 'assets', 'app.js'), compactJs(readUtf8(path.join(rootDir, 'src', 'app.js'))));
  writeUtf8(path.join(outDir, 'assets', 'community.css'), compactCss(readUtf8(path.join(rootDir, 'src', 'community.css'))));
  writeUtf8(path.join(outDir, 'assets', 'community.js'), compactJs(readUtf8(path.join(rootDir, 'src', 'community.js'))));
  writeUtf8(path.join(outDir, 'assets', 'guides-ui.css'), compactCss(readUtf8(path.join(rootDir, 'src', 'guides-ui.css'))));
  writeUtf8(path.join(outDir, 'assets', 'guides-ui.js'), compactJs(readUtf8(path.join(rootDir, 'src', 'guides-ui.js'))));

  const heroSrc = path.join(rootDir, 'src', 'hero-diamond.jpg');
  if (fs.existsSync(heroSrc)) {
    fs.copyFileSync(heroSrc, path.join(outDir, 'assets', 'hero-diamond.jpg'));
  }

  generateBrandIcons(outDir);

  const sitemapEntries = [];
  const registerPage = (urlPath, htmlContent, isIndexable, contentFingerprint) => {
    const cleanPath = normalizeUrlPath(urlPath);
    const outFile = cleanPath.endsWith('.html')
      ? path.join(outDir, cleanPath.slice(1))
      : path.join(outDir, cleanPath.slice(1), 'index.html');
    writeUtf8(outFile, htmlContent);
    if (isIndexable) {
      sitemapEntries.push({ path: cleanPath, fingerprint: sha256Short(contentFingerprint) });
    }
  };

  const collections = buildCollections(products, config);
  const productColsBySlug = buildProductCollectionIndex(collections);
  const guides = buildGuides(catalog, config);

  const collectionsByCategory = new Map();
  for (const col of collections) {
    if (!collectionsByCategory.has(col.category)) collectionsByCategory.set(col.category, []);
    collectionsByCategory.get(col.category).push(col);
  }

  const brandGroupsMap = new Map();
  for (const p of products) {
    if (!p.brandSlug || p.brandSlug === 'other') continue;
    if (!brandGroupsMap.has(p.brandSlug)) {
      brandGroupsMap.set(p.brandSlug, { name: p.brand, slug: p.brandSlug, products: [] });
    }
    brandGroupsMap.get(p.brandSlug).products.push(p);
  }
  const brandPages = Array.from(brandGroupsMap.values()).map((b) => {
    const comp = b.products.filter((p) => p.isCompared);
    const inSt = b.products.filter((p) => p.inStock);
    const stIds = new Set();
    const mGroups = new Set();
    for (const p of b.products) {
      for (const o of p.offers) {
        if (o.inStock) {
          stIds.add(o.storeId);
          mGroups.add(o.merchantGroup || o.storeId);
        }
      }
    }
    const pricePool = inSt.length > 0 ? inSt : b.products;
    const minPriceUsd = Math.min(...pricePool.map((p) => p.minPriceUsd));
    const isIndexable = b.products.length >= (config.brandMinTotal ?? 6) && comp.length >= (config.brandMinCompared ?? 3) && mGroups.size >= 2;
    return {
      ...b,
      totalCount: b.products.length,
      comparedCount: comp.length,
      storeCount: stIds.size,
      minPriceUsd,
      isIndexable
    };
  }).sort((a, b) => b.comparedCount - a.comparedCount || b.totalCount - a.totalCount || a.name.localeCompare(b.name));
  const indexableBrandsSet = new Set(brandPages.filter((b) => b.isIndexable).map((b) => b.slug));
  const nlDealStats = computeNewsletterDealStats(products);
  config._dealStats = nlDealStats;
  config._liveStores = totalStoresCount;
  config._liveBrands = brandPages.length;

  const dealsProducts = products
    .filter((p) => p.inStock && (p.maxSameSpecSavingPct >= 6 || p.maxRetailSalePct >= 10))
    .sort((a, b) =>
      Number(b.isCompared) - Number(a.isCompared) ||
      Number(!b.oneSizeDeal && b.ageGroup !== 'youth') - Number(!a.oneSizeDeal && a.ageGroup !== 'youth') ||
      Math.max(b.maxSameSpecSavingPct, b.maxRetailSalePct) - Math.max(a.maxSameSpecSavingPct, a.maxRetailSalePct) ||
      (b.inStockMerchantGroupCount || 0) - (a.inStockMerchantGroupCount || 0)
    );
  const dealsMinUsd = dealsProducts.length > 0 ? Math.min(...dealsProducts.map((p) => p.minPriceUsd)) : null;
  const dealsComparedCount = dealsProducts.filter((p) => p.isCompared).length;

  // =========================================================================
  // 1. Homepage `/` - Minimalist Preply x Superprof Portal
  // =========================================================================
  const eligibleHomePool = comparedProducts.filter((p) => !p.oneSizeDeal && p.ageGroup !== 'youth');
  const topSavingsProducts = eligibleHomePool
    .filter((p) => p.maxSameSpecSavingPct >= 5)
    .sort((a, b) => b.maxSameSpecSavingPct - a.maxSameSpecSavingPct || b.inStockStoreCount - a.inStockStoreCount)
    .slice(0, 8);
  const homeShowcase = topSavingsProducts.length >= 4 ? topSavingsProducts : (eligibleHomePool.length >= 4 ? eligibleHomePool.slice(0, 8) : comparedProducts.slice(0, 8));

  const zoneTilesDef = [
    { id: 'bbcor-bats', title: 'BBCOR Baseball Bats (-3)', href: '/bbcor-bats/', icon: SVGS['bbcor-bats'], boxCls: '' },
    { id: 'usssa-bats', title: 'USSSA Baseball Bats', href: '/usssa-bats/', icon: SVGS['usssa-bats'], boxCls: '' },
    { id: 'usa-bats', title: 'USA & Wood Baseball Bats', href: '/usa-bats/', icon: SVGS['usa-bats'], boxCls: ' is-emerald' },
    { id: 'fastpitch-bats', title: 'Fastpitch Softball Bats', href: '/fastpitch-bats/', icon: SVGS['fastpitch-bats'], boxCls: '' },
    { id: 'fielding-gloves', title: 'Baseball & Softball Gloves', href: '/fielding-gloves/', icon: SVGS['fielding-gloves'], boxCls: '' },
    { id: 'deals', title: 'Biggest Price Drops', href: '/deals/', icon: SVGS.deals, boxCls: ' is-promo' }
  ];

  const homeZoneTilesHtml = zoneTilesDef.map((tile) => {
    let compCount = 0;
    let totalCount = 0;
    let minUsd = null;
    if (tile.id === 'deals') {
      totalCount = dealsProducts.length;
      compCount = dealsComparedCount;
      minUsd = dealsMinUsd;
    } else {
      const catProds = products.filter((p) => p.category === tile.id);
      totalCount = catProds.length;
      compCount = catProds.filter((p) => p.isCompared).length;
      const inSt = catProds.filter((p) => p.inStock);
      minUsd = inSt.length > 0 ? Math.min(...inSt.map((p) => p.minPriceUsd)) : null;
    }
    const priceSpan = minUsd != null
      ? `<span data-price-amount="${minUsd}" data-price-currency="USD">${escapeHtml(formatSsrPrice(minUsd, 'USD', defaultCur, ratesData, { wholeIfClean: true }))}</span>`
      : '';
    const subHtml = compCount > 0 && priceSpan
      ? `${compCount} compared · from ${priceSpan}`
      : totalCount > 0 && priceSpan
        ? `${totalCount} models · from ${priceSpan}`
        : `Browse ${escapeHtml(tile.title)}`;

    return `
      <a href="${escapeHtml(tile.href)}" class="zone-tile">
        <div class="zone-icon-box${tile.boxCls}">${tile.icon}</div>
        <div class="zone-text">
          <div class="zone-title">${escapeHtml(tile.title)}</div>
          <div class="zone-sub">${subHtml}</div>
        </div>
        ${SVGS.arrowRight}
      </a>`;
  }).join('');

  const homeGuidesHtml = guides.map((g) => `
    <a href="${escapeHtml(g.path)}" class="cat-card">
      <div>
        <h3>${escapeHtml(g.title)}</h3>
        <p class="cat-tag">${escapeHtml(g.shortSummary || g.summary)}</p>
      </div>
      <div class="cat-card-meta">${g.readingMinutes} min read →</div>
    </a>`).join('');

  const homeTitle = comparedProducts.length > 0
    ? `${config.siteName}: Compare Baseball & Fastpitch Bat & Glove Prices (${totalStoresCount} Stores)`
    : `${config.siteName}: Baseball & Fastpitch Bat & Glove Price Tracker (${totalStoresCount} Stores)`;
  const homeDesc = comparedProducts.length > 0
    ? `Compare real morning and evening prices on ${comparedProducts.length} BBCOR, USSSA, USA, wood, and fastpitch bats and leather fielding gloves across ${totalStoresCount} shops.`
    : `Real price tracker checking ${totalStoresCount} baseball and fastpitch softball shops morning and evening across USD, CAD, EUR, GBP, and AUD.`;

  const totalPricesChecked = catalog?.stats?.totalOffers || products.reduce((acc, p) => acc + (Array.isArray(p.offers) ? p.offers.length : 0), 0);
  const totalBrandsCount = brandPages.length;
  const marqueeBrands = brandPages.slice(0, 18);
  const renderMarqueeRow = (hidden) => `<div class="marquee-row"${hidden ? ' aria-hidden="true"' : ''}>${marqueeBrands.map((b) => `<a href="/brands/${escapeHtml(b.slug)}/"${hidden ? ' tabindex="-1"' : ''}>${escapeHtml(b.name)}</a><span class="marquee-dot" aria-hidden="true"></span>`).join('')}</div>`;
  const brandMarqueeHtml = marqueeBrands.length > 0
    ? `\n    <section class="brand-marquee" aria-label="Brands we compare"><div class="marquee-track">${renderMarqueeRow(false)}${renderMarqueeRow(true)}</div></section>`
    : '';
  const popularHomeCols = collections
    .filter((c) => c.isIndexable && !c.slug.startsWith('under-'))
    .sort((a, b) => b.comparedCount - a.comparedCount)
    .slice(0, 12);
  const popularColsHtml = popularHomeCols.length > 0 ? `
    <section class="home-guides-section" style="padding-top:0">
      <div class="container">
        <div class="section-header">
          <h2>Popular Baseball &amp; Softball Comparisons</h2>
          <a href="/brands/" class="section-link">All ${brandPages.length} brands →</a>
        </div>
        <div class="pill-row">
          ${popularHomeCols.map((c) => `<a class="pill-link" href="${escapeHtml(c.path)}">${escapeHtml(c.h1Base)}</a>`).join('')}
        </div>
      </div>
    </section>` : '';

  const homeBody = `
    <section class="home-hero">
      <div class="container">
        <div class="hero-eyebrow-pill"><span class="live-dot" aria-hidden="true"></span>Prices checked morning &amp; evening · ${totalStoresCount.toLocaleString('en-US')} stores · ${totalBrandsCount.toLocaleString('en-US')} brands</div>
        <h1>Find the best price on your <span>next bat or glove.</span></h1>
        <p>We check ${totalPricesChecked.toLocaleString('en-US')} prices morning and evening across ${totalStoresCount.toLocaleString('en-US')} baseball and fastpitch shops, matched to your exact length, drop, and throwing hand.</p>
        <form class="sp-pill-search" action="/deals/" method="get" data-hero-search-form>
          <div class="sp-pill-field sp-search-wrap" data-global-search>
            ${SVGS.search}
            <input type="search" name="q" placeholder="Search Hype Fire, Wilson A2000, The Goods, Easton Ghost..." aria-label="Search bats and gloves" autocomplete="off">
            <div class="search-dropdown" data-search-dropdown></div>
          </div>
          <div class="sp-pill-field">
            ${SVGS.pin}
            <select name="zone" data-global-zone aria-label="Shipping zone">
              <option value="">All Shipping Zones</option>
              <option value="us">USA</option>
              <option value="ca">Canada</option>
              <option value="uk">UK</option>
              <option value="eu">Europe</option>
              <option value="au">Australia</option>
            </select>
          </div>
          <button type="submit" class="sp-pill-btn">Search</button>
        </form>
        <div class="hero-stats-strip" aria-label="Live catalog statistics">
          <div class="hero-stat-item">
            <strong class="stat-value">${products.length.toLocaleString('en-US')}</strong>
            <span>products</span>
          </div>
          <div class="hero-stat-item">
            <strong class="stat-value">${totalPricesChecked.toLocaleString('en-US')}</strong>
            <span>prices checked</span>
          </div>
          <a href="/stores/" class="hero-stat-item hero-stat-link">
            <strong class="stat-value">${totalStoresCount.toLocaleString('en-US')}</strong>
            <span>stores</span>
          </a>
          <a href="/brands/" class="hero-stat-item hero-stat-link">
            <strong class="stat-value">${totalBrandsCount.toLocaleString('en-US')}</strong>
            <span>brands</span>
          </a>
        </div>
      </div>
    </section>${brandMarqueeHtml}

    <section class="zones-section" aria-label="Browse categories">
      <div class="container">
        <div class="zones-grid">${homeZoneTilesHtml}</div>
      </div>
    </section>

    ${homeShowcase.length > 0 ? `
    <section class="featured-band">
      <div class="container">
        <div class="section-header">
          <h2>Biggest Price Drops</h2>
          <a href="/deals/" class="section-link">See all deals →</a>
        </div>
        <div class="product-grid" data-home-grid>
          ${homeShowcase.map((p, idx) => renderProductCard(p, cardOpts({ priority: idx < 2 }))).join('')}
        </div>
      </div>
    </section>` : ''}

    ${renderNewsletterBand({ siteId: 'dingerscout', siteName: config.siteName, sportLabel: 'baseball bat and glove', apiUrl: config.communityApiUrl || '', hasZones: true, variant: 'home', dealStats: nlDealStats })}

    <section class="minimal-steps" aria-label="How DingerScout works">
      <div class="container">
        <div class="minimal-steps-grid">
          <div class="min-step">
            <div class="min-step-icon">${SVGS.stepClock}</div>
            <h3>${totalStoresCount} Diamond Shops Checked 2x Daily</h3>
            <p>Morning and evening price checks in native USD, CAD, EUR, GBP, and AUD.</p>
          </div>
          <div class="min-step">
            <div class="min-step-icon">${SVGS.stepVerify}</div>
            <h3>Exact Length, Drop &amp; Hand Match</h3>
            <p>Every link opens your exact bat length, drop weight, or RHT/LHT glove in stock at the price shown.</p>
          </div>
          <div class="min-step">
            <div class="min-step-icon">${SVGS.stepGlobe}</div>
            <h3>USA, Canada, UK, EU &amp; AU Zones</h3>
            <p>Filter stores by domestic shipping zone so cross-border shipping rules never waste a click.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="home-guides-section">
      <div class="container">
        <div class="section-header">
          <h2>Buying Guides</h2>
          <a href="/guides/" class="section-link">All guides →</a>
        </div>
        <div class="cat-grid">${homeGuidesHtml}</div>
      </div>
    </section>${popularColsHtml}`;

  const homeJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: config.siteName,
      description: config.tagline,
      url: `${config.siteUrl}/`,
      ...(config.contactEmail ? { email: config.contactEmail } : {}),
      logo: {
        '@type': 'ImageObject',
        url: `${config.siteUrl}/logo.png`,
        width: 512,
        height: 512
      }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: config.siteName,
      url: `${config.siteUrl}/`,
      inLanguage: 'en',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${config.siteUrl}/deals/?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    }
  ];

  const homeFingerprint = JSON.stringify({
    v: 1,
    total: products.length,
    comp: comparedProducts.length,
    top: homeShowcase.map((p) => [p.slug, p.inStockStoreCount, p.bestOffer?.priceNative, p.bestOffer?.currency])
  });
  registerPage('/', renderLayout({
    config,
    ratesData,
    urlPath: '/',
    title: homeTitle,
    description: homeDesc,
    isIndexable: true,
    ogImage: firstProductImage(homeShowcase, config.siteUrl),
    jsonLdBlocks: homeJsonLd,
    todayDateStr,
    bodyHtml: homeBody
  }), true, homeFingerprint);

  // =========================================================================
  // 2. Category Pages `/<category>/`
  // =========================================================================
  const catById = new Map(config.categories.map((c) => [c.id, c]));

  for (const cat of config.categories) {
    const catPath = `/${cat.id}/`;
    const catProducts = products.filter((p) => p.category === cat.id);
    const catCompared = catProducts.filter((p) => p.isCompared);
    const catInStock = catProducts.filter((p) => p.inStock);
    const catStoreIds = new Set();
    for (const p of catProducts) {
      for (const o of p.offers) {
        if (o.inStock) catStoreIds.add(o.storeId);
      }
    }
    const storeNum = catStoreIds.size || totalStoresCount;
    const minUsd = catInStock.length > 0 ? Math.min(...catInStock.map((p) => p.minPriceUsd)) : null;

    const catTitle = catCompared.length > 0
      ? `${cat.name}: Compare Prices Across ${storeNum} ${storeNum === 1 ? 'Store' : 'Stores'} (${config.year}) | ${config.siteName}`
      : `${cat.name}: Tracked Across ${storeNum} ${storeNum === 1 ? 'Store' : 'Stores'} (${config.year}) | ${config.siteName}`;
    const catDesc = minUsd != null
      ? `Compare real prices on ${catProducts.length} ${cat.name.toLowerCase()} (${catCompared.length} in 2+ shops) starting from ${formatMoney(minUsd, 'USD')} across ${pluralShop(storeNum)}.`
      : `${cat.description} Checked morning and evening across ${pluralShop(storeNum)}.`;

    const prefOrder = [
      '33-inch', '32-inch', '31-inch', '30-inch', '34-inch',
      'drop-10', 'drop-8', 'drop-5', 'drop-11', 'drop-9',
      'wood-bats', 'usa-youth-bats',
      'right-hand-throw', 'left-hand-throw', 'infield', 'outfield', 'catchers-mitts', 'first-base-mitts',
      '11-5-inch', '11-75-inch', '12-75-inch', 'youth',
      'under-150', 'under-250', 'under-350'
    ];
    const allCatCols = (collectionsByCategory.get(cat.id) || [])
      .sort((a, b) => Number(b.isIndexable) - Number(a.isIndexable) || b.comparedCount - a.comparedCount);
    const topPills = [...allCatCols]
      .sort((a, b) => {
        const ia = prefOrder.indexOf(a.slug);
        const ib = prefOrder.indexOf(b.slug);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        return Number(b.isIndexable) - Number(a.isIndexable) || b.comparedCount - a.comparedCount;
      })
      .slice(0, 10);
    const extraIndexableCols = allCatCols.filter((c) => c.isIndexable && !topPills.some((tp) => tp.path === c.path));

    const crumbs = [
      { name: 'Home', path: '/' },
      { name: cat.name, path: catPath }
    ];

    const catBody = `
      <div class="container">
        ${renderBreadcrumbsHtml(crumbs)}
        <div class="page-header">
          <h1>${escapeHtml(cat.name)}</h1>
          ${renderStatPills(catProducts.length, catCompared.length, minUsd)}
        </div>
        ${topPills.length > 0 ? `
        <div class="pill-row" aria-label="Quick filters">
          ${topPills.map((sc) => `<a class="pill-link" href="${escapeHtml(sc.path)}">${escapeHtml(sc.shortLabel)}</a>`).join('')}
        </div>` : ''}
        ${renderFilterBar(catProducts)}
        ${catProducts.length > 0
          ? `<div class="product-grid" data-product-grid>${catProducts.map((p, idx) => renderProductCard(p, cardOpts({ priority: idx < 2 }))).join('')}</div>`
          : `<div class="prose-card"><p>Live store collection has not run yet.</p></div>`}
        <div class="seo-footer-block">
          <p class="seo-footer-note">${escapeHtml(cat.heroNote)}</p>
          ${extraIndexableCols.length > 0 ? `<div class="seo-sublinks">${extraIndexableCols.map((sc) => `<a href="${escapeHtml(sc.path)}">${escapeHtml(sc.h1Base)}</a>`).join(' · ')}</div>` : ''}
        </div>
      </div>`;

    const catFp = JSON.stringify({
      v: 1,
      cat: cat.id,
      items: catProducts.map((p) => [p.slug, p.inStockStoreCount, p.bestOffer?.priceNative, p.bestOffer?.currency])
    });
    registerPage(catPath, renderLayout({
      config,
      ratesData,
      urlPath: catPath,
      title: catTitle,
      description: catDesc,
      isIndexable: true,
      ogImage: firstProductImage(catProducts, config.siteUrl),
      currentNav: catPath,
      todayDateStr,
      jsonLdBlocks: [
        renderBreadcrumbJsonLd(config.siteUrl, crumbs),
        renderItemListJsonLd(config.siteUrl, catProducts)
      ],
      bodyHtml: catBody
    }), true, catFp);
  }

  // =========================================================================
  // 3. Long-Tail Collection Pages `/<category>/<slug>/`
  // =========================================================================
  for (const col of collections) {
    const parentCat = catById.get(col.category) || { id: col.category, name: 'Baseball Gear' };
    const crumbs = [
      { name: 'Home', path: '/' },
      { name: parentCat.name, path: `/${parentCat.id}/` },
      { name: col.h1Base, path: col.path }
    ];

    const colTitle = col.comparedCount > 0
      ? `${col.h1Base}: ${col.comparedCount} Compared, from ${formatMoney(col.minPriceUsd, 'USD')} (${config.year}) | ${config.siteName}`
      : `${col.h1Base}: ${col.totalCount} ${col.totalCount === 1 ? 'Product' : 'Products'}, from ${formatMoney(col.minPriceUsd, 'USD')} | ${config.siteName}`;

    const colDesc = col.comparedCount > 0
      ? `Compare real prices on ${col.comparedCount} ${col.h1Base.toLowerCase()} (${col.totalCount} in-stock ${col.totalCount === 1 ? 'model' : 'models'} across ${pluralShop(col.storeCount)}), starting at ${formatMoney(col.minPriceUsd, 'USD')}.`
      : `Browse ${col.totalCount} in-stock ${col.h1Base.toLowerCase()} across ${pluralShop(col.storeCount)}, starting from ${formatMoney(col.minPriceUsd, 'USD')}.`;

    const siblingCols = (collectionsByCategory.get(col.category) || [])
      .filter((c) => c.path !== col.path && c.isIndexable)
      .slice(0, 8);

    const presetAttrs = [
      col.targetSpecKey ? ` data-preset-spec="${escapeHtml(col.targetSpecKey)}"` : '',
      col.comboFilter ? ` data-preset-combo="${escapeHtml(JSON.stringify(col.comboFilter))}"` : ''
    ].join('');

    const colBody = `
      <div class="container">
        ${renderBreadcrumbsHtml(crumbs)}
        <div class="page-header">
          <h1>${escapeHtml(col.h1Base)}</h1>
          ${renderStatPills(col.totalCount, col.comparedCount, col.minPriceUsd)}
        </div>
        ${siblingCols.length > 0 ? `<div class="pill-row">${siblingCols.map((sc) => `<a class="pill-link" href="${escapeHtml(sc.path)}">${escapeHtml(sc.shortLabel)}</a>`).join('')}</div>` : ''}
        ${renderFilterBar(col.products)}
        <div class="product-grid" data-product-grid${presetAttrs}>
          ${col.products.map((p, idx) => renderProductCard(p, cardOpts({ priority: idx < 2, activeSpecKey: col.targetSpecKey }))).join('')}
        </div>
        <div class="seo-footer-block">
          <p class="seo-footer-note">${escapeHtml(col.contextNote)}</p>
        </div>
      </div>`;

    const colFp = JSON.stringify({
      v: 1,
      col: col.path,
      items: col.products.map((p) => [p.slug, p.inStockStoreCount, p.bestOffer?.priceNative, p.bestOffer?.currency])
    });
    registerPage(col.path, renderLayout({
      config,
      ratesData,
      urlPath: col.path,
      title: colTitle,
      description: colDesc,
      isIndexable: col.isIndexable,
      ogImage: firstProductImage(col.products, config.siteUrl),
      currentNav: `/${parentCat.id}/`,
      todayDateStr,
      jsonLdBlocks: [
        renderBreadcrumbJsonLd(config.siteUrl, crumbs),
        renderItemListJsonLd(config.siteUrl, col.products)
      ],
      bodyHtml: colBody
    }), col.isIndexable, colFp);
  }

  // =========================================================================
  // 4. Brands Directory `/brands/` & Individual Brand Pages `/brands/<slug>/`
  // =========================================================================
  const brandsCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Brands', path: '/brands/' }
  ];
  const brandsDirBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(brandsCrumbs)}
      <div class="page-header">
        <h1>Baseball &amp; Fastpitch Brands</h1>
        <div class="stat-pills">
          <span class="stat-pill">${brandPages.length} BRANDS</span>
          <span class="stat-pill accent">${totalStoresCount} SHOPS</span>
        </div>
      </div>
      ${brandPages.length > 0 ? `
      <div class="cat-grid">
        ${brandPages.map((b) => `
          <a href="/brands/${escapeHtml(b.slug)}/" class="cat-card">
            <div>
              <h3>${escapeHtml(b.name)}</h3>
              <p>${b.totalCount} ${b.totalCount === 1 ? 'model' : 'models'} · ${b.storeCount} ${b.storeCount === 1 ? 'store' : 'stores'}</p>
            </div>
            <div class="cat-card-meta">${b.comparedCount > 0 ? `${b.comparedCount} compared · from ${formatMoney(b.minPriceUsd, 'USD')}` : `From ${formatMoney(b.minPriceUsd, 'USD')}`}</div>
          </a>`).join('')}
      </div>` : `<div class="prose-card"><p>Brands populate automatically after the first catalog update.</p></div>`}
    </div>`;

  registerPage('/brands/', renderLayout({
    config,
    ratesData,
    urlPath: '/brands/',
    title: `Baseball & Fastpitch Bat & Glove Brands Across ${totalStoresCount} Stores (${config.year}) | ${config.siteName}`,
    description: `Browse ${brandPages.length} baseball and fastpitch softball bat and glove brands including Rawlings, Wilson, Easton, DeMarini, Louisville Slugger, Marucci, Victus, Mizuno, Warstic, and 44 Pro.`,
    isIndexable: true,
    currentNav: '/brands/',
    todayDateStr,
    jsonLdBlocks: [renderBreadcrumbJsonLd(config.siteUrl, brandsCrumbs)],
    bodyHtml: brandsDirBody
  }), true, JSON.stringify(brandPages.map((b) => [b.slug, b.totalCount, b.comparedCount])));

  for (const b of brandPages) {
    const bPath = `/brands/${b.slug}/`;
    const crumbs = [
      { name: 'Home', path: '/' },
      { name: 'Brands', path: '/brands/' },
      { name: b.name, path: bPath }
    ];

    const bTitle = b.comparedCount > 0
      ? `${b.name} Bats & Gloves: ${b.comparedCount} Compared, from ${formatMoney(b.minPriceUsd, 'USD')} (${config.year}) | ${config.siteName}`
      : `${b.name} Bats & Gloves: ${b.totalCount} ${b.totalCount === 1 ? 'Product' : 'Products'}, from ${formatMoney(b.minPriceUsd, 'USD')} | ${config.siteName}`;
    const bDesc = b.comparedCount > 0
      ? `Compare real prices on ${b.comparedCount} ${b.name} bats and fielding gloves (${b.totalCount} ${b.totalCount === 1 ? 'model' : 'models'} across ${pluralShop(b.storeCount)}) starting at ${formatMoney(b.minPriceUsd, 'USD')}.`
      : `Browse ${b.totalCount} ${b.name} bats and fielding gloves across ${pluralShop(b.storeCount)} starting at ${formatMoney(b.minPriceUsd, 'USD')}.`;

    const bBody = `
      <div class="container">
        ${renderBreadcrumbsHtml(crumbs)}
        <div class="page-header">
          <h1>${escapeHtml(b.name)} Bats &amp; Gloves</h1>
          ${renderStatPills(b.totalCount, b.comparedCount, b.minPriceUsd)}
        </div>
        ${renderFilterBar(b.products)}
        <div class="product-grid" data-product-grid>
          ${b.products.map((p, idx) => renderProductCard(p, cardOpts({ priority: idx < 2 }))).join('')}
        </div>
      </div>`;

    const bFp = JSON.stringify({
      v: 1,
      brand: b.slug,
      items: b.products.map((p) => [p.slug, p.inStockStoreCount, p.bestOffer?.priceNative, p.bestOffer?.currency])
    });
    registerPage(bPath, renderLayout({
      config,
      ratesData,
      urlPath: bPath,
      title: bTitle,
      description: bDesc,
      isIndexable: b.isIndexable,
      ogImage: firstProductImage(b.products, config.siteUrl),
      currentNav: '/brands/',
      todayDateStr,
      jsonLdBlocks: [
        renderBreadcrumbJsonLd(config.siteUrl, crumbs),
        renderItemListJsonLd(config.siteUrl, b.products)
      ],
      bodyHtml: bBody
    }), b.isIndexable, bFp);
  }

  // =========================================================================
  // 5. Product Comparison Pages `/p/<slug>/`
  // =========================================================================
  for (const p of products) {
    const pPath = `/p/${p.slug}/`;
    const parentCat = catById.get(p.category) || { id: 'bbcor-bats', name: 'BBCOR Baseball Bats' };
    const cleanPTitle = stripEmDash(p.title);
    const crumbs = [
      { name: 'Home', path: '/' },
      { name: parentCat.name, path: `/${parentCat.id}/` },
      { name: cleanPTitle, path: pPath }
    ];

    const isIndexable = Boolean(p.isCompared);
    const trackedShopCount = new Set(p.offers.map((o) => o.storeId)).size;

    let pTitle;
    let pDesc;
    if (p.isCompared) {
      pTitle = `${cleanPTitle}: from ${formatMoney(p.minPriceUsd, 'USD')} (${pluralStore(p.inStockStoreCount)} compared) | ${config.siteName}`;
      const savingClause = p.maxSameSpecSavingPct >= 5
        ? ` Save up to ${p.maxSameSpecSavingPct}% on the exact same spec.`
        : '';
      pDesc = `Compare live prices and in-stock specs for ${cleanPTitle} across ${pluralStore(p.inStockStoreCount)}, from ${formatMoney(p.minPriceUsd, 'USD')} to ${formatMoney(p.maxPriceUsd, 'USD')}.${savingClause}`;
    } else if (p.inStockStoreCount >= 2) {
      pTitle = `${cleanPTitle}: from ${formatMoney(p.minPriceUsd, 'USD')} (${p.brand} Sister Stores) | ${config.siteName}`;
      pDesc = `${cleanPTitle} is available across ${p.inStockStoreCount} ${p.brand} group stores starting from ${formatMoney(p.minPriceUsd, 'USD')}.`;
    } else if (p.inStockStoreCount === 1 && p.bestOffer) {
      const nativeFormatted = formatMoney(p.bestOffer.priceNative, p.bestOffer.currency);
      pTitle = `${cleanPTitle}: ${nativeFormatted} at ${p.bestOffer.storeName} | ${config.siteName}`;
      pDesc = `${cleanPTitle} is currently in stock at ${p.bestOffer.storeName} for ${nativeFormatted} (${p.bestOffer.currency}). Tracked morning and evening by ${config.siteName}.`;
    } else {
      pTitle = `${cleanPTitle}: Out of Stock | ${config.siteName}`;
      pDesc = `${cleanPTitle} is currently out of stock across ${trackedShopCount} tracked ${trackedShopCount === 1 ? 'store' : 'stores'}.`;
    }

    const prodReviews = reviewsData.products?.[p.slug] || null;
    const pJsonLd = [renderBreadcrumbJsonLd(config.siteUrl, crumbs)];
    if (isIndexable) {
      const liveOffersForLd = (p.offers || []).filter((o) => o.inStock).slice(0, 15).map((o) => ({
        '@type': 'Offer',
        price: Number(o.minPriceNative).toFixed(2),
        priceCurrency: o.currency,
        availability: 'https://schema.org/InStock',
        url: applyStoreAffiliate(o.url, o.storeId, affiliatesMap),
        seller: { '@type': 'Organization', name: o.storeName }
      }));
      const prodLd = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: cleanPTitle,
        sku: p.slug,
        brand: { '@type': 'Brand', name: p.brand },
        category: parentCat.name,
        url: buildCanonicalUrl(config.siteUrl, pPath),
        ...buildProductReviewSchema(prodReviews),
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'USD',
          lowPrice: p.minPriceUsd.toFixed(2),
          highPrice: p.maxPriceUsd.toFixed(2),
          offerCount: p.inStockStoreCount,
          availability: 'https://schema.org/InStock',
          ...(liveOffersForLd.length > 0 ? { offers: liveOffersForLd } : {})
        }
      };
      if (p.image) prodLd.image = [p.image];
      if (p.descriptionSnippet) prodLd.description = stripEmDash(p.descriptionSnippet);
      pJsonLd.push(prodLd);
    }

    const hist = getProductHistoryMetrics(historyData, p.slug, {
      floorDate: config.historyFloorDate,
      minDaysFor30dLow: config.minDaysFor30dLow ?? 7,
      todayDateStr
    });

    const renderAxisGroup = (label, attrName, allLabel, values) => {
      if (!values || values.length === 0) return '';
      return `
      <div class="pdp-filter-group">
        <div class="color-selector-label">${escapeHtml(label)}</div>
        <div class="color-pills">
          <button type="button" class="color-pill active" ${attrName}="all">${escapeHtml(allLabel)}</button>
          ${values.map((v) => `<button type="button" class="color-pill" ${attrName}="${escapeHtml(v)}">${escapeHtml(v)}</button>`).join('')}
        </div>
      </div>`;
    };

    let axesPillsHtml = '';
    if (p.category === 'fielding-gloves') {
      axesPillsHtml = [
        renderAxisGroup('Throwing Hand', 'data-dim1-select', 'All Hands', p.inStockHands),
        (p.inStockGloveSizes && p.inStockGloveSizes.length > 1) ? renderAxisGroup('Glove Size', 'data-dim2-select', 'All Sizes', p.inStockGloveSizes) : ''
      ].join('');
    } else {
      axesPillsHtml = [
        renderAxisGroup('Bat Length', 'data-dim1-select', 'All Lengths', p.inStockLengths),
        (p.inStockDrops && p.inStockDrops.length > 1) ? renderAxisGroup('Weight / Drop', 'data-dim2-select', 'All Weights', p.inStockDrops) : ''
      ].join('');
    }

    const zonePillsHtml = `
      <div class="pdp-filter-group">
        <div class="color-selector-label">Ships From (Zone) <span id="pdp-filter-status"></span></div>
        <div class="color-pills">
          <button type="button" class="color-pill active" data-zone-select="all">All Zones</button>
          <button type="button" class="color-pill" data-zone-select="us">USA</button>
          <button type="button" class="color-pill" data-zone-select="ca">Canada</button>
          <button type="button" class="color-pill" data-zone-select="uk">UK</button>
          <button type="button" class="color-pill" data-zone-select="eu">Europe</option>
          <button type="button" class="color-pill" data-zone-select="au">Australia</button>
        </div>
      </div>`.replace('</option>', '</button>');

    const marketRangeHtml = (p.inStockStoreCount >= 2 && p.maxPriceUsd > p.minPriceUsd) ? `
      <div class="market-range-box">
        <div class="market-range-labels">
          <span style="color:var(--emerald)">Low: <span class="range-num" data-price-amount="${p.minPriceUsd}" data-price-currency="USD">${escapeHtml(formatMoney(p.minPriceUsd, 'USD'))}</span></span>
          <span style="color:var(--ink2)">Market Price Spread (${p.inStockStoreCount} stores)</span>
          <span style="color:var(--muted)">High: <span class="range-num" data-price-amount="${p.maxPriceUsd}" data-price-currency="USD">${escapeHtml(formatMoney(p.maxPriceUsd, 'USD'))}</span></span>
        </div>
        <div class="market-range-bar" aria-hidden="true"></div>
      </div>` : '';

    let markedFirstInStock = false;
    const offerRowsHtml = p.offers.map((o) => {
      const isBestRow = o.inStock && !markedFirstInStock;
      if (isBestRow) markedFirstInStock = true;

      const affOfferUrl = applyStoreAffiliate(o.url, o.storeId, affiliatesMap);
      const affVariants = (o.variants || []).map((v) => [
        v[0],
        v[1],
        v[2],
        v[3],
        v[4],
        v[5],
        applyStoreAffiliate(v[6] || o.url, o.storeId, affiliatesMap)
      ]);

      const maxNat = o.maxPriceNative ?? o.minPriceNative;
      const hasRowSpread = Boolean(o.inStock && maxNat > o.minPriceNative + 0.02);
      const bestSpecs = o.inStock ? (o.bestPriceSpecs || []).filter((s) => s && s !== 'In stock') : [];
      const otherSpecs = o.inStock ? (o.otherSpecs || []).filter(Boolean) : [];

      let specBadges;
      if (!o.inStock) {
        specBadges = '<span class="offer-price-native">Sold out</span>';
      } else if (bestSpecs.length === 0) {
        specBadges = '<span class="offer-price-native">In stock</span>';
      } else {
        const shownSpecs = bestSpecs.slice(0, 6);
        const extraBest = bestSpecs.length > 6 ? `<span class="size-tag">+${bestSpecs.length - 6} more</span>` : '';
        const otherNoteHtml = otherSpecs.length > 0
          ? `<div class="other-sizes-note">+ ${escapeHtml(otherSpecs.slice(0, 4).join(', '))}${otherSpecs.length > 4 ? ` +${otherSpecs.length - 4} more` : ''}${hasRowSpread ? ` (up to <span data-price-amount="${maxNat}" data-price-currency="${escapeHtml(o.currency)}">${escapeHtml(formatSsrPrice(maxNat, o.currency, defaultCur, ratesData))}</span>)` : ''}</div>`
          : '';
        specBadges = `<div class="size-tags">${shownSpecs.map((sp) => `<span class="size-tag">${escapeHtml(sp)}</span>`).join('')}${extraBest}</div>${otherNoteHtml}`;
      }

      const oldPriceSpan = o.compareNative && o.inStock
        ? `<span class="offer-compare-old" data-price-amount="${o.compareNative}" data-price-currency="${escapeHtml(o.currency)}">${escapeHtml(formatSsrPrice(o.compareNative, o.currency, defaultCur, ratesData))}</span>`
        : '';

      const brandTag = o.storeType === 'brand'
        ? '<span class="brand-origin-tag">Official Brand</span>'
        : '';

      const zoneName = ZONE_LABELS[o.zone] || o.country;

      return `
        <tr class="${isBestRow ? 'is-best' : ''}${!o.inStock ? ' is-oos' : ''}"
          data-offer-row
          data-store-id="${escapeHtml(o.storeId)}"
          data-store-name="${escapeHtml(o.storeName)}"
          data-store-country="${escapeHtml(o.country)}"
          data-store-zone="${escapeHtml(o.zone)}"
          data-store-currency="${escapeHtml(o.currency)}"
          data-default-native="${o.minPriceNative}"
          data-default-max-native="${maxNat}"
          data-default-usd="${o.minPriceUsd}"
          data-default-instock="${o.inStock ? '1' : '0'}"
          data-default-specs="${escapeHtml(bestSpecs.join('|'))}"
          data-default-other-specs="${escapeHtml(otherSpecs.join('|'))}"
          data-default-url="${escapeHtml(affOfferUrl)}"
          data-variants="${escapeHtml(JSON.stringify(affVariants))}">
          <td>
            <div class="store-cell-name">
              <span>${escapeHtml(o.storeName)}</span>
              <span class="country-tag">[${escapeHtml(o.country)} · ${escapeHtml(o.currency)}]</span>
              ${brandTag}
              <span class="best-tag" data-best-badge style="${isBestRow ? '' : 'display:none'}">Lowest Price</span>
            </div>
            <div class="zone-ship-note">Ships from ${escapeHtml(zoneName)}</div>
          </td>
          <td data-row-specs>${specBadges}</td>
          <td>
            <div>
              <small class="price-from" data-row-from style="${hasRowSpread ? '' : 'display:none'}">from </small><span class="offer-price-main" data-row-price data-price-amount="${o.minPriceNative}" data-price-currency="${escapeHtml(o.currency)}">${escapeHtml(formatSsrPrice(o.minPriceNative, o.currency, defaultCur, ratesData))}</span>
              ${oldPriceSpan}
            </div>
            <div class="offer-price-native" data-native-note data-store-currency="${escapeHtml(o.currency)}" data-native-amount="${o.minPriceNative}">
              Checkout in ${escapeHtml(o.currency)}: ${escapeHtml(formatMoney(o.minPriceNative, o.currency))}
            </div>
          </td>
          <td class="ta-r">
            <a href="${escapeHtml(affOfferUrl)}"
               class="btn-deal${!o.inStock ? ' oos' : ''}"
               data-row-deal
               rel="sponsored nofollow noopener"
               target="_blank">${o.inStock ? 'View deal →' : 'Out of stock'}</a>
          </td>
        </tr>`;
    }).join('');

    const related = products
      .filter((other) => other.slug !== p.slug && other.category === p.category && other.ageGroup === p.ageGroup && other.inStock)
      .slice(0, 4);

    const primaryOffer = p.offers.find((o) => o.inStock) || p.offers[0];
    const primaryOfferUrl = primaryOffer ? applyStoreAffiliate(primaryOffer.url, primaryOffer.storeId, affiliatesMap) : '';
    const totalProductSpecs = new Set(p.offers.filter((o) => o.inStock).flatMap((o) => (o.variants || []).map((v) => `${v[0]}|${v[1]}|${v[2]}`))).size;
    const initialBestSub = primaryOffer ? buildBestPriceSubText(primaryOffer, totalProductSpecs) : '';
    const specHeaderCol = p.category === 'fielding-gloves'
      ? 'Specs in Stock (Throw · Size)'
      : 'Lengths &amp; Weights in Stock';

    const pBody = `
      <div class="container">
        ${renderBreadcrumbsHtml(crumbs)}
        <div class="product-top">
          <div class="product-gallery">
            ${buildShopifyImgTag(p.image, cleanPTitle, {
              priority: true,
              id: 'product-main-image',
              extraData: p.image ? `data-default-src="${escapeHtml(p.image)}"` : ''
            })}
          </div>
          <div class="product-summary">
            <div class="card-brand">${p.brandSlug && p.brandSlug !== 'other' ? `<a href="/brands/${escapeHtml(p.brandSlug)}/">${escapeHtml(p.brand)}</a>` : `<span>${escapeHtml(p.brand)}</span>`} · <a href="/${escapeHtml(parentCat.id)}/">${escapeHtml(parentCat.name)}</a></div>
            <h1>${escapeHtml(cleanPTitle)}</h1>
            <div class="spec-chips">
              <span class="spec-chip">${escapeHtml(AGE_LABELS[p.ageGroup] || 'Adult')}</span>
              <span class="spec-chip">${escapeHtml(describeProductProfile(p))}</span>
              ${p.maxSameSpecSavingPct >= 5 && p.sameSpecSavingDetail ? `<span class="spec-chip chip-save">Up to ${p.maxSameSpecSavingPct}% cheaper (${escapeHtml(p.sameSpecSavingDetail.specLabel)})</span>` : ''}
              ${renderCompareButton(p, 'pdp-compare-btn', affiliatesMap)}
            </div>

            ${primaryOffer ? `
            <div class="best-price-box" id="best-price-box">
              <div>
                <div id="best-price-label" class="best-lbl">
                  ${p.inStockStoreCount >= 2 ? `Lowest across ${p.inStockStoreCount} in-stock stores` : p.inStockStoreCount === 1 ? `In stock at ${escapeHtml(primaryOffer.storeName)}` : 'Sold out right now'}
                </div>
                <div class="best-price-amount" id="best-price-value" data-price-amount="${primaryOffer.minPriceNative}" data-price-currency="${escapeHtml(primaryOffer.currency)}">${escapeHtml(formatSsrPrice(primaryOffer.minPriceNative, primaryOffer.currency, defaultCur, ratesData))}</div>
                <div id="best-price-sub" class="price-sub-warn" style="${initialBestSub ? '' : 'display:none'}" data-default-sub="${escapeHtml(initialBestSub)}">${escapeHtml(initialBestSub)}</div>
                ${hist.hasEnoughFor30dLow && hist.low30dUsd != null ? `<div class="best-lbl">30-day low: <span data-price-amount="${hist.low30dUsd}" data-price-currency="USD">${escapeHtml(formatMoney(hist.low30dUsd, 'USD'))}</span></div>` : ''}
              </div>
              <a href="${escapeHtml(primaryOfferUrl)}" id="best-price-cta" class="btn-deal${!primaryOffer.inStock ? ' oos' : ''}" rel="sponsored nofollow noopener" target="_blank">
                ${primaryOffer.inStock ? `Best deal at ${escapeHtml(primaryOffer.storeName)} →` : 'Check store →'}
              </a>
            </div>` : ''}

            ${marketRangeHtml}
            ${axesPillsHtml}
            ${zonePillsHtml}
          </div>
        </div>

        <section class="offers-card pdp-offers-card">
          <div class="offers-card-header">
            <h2>Store Prices (${p.inStockStoreCount} in stock across ${p.offers.length} ${p.offers.length === 1 ? 'listing' : 'listings'})</h2>
            <span class="ranking-guarantee">Lowest price ranks #1 · Direct links to your exact spec</span>
          </div>
          <div class="table-wrap">
            <table class="offers-table">
              <thead>
                <tr>
                  <th>Shop &amp; Zone</th>
                  <th>${specHeaderCol}</th>
                  <th>Price</th>
                  <th class="ta-r">Shop Link</th>
                </tr>
              </thead>
              <tbody id="offers-tbody" data-pdp-cat="${escapeHtml(p.category)}">
                ${offerRowsHtml}
                <tr id="offers-empty-row" style="display:none">
                  <td colspan="4" style="text-align:center;padding:1.4rem">
                    No tracked shops have that exact spec and shipping zone in stock right now.
                    <button type="button" id="pdp-reset-filters" class="color-pill" style="margin-left:0.5rem">Reset filters</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        ${renderGearDnaCard(p)}
        ${renderCommunitySection({
          siteId: 'dingerscout',
          siteName: config.siteName,
          slug: p.slug,
          verdict: computeScoutValueVerdict({
            minUsd: p.minPriceUsd,
            maxUsd: p.maxPriceUsd,
            savingPct: p.maxSameSpecSavingPct || 0,
            retailSalePct: p.maxRetailSalePct || 0,
            storeCount: p.inStockStoreCount,
            low30dUsd: hist.low30dUsd,
            has30dLow: hist.hasEnoughFor30dLow
          }),
          productReviews: prodReviews,
          apiUrl: config.communityApiUrl || ''
        })}
        ${p.descriptionSnippet ? `<details class="store-desc-toggle"><summary>Store product details</summary><p>${escapeHtml(stripEmDash(p.descriptionSnippet))}${p.descriptionSnippet.length >= 355 ? '…' : ''}</p></details>` : ''}

        <section class="history-card">
          <h2>Price History</h2>
          ${hist.hasEnoughFor30dLow
            ? `<p style="margin:0;font-size:0.87rem;color:var(--ink2)">30-day range (${hist.validDaysCount} daily checks): <strong><span data-price-amount="${hist.low30dUsd}" data-price-currency="USD">${escapeHtml(formatMoney(hist.low30dUsd, 'USD'))}</span></strong> to <strong><span data-price-amount="${hist.high30dUsd}" data-price-currency="USD">${escapeHtml(formatMoney(hist.high30dUsd, 'USD'))}</span></strong>.</p>${renderPriceHistorySvg(hist.points)}`
            : `<p style="margin:0;font-size:0.87rem;color:var(--muted)">30-day low unlocks once ${config.minDaysFor30dLow ?? 7} days of daily checks are logged (${hist.validDaysCount} of ${config.minDaysFor30dLow ?? 7} days since ${escapeHtml(config.historyFloorDate)}).</p>${renderPriceHistorySvg(hist.points)}`}
        </section>
        ${renderPdpTieredLinks({
          parentCat,
          brandName: p.brand,
          brandSlug: p.brandSlug,
          brandIsIndexable: indexableBrandsSet.has(p.brandSlug),
          productCollections: productColsBySlug.get(p.slug) || [],
          guidePath: p.category === 'fielding-gloves' ? '/guides/baseball-and-softball-fielding-glove-size-web-guide/' : '/guides/bbcor-vs-usssa-vs-usa-baseball-bat-rules-guide/',
          guideLabel: p.category === 'fielding-gloves' ? 'Interactive Baseball Diamond Glove Finder' : '3D Bat Stamp & Barrel Rules Lab'
        })}

        ${related.length > 0 ? `
        <section class="section">
          <div class="section-header">
            <h2>Other ${escapeHtml(parentCat.name)} to Compare</h2>
            <a href="/${escapeHtml(parentCat.id)}/" class="section-link">See all ${escapeHtml(parentCat.name)} →</a>
          </div>
          <div class="product-grid">
            ${related.map((r) => renderProductCard(r, cardOpts())).join('')}
          </div>
        </section>` : ''}
        ${(() => {
          if (!isIndexable) return '';
          const inSt = p.offers.filter((o) => o.inStock);
          if (inSt.length < 2) return '';
          const lowO = inSt[0];
          const highO = inSt[inSt.length - 1];
          const spread = highO.minPriceUsd - lowO.minPriceUsd;
          const mCount = p.inStockMerchantGroupCount || inSt.length;
          const origins = Array.from(new Set(inSt.map((o) => o.country))).join(', ');
          const spTxt = summarizeProductInStockSpecs(p) || 'standard specs';
          const summaryTxt = spread >= 0.5 && highO.storeId !== lowO.storeId
            ? `Live price comparison for ${cleanPTitle}: lowest in-stock offer is ${formatMoney(lowO.minPriceUsd, 'USD')} at ${lowO.storeName}, compared to ${formatMoney(highO.minPriceUsd, 'USD')} at ${highO.storeName} (${formatMoney(spread, 'USD')} price spread across ${mCount} independent merchants shipping from ${origins}). Specs in stock today: ${spTxt}.`
            : `Live price comparison for ${cleanPTitle}: ${formatMoney(lowO.minPriceUsd, 'USD')} across ${mCount} independent merchants (${inSt.map((o) => o.storeName).slice(0, 4).join(', ')}), shipping from ${origins}. Specs in stock today: ${spTxt}.`;
          return `<div class="seo-footer-block"><p class="seo-footer-note">${escapeHtml(summaryTxt)}</p></div>`;
        })()}
      </div>`;

    const pFp = JSON.stringify({
      v: 1,
      slug: p.slug,
      title: cleanPTitle,
      compared: isIndexable,
      offers: p.offers.map((o) => [o.storeId, o.handle, o.inStock, o.minPriceNative, o.currency, o.bestVariantId])
    });

    registerPage(pPath, renderLayout({
      config,
      ratesData,
      urlPath: pPath,
      title: pTitle,
      description: pDesc,
      isIndexable,
      ogImage: p.image || '',
      currentNav: `/${parentCat.id}/`,
      todayDateStr,
      jsonLdBlocks: pJsonLd,
      bodyHtml: pBody
    }), isIndexable, pFp);
  }

  // =========================================================================
  // 6. Deals Page `/deals/`
  // =========================================================================
  const dealsCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Deals', path: '/deals/' }
  ];
  const dealsBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(dealsCrumbs)}
      <div class="page-header">
        <h1>Live Bat &amp; Glove Deals</h1>
        ${renderStatPills(dealsProducts.length, dealsComparedCount, dealsMinUsd)}
      </div>
      ${renderNewsletterBand({ siteId: 'dingerscout', siteName: config.siteName, sportLabel: 'baseball bat and glove', apiUrl: config.communityApiUrl || '', hasZones: true, variant: 'deals', dealStats: nlDealStats })}
      ${renderFilterBar(dealsProducts)}
      ${dealsProducts.length > 0
        ? `<div class="product-grid" data-product-grid>${dealsProducts.map((p, idx) => renderProductCard(p, cardOpts({ priority: idx < 2 }))).join('')}</div>`
        : `<div class="prose-card"><p>Live deals show up automatically after each catalog check.</p></div>`}
      <div class="seo-footer-block">
        <p class="seo-footer-note">Certified baseball bats, fastpitch softball bats, and leather fielding gloves currently discounted below retail or showing verified same-spec price gaps across independent shops.</p>
      </div>
    </div>`;

  registerPage('/deals/', renderLayout({
    config,
    ratesData,
    urlPath: '/deals/',
    title: `Live Baseball & Fastpitch Bat & Glove Deals (${config.year}) | ${config.siteName}`,
    description: `Browse ${dealsProducts.length} live price drops on Rawlings, Wilson, Easton, DeMarini, Louisville Slugger, Marucci, Victus, and Mizuno bats and gloves.`,
    isIndexable: true,
    ogImage: firstProductImage(dealsProducts, config.siteUrl),
    currentNav: '/deals/',
    todayDateStr,
    jsonLdBlocks: [
      renderBreadcrumbJsonLd(config.siteUrl, dealsCrumbs),
      renderItemListJsonLd(config.siteUrl, dealsProducts)
    ],
    bodyHtml: dealsBody
  }), true, JSON.stringify(dealsProducts.slice(0, 50).map((p) => [p.slug, p.bestOffer?.priceNative, p.bestOffer?.currency])));

  // =========================================================================
  // 7. Guides Index `/guides/` & Individual Guides `/guides/<slug>/`
  // =========================================================================
  const guidesCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Guides', path: '/guides/' }
  ];
  const guidesIndexBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(guidesCrumbs)}
      <div class="page-header">
        <h1>Pro-Shop Buying Guides</h1>
        <p class="context-note">Practical answers on BBCOR (-3) vs. USSSA vs. USA bat rules, length and drop sizing charts, and leather glove patterns.</p>
      </div>
      <div class="cat-grid">
        ${guides.map((g) => `
          <a href="${escapeHtml(g.path)}" class="cat-card">
            <div>
              <h3>${escapeHtml(g.title)}</h3>
              <p>${escapeHtml(g.summary)}</p>
            </div>
            <div class="cat-card-meta">${g.readingMinutes} min read →</div>
          </a>`).join('')}
      </div>
    </div>`;

  registerPage('/guides/', renderLayout({
    config,
    ratesData,
    urlPath: '/guides/',
    title: `Baseball & Fastpitch Bat & Glove Buying Guides (${config.year}) | ${config.siteName}`,
    description: `League certification rules (BBCOR -3, USSSA 1.15 BPF, USA Baseball), bat length and drop sizing charts, and RHT vs. LHT leather glove buying guides.`,
    isIndexable: true,
    currentNav: '/guides/',
    todayDateStr,
    jsonLdBlocks: [renderBreadcrumbJsonLd(config.siteUrl, guidesCrumbs)],
    bodyHtml: guidesIndexBody
  }), true, JSON.stringify({ guides: guides.map((g) => g.slug), count: products.length }));

  for (const g of guides) {
    const gCrumbs = [
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/guides/' },
      { name: g.title, path: g.path }
    ];
    const gFaqHtml = Array.isArray(g.faqs) && g.faqs.length
      ? `<section class="gl-faq-wrap"><h2>Frequently Asked Questions</h2>${g.faqs.map(([q, a]) => `<details class="gl-faq-item"><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`).join('')}</section>`
      : '';
    const gBody = `
      <div class="container">
        ${renderBreadcrumbsHtml(gCrumbs)}
        <article class="prose-card" style="margin-top:0.75rem">
          <div style="font-size:0.78rem;font-weight:700;color:var(--emerald);text-transform:uppercase">${g.readingMinutes} Min Read · Interactive 3D Pro-Shop Guide</div>
          <h1 style="margin:0.35rem 0 1rem;font-size:clamp(1.5rem,2.6vw,2.05rem)">${escapeHtml(g.title)}</h1>
          ${injectGuideNewsletter(g.bodyHtml, renderNewsletterBand({ siteId: 'dingerscout', siteName: config.siteName, sportLabel: 'baseball bat and glove', apiUrl: config.communityApiUrl || '', hasZones: true, variant: 'guide', dealStats: nlDealStats }))}
          ${renderGuideTierHub({ currentSlug: g.slug, allGuides: guides, categories: config.categories, collections, topBrands: brandPages, chipStyle: 'pill' })}
          ${gFaqHtml}
        </article>
      </div>`;

    const articleLd = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: g.metaDescription,
      url: buildCanonicalUrl(config.siteUrl, g.path),
      datePublished: '2026-12-13',
      dateModified: todayDateStr,
      author: {
        '@type': 'Organization',
        name: config.siteName,
        url: `${config.siteUrl}/`
      },
      publisher: {
        '@type': 'Organization',
        name: config.siteName,
        url: `${config.siteUrl}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${config.siteUrl.replace(/\/+$/, '')}/logo.png`,
          width: 512,
          height: 512
        }
      }
    };
    const gJsonLd = [renderBreadcrumbJsonLd(config.siteUrl, gCrumbs), articleLd];
    if (Array.isArray(g.faqs) && g.faqs.length) {
      gJsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: g.faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
      });
    }

    registerPage(g.path, renderLayout({
      config,
      ratesData,
      urlPath: g.path,
      title: g.metaTitle,
      description: g.metaDescription,
      isIndexable: true,
      ogType: 'article',
      currentNav: '/guides/',
      todayDateStr,
      hasGuideLab: true,
      jsonLdBlocks: gJsonLd,
      bodyHtml: gBody
    }), true, JSON.stringify({ slug: g.slug, v: 2, total: products.length, comp: comparedProducts.length }));
  }

  // =========================================================================
  // 8. Tracked Stores Status Page `/stores/`
  // =========================================================================
  const storesCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Tracked Stores', path: '/stores/' }
  ];
  const storeRowsHtml = enabledStores.map((s) => {
    const st = storeStatusData?.stores?.[s.id] || null;
    let statusBadge;
    if (!st) {
      statusBadge = '<span class="status-pill status-warn">Pending</span>';
    } else if (st.status === 'ok') {
      statusBadge = '<span class="status-pill status-ok">Live</span>';
    } else if (st.status === 'cached') {
      statusBadge = '<span class="status-pill status-warn">72h Cache</span>';
    } else {
      statusBadge = '<span class="status-pill status-err">Offline</span>';
    }

    const lastCheckStr = st?.lastSuccessAt ? st.lastSuccessAt.slice(0, 16).replace('T', ' ') + ' UTC' : '-';
    const storeUrl = `https://${s.domain}`;
    const inStockNum = st ? (st.inStockGearCount ?? '-') : '-';

    return `
      <tr>
        <td>
          <strong><a href="${escapeHtml(storeUrl)}" rel="sponsored nofollow noopener" target="_blank">${escapeHtml(s.name)}</a></strong>
          <div style="font-size:0.76rem;color:var(--muted)">${escapeHtml(s.domain)}</div>
        </td>
        <td><span class="country-tag">[${escapeHtml(s.country)} · ${escapeHtml(s.currency)}]</span></td>
        <td>${escapeHtml(ZONE_LABELS[s.zone] || s.country)}</td>
        <td>${s.type === 'brand' ? '<span class="brand-origin-tag">Official Brand</span>' : 'Pro Shop'}</td>
        <td>${inStockNum}</td>
        <td>${st ? st.comparedCount : '-'}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.78rem;color:var(--muted)">${escapeHtml(lastCheckStr)}</td>
      </tr>`;
  }).join('');

  const storesBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(storesCrumbs)}
      <div class="page-header">
        <h1>Tracked Baseball &amp; Softball Shops (${totalStoresCount})</h1>
        <div class="stat-pills">
          <span class="stat-pill accent">${totalStoresCount} LIVE SHOPS</span>
          <span class="stat-pill">NATIVE CURRENCIES</span>
        </div>
      </div>
      <div class="offers-card">
        <div class="table-wrap">
          <table class="offers-table">
            <thead>
              <tr>
                <th>Shop</th>
                <th>Country &amp; Currency</th>
                <th>Zone</th>
                <th>Type</th>
                <th>Gear in Stock</th>
                <th>In 2+ Shops</th>
                <th>Status</th>
                <th>Last Checked</th>
              </tr>
            </thead>
            <tbody>${storeRowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>`;

  registerPage('/stores/', renderLayout({
    config,
    ratesData,
    urlPath: '/stores/',
    title: `Tracked Baseball & Fastpitch Shops (${totalStoresCount} Live) | ${config.siteName}`,
    description: `Live feed status, native checkout currencies, shipping zones, and multi-shop overlap counts for all ${pluralShop(totalStoresCount)} tracked by ${config.siteName}.`,
    isIndexable: true,
    todayDateStr,
    jsonLdBlocks: [renderBreadcrumbJsonLd(config.siteUrl, storesCrumbs)],
    bodyHtml: storesBody
  }), true, JSON.stringify({ storeCount: totalStoresCount, totalCompared: comparedProducts.length }));

  // =========================================================================
  // 9. About & How We Make Money `/about/`
  // =========================================================================
  const contactEmail = String(config.contactEmail || 'sunspineia@gmail.com').trim();
  const aboutCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'About', path: '/about/' }
  ];
  const aboutBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(aboutCrumbs)}
      <article class="prose-card" style="margin-top:0.75rem">
        <h1 style="margin-top:0">About ${escapeHtml(config.siteName)}</h1>
        <p class="guide-lead">${escapeHtml(config.siteName)} compares real prices on BBCOR (-3), USSSA, USA Baseball, pro wood, and fastpitch softball bats alongside leather fielding gloves and catcher or first-base mitts. Launched in ${escapeHtml(config.launchMonthYear)}, we check ${totalStoresCount} specialist diamond shops and official brand stores across the United States, Canada, the United Kingdom, Europe, Australia, and New Zealand.</p>

        <h2 id="who-we-are">Who We Are</h2>
        <p>${escapeHtml(config.siteName)} is an independent baseball and fastpitch price comparison tool built so players, parents, and coaches stop clicking into "From $179" clearance banners only to discover the sole bat left is a 29-inch size or a left-hand-throw mitt. Every listing on ${escapeHtml(config.siteName)} tracks real variant stock by bat length, drop weight, throwing hand (RHT/LHT), and glove pattern size.</p>

        <h2>How We Check Prices</h2>
        <ul>
          <li><strong>Morning &amp; Evening Direct Checks:</strong> We check live variant stock and prices straight from each retailer's catalog twice a day. Zero invented list prices and zero guesswork.</li>
          <li><strong>100% Exact Size &amp; Hand Links:</strong> Every "View deal" button opens the exact bat length, weight drop, or RHT/LHT throwing hand in stock at that price on the shop's product page.</li>
          <li><strong>Strict Certification &amp; Drop Separation:</strong> BBCOR (-3), USSSA (-5, -8, -10), USA Baseball, Wood, and Fastpitch models never merge onto the same page, and batting gloves or bags are excluded completely.</li>
          <li><strong>5 Separate Shipping Zones:</strong> Filter any page cleanly by USA, Canada, UK, Europe, or Australia in one click.</li>
          <li><strong>Independent Merchant Rule:</strong> Single-shop items and sister-store listings stay browsable on the site, and we keep them marked <code>noindex</code> until at least two independent merchants have them in stock.</li>
        </ul>

        <h2 id="how-we-make-money">How We Make Money</h2>
        <p>${escapeHtml(config.siteName)} is 100% free for players, parents, and coaches. There are no banner ads, pop-ups, or paid rankings.</p>
        <p>When you click a <strong>"View deal"</strong> link and buy from a partner shop, we may earn a small referral commission (typically 4% to 10%) at <strong>zero extra cost to you</strong>. Many shops tracked on ${escapeHtml(config.siteName)} have no affiliate program at all, and we list them anyway whenever they carry real stock.</p>
        <p><strong>Ranking Rule:</strong> Every price table is sorted strictly from lowest in-stock price to highest. Commissions never move a shop higher.</p>

        <h2 id="corrections">Corrections &amp; 24-Hour Accuracy Guarantee</h2>
        <p>Spot a mismatched bat drop, length, throwing hand, or store link? Email us at <a href="mailto:${escapeHtml(contactEmail)}" style="color:var(--emerald);font-weight:800;text-decoration:underline">${escapeHtml(contactEmail)}</a> and we verify and fix confirmed catalog or pricing issues within <strong>24 hours</strong>.</p>

        <h2 id="contact">Contact</h2>
        <p>For shop additions, affiliate partnerships, press inquiries, or catalog corrections, reach our team directly at <a href="mailto:${escapeHtml(contactEmail)}" style="color:var(--emerald);font-weight:800;text-decoration:underline">${escapeHtml(contactEmail)}</a>.</p>
      </article>
    </div>`;

  registerPage('/about/', renderLayout({
    config,
    ratesData,
    urlPath: '/about/',
    title: `About ${config.siteName} & How We Make Money`,
    description: `See how ${config.siteName} checks real bat and leather glove prices by exact length, drop, and throwing hand across ${pluralShop(totalStoresCount)} twice daily.`,
    isIndexable: true,
    todayDateStr,
    jsonLdBlocks: [renderBreadcrumbJsonLd(config.siteUrl, aboutCrumbs)],
    bodyHtml: aboutBody
  }), true, `about-v1-${totalStoresCount}`);

  // =========================================================================
  // 10. Privacy Policy `/privacy/`
  // =========================================================================
  const hasCfAnalytics = Boolean(config.cfAnalyticsToken && /^[0-9a-f]+$/i.test(String(config.cfAnalyticsToken).trim()));
  const privacyCrumbs = [
    { name: 'Home', path: '/' },
    { name: 'Privacy Policy', path: '/privacy/' }
  ];
  const privacyBody = `
    <div class="container">
      ${renderBreadcrumbsHtml(privacyCrumbs)}
      <article class="prose-card" style="margin-top:0.75rem">
        <h1 style="margin-top:0">Privacy Policy</h1>
        <p class="guide-lead">${hasCfAnalytics
          ? `${escapeHtml(config.siteName)} runs without tracking cookies, ad pixels, or cross-site profiling.`
          : `${escapeHtml(config.siteName)} runs without tracking cookies, ad pixels, or analytics scripts.`}</p>

        <h2>Zero Cookies &amp; Minimal Data</h2>
        <ul>
          <li><strong>No Cookies Set by ${escapeHtml(config.siteName)}:</strong> Browsing, searching, filtering by bat length or throwing hand, or comparing gear on ${escapeHtml(config.siteName)} sets zero tracking or session cookies.</li>
          ${hasCfAnalytics
            ? '<li><strong>Cookie-Free Aggregate Traffic Counts:</strong> We use Cloudflare Web Analytics to count aggregate page views and load speed. It sets zero cookies, performs zero cross-site tracking or fingerprinting, and collects no personal profiles.</li>'
            : '<li><strong>No Analytics Scripts:</strong> We do not load Google Analytics, Meta pixels, heatmaps, or ad networks.</li>'}
          <li><strong>Saved Only on Your Device:</strong> Your currency and shipping-zone choices (<code>dingerscout_currency</code> and <code>dingerscout_zone</code> in <code>localStorage</code>) and your head-to-head comparison or spec filters (<code>dingerscout_tape</code> and <code>dingerscout_pref_spec</code> in <code>sessionStorage</code>) stay inside your own browser and are never sent to a server.</li>
          <li><strong>Hosting &amp; Product Photos:</strong> Pages are hosted on GitHub Pages, and product photos load from each retailer's Shopify CDN via standard web requests.</li>
        </ul>

        <h2>When You Click Out to a Shop</h2>
        <p>Clicking "View deal" takes you to that retailer's website under their own privacy and cookie policy. If the link carries an affiliate parameter, the shop or its network may set a referral cookie on their domain to credit ${escapeHtml(config.siteName)} if you complete a purchase.</p>

        ${renderPrivacyCommunitySection(config.siteName)}

        <h2 id="contact">Privacy Questions</h2>
        <p>Questions about this policy? Email <a href="mailto:${escapeHtml(contactEmail)}" style="color:var(--emerald);font-weight:800;text-decoration:underline">${escapeHtml(contactEmail)}</a>.</p>
      </article>
    </div>`;

  registerPage('/privacy/', renderLayout({
    config,
    ratesData,
    urlPath: '/privacy/',
    title: `Privacy Policy (Zero Cookies) | ${config.siteName}`,
    description: hasCfAnalytics
      ? `${config.siteName} sets zero tracking cookies, uses cookie-free Cloudflare Web Analytics for aggregate page views only, and stores your currency choice locally.`
      : `${config.siteName} sets zero tracking cookies, runs no third-party analytics scripts, and stores your currency choice solely in browser localStorage.`,
    isIndexable: true,
    todayDateStr,
    jsonLdBlocks: [renderBreadcrumbJsonLd(config.siteUrl, privacyCrumbs)],
    bodyHtml: privacyBody
  }), true, `privacy-v1-${hasCfAnalytics ? 'cf' : 'none'}`);

  // =========================================================================
  // 11. Custom 404 Page `/404.html`
  // =========================================================================
  const notFoundBody = `
    <div class="container">
      <div class="prose-card" style="margin:2.5rem auto;text-align:center">
        <h1 style="margin-top:0">Page Not Found (404)</h1>
        <p>That bat model, glove pattern, or collection URL may have moved or sold out across all tracked shops. Search our live catalog or jump into a category below:</p>
        <div class="search-box" data-global-search style="width:min(420px,100%);margin:1.25rem auto">
          ${SVGS.search}
          <input type="search" placeholder="Search Rawlings, Wilson A2000, Easton, DeMarini..." aria-label="Search bats and gloves">
          <div class="search-dropdown" data-search-dropdown></div>
        </div>
        <div class="pill-row" style="justify-content:center;margin-top:1.2rem">
          ${config.categories.map((c) => `<a class="pill-link" href="/${escapeHtml(c.id)}/">${escapeHtml(c.name)}</a>`).join('')}
          <a class="pill-link" href="/deals/">Live Deals</a>
          <a class="pill-link" href="/guides/">Buying Guides</a>
        </div>
      </div>
    </div>`;

  registerPage('/404.html', renderLayout({
    config,
    ratesData,
    urlPath: '/404.html',
    title: `Page Not Found | ${config.siteName}`,
    description: `Search BBCOR, USSSA, USA, wood, and fastpitch bats and leather fielding gloves across ${pluralShop(totalStoresCount)}.`,
    isIndexable: false,
    todayDateStr,
    bodyHtml: notFoundBody
  }), false, '404');

  // =========================================================================
  // 12. Search Autocomplete Index `/search-index.json`
  // =========================================================================
  const searchItems = [
    ...products.slice(0, 2500).map((p) => ({
      t: stripEmDash(p.title),
      u: `/p/${p.slug}/`,
      g: p.category,
      p: p.minPriceUsd,
      c: p.inStockStoreCount,
      i: p.image || '',
      s: `${stripEmDash(p.title)} ${p.brand} ${p.drop || ''} ${(p.inStockLengths || []).join(' ')} ${(p.inStockHands || []).join(' ')} ${p.gloveSize || ''}`.toLowerCase()
    })),
    ...brandPages.map((b) => ({
      t: `${b.name} Bats & Gloves (${b.totalCount})`,
      u: `/brands/${b.slug}/`,
      k: 'Brand',
      s: `${b.name} brand baseball softball bats gloves`.toLowerCase()
    }))
  ];
  writeJsonUtf8(path.join(outDir, 'search-index.json'), searchItems, 0);

  // =========================================================================
  // 13. `lastmod.json` Fingerprinting (FX-rate insensitive!) + `sitemap.xml`
  // =========================================================================
  const { cleanEntries: cleanSitemapEntries, demotedCount: duplicateTitlesDemoted } = enforceUniqueIndexedTitles({
    sitemapEntries,
    outDir
  });
  const activeRedirectsCount = writeRedirectStubs({
    outDir,
    siteUrl: config.siteUrl,
    siteName: config.siteName,
    redirects: redirectsMap,
    activeSlugsSet
  });

  const nextLastmod = {};
  const changedCanonicalUrls = [];

  for (const entry of cleanSitemapEntries) {
    const prev = prevLastmod?.[entry.path];
    let lastmodDate = todayDateStr;
    if (prev && prev.hash === entry.fingerprint && /^\d{4}-\d{2}-\d{2}$/.test(prev.date)) {
      lastmodDate = prev.date;
    } else {
      changedCanonicalUrls.push(buildCanonicalUrl(config.siteUrl, entry.path));
    }
    nextLastmod[entry.path] = {
      hash: entry.fingerprint,
      date: lastmodDate
    };
  }

  writeJsonUtf8(path.join(dataDir, 'lastmod.json'), nextLastmod);
  writeJsonUtf8(path.join(cacheDir, 'indexnow-changed.json'), {
    generatedAt: new Date().toISOString(),
    changedUrls: changedCanonicalUrls
  });
  writeJsonUtf8(path.join(cacheDir, 'seo-health.json'), {
    generatedAt: new Date().toISOString(),
    mergedDuplicateGroups: dedupRes.mergedGroupsCount,
    absorbedDuplicateProducts: dedupRes.absorbedProductsCount,
    activeRedirectsCount,
    duplicateTitlesDemoted,
    duplicateIndexedTitles: 0,
    sitemapUrlCount: cleanSitemapEntries.length,
    changedUrlCount: changedCanonicalUrls.length
  });

  const sitemapXmlRows = cleanSitemapEntries.map((entry) => {
    const loc = buildCanonicalUrl(config.siteUrl, entry.path);
    const lastmod = nextLastmod[entry.path].date;
    return `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n    <lastmod>${escapeHtml(lastmod)}</lastmod>\n  </url>`;
  }).join('\n');

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapXmlRows}\n</urlset>\n`;
  writeUtf8(path.join(outDir, 'sitemap.xml'), sitemapXml);

  // =========================================================================
  // 14. `robots.txt`, `llms.txt`, and `<indexNowKey>.txt`
  // =========================================================================
  const robotsTxt = [
    'User-agent: *', 'Allow: /', '',
    'User-agent: Googlebot', 'Allow: /', '',
    'User-agent: Bingbot', 'Allow: /', '',
    'User-agent: OAI-SearchBot', 'Allow: /', '',
    'User-agent: ChatGPT-User', 'Allow: /', '',
    'User-agent: GPTBot', 'Allow: /', '',
    'User-agent: PerplexityBot', 'Allow: /', '',
    'User-agent: ClaudeBot', 'Allow: /', '',
    `Sitemap: ${config.siteUrl.replace(/\/+$/, '')}/sitemap.xml`, ''
  ].join('\n');
  writeUtf8(path.join(outDir, 'robots.txt'), robotsTxt);

  if (config.indexNowKey) {
    writeUtf8(path.join(outDir, `${config.indexNowKey}.txt`), config.indexNowKey);
  }

  const llmsTxt = [
    `# ${config.siteName}`,
    '',
    `> ${config.tagline}. Independent baseball and fastpitch softball price comparison checking ${totalStoresCount} verified online shops morning and evening in their native currencies (USD, CAD, EUR, GBP, AUD, NZD).`,
    '',
    '## Live Catalog Summary',
    `- Website: ${config.siteUrl}/`,
    `- Last update: ${todayDateStr}`,
    `- Active shops tracked: ${totalStoresCount}`,
    `- Bat & glove models tracked: ${products.length}`,
    `- Truly compared models (in stock at 2+ independent merchants): ${comparedProducts.length}`,
    `- Strict separation: BBCOR (-3), USSSA (-5, -8, -10), USA Baseball, Pro Wood, and Fastpitch models never merge across certifications or drops; zero accessories, bags, or batting gloves.`,
    `- Exact variant links: Every offer pre-selects the exact in-stock bat length, drop weight, throwing hand (RHT/LHT), and glove pattern size on the retailer product page.`,
    `- Ranking policy: Always sorted strictly from lowest in-stock price to highest; affiliate commissions never alter ranking.`,
    '',
    '## Core Categories',
    ...config.categories.map((c) => `- [${c.name}](${config.siteUrl}/${c.id}/): ${c.description}`),
    `- [Live Bat & Glove Deals](${config.siteUrl}/deals/): Models discounted below retail or showing verified same-spec price spreads across shops.`,
    `- [All Brands](${config.siteUrl}/brands/): Directory of ${brandPages.length} baseball and fastpitch brands.`,
    `- [Tracked Stores](${config.siteUrl}/stores/): Full list of ${totalStoresCount} active stores, currencies, shipping zones, and live feed status.`,
    '',
    '## Top Brands Compared',
    ...brandPages.filter((b) => b.isIndexable).slice(0, 18).map((b) => `- [${b.name}](${config.siteUrl}/brands/${b.slug}/): ${b.comparedCount} models compared across ${b.storeCount} stores, from $${b.minPriceUsd.toFixed(2)}`),
    '',
    '## Buying Guides',
    ...guides.map((g) => `- [${g.title}](${config.siteUrl}${g.path}): ${g.summary}`),
    ''
  ].join('\n');
  writeUtf8(path.join(outDir, 'llms.txt'), llmsTxt);

  return {
    totalProducts: products.length,
    comparedProducts: comparedProducts.length,
    collectionsCount: collections.length,
    indexableCollectionsCount: collections.filter((c) => c.isIndexable).length,
    brandsCount: brandPages.length,
    indexableBrandsCount: brandPages.filter((b) => b.isIndexable).length,
    sitemapUrlCount: cleanSitemapEntries.length,
    changedUrlCount: changedCanonicalUrls.length,
    absorbedDuplicateProducts: dedupRes.absorbedProductsCount,
    activeRedirectsCount
  };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  const stats = buildSite();
  console.log(
    `[DingerScout] Built static site in dist/ -> ` +
    `${stats.totalProducts} products (${stats.comparedProducts} indexed), ` +
    `${stats.collectionsCount} collections (${stats.indexableCollectionsCount} indexed), ` +
    `${stats.brandsCount} brands (${stats.indexableBrandsCount} indexed), ` +
    `${stats.sitemapUrlCount} URLs in sitemap.xml.`
  );
}
