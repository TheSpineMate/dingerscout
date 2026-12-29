import { formatMoney } from './rates.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeStatsForSubset(products) {
  const inStock = products.filter((p) => p.inStock && Number.isFinite(p.minPriceUsd));
  if (inStock.length === 0) {
    return { count: products.length, compared: 0, minUsd: null, medianUsd: null };
  }
  const sortedPrices = inStock.map((p) => p.minPriceUsd).sort((a, b) => a - b);
  const mid = Math.floor(sortedPrices.length / 2);
  const medianUsd = sortedPrices.length % 2 === 0
    ? (sortedPrices[mid - 1] + sortedPrices[mid]) / 2
    : sortedPrices[mid];

  return {
    count: inStock.length,
    compared: inStock.filter((p) => p.isCompared).length,
    minUsd: sortedPrices[0],
    medianUsd: Math.round(medianUsd)
  };
}

function renderTopComparedLinks(products, heading, limit = 4) {
  const compared = products.filter((p) => p.isCompared && !p.oneSizeDeal).slice(0, limit);
  const pool = compared.length >= 2 ? compared : products.filter((p) => p.isCompared).slice(0, limit);
  if (pool.length === 0) return '';
  const items = pool.map((p) => (
    `<li><a href="/p/${escapeHtml(p.slug)}/"><strong>${escapeHtml(p.title)}</strong></a> · from <span data-price-amount="${p.minPriceUsd}" data-price-currency="USD">${formatMoney(p.minPriceUsd, 'USD')}</span> (${p.inStockStoreCount} shops in stock)</li>`
  )).join('');
  return `<div class="guide-live-box"><h4>${escapeHtml(heading)}</h4><ul>${items}</ul></div>`;
}

export function buildGuides(catalog) {
  const products = catalog?.products || [];
  const storeCount = catalog?.stats?.totalStores || 50;

  const bbcor = products.filter((p) => p.category === 'bbcor-bats');
  const usssa = products.filter((p) => p.category === 'usssa-bats');
  const usa = products.filter((p) => p.category === 'usa-bats');
  const fastpitch = products.filter((p) => p.category === 'fastpitch-bats');
  const gloves = products.filter((p) => p.category === 'fielding-gloves');

  const stBbcor = computeStatsForSubset(bbcor);
  const stUsssa = computeStatsForSubset(usssa);
  const stUsa = computeStatsForSubset(usa);
  const stFp = computeStatsForSubset(fastpitch);
  const stGloves = computeStatsForSubset(gloves);

  const fmtStat = (s, fallback = 'checked 2x daily') => (
    s.minUsd != null
      ? `from ${formatMoney(s.minUsd, 'USD')} (median ~${formatMoney(s.medianUsd, 'USD', { wholeIfClean: true })}, ${s.count} in-stock models)`
      : fallback
  );

  return [
    {
      slug: 'bbcor-vs-usssa-vs-usa-baseball-bat-rules-guide',
      path: '/guides/bbcor-vs-usssa-vs-usa-baseball-bat-rules-guide/',
      title: 'BBCOR (-3) vs. USSSA vs. USA Baseball Bat Rules Guide',
      shortSummary: 'Which certification stamp your league requires, why USSSA 1.15 BPF bats are illegal in Little League, and when -3 BBCOR becomes mandatory.',
      summary: 'A plain-English breakdown of BBCOR .50 (-3), USSSA 1.15 BPF, USA Baseball, and pro wood bat stamps so you never buy an illegal bat for tournament weekend.',
      metaTitle: 'BBCOR vs. USSSA vs. USA Baseball Bat Certification Rules (2026)',
      metaDescription: `Clear league certification rules for BBCOR (-3), USSSA 1.15 BPF, and USA Baseball bats, backed by live stock and pricing across ${storeCount} diamond shops.`,
      readingMinutes: 5,
      faqs: [
        ['Are USSSA baseball bats legal in Little League?', 'No. Little League International, Cal Ripken, and Babe Ruth strictly ban USSSA 1.15 BPF bats and require the USA Baseball stamp.'],
        ['When is a BBCOR -3 bat mandatory?', 'All NFHS High School varsity/JV, NCAA college, and most 14U leagues require the BBCOR .50 (-3) certification stamp or a solid wood bat.'],
        ['What is the difference between 1-piece alloy and 2-piece hybrid bats?', 'One-piece alloys offer maximum stiff feedback with zero break-in, while two-piece hybrids pair an alloy barrel with a composite handle to absorb cold-weather hand sting.']
      ],
      bodyHtml: `
        <p class="guide-lead">Buying the wrong barrel stamp is the single most expensive mistake in youth and high school baseball. Check your exact legal certification and inspect 3D barrel diameters below.</p>
        <div data-guide-lab="baseball-rules-3d"></div>

        <div class="guide-stat-callout">
          <strong>Live Market Snapshot Across ${storeCount} Tracked Shops:</strong>
          <ul>
            <li><strong><a href="/bbcor-bats/">BBCOR (-3) Bats</a>:</strong> ${fmtStat(stBbcor)}</li>
            <li><strong><a href="/usssa-bats/">USSSA Travel-Ball Bats</a>:</strong> ${fmtStat(stUsssa)}</li>
            <li><strong><a href="/usa-bats/">USA &amp; Wood Bats</a>:</strong> ${fmtStat(stUsa)}</li>
          </ul>
        </div>

        <h2>1. BBCOR .50 (-3): High School, NCAA &amp; Intermediate 13U-14U</h2>
        <p>Every NFHS high school varsity, JV, and NCAA college baseball program requires the <strong>BBCOR .50</strong> stamp (or a solid one-piece wood bat). BBCOR stands for <em>Batted Ball Coefficient of Restitution</em>: instead of measuring barrel trampoline speed alone, the lab measures how much energy the ball loses on impact so alloy and composite bats perform close to solid maple wood.</p>
        <ul>
          <li><strong>Mandatory -3 Drop:</strong> A 32-inch BBCOR bat must weigh at least 29 oz, and a 33-inch bat must weigh at least 30 oz.</li>
          <li><strong>2 5/8" Barrel Maximum:</strong> All BBCOR barrels are 2 5/8 inches in diameter.</li>
          <li><strong>1-Piece Alloy vs. 2-Piece Hybrid/Composite:</strong> Stiff one-piece alloys (like Louisville Slugger Atlas or Marucci CATX2) transfer maximum feedback with zero break-in, while two-piece hybrids (like DeMarini The Goods) pair an alloy barrel with a composite handle to kill hand sting on cold spring nights.</li>
        </ul>
        ${renderTopComparedLinks(bbcor, 'Most Compared BBCOR (-3) Bats Right Now')}

        <h2>2. USSSA 1.15 BPF: Competitive Travel Ball (8U to 13U)</h2>
        <p>Weekend tournament circuits like Perfect Game, USSSA, Triple Crown, and Nations allow the <strong>USSSA 1.15 BPF</strong> thumbprint stamp. Because 1.15 BPF allows noticeably hotter barrel trampoline and wider <strong>2 3/4" big barrels</strong>, balls jump off USSSA composites 5 to 8 mph faster than USA-stamped bats.</p>
        <ul>
          <li><strong>Drop Progression:</strong> Most 8U-10U travel players swing <strong>-10</strong>, strong 11U-12U hitters step up to <strong>-8</strong>, and 13U players transition on <strong>-5</strong> before high school BBCOR (-3) mandates kick in at 14U.</li>
          <li><strong>Warning:</strong> USSSA 1.15 BPF bats are strictly banned in Little League International, Babe Ruth / Cal Ripken, Pony, and Dixie Youth leagues.</li>
        </ul>
        ${renderTopComparedLinks(usssa, 'Most Compared USSSA Travel-Ball Bats')}

        <h2>3. USA Baseball &amp; Pro Wood Bats</h2>
        <p>Adopted by Little League International, Cal Ripken, Babe Ruth, Pony, and AABC, the <strong>USA Baseball</strong> stamp caps barrel rebound to wood-like exit speeds for youth safety. Barrels max out at 2 5/8 inches in -12, -11, -10, -8, and -5 drops. Wood bats (maple, yellow birch, and ash in classic 271, 243, 110, and I13 turns) are also legal across wood-bat showcases, adult men's leagues, and high school play when cut to -3 weight specifications.</p>
        ${renderTopComparedLinks(usa, 'Most Compared USA & Wood Baseball Bats')}`
    },
    {
      slug: 'baseball-and-fastpitch-bat-length-drop-sizing-guide',
      path: '/guides/baseball-and-fastpitch-bat-length-drop-sizing-guide/',
      title: 'Baseball & Fastpitch Softball Bat Length & Drop Sizing Chart',
      shortSummary: 'Exact height-and-weight bat length tables for youth baseball, high school BBCOR, and fastpitch softball (-11 to -8).',
      summary: 'Use height, weight, and bat speed to pick the exact inch length and ounce drop in BBCOR, USSSA, USA, and Fastpitch softball without losing barrel control.',
      metaTitle: 'Baseball & Fastpitch Bat Size Chart: Length & Drop Guide (2026)',
      metaDescription: 'Practical height and weight sizing charts for BBCOR (-3), travel ball (-10, -8, -5), and fastpitch softball (-11, -10, -9, -8) bats.',
      readingMinutes: 5,
      faqs: [
        ['How do I know if a baseball bat is too heavy?', 'Hold the bat straight out to the side by the knob with one hand for 30 seconds. If the barrel dips or your arm shakes early, drop 1 inch or step to a lighter ounce drop.'],
        ['What bat drop is standard in fastpitch softball?', 'Drop -10 (for example 32 inch / 22 oz) is the universal fastpitch standard from 12U through college, with -11 for younger/slap hitters and -9/-8 for varsity power hitters.'],
        ['When should a youth player switch from -10 to -8 or -5?', 'Most travel players move from -10 to -8 at 11U-12U and use a -5 transition bat at 13U so the jump to mandatory -3 BBCOR at 14U feels smooth.']
      ],
      bodyHtml: `
        <p class="guide-lead">Swinging a bat that is one inch too long or two ounces too heavy drops bat speed far more than extra barrel mass adds exit velocity. Dial in your exact inch length and ounce drop below.</p>
        <div data-guide-lab="baseball-bat-sizer"></div>

        <div class="guide-stat-callout">
          <strong>Fastpitch &amp; Baseball Live Pricing:</strong>
          <ul>
            <li><strong><a href="/fastpitch-bats/">Fastpitch Softball Bats (-8 to -11)</a>:</strong> ${fmtStat(stFp)}</li>
            <li><strong><a href="/bbcor-bats/">BBCOR (-3) High School Bats</a>:</strong> ${fmtStat(stBbcor)}</li>
          </ul>
        </div>

        <h2>1. Baseball Bat Length &amp; Drop Progression by Age</h2>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Player Age</th>
                <th>Typical Height</th>
                <th>Recommended Length</th>
                <th>Standard Drop</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>8-9 yrs (9U)</td><td>4'2" - 4'7"</td><td>27" - 28"</td><td>-11 or -10</td></tr>
              <tr><td>10-11 yrs (11U)</td><td>4'7" - 5'0"</td><td>29" - 30"</td><td>-10 (or -8 power)</td></tr>
              <tr><td>12 yrs (12U)</td><td>4'11" - 5'4"</td><td>30" - 31"</td><td>-10 or -8</td></tr>
              <tr><td>13 yrs (13U)</td><td>5'2" - 5'8"</td><td>31" - 32"</td><td>-8 or -5 transition</td></tr>
              <tr><td>14-15 yrs (Freshman/JV)</td><td>5'5" - 5'10"</td><td>32" (29 oz)</td><td>-3 BBCOR</td></tr>
              <tr><td>16+ yrs (Varsity &amp; College)</td><td>5'9" - 6'3"+</td><td>33" (30 oz) or 33.5"-34"</td><td>-3 BBCOR / Wood</td></tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on DingerScout.</p>

        <h2>2. Fastpitch Softball Bat Sizing (-11, -10, -9, -8)</h2>
        <p>Fastpitch softball bats use a <strong>2 1/4" barrel</strong> engineered for 11-inch and 12-inch softballs and carry dual <strong>USA/ASA + USSSA Fastpitch</strong> stamps on almost every flagship composite:</p>
        <ul>
          <li><strong>-11 Drop (28" to 31"):</strong> Built for 8U-11U players and slap hitters who prioritize quick barrel whip through the zone.</li>
          <li><strong>-10 Drop (30" to 34"):</strong> The universal fastpitch standard from 12U travel ball all the way through high school and college lineups (Easton Ghost Unlimited -10, Louisville Slugger LXT -10, DeMarini Prism+ -10).</li>
          <li><strong>-9 and -8 Drops (33" to 34"):</strong> End-loaded or heavier balanced barrels built for strong varsity and NCAA middle-of-the-order power hitters.</li>
        </ul>
        ${renderTopComparedLinks(fastpitch, 'Most Compared Fastpitch Softball Bats')}`
    },
    {
      slug: 'baseball-and-softball-fielding-glove-size-web-guide',
      path: '/guides/baseball-and-softball-fielding-glove-size-web-guide/',
      title: 'Fielding Glove Buying Guide: Sizes, Webs & RHT vs. LHT',
      shortSummary: 'How to match pattern inches (11.25" to 12.75", 33" catcher) and web styles to infield, outfield, pitcher, and fastpitch positions.',
      summary: 'Everything you need to pick the right leather tier (A2000, Heart of the Hide, Pro Preferred, A2K), pattern size, and RHT vs. LHT throwing hand.',
      metaTitle: 'Baseball & Fastpitch Fielding Glove Size & Web Guide (2026)',
      metaDescription: `Position-by-position sizing for infield, outfield, pitcher, first base, and catcher leather gloves, with live prices across ${storeCount} shops.`,
      readingMinutes: 5,
      faqs: [
        ['Does RHT mean the glove goes on my right hand or left hand?', 'RHT (Right Hand Throw) means you throw with your right hand and wear the glove on your LEFT hand. LHT (Left Hand Throw) goes on your RIGHT hand.'],
        ['What size glove do shortstops and second basemen use?', 'Adult baseball middle infielders typically use 11.25" to 11.5" gloves with an I-Web or H-Web for lightning-fast double-play ball transfers.'],
        ['What is the difference between Wilson A2000 / Heart of the Hide and Kip leather?', 'A2000 and Rawlings Heart of the Hide use durable pro steerhide that holds pocket shape for years; Pro Preferred and A2K use lighter, tighter-grained kip leather.']
      ],
      bodyHtml: `
        <p class="guide-lead">First rule of online glove shopping: <strong>RHT (Right Hand Throw)</strong> wears the glove on your <strong>left hand</strong>; <strong>LHT (Left Hand Throw)</strong> wears it on your <strong>right hand</strong>. Click any position on our interactive diamond below to lock in your exact pattern size and web.</p>
        <div data-guide-lab="baseball-glove-diamond"></div>

        <div class="guide-stat-callout">
          <strong>Live Leather Glove Market:</strong>
          <ul>
            <li><strong><a href="/fielding-gloves/">Baseball &amp; Fastpitch Gloves &amp; Mitts</a>:</strong> ${fmtStat(stGloves)}</li>
          </ul>
        </div>

        <h2>1. Pattern Sizes by Position (Baseball vs. Fastpitch)</h2>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Position</th>
                <th>Adult Baseball Size</th>
                <th>Fastpitch Softball Size</th>
                <th>Preferred Webs</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Middle Infield (2B / SS)</td><td>11.25" - 11.5"</td><td>11.5" - 12.0"</td><td>I-Web, H-Web (shallow pocket, fast transfer)</td></tr>
              <tr><td>Third Base (3B)</td><td>11.75" - 12.0"</td><td>12.0" - 12.25"</td><td>H-Web, Modified Trap (deeper pocket for hot shots)</td></tr>
              <tr><td>Pitcher</td><td>11.75" - 12.0"</td><td>12.0" - 12.5"</td><td>Closed 2-Piece, Basket, Modified Trap (hides grip)</td></tr>
              <tr><td>Outfield</td><td>12.5" - 12.75"</td><td>12.5" - 13.0"</td><td>H-Web, Trapeze / Six-Finger (deep reach)</td></tr>
              <tr><td>First Base Mitt</td><td>12.25" - 13.0"</td><td>12.5" - 13.0"</td><td>Single-Post Double-Bar Mitt</td></tr>
              <tr><td>Catcher's Mitt</td><td>32.5" - 34.0" circumference</td><td>33.0" - 34.0" circumference</td><td>1-Piece or 2-Piece Closed Mitt</td></tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on DingerScout.</p>

        <h2>2. Leather Tiers: Steerhide vs. Kip vs. Game-Ready</h2>
        <ul>
          <li><strong>Game-Ready Full-Grain ($75 - $165):</strong> Rawlings R9, Sandlot, and Encore, Wilson A1000 and A950, Mizuno MVP Prime, and Bradley youth gloves use softer oil-treated cowhide that breaks in within a week.</li>
          <li><strong>Pro Steerhide Workhorses ($220 - $329):</strong> Wilson A2000 (Pro Stock steerhide) and Rawlings Heart of the Hide (top 5% US steerhide) hold their pocket shape through years of travel and varsity seasons.</li>
          <li><strong>Pro Kip Flagships ($350 - $449):</strong> Rawlings Pro Preferred, Wilson A2K, and Mizuno Pro use tighter-grained kip leather for lighter weight and a luxury plush liner.</li>
        </ul>
        ${renderTopComparedLinks(gloves, 'Most Compared Leather Gloves & Mitts Right Now')}`
    }
  ];
}
