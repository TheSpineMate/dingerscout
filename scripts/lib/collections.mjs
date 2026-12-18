function getOfferCheapestCombo(offer, d1, d2, d3) {
  if (!offer?.inStock || !Array.isArray(offer.variants)) return null;
  const hits = offer.variants.filter((v) => (
    (!d1 || v[0] === d1) &&
    (!d2 || v[1] === d2) &&
    (!d3 || v[2] === d3)
  ));
  if (hits.length === 0) return null;
  return hits.reduce((best, cur) => (cur[4] < best[4] ? cur : best), hits[0]);
}

export function buildCollections(catalogProducts, config) {
  const categories = config.categories || [];
  const minTotal = config.collectionMinTotal ?? 6;
  const minCompared = config.collectionMinCompared ?? 3;
  const brandMinTotal = config.brandMinTotal ?? 6;

  const specs = [];

  for (const cat of categories) {
    const cid = cat.id;
    const cname = cat.name;

    if (cid === 'bbcor-bats') {
      for (const [lenSlug, lenVal, note] of [
        ['31-inch', '31"', '31-inch / 28 oz BBCOR (-3) bats built for incoming freshmen, 13U-14U transition hitters, and contact-first swingers.'],
        ['32-inch', '32"', '32-inch / 29 oz BBCOR (-3) bats: the most popular high school freshman, JV, and varsity contact specification.'],
        ['33-inch', '33"', '33-inch / 30 oz BBCOR (-3) bats: the benchmark varsity and NCAA college lineup size.'],
        ['34-inch', '34"', '34-inch / 31 oz BBCOR (-3) bats built for tall upperclassmen and college middle-of-the-order power hitters.']
      ]) {
        specs.push({
          category: cid,
          slug: lenSlug,
          path: `/${cid}/${lenSlug}/`,
          shortLabel: `${lenVal} BBCOR`,
          h1Base: `${lenVal} ${cname}`,
          contextNote: note,
          targetSpecKey: `len:${lenVal}`,
          comboFilter: [lenVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockLengths || []).includes(lenVal)
        });
      }
    }

    if (cid === 'usssa-bats') {
      for (const [dropSlug, dropVal, note] of [
        ['drop-5', '-5', 'Drop -5 USSSA 1.15 BPF travel-ball bats bridging strong 12U-13U hitters toward high school -3 BBCOR weight.'],
        ['drop-8', '-8', 'Drop -8 USSSA 1.15 BPF travel-ball bats engineered for 11U-12U tournament hitters moving up from -10.'],
        ['drop-10', '-10', 'Drop -10 USSSA 1.15 BPF travel-ball bats delivering maximum bat speed for 8U-11U tournament lineups.']
      ]) {
        specs.push({
          category: cid,
          slug: dropSlug,
          path: `/${cid}/${dropSlug}/`,
          shortLabel: `Drop ${dropVal}`,
          h1Base: `Drop ${dropVal} ${cname}`,
          contextNote: note,
          targetSpecKey: `drop:${dropVal}`,
          comboFilter: ['', dropVal, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.drop === dropVal || (p.inStockDrops || []).includes(dropVal))
        });
      }
      for (const [lenSlug, lenVal] of [['29-inch', '29"'], ['30-inch', '30"'], ['31-inch', '31"'], ['32-inch', '32"']]) {
        specs.push({
          category: cid,
          slug: lenSlug,
          path: `/${cid}/${lenSlug}/`,
          shortLabel: lenVal,
          h1Base: `${lenVal} ${cname}`,
          contextNote: `Compare live in-stock prices on ${lenVal} USSSA 1.15 BPF travel-ball bats across verified diamond shops.`,
          targetSpecKey: `len:${lenVal}`,
          comboFilter: [lenVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockLengths || []).includes(lenVal)
        });
      }
    }

    if (cid === 'usa-bats') {
      specs.push({
        category: cid,
        slug: 'wood-bats',
        path: `/${cid}/wood-bats/`,
        shortLabel: 'Pro Wood Bats',
        h1Base: 'Maple, Birch & Ash Wood Baseball Bats',
        contextNote: 'Pro-grade hard maple, yellow birch, ash, and wood-composite baseball bats across 271, 243, 110, and I13 turns.',
        predicate: (p) => p.category === cid && p.inStock && Boolean(p.isWoodBat)
      });
      specs.push({
        category: cid,
        slug: 'usa-youth-bats',
        path: `/${cid}/usa-youth-bats/`,
        shortLabel: 'USA Stamped Youth',
        h1Base: 'USA Baseball Youth Little League Bats',
        contextNote: 'USA Baseball certified alloy and composite youth bats approved for Little League, Cal Ripken, Babe Ruth, and Pony play.',
        predicate: (p) => p.category === cid && p.inStock && !p.isWoodBat
      });
      for (const [dropSlug, dropVal] of [['drop-10', '-10'], ['drop-11', '-11'], ['drop-8', '-8'], ['drop-5', '-5']]) {
        specs.push({
          category: cid,
          slug: dropSlug,
          path: `/${cid}/${dropSlug}/`,
          shortLabel: `Drop ${dropVal}`,
          h1Base: `Drop ${dropVal} USA Baseball Bats`,
          contextNote: `Little League legal Drop ${dropVal} USA Baseball bats currently in stock across verified retailers.`,
          targetSpecKey: `drop:${dropVal}`,
          comboFilter: ['', dropVal, ''],
          predicate: (p) => p.category === cid && p.inStock && !p.isWoodBat && (p.drop === dropVal || (p.inStockDrops || []).includes(dropVal))
        });
      }
      for (const [lenSlug, lenVal] of [['30-inch', '30"'], ['32-inch', '32"'], ['33-inch', '33"'], ['34-inch', '34"']]) {
        specs.push({
          category: cid,
          slug: lenSlug,
          path: `/${cid}/${lenSlug}/`,
          shortLabel: lenVal,
          h1Base: `${lenVal} ${cname}`,
          contextNote: `Live prices on ${lenVal} USA Baseball and pro wood bats currently in stock.`,
          targetSpecKey: `len:${lenVal}`,
          comboFilter: [lenVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockLengths || []).includes(lenVal)
        });
      }
    }

    if (cid === 'fastpitch-bats') {
      for (const [dropSlug, dropVal, note] of [
        ['drop-10', '-10', 'Drop -10 fastpitch softball bats: the #1 all-around standard from 12U travel ball through high school and college.'],
        ['drop-11', '-11', 'Drop -11 lightweight fastpitch softball bats built for young hitters and fast-hands slap hitters.'],
        ['drop-9', '-9', 'Drop -9 fastpitch bats bridging balanced -10 swing speed and power-hitter barrel mass.'],
        ['drop-8', '-8', 'Drop -8 fastpitch power bats built for strong varsity and collegiate middle-of-the-order hitters.']
      ]) {
        specs.push({
          category: cid,
          slug: dropSlug,
          path: `/${cid}/${dropSlug}/`,
          shortLabel: `Drop ${dropVal}`,
          h1Base: `Drop ${dropVal} ${cname}`,
          contextNote: note,
          targetSpecKey: `drop:${dropVal}`,
          comboFilter: ['', dropVal, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.drop === dropVal || (p.inStockDrops || []).includes(dropVal))
        });
      }
      for (const [lenSlug, lenVal] of [['31-inch', '31"'], ['32-inch', '32"'], ['33-inch', '33"'], ['34-inch', '34"']]) {
        specs.push({
          category: cid,
          slug: lenSlug,
          path: `/${cid}/${lenSlug}/`,
          shortLabel: lenVal,
          h1Base: `${lenVal} ${cname}`,
          contextNote: `Compare live prices on ${lenVal} fastpitch softball bats currently in stock.`,
          targetSpecKey: `len:${lenVal}`,
          comboFilter: [lenVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockLengths || []).includes(lenVal)
        });
      }
    }

    if (cid === 'fielding-gloves') {
      for (const [hSlug, hVal, hLbl, note] of [
        ['right-hand-throw', 'RHT', 'Right Hand Throw (RHT)', 'Right-Hand-Throw (RHT) leather fielding gloves and mitts worn on the left hand, with exact in-stock shop links.'],
        ['left-hand-throw', 'LHT', 'Left Hand Throw (LHT)', 'Left-Hand-Throw (LHT) leather gloves and mitts worn on the right hand, including lefty pitcher, outfield, first-base, and catcher patterns.']
      ]) {
        specs.push({
          category: cid,
          slug: hSlug,
          path: `/${cid}/${hSlug}/`,
          shortLabel: hVal,
          h1Base: `${hLbl} ${cname}`,
          contextNote: note,
          targetSpecKey: `hand:${hVal}`,
          comboFilter: [hVal, '', ''],
          predicate: (p) => p.category === cid && p.inStock && (p.inStockHands || []).includes(hVal)
        });
      }

      for (const [pSlug, pVal, pTitle, note] of [
        ['infield', 'Infield', 'Infield Baseball & Softball Gloves', 'Shallow-pocket 11.25" to 11.75" I-Web and H-Web leather infield gloves built for fast double-play transfers.'],
        ['outfield', 'Outfield', 'Outfield Baseball & Softball Gloves', 'Deep-pocket 12.5" to 13" H-Web and Trapeze leather outfield gloves built for extended reach in the gaps.'],
        ['catchers-mitts', "Catcher's Mitt", "Baseball & Fastpitch Catcher's Mitts", 'Heavily padded 32.5" to 34" leather catcher mitts built for framing velocity and protecting the thumb.'],
        ['first-base-mitts', 'First Base Mitt', 'Baseball & Softball First Base Mitts', 'Curved single-post and double-bar 12.25" to 13" leather first-base mitts engineered to scoop low throws in the dirt.']
      ]) {
        specs.push({
          category: cid,
          slug: pSlug,
          path: `/${cid}/${pSlug}/`,
          shortLabel: pVal,
          h1Base: pTitle,
          contextNote: note,
          targetSpecKey: `pos:${pVal}`,
          comboFilter: ['', '', pVal],
          predicate: (p) => p.category === cid && p.inStock && (p.glovePosition === pVal || (p.inStockPositions || []).includes(pVal))
        });
      }

      for (const [szSlug, szVal] of [['11-5-inch', '11.5"'], ['11-75-inch', '11.75"'], ['12-inch', '12"'], ['12-5-inch', '12.5"'], ['12-75-inch', '12.75"']]) {
        specs.push({
          category: cid,
          slug: szSlug,
          path: `/${cid}/${szSlug}/`,
          shortLabel: szVal,
          h1Base: `${szVal} ${cname}`,
          contextNote: `Compare live shop prices on ${szVal} leather baseball and fastpitch gloves in stock today.`,
          targetSpecKey: `gsize:${szVal}`,
          comboFilter: ['', szVal, ''],
          predicate: (p) => p.category === cid && p.inStock && (p.gloveSize === szVal || (p.inStockGloveSizes || []).includes(szVal))
        });
      }

      specs.push({
        category: cid,
        slug: 'youth',
        path: `/${cid}/youth/`,
        shortLabel: 'Youth Gloves',
        h1Base: 'Youth Leather Baseball & Softball Gloves',
        contextNote: 'Scaled-down narrow-finger-stall leather gloves engineered so youth players can close the pocket cleanly.',
        predicate: (p) => p.category === cid && p.inStock && p.ageGroup === 'youth'
      });
    }

    // Price tier collections per category
    const priceTiers = cid === 'usa-bats'
      ? [
          { slug: 'under-150', max: 150, label: 'Under $150', note: `In-stock ${cname.toLowerCase()} priced at $150 USD or less across verified shops.` },
          { slug: 'under-250', max: 250, label: 'Under $250', note: `Pro-grade maple/birch turns and composite USA bats under $250 USD.` }
        ]
      : [
          { slug: 'under-150', max: 150, label: 'Under $150', note: `Value and markdown ${cname.toLowerCase()} currently available under $150 USD.` },
          { slug: 'under-250', max: 250, label: 'Under $250', note: `Mid-tier and closeout flagship ${cname.toLowerCase()} in stock under $250 USD.` },
          { slug: 'under-350', max: 350, label: 'Under $350', note: `Pro-level ${cname.toLowerCase()} available for $350 USD or less.` }
        ];

    for (const tier of priceTiers) {
      specs.push({
        category: cid,
        slug: tier.slug,
        path: `/${cid}/${tier.slug}/`,
        shortLabel: tier.label,
        h1Base: `${cname} ${tier.label}`,
        contextNote: tier.note,
        predicate: (p) => p.category === cid && p.inStock && p.minPriceUsd <= tier.max
      });
    }
  }

  // Dynamic Brand x Category Collections (`/<category>/<brandSlug>/`)
  const brandAllTotals = new Map();
  const brandInStockTotals = new Map();
  const brandCatPairs = new Map();

  for (const p of catalogProducts) {
    if (!p.brandSlug || p.brandSlug === 'other') continue;
    brandAllTotals.set(p.brandSlug, (brandAllTotals.get(p.brandSlug) || 0) + 1);
    if (p.inStock) {
      brandInStockTotals.set(p.brandSlug, (brandInStockTotals.get(p.brandSlug) || 0) + 1);
    }
    const key = `${p.category}|${p.brandSlug}`;
    if (!brandCatPairs.has(key)) {
      brandCatPairs.set(key, { category: p.category, brand: p.brand, brandSlug: p.brandSlug, allCount: 0, inStockCount: 0 });
    }
    const entry = brandCatPairs.get(key);
    entry.allCount++;
    if (p.inStock) entry.inStockCount++;
  }

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const usedPaths = new Set(specs.map((s) => s.path));

  for (const pair of brandCatPairs.values()) {
    if (pair.inStockCount < 2) continue;
    const colPath = `/${pair.category}/${pair.brandSlug}/`;
    if (usedPaths.has(colPath)) continue;
    usedPaths.add(colPath);
    const cname = catNameById.get(pair.category) || 'Gear';
    specs.push({
      category: pair.category,
      slug: pair.brandSlug,
      path: colPath,
      shortLabel: pair.brand,
      h1Base: `${pair.brand} ${cname}`,
      contextNote: `Compare live prices and in-stock specs on ${pair.brand} ${cname.toLowerCase()} across verified baseball & softball shops.`,
      isBrandCat: true,
      brandSlug: pair.brandSlug,
      pairAllCount: pair.allCount,
      predicate: (p) => p.category === pair.category && p.brandSlug === pair.brandSlug && p.inStock
    });
  }

  const evaluated = [];

  for (const spec of specs) {
    let matching = catalogProducts.filter((p) => spec.predicate(p));
    if (matching.length === 0) continue;

    const storeIds = new Set();
    const merchantGroups = new Set();
    let comparedCount = 0;
    let minPriceUsd = Infinity;

    if (spec.comboFilter) {
      const [d1, d2, d3] = spec.comboFilter;
      const enriched = [];
      for (const p of matching) {
        const pGroups = new Set();
        let pMinUsd = Infinity;
        for (const o of p.offers || []) {
          const hit = getOfferCheapestCombo(o, d1, d2, d3);
          if (!hit) continue;
          storeIds.add(o.storeId);
          const mg = o.merchantGroup || o.storeId;
          merchantGroups.add(mg);
          pGroups.add(mg);
          if (hit[4] < pMinUsd) pMinUsd = hit[4];
        }
        if (Number.isFinite(pMinUsd)) {
          if (pGroups.size >= 2) comparedCount++;
          if (pMinUsd < minPriceUsd) minPriceUsd = pMinUsd;
          enriched.push({ p, comp: pGroups.size >= 2 ? 1 : 0, groups: pGroups.size, usd: pMinUsd });
        }
      }
      if (enriched.length === 0) continue;
      enriched.sort((a, b) => b.comp - a.comp || b.groups - a.groups || a.usd - b.usd || a.p.title.localeCompare(b.p.title));
      matching = enriched.map((e) => e.p);
    } else {
      for (const p of matching) {
        if (p.isCompared) comparedCount++;
        if (p.minPriceUsd < minPriceUsd) minPriceUsd = p.minPriceUsd;
        for (const o of p.offers || []) {
          if (o.inStock) {
            storeIds.add(o.storeId);
            merchantGroups.add(o.merchantGroup || o.storeId);
          }
        }
      }
    }

    if (!Number.isFinite(minPriceUsd)) continue;

    const totalCount = matching.length;
    let isIndexable = totalCount >= minTotal && comparedCount >= minCompared && merchantGroups.size >= 2;

    if (isIndexable && spec.isBrandCat) {
      const bAll = brandAllTotals.get(spec.brandSlug) || 0;
      const bInSt = brandInStockTotals.get(spec.brandSlug) || 0;
      const ratioAll = bAll > 0 ? (spec.pairAllCount || totalCount) / bAll : 0;
      const ratioInSt = bInSt > 0 ? totalCount / bInSt : 0;
      if ((bAll >= brandMinTotal || bInSt >= brandMinTotal) && (ratioAll >= 0.8 || ratioInSt >= 0.8)) {
        isIndexable = false;
      }
    }

    evaluated.push({
      category: spec.category,
      slug: spec.slug,
      path: spec.path,
      shortLabel: spec.shortLabel,
      h1Base: spec.h1Base,
      contextNote: spec.contextNote,
      targetSpecKey: spec.targetSpecKey || null,
      comboFilter: spec.comboFilter || null,
      products: matching,
      totalCount,
      comparedCount,
      storeCount: storeIds.size,
      merchantGroupCount: merchantGroups.size,
      minPriceUsd,
      isIndexable
    });
  }

  const jaccard = (a, b) => {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : inter / union;
  };
  const catInStockSets = new Map();
  for (const cat of categories) {
    catInStockSets.set(cat.id, new Set(catalogProducts.filter((p) => p.category === cat.id && p.inStock).map((p) => p.slug)));
  }
  const acceptedByCat = new Map();
  for (const col of evaluated) {
    if (!col.isIndexable) continue;
    const colSet = new Set(col.products.map((p) => p.slug));
    const catSet = catInStockSets.get(col.category) || new Set();
    const sibs = acceptedByCat.get(col.category) || [];
    if ((catSet.size >= 12 && jaccard(colSet, catSet) >= 0.9) || sibs.some((s) => jaccard(colSet, s) >= 0.9)) {
      col.isIndexable = false;
    } else {
      sibs.push(colSet);
      acceptedByCat.set(col.category, sibs);
    }
  }

  return evaluated;
}
