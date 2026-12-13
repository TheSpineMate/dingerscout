import { convertCurrency, roundUsd } from './rates.mjs';
import { buildStoreVariantUrl } from './affiliates.mjs';
import { cleanInlineTitle, compileSkipMatcher } from './download.mjs';

export const CATEGORY_FLOORS_USD = {
  'bbcor-bats': 65,
  'usssa-bats': 55,
  'usa-bats': 45,
  'fastpitch-bats': 55,
  'fielding-gloves': 42
};

export const MAX_VARIANT_PRICE_USD = 1800;

const RETAILER_VENDORS = new Set([
  'smash it sports', 'smashitsports', 'smash it sports canada',
  'headbanger sports', 'headbangersports', 'hb sports',
  'cheapbats', 'cheapbats.com', 'cheap bats',
  'diamond sport gear', 'diamondsportgear',
  'baseball bargains', 'baseballbargains',
  'direct sports', 'directsports', 'direct sports inc',
  'spc sports', 'spcsports',
  'baseball express', 'baseballexpress', 'team express', 'softball.com', 'softball com',
  'sv sports', 'svsports', ' Schuylkill Valley Sports'.trim().toLowerCase(),
  'bat flip', 'batflip', 'bat flip shop',
  '27 baseball', '27baseball',
  'hit after hit', 'hitafterhit', 'hitafterhitonline',
  'drop zone sports gear', 'dropzonesportsgear', 'drop zone',
  'buy fastpitch gloves', 'buyfastpitchgloves',
  'charlie rose', 'charlie rose baseball', 'charlierosebaseball',
  'home run sports', 'homerunsports',
  'source for sports', 'sourceforsports', 'time out source for sports', 'timeoutsports',
  "skater's edge", 'skaters edge', 'skaters edge source for sports', 'skatersedgecanada',
  'sports excellence', 'sportsexcellence', 'evolution sports excellence', 'big league sports excellence',
  'united sport', 'united sport & cycle', 'unitedsport',
  'le sandlot', 'lesandlot',
  'mvp athletic', 'mvp athletic supplies', 'mvpathleticsupplies',
  'bullpen sports', 'bullpensports',
  'baseline sports', 'baselinesports',
  'sportszone', 'sportszone canada', 'sportszonecanada',
  'centretown sports', 'centretownsports',
  'cyclone taylor', 'cyclone taylor sports', 'cyclonetaylor',
  'game time sports', 'gametimesports',
  'liquida sport', 'liquidasport',
  'the baseball & softball shop', 'baseballandsoftball', 'baseball & softball shop',
  "coach carter's", 'coach carters', 'coachcarterssports',
  'harris sports', 'harrissports',
  'bat king', 'bat king europe', 'batkingeurope',
  'the baseball shop', 'the-baseball-shop',
  'hot hitter', 'hot hitter sports', 'hothittersports', 'diamond king',
  'top beisbol', 'topbeisbol',
  'tinino', 'tinino baseball',
  'ausport', 'ausport superstore',
  'strikezone', 'strikezone sports', 'strikezonesports',
  'k2 baseball', 'k2 baseball & softball', 'k2baseball',
  'diamond one', 'diamondone',
  'base 2 base', 'base2base', 'base 2 base sports',
  'batcave', 'batcave sports', 'batcavesports',
  'cmd sports', 'cmdsports',
  'the dugout', 'dugout nz', 'dugout',
  'softball superstore', 'softballsuperstore',
  'my store'
]);

const BRAND_DEFINITIONS = [
  { name: 'Louisville Slugger', slug: 'louisville-slugger', pureWood: false, aliases: ['louisville slugger', 'tps louisville', 'slugger', 'louisville', 'tpz'] },
  { name: 'Rawlings', slug: 'rawlings', pureWood: false, aliases: ['rawlings sporting goods', 'rawlings baseball', 'rawlings'] },
  { name: 'Wilson', slug: 'wilson', pureWood: false, aliases: ['wilson sporting goods', 'wilson baseball', 'wilson'] },
  { name: 'DeMarini', slug: 'demarini', pureWood: false, aliases: ['demarini sports', 'demarini'] },
  { name: 'Easton', slug: 'easton', pureWood: false, aliases: ['easton diamond', 'easton baseball', 'easton softball', 'easton'] },
  { name: 'Marucci', slug: 'marucci', pureWood: false, aliases: ['marucci sports', 'marucci'] },
  { name: 'Victus', slug: 'victus', pureWood: false, aliases: ['victus sports', 'victus'] },
  { name: 'Mizuno', slug: 'mizuno', pureWood: false, aliases: ['mizuno baseball', 'mizuno usa', 'mizuno'] },
  { name: 'Warstic', slug: 'warstic', pureWood: false, aliases: ['warstic'] },
  { name: '44 Pro', slug: '44-pro', pureWood: false, aliases: ['44 pro gloves', '44 pro', '44pro'] },
  { name: 'All-Star', slug: 'all-star', pureWood: false, aliases: ['all-star sports', 'all-star', 'all star sporting goods', 'all star'] },
  { name: 'Nokona', slug: 'nokona', pureWood: false, aliases: ['nokona', 'nocona'] },
  { name: 'Axe Bat', slug: 'axe-bat', pureWood: false, aliases: ['axe bat', 'axebat', 'baden axe', 'axe'] },
  { name: 'Combat', slug: 'combat', pureWood: false, aliases: ['combat mfg', 'combat sports', 'combat'] },
  { name: 'Sam Bat', slug: 'sam-bat', pureWood: true, aliases: ['sam bat', 'sambat', 'original maple bat'] },
  { name: 'B45', slug: 'b45', pureWood: false, aliases: ['b45 baseball', 'b45'] },
  { name: 'Old Hickory', slug: 'old-hickory', pureWood: true, aliases: ['old hickory bat', 'old hickory'] },
  { name: 'Chandler', slug: 'chandler', pureWood: true, aliases: ['chandler bats', 'chandler'] },
  { name: 'Tucci', slug: 'tucci', pureWood: false, aliases: ['tucci limited', 'tucci lumber', 'tucci'] },
  { name: 'Dove Tail', slug: 'dove-tail', pureWood: true, aliases: ['dove tail bats', 'dove tail bat', 'dove tail', 'dovetail'] },
  { name: 'Phoenix Bats', slug: 'phoenix-bats', pureWood: true, aliases: ['phoenix bats', 'phoenix bat'] },
  { name: 'Trinity', slug: 'trinity', pureWood: true, aliases: ['trinity bat co', 'trinity bats', 'trinity bat'] },
  { name: 'KR3', slug: 'kr3', pureWood: true, aliases: ['kr3 bats', 'kr3'] },
  { name: 'Baum Bat', slug: 'baum-bat', pureWood: true, aliases: ['baum bat', 'baumbat', 'baum'] },
  { name: 'Birdman', slug: 'birdman', pureWood: false, aliases: ['birdman bats', 'birdman'] },
  { name: 'Stinger', slug: 'stinger', pureWood: false, aliases: ['stinger sports', 'stinger bats', 'stinger'] },
  { name: 'Soldier', slug: 'soldier', pureWood: false, aliases: ['soldier sports', 'soldier'] },
  { name: 'StringKing', slug: 'stringking', pureWood: false, aliases: ['stringking', 'string king'] },
  { name: 'Dirty South', slug: 'dirty-south', pureWood: false, aliases: ['dirty south bats', 'dirty south', 'dsb'] },
  { name: 'Anderson', slug: 'anderson', pureWood: false, aliases: ['anderson bat', 'anderson'] },
  { name: 'True Temper', slug: 'true-temper', pureWood: false, aliases: ['true temper', 'true diamond'] },
  { name: 'Akadema', slug: 'akadema', pureWood: false, aliases: ['akadema pro', 'akadema'] },
  { name: 'Emery', slug: 'emery', pureWood: false, aliases: ['emery glove co', 'emery gloves', 'emery'] },
  { name: 'JAX', slug: 'jax', pureWood: false, aliases: ['jax athletics', 'jax'] },
  { name: 'Bradley', slug: 'bradley', pureWood: false, aliases: ['bradley baseball gloves', 'bradley baseball', 'bradley'] },
  { name: 'Ronin', slug: 'ronin', pureWood: false, aliases: ['ronin gloves', 'ronin'] },
  { name: 'SSK', slug: 'ssk', pureWood: false, aliases: ['ssk baseball', 'ssk'] },
  { name: 'Shoeless Joe', slug: 'shoeless-joe', pureWood: false, aliases: ['shoeless joe', 'shoeless'] },
  { name: 'Anarchy', slug: 'anarchy', pureWood: false, aliases: ['anarchy bats', 'anarchy bat co', 'anarchy'] },
  { name: 'Gem Gloves', slug: 'gem-gloves', pureWood: false, aliases: ['gem gloves', 'gem glove'] },
  { name: 'Mark Lumber', slug: 'mark-lumber', pureWood: true, aliases: ['mark lumber', 'maerk lumber'] },
  { name: 'MaxBat', slug: 'maxbat', pureWood: true, aliases: ['maxbats', 'maxbat'] },
  { name: 'No Errors', slug: 'no-errors', pureWood: false, aliases: ['no errors'] },
  { name: 'Champro', slug: 'champro', pureWood: false, aliases: ['champro sports', 'champro'] },
  { name: 'Dudley', slug: 'dudley', pureWood: false, aliases: ['dudley sports', 'dudley'] },
  { name: 'Suncoast', slug: 'suncoast', pureWood: false, aliases: ['suncoast'] },
  { name: 'Vinci', slug: 'vinci', pureWood: false, aliases: ['vinci pro', 'vinci'] },
  { name: 'Rico', slug: 'rico', pureWood: false, aliases: ['rico gloves', 'rico'] },
  { name: 'Valle', slug: 'valle', pureWood: false, aliases: ['valle sporting goods', 'valle eagle', 'valle'] },
  { name: 'Gimmel', slug: 'gimmel', pureWood: false, aliases: ['gimmel sports', 'gimmel'] },
  { name: 'Rival Baseball', slug: 'rival-baseball', pureWood: false, aliases: ['rival baseball'] },
  { name: 'Barnett', slug: 'barnett', pureWood: false, aliases: ['barnett sports', 'barnett'] },
  { name: 'Worth', slug: 'worth', pureWood: false, aliases: ['worth sports', 'worth'] },
  { name: 'Miken', slug: 'miken', pureWood: false, aliases: ['miken sports', 'miken'] },
  { name: 'RIP-IT', slug: 'rip-it', pureWood: false, aliases: ['rip-it', 'rip it'] },
  { name: 'Brett', slug: 'brett', pureWood: false, aliases: ['brett bros', 'brett baseball', 'brett'] },
  { name: 'Zett', slug: 'zett', pureWood: false, aliases: ['zett baseball', 'zett'] },
  { name: 'Kubota Slugger', slug: 'kubota-slugger', pureWood: false, aliases: ['kubota slugger'] },
  { name: 'Under Armour', slug: 'under-armour', pureWood: false, aliases: ['under armour'] },
  { name: 'Adidas', slug: 'adidas', pureWood: false, aliases: ['adidas baseball', 'adidas'] },
  { name: 'Nike', slug: 'nike', pureWood: false, aliases: ['nike baseball', 'nike'] },
  { name: 'Franklin', slug: 'franklin', pureWood: false, aliases: ['franklin sports', 'franklin'] }
];

const PROTECTED_MODEL_PHRASES = [
  ['black horizon', 'blackhorizon'],
  ['red horizon', 'redhorizon'],
  ['blue chip', 'bluechip'],
  ['gold glove', 'goldglove'],
  ['red label', 'redlabel'],
  ['black label', 'blacklabel'],
  ['white out', 'whiteout'],
  ['whiteout', 'whiteout'],
  ['black out', 'blackout'],
  ['blackout', 'blackout'],
  ['cookies & cream', 'cookiescream'],
  ['cookies n cream', 'cookiescream'],
  ['cookies and cream', 'cookiescream'],
  ['tropic thunder', 'tropicthunder'],
  ['solar storm', 'solarstorm'],
  ['heart of the hide', 'heartofthehide'],
  ['pro preferred', 'propreferred'],
  ['liberty advanced', 'libertyadvanced'],
  ['select pro lite', 'selectprolite'],
  ['select pwr', 'selectpwr'],
  ['the goods', 'thegoods'],
  ['the dub', 'thedub'],
  ['hype fire', 'hypefire'],
  ['hype comp', 'hypecomp'],
  ['voodoo one', 'voodooone'],
  ['ghost unlimited', 'ghostunlimited'],
  ['ghost advanced', 'ghostadvanced'],
  ['double barrel', 'doublebarrel'],
  ['mvp prime', 'mvpprime'],
  ['pro select', 'proselect'],
  ['pro reserve', 'proreserve'],
  ['pro exclusive', 'proexclusive'],
  ['2-piece', 'twopiece'],
  ['two-piece', 'twopiece'],
  ['two piece', 'twopiece'],
  ['2 piece', 'twopiece'],
  ['1-piece', 'onepiece'],
  ['one-piece', 'onepiece'],
  ['one piece', 'onepiece'],
  ['1 piece', 'onepiece'],
  ['half & half', 'halfandhalf'],
  ['half and half', 'halfandhalf'],
  ['first base', 'firstbase'],
  ['1st base', 'firstbase']
];

const COLOR_WORDS_TO_STRIP = new Set([
  'black', 'white', 'red', 'blue', 'navy', 'royal', 'green', 'yellow', 'orange', 'gold', 'silver', 'grey', 'gray',
  'pink', 'purple', 'blonde', 'camel', 'tan', 'brown', 'saddle', 'chocolate', 'chestnut', 'cream', 'mint', 'teal',
  'turquoise', 'sky', 'baby', 'charcoal', 'slate', 'maroon', 'crimson', 'scarlet', 'burgundy', 'olive', 'camo',
  'neon', 'volt', 'coral', 'peach', 'lavender', 'lilac', 'ivory', 'copper', 'bronze', 'platinum', 'matte',
  'noir', 'blanc', 'rouge', 'bleu', 'vert', 'jaune', 'marron', 'gris',
  'negro', 'blanco', 'rojo', 'azul', 'marron', 'schwarz', 'weiss', 'rot', 'blau', 'braun'
]);

const GENERIC_STOPWORDS = new Set([
  'baseball', 'softball', 'fastpitch', 'bat', 'bats', 'glove', 'gloves', 'mitt', 'mitts',
  'fielding', 'fielder', 'fielders', 'infield', 'outfield', 'pitcher', 'pitchers', 'utility',
  'catcher', 'catchers', 'adult', 'adults', 'senior', 'sr', 'mens', 'men', 'womens', 'women',
  'new', 'model', 'series', 'collection', 'edition', 'baseballbat', 'softballbat',
  'right', 'left', 'hand', 'throw', 'rht', 'lht', 'throws', 'worn', 'on', 'the', 'and', 'for', 'with',
  'inch', 'inches', 'in', 'oz', 'ounce', 'ounces', 'drop', 'barrel', 'certified', 'approved', 'stamped',
  'gant', 'gants', 'baton', 'batons', 'batte', 'battes', 'guante', 'guantes', 'bate', 'bates',
  'beisbol', 'handschuh', 'schlager', 'wooden', 'juvenil', 'infantil', 'nino', 'jeune', 'enfant', 'kinder', 'jugend'
]);

const HARD_EXCLUDE_REGEX = /\b(batting\s+gloves?|gants?\s+de\s+frappe(?:ur)?|guantes?\s+de\s+bateo|schlaghandschuh|sliding\s+mitts?|sliding\s+gloves?|deslizador|bat\s+bags?|bat\s+packs?|batpacks?|backpacks?|wheeled\s+bags?|roller\s+bags?|duffel|equipment\s+bags?|gear\s+bags?|tote\s+bags?|hanging\s+bat|organizador|quiver|helmets?|casques?|face\s+guards?|jaw\s+guards?|c-flap|chin\s+straps?|chest\s+protectors?|chest\s*&\s*arm|leg\s+guards?|shin\s+guards?|elbow\s+guards?|hand\s+guards?|wrist\s+guards?|thumb\s+guards?|catcher'?s?\s+(?:gear|set|kit|bundle|pack)|umpire|cleats?|turf\s+shoes?|spikes?|chaussures?|pants?|knickers?|shorts?|sliders?|jerseys?|hoodies?|sweatshirts?|jackets?|pullovers?|crewnecks?|fleece|quarter\s+zip|long\s+sleeves?|short\s+sleeves?|t-shirts?|shirts?|polo|vests?|hats?|caps?|beanies?|toques?|headbands?|wristbands?|arm\s+sleeves?|socks?|belts?|sunglasses|eyewear|bat\s+grips?|grip\s+tape|lizard\s+skins?|vulcan\s+grip|pine\s+tar|bat\s+wax|bat\s+tack|tack\s+stick|rosin|knob\s+cuffs?|bat\s+weights?|swing\s+weights?|batting\s+tees?|pop\s+tees?|travel\s+tees?|pitching\s+machines?|hack\s+attack|radar|pocket\s+radar|blast\s+motion|practice\s+nets?|hitting\s+nets?|screens?|l-screen|baseballs|softballs|leather\s+balls?|one\s+dozen|1\s+dozen|dozen\s+balls|bucket\s+of\s+balls|training\s+balls?|weighted\s+balls?|plyo\s+balls?|wiffle|blitzball|yardstick\s+pencil|plastic\s+bat|foam\s+bat|mini\s+bat|mini\s+wooden|mini\s+training|souvenir|trophy\s+bats?|custom\s+trophy|wedding\s+bats?|baby\s+bats?|commemorative|gift\s+packs?|gift\s+bundles?|glove\s*(?:&|and|-|\/)\s*ball|ball\s*(?:&|and|\/)\s*bat\s*kit|[2-9]\s*-?\s*pack|bottle\s+opener|bat\s+hanger|display\s+case|wall\s+mount|keychain|sticker|patch|gift\s+card|egift|e-gift|glove\s+care|care\s+kit|maintenance\s+kit|break\s+in\s+kit|break-in|glove\s+break|pounding\s+pad|glove\s+lace|lacing|relace|relacing|kit\s+de\s+reparaci|conditioner|glove\s+oil|glove\s+balm|glove\s+rub|glove\s+wrap|glove\s+mallet|mallet|elastic\s+bands?|glovelink|glove\s+clip|glove\s+lock|glove\s+prep|steaming|embroidery|engraving|trainer|aero-?bat|on-deck\s+warm\s+up|training\s+(?:gloves?|mitts?|catchers?\s+mitts?|first\s+base|bats?|wood\s+bats?|sets?)|pancake|flat\s+gloves?|flat\s+bat|hand-?cake|great\s+hands|soft\s+hands|precision\s+path|the\s+donut\b.*training|entrenamiento|groundwork\s+.*training|batting\s+practice|custom\s+bp|big\s+league\s+chew|cotton\s+candy|protein\s+bar|trading\s+cards?|panini|upper\s+deck|blanket)\b|evoshield\s+.*mitt/i;

const OTHER_SPORTS_EXCLUDE_REGEX = /\b(cricket|kookaburra|gray-nicolls|wicket\s+keeping|rounders|vaughn|bauer|ccm|sherwood|brian'?s|graf|kombi|auclair|brume|the\s+north\s+face|north\s+face|dakine|burton|columbia|helly\s+hansen|hestra|gordini|swany|spyder|salomon|rossignol|arcteryx|arc'teryx|patagonia|bula|fxr|goalie|trapper|blocker|leg\s+pads?|catch\s+gloves?|catcher\s+glove\s*-\s*(?:junior|intermediate|senior)|ice\s+hockey|hockey|ringette|broomball|curling|floorball|lacrosse|golf\s+clubs?|ensemble\s+de\s+golf|tennis\s+rackets?|padel|pickleball|badminton|squash|soccer|american\s+football|football\s+gloves?|basketball|volleyball|rugby|boxing\s+gloves?|muay\s+thai|ski\s+gloves?|winter\s+ski|snowboard|mitaines?|mittens?|fingermitt)\b/i;

const USED_OR_CUSTOM_PLACEHOLDER_REGEX = /^(?:used|pre-?owned|blem(?:ished)?|demo)\b|\(\s*used\b|\[\s*used\b|\b(open\s+box|open-box|pre-owned|refurbished|reconditioned|factory\s+blem|blem(?:ished)?\s+(?:bats?|wood|baseball|gloves?|mitts?)|used\s+\d{4}|used\s+(?:bats?|gloves?|mitts?|baseball|softball|rawlings|wilson|easton|marucci|demarini|louisville|mizuno|victus|catx)|warranty\s+replacement|customer'?s\s+product\s+with\s+price|build\s+your\s+custom|custom\s+builder)\b|\(demo\)|\bdemo\s+bat\b/i;

const SLOWPITCH_BAT_REGEX = /\b(slowpitch|slow-pitch|slow\s+pitch|slo-pitch|slopitch|ssusa|senior\s+slowpitch|240\s+usssa|1\.20\s+bpf|vsp[a-z0-9]{3,})\b/i;
const TBALL_OR_TRAINER_BAT_REGEX = /\b(t[\s-]*ball|tee[\s-]*ball|teeball|wstball|etb\d[a-z0-9]+|rtb\d[a-z0-9]+|mtb[a-z0-9]{2,}|vtb[a-z0-9]{2,}|fungo|overload|underload|camwood|rope\s+bat|insider\s+bat|skinny\s+bat|3\s+bat\s+training\s+set|training\s+wood\s+bat\s+set|player\s+pack)\b/i;

const FASTPITCH_FAMILY_REGEX = /\b(fastpitch|fast-pitch|fast\s+pitch|easton\s+ghost|ghost\s+unlimited|ghost\s+advanced|ghost\s+double\s+barrel|ghost\s+mondo|slugger\s+lxt|louisville.*lxt|\blxt\b.*(?:-8|-9|-10|-11)|slugger\s+kryo|louisville.*kryo|\bkryo\b.*(?:-8|-9|-10|-11)|demarini\s+prism|\bprism\+|demarini\s+whisper|demarini\s+zenith|demarini\s+spryte|demarini\s+vizion|rawlings\s+mantra|\bmantra\+|marucci\s+echo|marucci\s+asura|mizuno\s+crbn|crbn1|crbn-x|pwr\s+crbn|mizuno\s+finch|rip-it)\b/i;

const WOOD_BAT_REGEX = /\b(wood\s+bats?|wooden\s+bats?|maple\s+bats?|maple\s+baseball|pro\s+maple|prime\s+maple|rock\s+maple|birch\s+bats?|yellow\s+birch|ash\s+bats?|ash\s+wood|bamboo\s+bats?|hickory\s+bats?|wood\s+composite|pro\s+composite|baum\s+bat|pro\s+reserve|pro\s+exclusive|(?:b45|marucci|victus|mizuno|louisville|rawlings|easton)\s+.*pro\s+select|pro\s+select\s+.*(?:birch|maple|ash|wood|bat)|ink\s+dot|torpedo\s+bats?|players?\s+cut|pro\s+cut)\b|\b(c271|m110|i13|c243|ap5|cu26|t141|ra13|bo11|tv27|bh34|tatis23|judge99|lindy12|rizz44|adley35|271m|243m|110m)\b/i;

function normalizeAscii(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, '-');
}

function detectBrand(raw, store) {
  const vendorClean = normalizeAscii(raw.vendor || '').toLowerCase().trim();
  const titleClean = normalizeAscii(raw.title || '').toLowerCase().trim();

  const matchInText = (txt) => {
    if (!txt) return null;
    for (const b of BRAND_DEFINITIONS) {
      for (const alias of b.aliases) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
        if (re.test(txt)) return b;
      }
    }
    return null;
  };

  if (vendorClean && !RETAILER_VENDORS.has(vendorClean)) {
    const byVendor = matchInText(vendorClean);
    if (byVendor) return byVendor;
  }

  const byTitle = matchInText(titleClean);
  if (byTitle) return byTitle;

  if (store?.type === 'brand') {
    const byStoreName = matchInText(normalizeAscii(store.name || '').toLowerCase());
    if (byStoreName) return byStoreName;
  }

  if (vendorClean && !RETAILER_VENDORS.has(vendorClean) && vendorClean.length >= 2 && vendorClean.length <= 24) {
    const pretty = raw.vendor.trim().replace(/\s+/g, ' ');
    const slug = vendorClean.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (slug && slug !== 'default') {
      return { name: pretty, slug, pureWood: false };
    }
  }

  return { name: 'Other', slug: 'other', pureWood: false };
}

function extractDropFromText(txt) {
  const s = normalizeAscii(txt).toLowerCase();
  const m1 = /(?:^|[\s(/-])-(3|4|5|6\.5|7|8|9|10|11|12)(?:\s*oz)?(?=$|[\s)/.,])/i.exec(s);
  if (m1) return `-${m1[1]}`;
  const m2 = /\bdrop\s*-?\s*(3|4|5|6\.5|7|8|9|10|11|12)\b/i.exec(s);
  if (m2) return `-${m2[1]}`;
  return null;
}

function extractMultiDropsFromTitle(title) {
  const s = normalizeAscii(title).toLowerCase();
  const hits = new Set();
  const re = /(?:^|[\s(,/])-(3|5|8|9|10|11|12)(?=$|[\s),/]|oz)/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    hits.add(`-${m[1]}`);
  }
  return Array.from(hits);
}

export function parseBatVariantSpecs(variantText, fallbackDrop = null) {
  const s = normalizeAscii(variantText || '')
    .replace(/½/g, '.5')
    .replace(/\s+1\/2\b/g, '.5')
    .toLowerCase();

  let lengthNum = null;
  let weightNum = null;

  // Pattern 1: "32" / 29 oz", "32in 29oz", "32 - 29", "32/29"
  const combo = /\b(2[4-9]|3[0-5](?:\.5)?)\s*(?:"|in(?:ch(?:es)?)?)?\s*(?:\/|-|\s+|x)\s*(1[3-9]|2[0-9]|3[0-4])(?:\.5)?\s*(?:oz|ounce)?\b/i.exec(s);
  if (combo) {
    const l = Number(combo[1]);
    const w = Number(combo[2]);
    const diff = w - l;
    if (l >= 25 && l <= 35 && diff <= 0 && diff >= -13.5) {
      lengthNum = l;
      weightNum = w;
    }
  }

  if (lengthNum == null) {
    const lenMatch = /\b(2[5-9]|3[0-4](?:\.5)?)\s*(?:"|''|in\b|inch(?:es)?\b)/i.exec(s)
      || /^(2[6-9]|3[0-4](?:\.5)?)$/.exec(s.trim());
    if (lenMatch) {
      lengthNum = Number(lenMatch[1]);
    }
  }

  if (weightNum == null) {
    const wtMatch = /\b(1[4-9]|2[0-9]|3[0-3](?:\.5)?)\s*(?:oz|ounces?)\b/i.exec(s);
    if (wtMatch) {
      weightNum = Number(wtMatch[1]);
    }
  }

  let drop = extractDropFromText(s) || fallbackDrop;
  if (lengthNum != null && weightNum != null) {
    const calc = Math.round((weightNum - lengthNum) * 2) / 2;
    if (calc <= -2 && calc >= -12.5) {
      drop = String(calc);
    }
  } else if (lengthNum != null && weightNum == null && drop && /^-\d+(\.\d+)?$/.test(drop)) {
    const dVal = Number(drop);
    if (Number.isFinite(dVal)) {
      weightNum = lengthNum + dVal;
    }
  }

  const lenLabel = lengthNum != null ? `${lengthNum}"` : '';
  const wtLabel = weightNum != null ? `${weightNum} oz` : (drop || '');
  return { lengthNum, weightNum, drop, lenLabel, wtLabel };
}

export function parseGloveSizeFromText(txt) {
  const s = normalizeAscii(txt || '')
    .replace(/1\/4/g, '.25')
    .replace(/1\/2/g, '.5')
    .replace(/3\/4/g, '.75')
    .replace(/¼/g, '.25')
    .replace(/½/g, '.5')
    .replace(/¾/g, '.75')
    .replace(/(\d),(25|5|75)\b/g, '$1.$2');

  // Fielding gloves 10.5" to 14" or Catcher's mitts 31.5" to 35"
  const m = /\b(1[0-4](?:\.25|\.5|\.75)?|3[1-5](?:\.25|\.5)?)\s*(?:"|''|in\b|inch(?:es)?\b)/i.exec(s);
  if (m) {
    const val = Number(m[1]);
    if ((val >= 10 && val <= 14) || (val >= 31 && val <= 35)) {
      return `${val}"`;
    }
  }
  return '';
}

export function parseThrowingHand(txt) {
  const s = normalizeAscii(txt || '').toLowerCase();
  if (/\b(left\s*hand\s*throw|lht|throws?\s*left|lance\s*de\s*la\s*gauche|zurdo|linkshandwurf|full\s*right|worn\s*on\s*right\s*hand)\b/i.test(s)) {
    return 'LHT';
  }
  if (/\b(right\s*hand\s*throw|rht|throws?\s*right|lance\s*de\s*la\s*droite|diestro|rechtshandwurf|worn\s*on\s*left\s*hand|\breg(?:ular)?\b)\b/i.test(s)) {
    return 'RHT';
  }
  return '';
}

function detectGlovePosition(txt, gloveSize) {
  const s = normalizeAscii(txt || '').toLowerCase();
  const numSz = gloveSize ? parseFloat(gloveSize) : NaN;
  if (/\b(catcher'?s?\s*(?:mitt|glove)|receveur|receptor|fanghandschuh)\b/i.test(s) || (numSz >= 31 && numSz <= 35)) {
    return "Catcher's Mitt";
  }
  if (/\b(first\s*base|1st\s*base|premiere\s*base|primera\s*base)\b/i.test(s)) {
    return 'First Base Mitt';
  }
  if (/\b(outfield|champ\s*exterieur)\b/i.test(s) || (numSz >= 12.5 && numSz <= 14 && !/fastpitch|pitcher/.test(s))) {
    return 'Outfield';
  }
  if (/\b(pitcher'?s?)\b/i.test(s) && !/infield/.test(s)) {
    return 'Pitcher';
  }
  if (/\b(infield|shortstop|2nd\s*base|3rd\s*base)\b/i.test(s) || (numSz >= 10.5 && numSz <= 11.75)) {
    return 'Infield';
  }
  return 'Fielding';
}

function classifyProductCategory(raw, brand) {
  const title = normalizeAscii(raw.title || '');
  const ptype = normalizeAscii(raw.product_type || '');
  const vendor = normalizeAscii(raw.vendor || '');
  const tags = normalizeAscii(Array.isArray(raw.tags) ? raw.tags.join(' ') : raw.tags || '');
  const full = `${title} ${ptype} ${tags}`;
  const titleAndType = `${title} ${ptype}`;
  const titleTypeVendor = `${title} ${ptype} ${vendor}`;

  if (USED_OR_CUSTOM_PLACEHOLDER_REGEX.test(titleAndType)) return null;
  if (OTHER_SPORTS_EXCLUDE_REGEX.test(titleTypeVendor)) return null;
  if (HARD_EXCLUDE_REGEX.test(titleAndType)) return null;
  if (SLOWPITCH_BAT_REGEX.test(titleAndType)) return null;

  // Guard multi-sport hockey/lacrosse vendors (Warrior, True) unless explicitly baseball/softball
  if (/^(warrior|true)$/i.test(vendor.trim()) && !/\b(baseball|softball|fastpitch|bbcor|usssa|usabat|usa\s+bat)\b/i.test(titleAndType)) {
    return null;
  }

  // Distinguish Gloves/Mitts vs Bats strictly from title + product_type first
  const looksLikeGlove = /\b(fielding\s+gloves?|baseball\s+gloves?|softball\s+gloves?|fastpitch\s+gloves?|infield\s+gloves?|outfield\s+gloves?|pitcher'?s?\s+gloves?|utility\s+gloves?|catcher'?s?\s+mitts?|catcher'?s?\s+gloves?|first\s+base\s+mitts?|1st\s+base\s+mitts?|first\s+base\s+gloves?|1st\s+base\s+gloves?|gants?\s+de\s+baseball|gants?\s+fastpitch|guantes?\s+de\s+beisbol|a2000|a2k|a1000|a950|heart\s+of\s+the\s+hide|pro\s+preferred|rev1x|liberty\s+advanced)\b/i.test(titleAndType)
    || (/\b(glove|mitt|guante|gant)\b/i.test(titleAndType) && !/\bbats?\b/i.test(title));

  if (looksLikeGlove) {
    if (/\b(batting|frappe|bateo|sliding|winter|ski|golf|hockey|ringette|goalie|boxing|cricket|wicket|lace|oil|conditioner|balm|mallet|wrap|bag|case|care|trainer|training|pancake)\b/i.test(titleAndType)) {
      return null;
    }
    if (SLOWPITCH_BAT_REGEX.test(full) && !/\b(baseball|fastpitch)\b/i.test(title)) {
      return null;
    }
    return 'fielding-gloves';
  }

  // Bat checks
  if (SLOWPITCH_BAT_REGEX.test(full)) return null;
  if (TBALL_OR_TRAINER_BAT_REGEX.test(titleAndType)) return null;

  const pureWoodValidBat = Boolean(
    brand?.pureWood &&
    /\b(bats?|maple|birch|ash|hickory|bamboo|wood|composite|torpedo|stock|cut|turn|high-density|series|model|pro|youth|c271|m110|c243|i13|ap5|ra13|141|271|243|110)\b/i.test(titleAndType)
  );

  const looksLikeBat = /\b(baseball\s+bats?|softball\s+bats?|fastpitch\s+bats?|bbcor|usssa|usa\s+bats?|usabat|wood(?:en)?\s+bats?|maple\s+bats?|birch\s+bats?|ash\s+bats?|pro\s+reserve|pro\s+exclusive|bonesaber|catx2?|cat9|hype\s+fire|the\s+dub|the\s+goods|voodoo|ghost\s+unlimited|ghost\s+advanced|mantra|clout\s+ai)\b/i.test(titleAndType)
    || pureWoodValidBat
    || (/\bbats?\b/i.test(titleAndType) && !/\b(bag|pack|grip|weight|wax|tar|tack|sleeve|rack|hanger|opener)\b/i.test(titleAndType));

  if (!looksLikeBat) return null;

  const explicitlyBaseballBat = /\bbaseball\s+bats?\b/i.test(title) && !/\b(fastpitch|softball)\b/i.test(title);
  const explicitlyMetalCert = /\b(bbcor|usssa|1\.15\s*bpf|utrip|metal\s+bat|alloy\s+bat)\b/i.test(titleAndType);

  // 1. Wood / Wood-Composite Bats (when not an explicit BBCOR/USSSA metal/alloy bat) -> `usa-bats`
  if (!explicitlyMetalCert && (pureWoodValidBat || WOOD_BAT_REGEX.test(titleAndType))) {
    return 'usa-bats';
  }

  // 2. Fastpitch Softball Bats -> `fastpitch-bats`
  if (!explicitlyBaseballBat && (FASTPITCH_FAMILY_REGEX.test(titleAndType) || (/\bsoftball\b/i.test(titleAndType) && !SLOWPITCH_BAT_REGEX.test(full)))) {
    return 'fastpitch-bats';
  }

  // 3. BBCOR (-3) Metal/Composite Baseball Bats -> `bbcor-bats`
  const titleDrop = extractDropFromText(titleAndType);
  if (/\bbbcor\b/i.test(full) || (titleDrop === '-3' && !WOOD_BAT_REGEX.test(titleAndType))) {
    return 'bbcor-bats';
  }

  // 4. USSSA Travel Ball Bats -> `usssa-bats`
  if (/\b(usssa|1\.15\s*bpf|utrip|2\s*3\/4|2\.75)\b/i.test(full) && !/\busa\s+baseball\b/i.test(titleAndType)) {
    return 'usssa-bats';
  }

  // 5. USA Baseball Bats -> `usa-bats`
  if (/\b(usa\s+baseball|usabat|usa\s+bat|usa\s+metal|little\s+league)\b/i.test(full) || /\busa\b/i.test(title)) {
    return 'usa-bats';
  }

  // 6. Wood fallback if wood keyword + BBCOR certified wood bat
  if (WOOD_BAT_REGEX.test(titleAndType)) {
    return 'usa-bats';
  }

  // Fallback by drop if clearly a youth/adult game baseball bat
  if (titleDrop === '-5' || titleDrop === '-8' || titleDrop === '-10') {
    return 'usssa-bats';
  }
  if (titleDrop === '-11' || titleDrop === '-12') {
    return 'usa-bats';
  }

  return null;
}

function detectAgeGroup(rawText, category, drop, gloveSize) {
  const s = normalizeAscii(rawText || '').toLowerCase();
  if (/\b(jbb|junior\s+big\s+barrel)\b/i.test(s)) return 'jbb';
  if (/\b(youth|junior|jr\b|kids?|child|enfant|jeune|juvenil|infantil|nino|kinder|jugend|cadete|bradley|a500|a700|select\s+pro\s+lite|pro\s+lite|caddo|acadia\s+youth)\b/i.test(s)) {
    return 'youth';
  }
  if (category === 'bbcor-bats') return 'adult';
  if (category === 'usssa-bats' || category === 'usa-bats') {
    if (drop === '-8' || drop === '-10' || drop === '-11' || drop === '-12') return 'youth';
    if (drop === '-5') return 'senior-league';
    return 'adult';
  }
  if (category === 'fielding-gloves' && gloveSize) {
    const n = parseFloat(gloveSize);
    if (n > 0 && n <= 11.0 && !/infield\s+pro|a2000|a2k|heart\s+of\s+the\s+hide|pro\s+preferred/i.test(s)) {
      return 'youth';
    }
  }
  return 'adult';
}

function inferBatYearFromTitleHandleOrMpn(rawTitle, rawHandle) {
  const t = normalizeAscii(rawTitle || '').toLowerCase();
  const h = normalizeAscii(rawHandle || '').toLowerCase();
  const explicitTitle = /\b(202[0-7])\b/.exec(t);
  if (explicitTitle) return explicitTitle[1];
  const explicitHandle = /(?:^|-)((?:202[0-7]))(?=-|$)/.exec(h);
  if (explicitHandle) return explicitHandle[1];
  // Easton / Rawlings / Combat / Soldier year-coded MPNs (e.g. EUS6HYP10 -> 2026, EBB5TNG3 -> 2025, EUS7HYP10 -> 2027, SSBB25TANK -> 2025)
  const combined = `${t} ${h}`;
  const mpn1 = /\b(?:ebb|eus|eut|efp|rbb|rut|rus|rfp|cbb)([4-7])[a-z0-9]{2,}\b/i.exec(combined);
  if (mpn1) return `202${mpn1[1]}`;
  const mpn2 = /\b(?:bb|sl|ysb|fp|ssbb)(2[1-7])[a-z0-9]{2,}\b/i.exec(combined);
  if (mpn2) return `20${mpn2[1]}`;
  return null;
}

const BAT_MPN_TOKEN_REGEX = /^(?:wbw|wbl|wbd|wbg|rbb|rut|rus|rfp|ebb|eus|eut|efp|cbb|mcb|msb|mjbb|mfp|vcb|vsb|vjbb|ssbb|bb2\d|sl2\d|ysb2\d|fp2\d)[a-z0-9-]{2,}$/i;
const GLOVE_COLOR_SKU_REGEX = /^(?:wbw|wbg)\d{6,}$/i;

function buildModelIdentity(rawTitle, brand, category, activeDrop, gloveSize, glovePos, ageGroup, rawHandle = '') {
  let work = normalizeAscii(rawTitle || '').toLowerCase();

  // Strip vendor/brand words
  for (const alias of (brand.aliases || [brand.name.toLowerCase()])) {
    const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    work = work.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }

  // Protect multi-word model names & construction distinctions
  for (const [phrase, token] of PROTECTED_MODEL_PHRASES) {
    const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    work = work.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ` ${token} `);
  }

  // Remove vendor SKU tails after colon like ": WBW103461115" or ": EBB6HYPF3" while keeping core glove pattern codes
  work = work.replace(/:\s*[a-z0-9-]{7,}\b/gi, ' ');

  // Remove explicit barrel diameter & drop strings from base tokens (added deterministically below)
  work = work
    .replace(/\b2\s*(?:5\/8|3\/4|1\/4)\s*(?:"|in(?:ch)?)?/gi, ' ')
    .replace(/\b2\.(?:625|75|25)\s*(?:"|in(?:ch)?)?/gi, ' ')
    .replace(/(?:^|[\s(/-])-(?:3|4|5|6\.5|7|8|9|10|11|12)(?:\s*oz)?(?=$|[\s)/.,])/gi, ' ')
    .replace(/\bdrop\s*-?\s*(?:3|4|5|6\.5|7|8|9|10|11|12)\b/gi, ' ');

  if (category !== 'fielding-gloves') {
    work = work.replace(/\b(2[5-9]|3[0-4](?:\.5)?)\s*(?:"|''|in\b|inch(?:es)?\b)/gi, ' ');
    work = work.replace(/\b(1[4-9]|2[0-9]|3[0-3])\s*(?:oz|ounces?)\b/gi, ' ');
  } else {
    work = work
      .replace(/1\/4/g, '.25')
      .replace(/1\/2/g, '.5')
      .replace(/3\/4/g, '.75')
      .replace(/(\d),(25|5|75)\b/g, '$1.$2')
      .replace(/\b(1[0-4](?:\.25|\.5|\.75)?|3[1-5](?:\.25|\.5)?)\s*(?:"|''|in\b|inch(?:es)?\b)/gi, ' ');
  }

  const inferredYear = category !== 'fielding-gloves' && activeDrop !== 'wood'
    ? inferBatYearFromTitleHandleOrMpn(rawTitle, rawHandle)
    : null;

  const rawTokens = work
    .replace(/[^a-z0-9.+]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const kept = [];
  for (const tok of rawTokens) {
    if (tok.length <= 1 && !/^\d$/.test(tok)) continue;
    if (GENERIC_STOPWORDS.has(tok)) continue;
    if (COLOR_WORDS_TO_STRIP.has(tok)) continue;
    if (/^(bbcor|usssa|usabat|usa|bpf|utrip|spc|sports|online|only)$/.test(tok)) continue;
    if (category !== 'fielding-gloves' && BAT_MPN_TOKEN_REGEX.test(tok)) continue;
    if (category === 'fielding-gloves' && GLOVE_COLOR_SKU_REGEX.test(tok)) continue;
    kept.push(tok);
  }

  if (inferredYear && !kept.includes(inferredYear)) {
    kept.push(inferredYear);
  }

  const uniqueSorted = Array.from(new Set(kept)).sort();
  if (uniqueSorted.length === 0) return null;

  const keyParts = [
    brand.slug,
    category,
    ageGroup,
    activeDrop || 'nodrop',
    category === 'fielding-gloves' ? (gloveSize || 'nosz') : '',
    category === 'fielding-gloves' ? glovePos.toLowerCase().replace(/[^a-z0-9]+/g, '') : '',
    ...uniqueSorted
  ].filter(Boolean);

  const mergeKey = keyParts.join('|');
  return { mergeKey, modelTokens: uniqueSorted };
}

function prettifyDisplayTitle(rawTitle, brand, category, activeDrop) {
  let t = cleanInlineTitle(rawTitle)
    .replace(/\s*:\s*[A-Z0-9-]{7,}$/i, '')
    .replace(/\(\s*-[0-9,\s-]+\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (brand.name !== 'Other' && !t.toLowerCase().includes(brand.name.toLowerCase())) {
    t = `${brand.name} ${t}`;
  }
  if (activeDrop && category !== 'fielding-gloves' && !t.includes(`(${activeDrop})`) && !new RegExp(`\\b${activeDrop}\\b`).test(t)) {
    t = `${t} (${activeDrop})`;
  }
  return t.replace(/\s{2,}/g, ' ').trim();
}

function makeCleanSlug(title, mergeKey) {
  const base = normalizeAscii(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 76)
    .replace(/-+$/g, '');
  let hash = 0;
  for (let i = 0; i < mergeKey.length; i++) {
    hash = ((hash << 5) - hash + mergeKey.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36).slice(0, 4);
  return `${base}-${suffix}`;
}

export function normalizeCatalog({ storePayloads = [], stores = [], ratesData = null }) {
  const storeById = new Map((stores || []).map((s) => [s.id, s]));
  const storeGearCounts = new Map();
  for (const s of stores || []) {
    storeGearCounts.set(s.id, { gearProductCount: 0, inStockGearCount: 0 });
  }

  // Group normalized offers by mergeKey
  const groups = new Map();

  for (const payload of storePayloads) {
    const store = storeById.get(payload.storeId);
    if (!store || store.enabled === false) continue;
    const isSkipped = compileSkipMatcher(store.skipHandles);
    const counts = storeGearCounts.get(store.id) || { gearProductCount: 0, inStockGearCount: 0 };

    for (const raw of payload.products || []) {
      if (!raw || !raw.handle || !raw.title) continue;
      if (isSkipped(raw.handle)) continue;

      const brand = detectBrand(raw, store);
      const category = classifyProductCategory(raw, brand);
      if (!category) continue;

      const floorUsd = CATEGORY_FLOORS_USD[category] || 42;
      const rawVariants = Array.isArray(raw.variants) && raw.variants.length > 0 ? raw.variants : [];
      if (rawVariants.length === 0) continue;

      const fullText = `${raw.title} ${raw.product_type || ''} ${(raw.tags || []).join(' ')}`;
      const titleMultiDrops = category !== 'fielding-gloves' ? extractMultiDropsFromTitle(raw.title) : [];
      const singleTitleDrop = category === 'bbcor-bats'
        ? '-3'
        : (titleMultiDrops.length === 1 ? titleMultiDrops[0] : extractDropFromText(fullText));

      const titleGloveSize = category === 'fielding-gloves' ? parseGloveSizeFromText(raw.title) || parseGloveSizeFromText(fullText) : '';
      const titleHand = category === 'fielding-gloves' ? parseThrowingHand(raw.title) || parseThrowingHand(fullText) : '';
      const isWoodBat = category === 'usa-bats' && (brand.pureWood || WOOD_BAT_REGEX.test(fullText));

      // Partition variants by drop if multi-drop bat listing (e.g. "-10, -8, -5")
      const buckets = new Map();

      for (const v of rawVariants) {
        const priceNative = Number(v.price);
        if (!Number.isFinite(priceNative) || priceNative <= 0) continue;
        const priceUsd = roundUsd(convertCurrency(priceNative, store.currency, 'USD', ratesData));
        if (!Number.isFinite(priceUsd) || priceUsd < floorUsd || priceUsd > MAX_VARIANT_PRICE_USD) continue;

        const compareNativeRaw = v.compare_at_price != null ? Number(v.compare_at_price) : NaN;
        const compareNative = Number.isFinite(compareNativeRaw) && compareNativeRaw > priceNative + 0.5 ? compareNativeRaw : null;

        const vText = [v.title, v.option1, v.option2, v.option3].filter(Boolean).join(' ');
        let dim1 = '', dim2 = '', dim3 = '';
        let bucketDrop = singleTitleDrop || (isWoodBat ? 'Wood' : '');

        if (category === 'fielding-gloves') {
          const hand = parseThrowingHand(vText) || titleHand || 'RHT';
          const gSz = parseGloveSizeFromText(vText) || titleGloveSize || '';
          const gPos = detectGlovePosition(`${raw.title} ${vText}`, gSz);
          dim1 = hand;
          dim2 = gSz;
          dim3 = gPos;
          bucketDrop = '';
        } else {
          const parsed = parseBatVariantSpecs(vText, singleTitleDrop);
          let varDrop = parsed.drop || singleTitleDrop || '';
          if (titleMultiDrops.length <= 1 && singleTitleDrop) {
            // Single-drop product listing: never split a 30.5"/22oz half-inch variant into a phantom "-8.5" drop
            varDrop = singleTitleDrop;
          } else if (titleMultiDrops.length > 1 && varDrop.endsWith('.5')) {
            const rounded = String(Math.round(Number(varDrop)));
            const floored = String(Math.floor(Number(varDrop)));
            if (titleMultiDrops.includes(rounded)) varDrop = rounded;
            else if (titleMultiDrops.includes(floored)) varDrop = floored;
          } else if (varDrop.endsWith('.5') && varDrop !== '-6.5') {
            varDrop = String(Math.round(Number(varDrop)));
          }
          const resolvedDrop = category === 'bbcor-bats'
            ? '-3'
            : (isWoodBat ? 'Wood' : varDrop);
          dim1 = parsed.lenLabel || '';
          dim2 = isWoodBat ? (parsed.wtLabel && parsed.wtLabel !== 'Wood' ? parsed.wtLabel : 'Wood') : (resolvedDrop || parsed.wtLabel || '');
          dim3 = isWoodBat ? 'Wood' : (category === 'bbcor-bats' ? 'BBCOR -3' : '');
          bucketDrop = resolvedDrop;
        }

        const bKey = bucketDrop || 'default';
        if (!buckets.has(bKey)) buckets.set(bKey, []);
        buckets.get(bKey).push({
          id: v.id,
          available: Boolean(v.available),
          priceNative,
          priceUsd,
          compareNative,
          dim1,
          dim2,
          dim3,
          image_src: v.image_src || null
        });
      }

      if (buckets.size === 0) continue;

      let countedStoreGear = false;
      let countedStoreInStock = false;

      for (const [bKey, vList] of buckets.entries()) {
        const activeDrop = bKey === 'default' || bKey === 'Wood' ? (isWoodBat ? 'Wood' : singleTitleDrop) : bKey;
        const repGloveSize = category === 'fielding-gloves'
          ? (titleGloveSize || vList.find((x) => x.dim2)?.dim2 || '')
          : '';
        const repGlovePos = category === 'fielding-gloves'
          ? detectGlovePosition(fullText, repGloveSize)
          : '';
        const ageGroup = detectAgeGroup(fullText, category, activeDrop, repGloveSize);

        const identity = buildModelIdentity(
          raw.title,
          brand,
          category,
          activeDrop === 'Wood' ? 'wood' : activeDrop,
          repGloveSize,
          repGlovePos,
          ageGroup,
          raw.handle
        );
        if (!identity) continue;

        countedStoreGear = true;
        const inStockVars = vList.filter((x) => x.available);
        const inStock = inStockVars.length > 0;
        if (inStock) countedStoreInStock = true;

        const pool = inStock ? inStockVars : vList;
        // Prefer mainstream adult/travel lengths (32", 33", 31", 30") or RHT on price ties
        const prefRank = (v) => {
          if (category === 'fielding-gloves') return v.dim1 === 'RHT' ? 0 : 1;
          if (v.dim1 === '33"' || v.dim1 === '32"') return 0;
          if (v.dim1 === '31"' || v.dim1 === '30"') return 1;
          return 2;
        };

        const sortedPool = [...pool].sort((a, b) => a.priceUsd - b.priceUsd || prefRank(a) - prefRank(b));
        const bestVar = sortedPool[0];
        const maxNat = Math.max(...pool.map((x) => x.priceNative));
        const maxCompare = pool.reduce((mx, x) => (x.compareNative && x.compareNative > mx ? x.compareNative : mx), 0);

        const cleanUrl = buildStoreVariantUrl(store, raw.handle, bestVar.id);

        const formatSpecBadge = (v) => {
          if (category === 'fielding-gloves') {
            return [v.dim1, v.dim2].filter(Boolean).join(' · ') || 'In stock';
          }
          return [v.dim1, v.dim2 && v.dim2 !== 'Wood' ? v.dim2 : ''].filter(Boolean).join(' ') || 'In stock';
        };

        const bestSpecs = [];
        const otherSpecs = [];
        const variantTuples = [];

        for (const iv of inStockVars.sort((a, b) => a.priceUsd - b.priceUsd || prefRank(a) - prefRank(b))) {
          const vUrl = buildStoreVariantUrl(store, raw.handle, iv.id);
          variantTuples.push([iv.dim1, iv.dim2, iv.dim3, iv.priceNative, iv.priceUsd, String(iv.id || ''), vUrl]);
          const lbl = formatSpecBadge(iv);
          if (Math.abs(iv.priceNative - bestVar.priceNative) <= 0.02) {
            if (!bestSpecs.includes(lbl)) bestSpecs.push(lbl);
          } else if (!bestSpecs.includes(lbl) && !otherSpecs.includes(lbl)) {
            otherSpecs.push(lbl);
          }
        }

        const oneSizeDeal = inStock && bestSpecs.length === 1 && otherSpecs.length >= 1 && maxNat > bestVar.priceNative + 5;

        const offerRow = {
          storeId: store.id,
          storeName: store.name,
          storeType: store.type || 'retailer',
          merchantGroup: store.merchantGroup || store.id,
          country: store.country,
          zone: store.zone || 'us',
          currency: store.currency,
          handle: raw.handle,
          inStock,
          minPriceNative: bestVar.priceNative,
          maxPriceNative: maxNat,
          minPriceUsd: bestVar.priceUsd,
          compareNative: maxCompare > bestVar.priceNative + 0.5 ? maxCompare : null,
          bestVariantId: bestVar.id ? String(bestVar.id) : null,
          url: cleanUrl,
          bestPriceSpecs: bestSpecs,
          otherSpecs,
          oneSizeDeal,
          variants: variantTuples,
          image: bestVar.image_src || raw.images?.[0]?.src || null,
          bodyText: raw.body_text || ''
        };

        if (!groups.has(identity.mergeKey)) {
          groups.set(identity.mergeKey, {
            mergeKey: identity.mergeKey,
            rawTitleSample: raw.title,
            brand,
            category,
            ageGroup,
            activeDrop: activeDrop || '',
            gloveSize: repGloveSize,
            glovePos: repGlovePos,
            isWoodBat,
            offers: []
          });
        }
        groups.get(identity.mergeKey).offers.push(offerRow);
      }

      if (countedStoreGear) counts.gearProductCount++;
      if (countedStoreInStock) counts.inStockGearCount++;
      storeGearCounts.set(store.id, counts);
    }
  }

  // Finalize merged products
  const products = [];
  const usedSlugs = new Set();

  for (const grp of groups.values()) {
    // Deduplicate same (storeId, handle) inside same bucket if any, keeping lowest in-stock
    const byStoreHandle = new Map();
    for (const o of grp.offers) {
      const k = `${o.storeId}::${o.handle}`;
      const prev = byStoreHandle.get(k);
      if (!prev || (o.inStock && !prev.inStock) || (o.inStock === prev.inStock && o.minPriceUsd < prev.minPriceUsd)) {
        byStoreHandle.set(k, o);
      }
    }
    const offers = Array.from(byStoreHandle.values()).sort(
      (a, b) => (Number(b.inStock) - Number(a.inStock)) || (a.minPriceUsd - b.minPriceUsd)
    );

    const inStockOffers = offers.filter((o) => o.inStock);
    const inStock = inStockOffers.length > 0;
    const inStockStoreIds = new Set(inStockOffers.map((o) => o.storeId));
    const inStockMerchantGroups = new Set(inStockOffers.map((o) => o.merchantGroup || o.storeId));
    const inStockStoreCount = inStockStoreIds.size;
    const inStockMerchantGroupCount = inStockMerchantGroups.size;
    const isCompared = inStockMerchantGroupCount >= 2;

    const pricePool = inStock ? inStockOffers : offers;
    const minPriceUsd = roundUsd(Math.min(...pricePool.map((o) => o.minPriceUsd)));
    const maxPriceUsd = roundUsd(Math.max(...pricePool.map((o) => o.minPriceUsd)));
    const bestOfferObj = pricePool[0];

    // Pick shortest clean English-looking title among offers from top retailers/brands
    const cleanTitle = prettifyDisplayTitle(grp.rawTitleSample, grp.brand, grp.category, grp.activeDrop === 'Wood' ? '' : grp.activeDrop);
    let slug = makeCleanSlug(cleanTitle, grp.mergeKey);
    if (usedSlugs.has(slug)) {
      let n = 2;
      while (usedSlugs.has(`${slug}-${n}`)) n++;
      slug = `${slug}-${n}`;
    }
    usedSlugs.add(slug);

    // Compute honest same-spec saving % across >= 2 independent merchantGroups
    const specBuckets = new Map();
    const specOffers = {};
    const inStockLengths = new Set();
    const inStockDrops = new Set();
    const inStockHands = new Set();
    const inStockGloveSizes = new Set();
    const inStockPositions = new Set();

    const recordSpecOffer = (specKey, o, vPriceNat, vPriceUsd) => {
      if (!specKey) return;
      if (!specBuckets.has(specKey)) specBuckets.set(specKey, []);
      specBuckets.get(specKey).push({ storeId: o.storeId, merchantGroup: o.merchantGroup, currency: o.currency, nat: vPriceNat, usd: vPriceUsd });
    };

    for (const o of inStockOffers) {
      for (const v of o.variants) {
        const [d1, d2, d3, pNat, pUsd] = v;
        if (grp.category === 'fielding-gloves') {
          if (d1) { inStockHands.add(d1); recordSpecOffer(`hand:${d1}`, o, pNat, pUsd); }
          if (d2) { inStockGloveSizes.add(d2); recordSpecOffer(`gsize:${d2}`, o, pNat, pUsd); }
          if (d3) { inStockPositions.add(d3); recordSpecOffer(`pos:${d3}`, o, pNat, pUsd); }
        } else {
          if (d1) { inStockLengths.add(d1); recordSpecOffer(`len:${d1}`, o, pNat, pUsd); }
          if (d2) { inStockDrops.add(d2); recordSpecOffer(`drop:${d2}`, o, pNat, pUsd); }
        }
      }
    }

    let maxSameSpecSavingPct = 0;
    let sameSpecSavingDetail = null;

    for (const [sk, entries] of specBuckets.entries()) {
      entries.sort((a, b) => a.usd - b.usd);
      const stSet = new Set(entries.map((e) => e.storeId));
      const mgSet = new Set(entries.map((e) => e.merchantGroup));
      specOffers[sk] = {
        minPriceUsd: entries[0].usd,
        minPriceNative: entries[0].nat,
        currency: entries[0].currency,
        inStockStoreCount: stSet.size,
        inStockMerchantGroupCount: mgSet.size
      };

      if (mgSet.size >= 2 && (sk.startsWith('len:') || sk.startsWith('hand:'))) {
        const low = entries[0].usd;
        // Highest lowest-per-merchantGroup price for that exact same spec
        const lowByMg = new Map();
        for (const e of entries) {
          if (!lowByMg.has(e.merchantGroup) || e.usd < lowByMg.get(e.merchantGroup)) {
            lowByMg.set(e.merchantGroup, e.usd);
          }
        }
        const mgPrices = Array.from(lowByMg.values()).sort((a, b) => a - b);
        const high = mgPrices[mgPrices.length - 1];
        if (high > low + 1) {
          const pct = Math.round(((high - low) / high) * 100);
          if (pct > maxSameSpecSavingPct && pct <= 68) {
            maxSameSpecSavingPct = pct;
            sameSpecSavingDetail = { specLabel: sk.split(':')[1], lowUsd: low, highUsd: high };
          }
        }
      }
    }

    let maxRetailSalePct = 0;
    for (const o of inStockOffers) {
      if (o.compareNative && o.compareNative > o.minPriceNative + 1) {
        const pct = Math.round(((o.compareNative - o.minPriceNative) / o.compareNative) * 100);
        if (pct > maxRetailSalePct && pct <= 75) maxRetailSalePct = pct;
      }
    }

    const chosenImage = inStockOffers.find((o) => o.image)?.image || offers.find((o) => o.image)?.image || null;
    const descSource = offers.find((o) => o.bodyText && o.bodyText.length >= 40)?.bodyText || '';
    const inStockZones = Array.from(new Set(inStockOffers.map((o) => o.zone)));

    products.push({
      slug,
      mergeKey: grp.mergeKey,
      title: cleanTitle,
      brand: grp.brand.name,
      brandSlug: grp.brand.slug,
      category: grp.category,
      ageGroup: grp.ageGroup,
      drop: grp.activeDrop || '',
      isWoodBat: Boolean(grp.isWoodBat),
      gloveSize: grp.gloveSize || '',
      glovePosition: grp.glovePos || '',
      inStock,
      isCompared,
      inStockStoreCount,
      inStockMerchantGroupCount,
      minPriceUsd,
      maxPriceUsd,
      maxSameSpecSavingPct,
      sameSpecSavingDetail,
      maxRetailSalePct,
      oneSizeDeal: Boolean(bestOfferObj?.oneSizeDeal && inStockStoreCount === 1),
      image: chosenImage,
      descriptionSnippet: descSource.slice(0, 360),
      inStockZones,
      inStockLengths: Array.from(inStockLengths).sort((a, b) => parseFloat(a) - parseFloat(b)),
      inStockDrops: Array.from(inStockDrops),
      inStockHands: Array.from(inStockHands),
      inStockGloveSizes: Array.from(inStockGloveSizes).sort((a, b) => parseFloat(a) - parseFloat(b)),
      inStockPositions: Array.from(inStockPositions),
      specOffers,
      bestOffer: bestOfferObj
        ? {
            storeId: bestOfferObj.storeId,
            storeName: bestOfferObj.storeName,
            country: bestOfferObj.country,
            zone: bestOfferObj.zone,
            currency: bestOfferObj.currency,
            priceNative: bestOfferObj.minPriceNative,
            priceUsd: bestOfferObj.minPriceUsd,
            url: bestOfferObj.url
          }
        : null,
      offers
    });
  }

  products.sort((a, b) =>
    Number(b.isCompared) - Number(a.isCompared) ||
    b.inStockStoreCount - a.inStockStoreCount ||
    Number(b.inStock) - Number(a.inStock) ||
    a.minPriceUsd - b.minPriceUsd
  );

  // Golden Rule #4: Overlap report per store
  const overlapMap = new Map();
  for (const s of (stores || []).filter((x) => x.enabled !== false)) {
    const gc = storeGearCounts.get(s.id) || { gearProductCount: 0, inStockGearCount: 0 };
    overlapMap.set(s.id, {
      storeId: s.id,
      storeName: s.name,
      domain: s.domain,
      country: s.country,
      zone: s.zone || 'us',
      currency: s.currency,
      type: s.type || 'retailer',
      merchantGroup: s.merchantGroup || s.id,
      totalGear: gc.gearProductCount,
      inStockGear: gc.inStockGearCount,
      participatesInComparisons: 0,
      uniqueComparisonsEnabled: 0,
      bestPriceCount: 0
    });
  }

  for (const p of products) {
    if (!p.isCompared) continue;
    const inSt = p.offers.filter((o) => o.inStock);
    const seenStores = new Set();
    for (const o of inSt) {
      if (seenStores.has(o.storeId)) continue;
      seenStores.add(o.storeId);
      const row = overlapMap.get(o.storeId);
      if (row) {
        row.participatesInComparisons++;
        if (p.inStockMerchantGroupCount === 2) {
          row.uniqueComparisonsEnabled++;
        }
      }
    }
    const winner = inSt[0];
    if (winner && overlapMap.has(winner.storeId)) {
      overlapMap.get(winner.storeId).bestPriceCount++;
    }
  }

  const overlapStores = Array.from(overlapMap.values()).sort(
    (a, b) => b.bestPriceCount - a.bestPriceCount || b.participatesInComparisons - a.participatesInComparisons
  );

  const totalOffers = products.reduce((sum, p) => sum + p.offers.length, 0);
  const comparedProducts = products.filter((p) => p.isCompared);

  const catalog = {
    generatedAt: new Date().toISOString(),
    stats: {
      totalStores: (stores || []).filter((s) => s.enabled !== false).length,
      totalProducts: products.length,
      inStockProducts: products.filter((p) => p.inStock).length,
      comparedProducts: comparedProducts.length,
      totalOffers
    },
    products
  };

  const overlapReport = {
    generatedAt: catalog.generatedAt,
    totalComparedModels: comparedProducts.length,
    stores: overlapStores
  };

  const mergeAudit = {
    generatedAt: catalog.generatedAt,
    topComparedSample: comparedProducts.slice(0, 40).map((p) => ({
      slug: p.slug,
      title: p.title,
      category: p.category,
      stores: p.inStockStoreCount,
      merchantGroups: p.inStockMerchantGroupCount,
      minUsd: p.minPriceUsd,
      maxUsd: p.maxPriceUsd
    }))
  };

  return { catalog, overlapReport, mergeAudit, storeGearCounts };
}
