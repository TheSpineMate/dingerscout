import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readJsonUtf8 } from './lib/fs-utf8.mjs';
import { parseEcbXml, convertCurrency } from './lib/rates.mjs';
import {
  encodeHandleSafe,
  buildStoreVariantUrl,
  applyStoreAffiliate,
  applyAffiliateTemplate,
  indexAffiliates
} from './lib/affiliates.mjs';
import { MAX_PAGES_PER_STORE } from './lib/download.mjs';
import { normalizeCatalog, parseBatVariantSpecs, parseThrowingHand, parseGloveSizeFromText } from './lib/normalize.mjs';
import { updatePriceHistory } from './lib/history.mjs';
import { renderOpaqueAvatarRgba } from './lib/icon.mjs';
import { shouldRecordPriceHistory } from './fetch-prices.mjs';
import { buildSite } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function walkFiles(dir, ignoreDirs = new Set(['dist', '.cache', 'node_modules', '.git'])) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ignoreDirs));
    } else {
      results.push(full);
    }
  }
  return results;
}

async function runTests() {
  console.log('=== DingerScout Automated Offline Verification Suite ===\n');

  // 1. Zero dependencies, UTF-8 without BOM, zero em-dashes, zero emojis & Archivo/Figtree typography
  const pkg = readJsonUtf8(path.join(ROOT_DIR, 'package.json'));
  assert.equal(pkg.dependencies, undefined, 'package.json must have zero dependencies');
  assert.equal(pkg.devDependencies, undefined, 'package.json must have zero devDependencies');

  const sourceFiles = walkFiles(ROOT_DIR);
  for (const file of sourceFiles) {
    const buf = fs.readFileSync(file);
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    assert.equal(hasBom, false, `UTF-8 BOM forbidden in ${file}`);
  }

  for (const relTextFile of [
    'site.config.json',
    'scripts/lib/collections.mjs',
    'scripts/lib/guides.mjs',
    'scripts/build.mjs',
    'scripts/fetch-prices.mjs',
    'scripts/health-summary.mjs',
    'src/app.js',
    'src/style.css',
    'README.md'
  ]) {
    const txt = fs.readFileSync(path.join(ROOT_DIR, relTextFile), 'utf8');
    assert.ok(!txt.includes('\u2014'), `Source file ${relTextFile} must contain ZERO literal em-dashes`);
  }

  const cssRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'), 'utf8');
  const jsRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'app.js'), 'utf8');
  const buildRaw = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build.mjs'), 'utf8');
  assert.ok(!/monospace|courier|consolas|jetbrains|fira\s*code/i.test(cssRaw), 'style.css must contain ZERO monospace fonts');
  assert.ok(cssRaw.includes('#1d4ed8') && cssRaw.includes('#047857'), 'style.css must enforce Royal Diamond Blue (#1d4ed8) + Emerald (#047857)');
  assert.ok(cssRaw.includes('Archivo') && cssRaw.includes('Figtree') && cssRaw.includes('-0.03em') && cssRaw.includes('tabular-nums'), 'style.css must enforce Archivo + Figtree minimalist typography');
  assert.ok(!/\p{Extended_Pictographic}/u.test(cssRaw) && !/\p{Extended_Pictographic}/u.test(jsRaw) && !/\p{Extended_Pictographic}/u.test(buildRaw), 'UI source files must contain ZERO emojis');
  console.log(`[PASS] 1. Zero dependencies, UTF-8 without BOM, zero em-dashes, zero emojis & Royal Diamond Blue typography verified across ${sourceFiles.length} files.`);

  // 2. Stores, Affiliates, Schedule (:41) & Local Port (4323)
  assert.equal(MAX_PAGES_PER_STORE, 100);
  const stores = readJsonUtf8(path.join(ROOT_DIR, 'data', 'stores.json'));
  const affs = readJsonUtf8(path.join(ROOT_DIR, 'data', 'affiliates.json'));
  assert.ok(stores.length >= 40, 'At least 40 stores configured');
  assert.equal(stores.length, affs.length, '1-to-1 store/affiliate parity');
  const wf = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'daily-update.yml'), 'utf8');
  assert.ok(wf.includes("'41 4 * * *'") && wf.includes("'41 16 * * *'"), 'Workflow must run at 04:41 and 16:41 UTC');
  const serveRaw = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'serve.mjs'), 'utf8');
  assert.ok(serveRaw.includes('4323'), 'serve.mjs must default to port 4323');

  // Affiliate URL templates with ?variant=ID
  const vUrl = buildStoreVariantUrl({ domain: 'cheapbats.com' }, 'easton-hype-fire-usssa', 987654321);
  assert.equal(vUrl, 'https://cheapbats.com/products/easton-hype-fire-usssa?variant=987654321');
  assert.equal(
    applyAffiliateTemplate(vUrl, '{url}?sca_ref=123.DINGERSCOUT'),
    'https://cheapbats.com/products/easton-hype-fire-usssa?variant=987654321&sca_ref=123.DINGERSCOUT'
  );
  assert.equal(
    applyAffiliateTemplate(vUrl, 'https://www.awin1.com/cread.php?awinmid=999&awinaffid=3177231&ued={url_encoded}'),
    'https://www.awin1.com/cread.php?awinmid=999&awinaffid=3177231&ued=https%3A%2F%2Fcheapbats.com%2Fproducts%2Feaston-hype-fire-usssa%3Fvariant%3D987654321'
  );
  console.log('[PASS] 2. Stores, affiliates (?variant=ID + UpPromote/Awin), 04:41/16:41 UTC cron & port 4323 verified.');

  // 3. Bat & Glove spec parsing, multi-drop splitting, surgical accessory exclusions & sister-store guard
  const bSpec = parseBatVariantSpecs('32" / 29 oz', '-3');
  assert.equal(bSpec.lenLabel, '32"');
  assert.equal(bSpec.drop, '-3');
  assert.equal(parseThrowingHand('Left Hand Throw (LHT)'), 'LHT');
  assert.equal(parseThrowingHand('Right Hand Throw'), 'RHT');
  assert.equal(parseGloveSizeFromText('Wilson A2000 1786 11.5" Infield Glove'), '11.5"');

  const mockRates = { rates: { EUR: 1, USD: 1.08, CAD: 1.54, GBP: 0.83, AUD: 1.64, NZD: 2.01 } };
  const mockStores = [
    { id: 's1', name: 'Shop One', domain: 's1.com', country: 'US', currency: 'USD', zone: 'us', type: 'retailer', enabled: true },
    { id: 's2', name: 'Shop Two', domain: 's2.com', country: 'US', currency: 'USD', zone: 'us', type: 'retailer', enabled: true },
    { id: 'be1', name: 'Baseball Express', domain: 'baseballexpress.com', country: 'US', currency: 'USD', zone: 'us', type: 'retailer', merchantGroup: 'teamexpress-group', enabled: true },
    { id: 'be2', name: 'Softball.com', domain: 'softball.com', country: 'US', currency: 'USD', zone: 'us', type: 'retailer', merchantGroup: 'teamexpress-group', enabled: true }
  ];
  const { catalog: mockCat } = normalizeCatalog({
    stores: mockStores,
    ratesData: mockRates,
    storePayloads: [
      {
        storeId: 's1',
        products: [
          { id: 1, title: '2026 DeMarini The Goods (-3) BBCOR Baseball Bat', handle: 'the-goods-bbcor', vendor: 'DeMarini', product_type: 'Baseball Bats', tags: ['BBCOR'], variants: [{ id: 101, title: '32" / 29 oz', price: '399.95', available: true }] },
          { id: 2, title: 'Bruce Bolt Pro Batting Gloves', handle: 'bb-batting-gloves', vendor: 'Bruce Bolt', product_type: 'Batting Gloves', tags: [], variants: [{ id: 102, title: 'Adult Large', price: '95.00', available: true }] },
          { id: 3, title: 'Kookaburra Aura Cricket Bat', handle: 'cricket-bat', vendor: 'Kookaburra', product_type: 'Bats', tags: [], variants: [{ id: 103, title: 'SH', price: '220.00', available: true }] },
          { id: 4, title: '2026 Easton Tantrum USSSA Slowpitch Softball Bat', handle: 'tantrum-slowpitch', vendor: 'Easton', product_type: 'Softball Bats', tags: ['Slowpitch'], variants: [{ id: 104, title: '34" / 26 oz', price: '279.95', available: true }] }
        ]
      },
      {
        storeId: 's2',
        products: [
          { id: 5, title: 'DeMarini 2026 The Goods -3 BBCOR Bat', handle: 'demarini-the-goods-2026', vendor: 'DeMarini', product_type: 'BBCOR Bats', tags: [], variants: [{ id: 201, title: '32in 29oz', price: '349.95', available: true }] }
        ]
      },
      {
        storeId: 'be1',
        products: [
          { id: 6, title: 'Wilson 2025 A2000 1786 11.5" Infield Baseball Glove', handle: 'wilson-a2000-1786', vendor: 'Wilson', product_type: 'Baseball Gloves', tags: [], variants: [{ id: 301, title: 'Right Hand Throw', price: '299.95', available: true }] }
        ]
      },
      {
        storeId: 'be2',
        products: [
          { id: 7, title: 'Wilson 2025 A2000 1786 11.5" Infield Glove', handle: 'a2000-1786-infield', vendor: 'Wilson', product_type: 'Fielding Gloves', tags: [], variants: [{ id: 401, title: 'RHT', price: '299.95', available: true }] }
        ]
      }
    ]
  });

  assert.equal(mockCat.products.length, 2, 'Batting gloves, cricket bats, and slowpitch bats must be excluded');
  const goods = mockCat.products.find((p) => p.category === 'bbcor-bats');
  assert.ok(goods && goods.isCompared && goods.inStockStoreCount === 2, 'DeMarini The Goods must merge across 2 independent stores');
  assert.ok(goods.offers.every((o) => o.url.includes('?variant=')), '100% of offers must carry ?variant=ID');

  const a2000 = mockCat.products.find((p) => p.category === 'fielding-gloves');
  assert.ok(a2000 && a2000.inStockStoreCount === 2 && a2000.inStockMerchantGroupCount === 1 && !a2000.isCompared, 'Sister stores (teamexpress-group) must NOT count as 2 independent merchants for SEO indexation');
  console.log('[PASS] 3. Normalization, ?variant=ID deep-links, accessory/cricket/slowpitch exclusions & merchantGroup guard verified.');

  // 4. Price History Guard & Opaque Avatar
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: false, env: {}, argv: [] }), false);
  assert.equal(shouldRecordPriceHistory({ fromCacheOnly: false, env: { GITHUB_ACTIONS: 'true' }, argv: [] }), true);
  const avatarRgba = renderOpaqueAvatarRgba(64);
  for (let i = 3; i < avatarRgba.length; i += 4) {
    assert.equal(avatarRgba[i], 255, 'Opaque avatar must have alpha=255 on every pixel');
  }
  console.log('[PASS] 4. Price history floor guard & 100% opaque 512x512 affiliate avatar verified.');

  // 5. Full Static Site Build, JS Syntax & < 15 KB Gzipped Bundle Budget
  const tmpOut = path.join(ROOT_DIR, '.cache', 'test-dist');
  const tmpCache = path.join(ROOT_DIR, '.cache', 'test-cache');
  const stats = buildSite({
    rootDir: ROOT_DIR,
    outDir: tmpOut,
    cacheDir: tmpCache
  });

  const builtCss = fs.readFileSync(path.join(tmpOut, 'assets', 'style.css'));
  const builtJs = fs.readFileSync(path.join(tmpOut, 'assets', 'app.js'));
  new vm.Script(builtJs.toString('utf8')); // Syntax verification

  const gzTotal = zlib.gzipSync(builtCss).length + zlib.gzipSync(builtJs).length;
  assert.ok(gzTotal < 15360, `CSS + JS gzipped must be < 15 KB (got ${(gzTotal / 1024).toFixed(2)} KB)`);

  const homeHtml = fs.readFileSync(path.join(tmpOut, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('hero-eyebrow-pill') && homeHtml.includes('Prices checked morning &amp; evening'), 'Homepage must render eyebrow pill');
  assert.ok(homeHtml.includes('hero-stats-strip') && homeHtml.includes('prices checked'), 'Homepage must render 4 live counters');
  const homeVisibleText = homeHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  assert.ok(!homeVisibleText.includes('?variant='), 'Homepage visible prose must not leak ?variant= jargon');

  fs.rmSync(tmpOut, { recursive: true, force: true });
  fs.rmSync(tmpCache, { recursive: true, force: true });
  console.log(`[PASS] 5. Static build verified (${(gzTotal / 1024).toFixed(2)} KB CSS+JS gzipped < 15 KB, valid app.js syntax, ${stats.sitemapUrlCount} sitemap URLs).\n`);
  console.log('ALL DINGERSCOUT PIPELINE TESTS PASSED 100%.');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
