# DingerScout (`https://dingerscout.com`)

Independent, zero-dependency static price comparison engine for **Baseball & Fastpitch Softball Bats** (*BBCOR -3*, *USSSA*, *USA & Wood*, and *Fastpitch Softball*) and **Leather Fielding Gloves & Mitts** (*Infield, Outfield, Pitcher, Catcher & First Base*).

## Architecture & Core Rules

- **Pure Node.js (`>= 20.0.0`), Zero Dependencies**: No `node_modules`, no bundler, no external packages. Generates static HTML, compact CSS/JS (`< 15 KB` gzipped), PNG/ICO brand icons, `sitemap.xml`, `llms.txt`, and `search-index.json` directly into `dist/`.
- **UTF-8 Without BOM & Minimalist Portal Design (`Preply x Superprof`)**: All source and generated text files are written strictly without UTF-8 BOM, using `Archivo` + `Figtree` (`-0.03em` display tracking), Royal Diamond Blue (`#1d4ed8`) + Emerald (`#047857`), zero emojis, zero monospace fonts, and zero em-dashes.
- **Polite Shopify Collection**:
  - Max `4` stores in parallel with a `900 ms` delay between pages.
  - Paginates `/products.json?limit=250&page=N&currency=CUR` strictly until an empty `products: []` array is returned.
  - Verifies `Set-Cookie: cart_currency` on every response and rejects currency mismatches immediately.
  - Retains a `72-hour` currency-verified backup per store in `.cache/stores/`.
- **Exact `?variant=ID` Deep-Linking & Strict Separation**:
  - **Certification & Drop Separation**: `BBCOR (-3)`, `USSSA (-5, -8, -10)`, `USA & Wood`, and `Fastpitch (-8 to -11)` never merge across standards or drops.
  - **Zero Accessories**: Batting gloves, sliding mitts, bags, helmets, cleats, apparel, balls, tees, grips, cricket/ski items, and demo/open-box items are excluded.
  - **Independent Merchant SEO Threshold**: A product page is indexed (`isCompared = true`) only when `inStockMerchantGroupCount >= 2`.
- **Dedicated Schedule & Local Preview Port**:
  - GitHub Actions cron: `41 4,16 * * *` (`04:41` and `16:41 UTC`) + Cloudflare Worker 6-site wakeup at `04:47` and `16:47 UTC`.
  - Local preview server: `http://localhost:4323` (`npm run serve`).

## Commands

```bash
npm test          # Run full offline verification suite (scripts/test-pipeline.mjs)
npm run fetch     # Fetch live store feeds & ECB FX rates (history only written on GitHub Actions or --record-history)
npm run rebuild   # Rebuild data/catalog.json offline from .cache/stores/
npm run build     # Build complete static site into dist/
npm run update    # Fetch + build
npm run serve     # Preview dist/ locally at http://localhost:4323
npm run health    # Print collection summary
npm run check     # Run post-deploy health & currency freshness check
```
