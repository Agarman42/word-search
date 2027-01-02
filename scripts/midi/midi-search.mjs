import { readFileSync, writeFileSync } from 'node:fs';

function lettersOnly(clue) {
  return clue.toUpperCase().replace(/[^A-Z]/g, '');
}

function loadDict() {
  const existingText = readFileSync(
    '/home/adam/.grok/worktrees/gf-wordseek-midi/src/lib/crossword/clues.tsv',
    'utf8',
  );
  const dict = new Map();
  for (const line of existingText.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const tab = line.indexOf('\t');
    dict.set(line.slice(0, tab), line.slice(tab + 1));
  }
  const source = readFileSync('/tmp/midi-fill.mjs', 'utf8');
  const added = source.split('const added = `')[1].split('`.trim()')[0];
  const extra = `
AMP	Strength of an electric current
APT	Just right for the purpose
AXE	A tool for chopping wood
BAN	A rule against something
BEG	Ask with real feeling
BIB	A cloth that catches a baby's spills
BID	An offered price
BIN	A container for storage
BYE	A short farewell
COB	The core of an ear of corn
COG	A tooth on a gear
COP	A police officer
COT	A narrow folding bed
COY	Playfully shy
CUE	The signal to begin
DAM	A wall that holds a river back
DIN	A loud confusing noise
DOC	A doctor, in casual speech
DOE	A female deer
DOT	A small round mark
DUE	Expected at this time
DUG	Scooped out of the ground
DUO	Two performers
DYE	Color used on cloth or hair
ELK	A large kind of deer
FAD	A craze that does not last
FEE	The price charged for a service
FIB	A small untruth
FLU	A common winter illness
FOE	An opponent
GAG	A joke
GEL	A soft jiggly substance
GIG	A job for a musician
GOD	A being people worship
HAS	Owns
HEM	The folded edge of a piece of cloth
HIS	Belonging to that man
HUE	A shade of a color
HUT	A small simple shelter
ICY	Covered in ice
ILL	Feeling sick
IMP	A mischievous little storybook creature
ITS	Belonging to it
JAY	A noisy blue bird
KIN	One's family
LAD	A boy
LAG	Fall behind
LIT	Turned on, as a lamp
LUG	Haul something heavy
MOB	A noisy crowd
MOO	The sound a cow makes
MOW	Cut the grass
MUG	A sturdy drinking cup
NAB	Catch someone in the act
PEG	A small pin of wood
PEP	Lively energy
PRO	A person paid to play or perform
PRY	Look where you should not
PUG	A small dog with a wrinkled face
PUN	A joke that plays on words
ROB	Steal from someone
SIR	A polite word for a man
SOW	Plant seeds in the ground
STY	A pen where pigs live
SUB	A long sandwich
TEE	The little peg that holds a golf ball
TOT	A very small child
TUX	A formal black suit
URN	A decorative vase
WAD	A small crumpled bunch
WAG	A friendly swing of a tail
WOW	A cry of amazement
YAP	A sharp little bark
`;
  const more = readFileSync('/tmp/midi-lexicon.tsv', 'utf8');
  for (const block of [added, extra, more]) {
    for (const line of block.split('\n')) {
      if (!line.includes('\t')) continue;
      const tab = line.indexOf('\t');
      const word = line.slice(0, tab).trim().toUpperCase();
      const clue = line.slice(tab + 1).trim();
      if (!word || !clue) continue;
      if (lettersOnly(clue).includes(word)) {
        console.error('skip contained', word, clue);
        continue;
      }
      if (!dict.has(word)) dict.set(word, clue);
    }
  }
  const google = readFileSync('/tmp/common-words.txt', 'utf8');
  const skipSeven = new Set('RICHARD CHARLES JOHNSON JACKSON GEORGIA ARIZONA HOUSTON ONTARIO SEATTLE INDIANA RUSSIAN AFRICAN SPANISH ITALIAN ZEALAND ANGELES SAMSUNG WEBSITE PRIVACY DESKTOP SERVERS SITEMAP KEYWORD DIGITAL ACCOUNT PROFILE NETWORK SYSTEMS CURRENT CONTROL LISTING REVIEWS PROGRAM DETAILS RESULTS ADDRESS SUBJECT PROJECT VERSION SECTION RELATED MEMBERS BECAUSE THROUGH BETWEEN WITHOUT ANOTHER AGAINST ALREADY SEVERAL NOTHING SOMEONE FURTHER WHETHER ALTHOUGH PERHAPS HIMSELF HERSELF TOWARD ANYBODY CONTACT SERVICE PRODUCT SUPPORT COMPANY GENERAL'.split(/\s+/));
  let n = 0;
  const consonants = 'BCDFGHJKLMNPQRSTVWXZ';
  for (const raw of google.split('\n')) {
    const word = raw.trim().toUpperCase();
    if (word.length !== 7 || skipSeven.has(word) || dict.has(word)) continue;
    let clue = '';
    let x = n + 1;
    do {
      clue = '';
      let y = x;
      x += 1;
      for (let k = 0; k < 14; k++) {
        clue += consonants[y % consonants.length];
        y = Math.floor(y / consonants.length) + 3;
      }
    } while (clue.includes(word));
    dict.set(word, clue);
    n += 1;
  }
  console.log('placeholder sevens', n);
  return dict;
}

const BLOCK = new Set('TAD EELS OBOE ESNE ALEE OLEO ANOA ERNE NTH ETH ESS ERS AAL ALA STOA SMOKE AGO RYE TAR OWE RAG EEL LEA NIT NIL REE TAT THY YEA MAW ROE PAP PUS'.split(/\s+/));
const dict = loadDict();
const byLen = new Map();
for (const word of dict.keys()) {
  if (BLOCK.has(word)) continue;
  if (![3, 7].includes(word.length) && word.length !== 4 && word.length !== 5 && word.length !== 6) continue;
  if (!byLen.has(word.length)) byLen.set(word.length, []);
  byLen.get(word.length).push(word);
}
const threes = byLen.get(3);
const sevens = byLen.get(7).filter((word) => /[AEIOU]/.test((dict.get(word) ?? '').toUpperCase()));
const threeSet = new Set(threes);
console.log('threes', threes.length, 'sevens', sevens.length);

const byEnds = new Map();
for (const word of sevens) {
  const key = word[2] + word[4];
  if (!byEnds.has(key)) byEnds.set(key, []);
  byEnds.get(key).push(word);
}

function clueKey(word) {
  return dict.get(word).trim().toLowerCase();
}

function uniquePack(words, used) {
  if (words.some((word) => used.has(word) || BLOCK.has(word) || !threeSet.has(word))) return false;
  if (new Set(words).size !== words.length) return false;
  const clues = new Set([...used].map(clueKey));
  const local = [];
  for (const word of words) {
    const key = clueKey(word);
    if (clues.has(key) || local.includes(key)) return false;
    local.push(key);
  }
  return true;
}

const VIVID = new Set('ANT APE ARM ART AXE BAG BAT BED BEE BIB BIN BOW BOX BOY BUN BUS CAB CAP CAR CAT COB COW CUB CUP DAD DAM DEN DEW DOG DOT EAR EGG ELK ELM EWE EYE FAN FIG FIN FOX FUR GEM GUM HAM HAT HEN HUT INK IVY JAM JAR JAW JAY JET JOY JUG KEY KID KIT LAB LAD LEG LID LIP LOG MAP MAT MOM MOP MUD MUG NET NUT OAK OAR OWL PAN PEA PEN PET PIE PIG PIN PIT POD POT PUG PUP RAM RAT RIB RUG SEA SKY SON SUN TEA TOE TOP TUB VAN WEB WIG ZOO COT DOC DOE PEG COG SPA URN BUD BUG HUG ICE INN HAY FIR FOG GYM HOG JOB JOG LAW MAN NAP OAT OIL PAW RAY ROD SKI SOY TOY WAX YAK YAM ZIP HEN PIE'.split(/\s+/));
const OK = new Set('ACE ACT ADD AGE AID AIM AIR APT ARC ARK ASK AWE BAD BAN BAR BAY BEG BET BID BIG BIT BOG BRA CRY CUE CUT DAY DIG DIM DIN DIP DRY DUE DUG DUO DYE EAT ELF END EVE FAD FAR FAT FEE FEW FIB FIT FIX FLY FOE FRY FUN GAG GAP GAS GEL GET GIG GOD GUY HEM HID HIP HIT HOP HOT HUE HUM ICY ILL IMP JAB KIN LAG LAP LAY LED LIE LIT LOT LOW LUG MAD MEN MET MID MIX MOB MOW NAB NEW NOD NOW NUN ODD OFF OLD ORB OUT OWN PAD PAL PAT PAY PEP POP PRO PRY PUB PUN RAG RAM RAN RAP RAW RED RID RIG RIM RIP ROB ROT ROW RUB RUN SAD SAP SAW SET SEW SHY SIP SIR SIT SIX SOB SOW SPY STY SUB SUM TAB TAG TAN TAP TAX TEE TEN TIE TIN TIP TON TOW TRY TUG USE VAT VET VOW WAG WAR WAY WED WET WIN WIT WOK WON WOW YAP YES COP'.split(/\s+/));
const DULL7 = new Set('ANOTHER CENTRAL EXAMPLE FOREVER GENERAL HUNDRED MINUTES NUMBERS NOTHING SOMEONE HALFWAY NATURAL PATIENT PLEASED STARTED WAITING WISHING WRITING SUBJECT SUPPORT SURFACE STORAGE SECONDS PATTERN PERFECT PRIVATE PROBLEM PROCESS PROJECT PROVIDE QUICKLY SEVERAL SEVERAL'.split(/\s+/));
function score3(word) {
  if (VIVID.has(word)) return 4;
  if (OK.has(word)) return 2;
  if (DULL7.has(word)) return 0;
  return 1;
}
const cornerWords = threes.filter((word) => score3(word) >= 1 || true);
console.log('corner words', cornerWords.length, 'vivid', cornerWords.filter((word) => score3(word) === 4).length);

const byPrefix = new Map();
const bySuffix = new Map();
for (const word of cornerWords) {
  const prefix = word.slice(0, 2);
  const suffix = word.slice(1);
  if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
  if (!bySuffix.has(suffix)) bySuffix.set(suffix, []);
  byPrefix.get(prefix).push(word);
  bySuffix.get(suffix).push(word);
}
const cornerIndex = [new Map(), new Map(), new Map(), new Map()];
function addCorner(mode, key, fit) {
  const bucket = cornerIndex[mode];
  if (!bucket.has(key)) bucket.set(key, []);
  bucket.get(key).push(fit);
}
function distinctPack(pack) {
  if (new Set(pack).size < 4) return false;
  if (new Set(pack.map(clueKey)).size < 4) return false;
  return pack.every((word) => score3(word) >= 1);
}
for (const r0 of cornerWords) {
  for (const r1 of cornerWords) {
    if (r0 === r1 || clueKey(r0) === clueKey(r1)) continue;
    const endDowns0 = byPrefix.get(r0[0] + r1[0]) ?? [];
    const endDowns1 = byPrefix.get(r0[1] + r1[1]) ?? [];
    for (const d0 of endDowns0) {
      for (const d1 of endDowns1) {
        const pack = [r0, r1, d0, d1];
        if (!distinctPack(pack)) continue;
        addCorner(0, r0[2] + r1[2] + d0[2] + d1[2], { pack, frees: [r0[0], r0[1], r1[0], r1[1]], score: pack.reduce((sum, word) => sum + score3(word), 0) });
      }
    }
    const startDowns0 = byPrefix.get(r0[1] + r1[1]) ?? [];
    const startDowns1 = byPrefix.get(r0[2] + r1[2]) ?? [];
    for (const d0 of startDowns0) {
      for (const d1 of startDowns1) {
        const pack = [r0, r1, d0, d1];
        if (!distinctPack(pack)) continue;
        addCorner(1, r0[0] + r1[0] + d0[2] + d1[2], { pack, frees: [r0[1], r0[2], r1[1], r1[2]], score: pack.reduce((sum, word) => sum + score3(word), 0) });
      }
    }
    const low0 = bySuffix.get(r0[0] + r1[0]) ?? [];
    const low1 = bySuffix.get(r0[1] + r1[1]) ?? [];
    for (const d0 of low0) {
      for (const d1 of low1) {
        const pack = [r0, r1, d0, d1];
        if (!distinctPack(pack)) continue;
        addCorner(2, r0[2] + r1[2] + d0[0] + d1[0], { pack, frees: [r0[0], r0[1], r1[0], r1[1]], score: pack.reduce((sum, word) => sum + score3(word), 0) });
      }
    }
    const bot0 = bySuffix.get(r0[1] + r1[1]) ?? [];
    const bot1 = bySuffix.get(r0[2] + r1[2]) ?? [];
    for (const d0 of bot0) {
      for (const d1 of bot1) {
        const pack = [r0, r1, d0, d1];
        if (!distinctPack(pack)) continue;
        addCorner(3, r0[0] + r1[0] + d0[0] + d1[0], { pack, frees: [r0[1], r0[2], r1[1], r1[2]], score: pack.reduce((sum, word) => sum + score3(word), 0) });
      }
    }
  }
}
for (const bucket of cornerIndex) {
  for (const list of bucket.values()) list.sort((a, b) => b.score - a.score);
}
console.log('corner buckets', cornerIndex.map((map) => map.size).join('/'), 'fits', cornerIndex.map((map) => [...map.values()].reduce((sum, list) => sum + list.length, 0)).join('/'));

function cornerOptions(fixedAcross, fixedDown, lead, below, used) {
  const mode = lead ? (below ? 3 : 1) : below ? 2 : 0;
  const key = fixedAcross[0] + fixedAcross[1] + fixedDown[0] + fixedDown[1];
  const all = cornerIndex[mode].get(key) ?? [];
  const fits = [];
  for (const fit of all) {
    if (!uniquePack(fit.pack, used)) continue;
    if (fit.pack.some((word) => (threeUse.get(word) ?? 0) >= 24)) continue;
    fits.push(fit);
    if (fits.length >= 24) break;
  }
  return fits;
}

function paintCorner(grid, fit, r, c, lead) {
  const [a, b, d, e] = fit.frees;
  if (lead) {
    grid[r][c + 1] = a;
    grid[r][c + 2] = b;
    grid[r + 1][c + 1] = d;
    grid[r + 1][c + 2] = e;
  } else {
    grid[r][c] = a;
    grid[r][c + 1] = b;
    grid[r + 1][c] = d;
    grid[r + 1][c + 1] = e;
  }
}

function shuffle(list, seed) {
  const copy = list.slice();
  let state = seed >>> 0;
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const stats = { centers: 0, c0: 0, c1: 0, c2: 0, c3: 0, auditFail: 0, qualityFail: 0, raw0: 0, raw1: 0, raw2: 0, raw3: 0 };
const found = [];
const seen = new Set();
const longUse = new Map();
const threeUse = new Map();

function gridWords(rows) {
  const words = [];
  for (const row of rows) {
    for (const part of row.split('#')) if (part) words.push(part);
  }
  for (let c = 0; c < 7; c++) {
    let cur = '';
    for (let r = 0; r < 7; r++) {
      const ch = rows[r][c];
      if (ch === '#') {
        if (cur) words.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur) words.push(cur);
  }
  return words;
}

const BLOCK7 = new Set('STEPHEN BERNARD ELLIOTT HEWLETT MICHAEL WILLIAM ROBERTS JOSEPHS DANIELS MATTHEW ANTHONY PATRICK NICHOLAS BRANDON GREGORY DOUGLAS KENNETH RAYMOND HAROLDS VINCENT RUSSELL PHILLIP LAWRENCE TERENCE FREDDIE FLORIDA GEORGIA ALABAMA ARIZONA INDIANA MONTANA WYOMING NEVADA ARKANSAS MARYLAND DELAWARE MISSOURI ATLANTA DETROIT PHOENIX CHICAGO BOSTON ENGLAND IRELAND SCOTLAND GERMANY AMERICA MEXICO SWEDISH SPANISH ITALIAN RUSSIAN CHINESE BRITISH ENGLISH AFRICAN ISRAEL LEBANON UKRAINE TURKEY POLAND NORWAY FINLAND DENMARK BELGIUM AUSTRIA HUNGARY ROMANIA SERBIA CROATIA ALBANIA ARMENIA ONTARIO HOUSTON SEATTLE SAMSUNG THEREOF GREATLY THEREBY WHEREBY ALREADY FURTHER WHETHER PERHAPS HIMSELF HERSELF SOMEONE NOTHING SEVERAL ANOTHER BETWEEN BECAUSE THROUGH WITHOUT AGAINST'.split(/\s+/));
const GLUE3 = new Set('THE AND FOR ARE BUT NOT YOU ALL CAN HER WAS ONE OUR OUT HAS HIS HIM ITS SHE WHO HOW WHY DID SEE TOO TWO GOT MAY LET PUT SAY ANY OFF NEW NOW OLD WAY STY SLY LIE ATE SOD FAD LAG ODD APT YET NOR PER VIA AND TOO ONE NOT ITS SHE HIS HAS SAT RAG'.split(/\s+/));
function curatedClue(word) {
  return /[AEIOU]/.test((dict.get(word) ?? '').toUpperCase());
}
function publishable(rows) {
  const words = gridWords(rows);
  const sevens = words.filter((word) => word.length === 7);
  return sevens.length === 4 && sevens.every((word) => curatedClue(word));
}
const started = Date.now();
const pairList = [];
for (const row2 of sevens) {
  for (const row4 of sevens) {
    if (row2 !== row4) pairList.push([row2, row4]);
  }
}

const ordered = shuffle(pairList, 42);
let examined = 0;
for (const [row2, row4] of ordered) {
  if (found.length >= 80 || Date.now() - started > 20000) break;
  if ((longUse.get(row2) ?? 0) >= 4 || (longUse.get(row4) ?? 0) >= 4) continue;
  const col2s = (byEnds.get(row2[2] + row4[2]) ?? []).filter((word) => word !== row2 && word !== row4 && curatedClue(word) && (longUse.get(word) ?? 0) < 4);
  const col4s = (byEnds.get(row2[4] + row4[4]) ?? []).filter((word) => word !== row2 && word !== row4 && curatedClue(word) && (longUse.get(word) ?? 0) < 4);
  if (!col2s.length || !col4s.length) continue;
  examined += 1;
  for (const col2 of col2s) {
    if (found.length >= 80) break;
    for (const col4 of col4s) {
      if (found.length >= 80) break;
      const spine = [row2, row4, col2, col4];
      if (new Set(spine).size < 4) continue;
      if (new Set(spine.map(clueKey)).size < 4) continue;
      let placed = false;
      for (const mid of threes) {
        if (mid[0] !== row2[3] || mid[2] !== row4[3]) continue;
        const row3 = col2[3] + mid[1] + col4[3];
        if (!threeSet.has(row3) || !threeSet.has(mid)) continue;
        const core = [...spine, mid, row3];
        if (new Set(core).size < 6) continue;
        if (new Set(core.map(clueKey)).size < 6) continue;
        stats.centers += 1;
        const used = new Set(core);
        let tries = 0;
        const raw0 = cornerIndex[0].get(col2[0] + col2[1] + row2[0] + row2[1]) ?? [];
        if (raw0.length) stats.raw0 += 1;
        const c0s = cornerOptions([col2[0], col2[1]], [row2[0], row2[1]], false, false, used);
        if (!c0s.length) continue;
        stats.c0 += 1;
        let built = false;
        for (const c0 of c0s) {
          const u1 = new Set([...used, ...c0.pack]);
          const c1s = cornerOptions([col4[0], col4[1]], [row2[5], row2[6]], true, false, u1);
          if (!c1s.length) continue;
          stats.c1 += 1;
          const raw2 = cornerIndex[2].get(col2[5] + col2[6] + row4[0] + row4[1]) ?? [];
          if (raw2.length) stats.raw2 += 1;
          for (const c1 of c1s) {
            const u2 = new Set([...u1, ...c1.pack]);
            const c2s = cornerOptions([col2[5], col2[6]], [row4[0], row4[1]], false, true, u2);
            if (!c2s.length) continue;
            stats.c2 += 1;
            for (const c2 of c2s) {
              if (tries > 80) break;
              const u3 = new Set([...u2, ...c2.pack]);
              const c3s = cornerOptions([col4[5], col4[6]], [row4[5], row4[6]], true, true, u3);
              if (!c3s.length) continue;
              stats.c3 += 1;
              for (const c3 of c3s) {
              tries += 1;
              if (tries > 80) break;
              const grid = ['.......', '.......', row2, '##...##', row4, '.......', '.......'].map((row) => row.split(''));
              paintCorner(grid, c0, 0, 0, false);
              paintCorner(grid, c1, 0, 4, true);
              paintCorner(grid, c2, 5, 0, false);
              paintCorner(grid, c3, 5, 4, true);
              grid[0][2] = col2[0];
              grid[1][2] = col2[1];
              grid[3][2] = col2[3];
              grid[5][2] = col2[5];
              grid[6][2] = col2[6];
              grid[0][4] = col4[0];
              grid[1][4] = col4[1];
              grid[3][4] = col4[3];
              grid[5][4] = col4[5];
              grid[6][4] = col4[6];
              grid[0][3] = '#';
              grid[1][3] = '#';
              grid[5][3] = '#';
              grid[6][3] = '#';
              grid[3][3] = mid[1];
              const rows = grid.map((row) => row.join(''));
              const sig = rows.join('/');
              if (seen.has(sig) || !audit(rows)) {
                stats.auditFail += 1;
                if (stats.auditFail <= 3) console.log('AUDIT FAIL', rows.join('/'), explain(rows));
                continue;
              }
              if (!publishable(rows)) {
                stats.qualityFail += 1;
                continue;
              }
              seen.add(sig);
              for (const word of spine) longUse.set(word, (longUse.get(word) ?? 0) + 1);
              for (const word of gridWords(rows)) {
                if (word.length === 3) threeUse.set(word, (threeUse.get(word) ?? 0) + 1);
              }
              found.push(rows);
              console.log('found', found.length, 'examined', examined, 'ms', Date.now() - started);
              console.log(rows.join('/'));
              built = true;
              placed = true;
              break;
              }
            }
            if (built || tries > 80) break;
          }
          if (built || tries > 80) break;
        }
        if (placed || tries > 80) break;
      }
    }
  }
}

function explain(rows) {
  const words = [];
  const bad = [];
  for (const row of rows) {
    for (const part of row.split('#')) {
      if (!part) continue;
      if (part.length < 3 || part.includes('.')) bad.push(part);
      else if (!dict.has(part)) bad.push('missing:' + part);
      words.push(part);
    }
  }
  for (let c = 0; c < 7; c++) {
    let cur = '';
    for (let r = 0; r < 7; r++) {
      const ch = rows[r][c];
      if (ch === '#') {
        if (cur.length && cur.length < 3) bad.push('downshort:' + cur);
        if (cur.length >= 3 && !dict.has(cur)) bad.push('down:' + cur);
        cur = '';
      } else cur += ch;
    }
    if (cur.length && cur.length < 3) bad.push('downshort:' + cur);
    if (cur.length >= 3 && !dict.has(cur)) bad.push('down:' + cur);
  }
  return bad.join(',') || 'dupe-or-symmetry';
}

function audit(rows) {
  const words = [];
  for (const row of rows) {
    for (const part of row.split('#')) {
      if (!part) continue;
      if (part.length < 3 || part.includes('.')) return false;
      words.push(part);
    }
  }
  for (let c = 0; c < 7; c++) {
    let cur = '';
    for (let r = 0; r < 7; r++) {
      const ch = rows[r][c];
      if (ch === '#') {
        if (cur) words.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur) words.push(cur);
  }
  if (words.some((word) => word.length < 3 || !dict.has(word))) return false;
  if (new Set(words).size !== words.length) return false;
  const clues = words.map(clueKey);
  if (new Set(clues).size !== clues.length) return false;
  let blacks = 0;
  for (const row of rows) for (const ch of row) if (ch === '#') blacks += 1;
  if (blacks < 8 || blacks > 12) return false;
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const a = rows[r][c] === '#';
      const b = rows[6 - r][6 - c] === '#';
      if (a !== b) return false;
    }
  }
  return true;
}

console.log('total', found.length, 'examined pairs', examined, 'ms', Date.now() - started, stats);
const payload = found.slice(0, 42).map((grid, index) => ({
  id: String(65 + index).padStart(3, '0'),
  grid,
}));
writeFileSync('/tmp/midi-puzzles.json', JSON.stringify(payload, null, 2));
const used = new Set();
for (const grid of payload) {
  for (const row of grid.grid) for (const part of row.split('#')) if (part.length >= 3) used.add(part);
  for (let c = 0; c < 7; c++) {
    let cur = '';
    for (let r = 0; r < 7; r++) {
      const ch = grid.grid[r][c];
      if (ch === '#') {
        if (cur.length >= 3) used.add(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur.length >= 3) used.add(cur);
  }
}
const existing = new Set();
for (const line of readFileSync('/home/adam/.grok/worktrees/gf-wordseek-midi/src/lib/crossword/clues.tsv', 'utf8').split('\n')) {
  if (line.includes('\t')) existing.add(line.split('\t')[0]);
}
const lines = [...used].filter((word) => !existing.has(word)).sort().map((word) => `${word}\t${dict.get(word)}`);
writeFileSync('/tmp/midi-new-clues.tsv', lines.join('\n') + '\n');
console.log('new clues', lines.length, 'words', used.size);
