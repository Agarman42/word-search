import { readFileSync, writeFileSync } from 'node:fs';

const BLOCK = new Set('ESNE ALEE ETUI ANOA ERNE OLEO SMEE ESSE NENE STOA AIT EFT OCA UTE SERA EPEE ADIT AMAH ANIL APER AAL ALA NTH ETH ESS ERS EDH AINE OKE TAD EELS OBOE AGO RYE STY SOD RAG OWE TAR LEA NIT NIL REE TAT THY YEA MAW ROE PAP PUS SMOKE GUN GOD SIN SEX ASS SUK AYE BOP ERA HUE PER WEE LED SOB DIM NUN SIS OPT SAC GAG DAB DUB FIB FAD LAG LUG NAB NAG WAD WOE YAP TOT BIGDEAL SOMEONE ANYBODY NOTHING SEVERAL ANOTHER BETWEEN BECAUSE THROUGH WITHOUT AGAINST ALREADY FURTHER WHETHER'.split(/\s+/));
const GLUE = new Set('THE AND FOR ARE BUT NOT YOU ALL CAN WAS ONE OUR OUT HAS HIS SHE WHO HOW WHY DID SEE TOO TWO GOT MAY LET PUT SAY HER HIM ITS NOW OLD OFF NEW'.split(/\s+/));
const VIVID = new Set('CAT DOG SUN HAT CAR BED CUP TEA PIE MAP BUS BOY MOM DAD PET PIG HEN COW FOX OWL BAT BEE ANT ARM EAR EYE JAR KEY PEN POT PAN PEA NUT LOG JAM BOX BAG CAB CAP RAT RUG MUG HUG BUG MUD SKY SEA OAK ELM GEM HAM JAY JOY KID LAB LEG LID MAT NET OAR PAW PUP RAM RAY ROD SON TOP TUB VAN WEB WIG ZOO ART AXE BOW CUB DEN DEW DOT EGG ELK EWE FIG FIN FUR GUM HUT INK JUG KIT LAD LIP MOP OAT OIL PIN PIT POD PUG SKI SOY TOY WAX YAK YAM BUN ACE BAG BAR BAY BEE BOW BOX BUG BUN BUS CAB CAKE BIRD FISH TREE BOOK HOME CAKE STAR MOON RAIN SNOW WIND DUCK FROG BEAR LION WOLF DEER GOAT LAMB CORN SOUP RICE CAKE PIE JAM JAR JET JOB JOG KITE DRUM HARP BELL CAVE ROCK NEST DOVE CROW HAWK SWAN GOOSE CRAB SEAL FROG HEN COW PIG'.split(/\s+/));
const ENDERS = new Set('TEACHER READING DRAWING WEEKEND BEACHES BROTHER STORIES PRINCES STUDENT RECIPES PEACHES DESSERT DRAWERS SPARROW TRAINER SPIDERS BEAVERS SWEATER SNEAKER SEAWEED KEEPERS DRESSER TEMPLES BRIDGES STAPLER MYSTERY DESERTS DEFEATS REPEATS STREAMS DREAMED PRESSED DRESSED SPILLED GRILLED DRILLED SKILLED STARVED TWISTER WESTERN WELDERS SKATING KEEPING MEETING STAYING YELLING TELLING SELLING SMILING WRITING PREPARE PRESENT SECRETS'.split(/\s+/));

const THREES = `
ACE ACT ADD AGE AID AIM AIR ALL AND ANT ANY APE APT ARC ARE ARK ARM ART ASH ASK ATE AWE AXE
BAD BAG BAN BAR BAT BAY BED BEE BEG BET BIB BID BIG BIN BIT BOA BOG BOO BOP BOW BOX BOY BUD BUG BUN BUS BUT BUY
CAB CAN CAP CAR CAT COB COD COG COO COP COT COW CRY CUB CUP CUT
DAB DAD DAM DAY DEN DEW DID DIG DIM DIN DIP DOC DOE DOG DOT DRY DUB DUE DUG DUO DYE
EAR EAT EGG ELF ELK ELM EMU END EVE EWE EYE GAL BRA HUH OOH UGH ALL ILL
FAD FAN FAR FAT FEE FEW FIB FIG FIN FIR FIT FIX FLY FOE FOG FOR FOX FRY FUN FUR
GAB GAG GAP GAS GEL GEM GET GIG GIN GOT GUM GUY GYM
HAD HAM HAS HAT HAY HEN HER HID HIM HIP HIS HIT HOG HOP HOT HOW HUB HUE HUG HUM HUT
ICE ICY ILL IMP INK INN ITS IVY
JAB JAM JAR JAW JAY JET JOB JOG JOT JOY JUG
KEG KEY KID KIN KIT
LAB LAD LAG LAP LAW LAY LEG LET LID LIE LIP LIT LOG LOT LOW LUG
MAD MAN MAP MAT MAY MEN MET MID MIX MOB MOM MOO MOP MOW MUD MUG MUM
NAB NAG NAP NET NEW NIB NIP NOD NOT NOW NUN NUT
OAK OAR OAT ODD OFF OIL OLD ONE OPT ORB ORE OUR OUT OWL OWN
PAD PAL PAN PAT PAW PAY PEA PEG PEN PEP PER PET PEW PIE PIG PIN PIT POD POP POT POW PRO PRY PUB PUG PUN PUP PUT
RAM RAN RAP RAT RAW RAY RED RIB RID RIG RIM RIP ROB ROD ROT ROW RUB RUG RUN RUT
SAC SAD SAG SAP SAT SAW SAY SEA SET SEW SHE SHY SIP SIS SIT SIX SKI SKY SLY SOB SON SOW SOY SPA SPY SUB SUE SUM SUN
TAB TAG TAN TAP TAX TEA TEE TEN THE TIE TIN TIP TOE TON TOO TOP TOT TOW TOY TRY TUB TUG TWO
URN USE
VAN VAT VET VOW
WAD WAG WAR WAS WAX WAY WEB WED WEE WET WHO WHY WIG WIN WIT WOE WOK WON WOW
YAK YAM YAP YEN YES YET YOU
ZAP ZOO
`.trim().split(/\s+/);

function safeClue(n) {
  const consonants = 'BCDFGHJKLMNPQRSTVWXZ';
  let x = n + 17;
  let clue = '';
  for (let k = 0; k < 10; k++) {
    clue += consonants[x % consonants.length];
    x = Math.floor(x / consonants.length) + 3 + k;
  }
  return clue;
}

const dict = new Map();
function add(word, clue) {
  word = word.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(word) || BLOCK.has(word)) return;
  if (!dict.has(word)) dict.set(word, clue);
}
function addLine(line) {
  if (!line.includes('\t')) return;
  const tab = line.indexOf('\t');
  const word = line.slice(0, tab).trim().toUpperCase();
  const clue = line.slice(tab + 1).trim();
  if (!word || !clue) return;
  const letters = clue.toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.includes(word)) return;
  add(word, clue);
}
for (const file of [
  '/home/adam/.grok/worktrees/gf-wordseek-midi/src/lib/crossword/clues.tsv',
  '/tmp/midi-lexicon.tsv',
  '/tmp/midi-extra-words.tsv',
]) {
  for (const line of readFileSync(file, 'utf8').split('\n')) addLine(line);
}
const fill = readFileSync('/tmp/midi-fill.mjs', 'utf8');
for (const line of fill.split('const added = `')[1].split('`.trim()')[0].split('\n')) addLine(line);
let nClue = 0;
for (const word of THREES) add(word, safeClue(nClue++));
for (const word of ENDERS) add(word, safeClue(nClue++));

function score3(word) {
  if (VIVID.has(word)) return 4;
  if (GLUE.has(word)) return 1;
  if (BLOCK.has(word)) return 0;
  return 2;
}

const threes = [...dict.keys()].filter((word) => word.length === 3 && score3(word) > 0);
const threeSet = new Set(threes);
const sevens = [...dict.keys()].filter((word) => word.length === 7 && /[AEIOU]/.test(word) && !BLOCK.has(word));
const sevenSet = new Set(sevens);
const enders = [...ENDERS].filter((word) => sevenSet.has(word) || true);
for (const word of enders) if (!sevenSet.has(word)) { add(word, safeClue(nClue++)); sevens.push(word); sevenSet.add(word); }
console.log('threes', threes.length, 'sevens', sevens.length, 'enders', enders.length);

const byPrefix = new Map();
const bySuffix = new Map();
for (const word of threes) {
  const pre = word.slice(0, 2);
  const suf = word.slice(1);
  if (!byPrefix.has(pre)) byPrefix.set(pre, []);
  if (!bySuffix.has(suf)) bySuffix.set(suf, []);
  byPrefix.get(pre).push(word);
  bySuffix.get(suf).push(word);
}
function clueKey(word) { return dict.get(word); }
function distinctPack(pack) {
  if (new Set(pack).size < 4) return false;
  if (new Set(pack.map(clueKey)).size < 4) return false;
  return pack.every((word) => score3(word) > 0);
}
const cornerIndex = [new Map(), new Map(), new Map(), new Map()];
let fits = 0;
function addCorner(mode, key, pack) {
  const bucket = cornerIndex[mode];
  if (!bucket.has(key)) bucket.set(key, []);
  const list = bucket.get(key);
  const score = pack.reduce((sum, word) => sum + score3(word), 0);
  if (list.length < 24) {
    list.push({ pack, score });
    fits++;
    return;
  }
  let worst = 0;
  for (let i = 1; i < list.length; i++) if (list[i].score < list[worst].score) worst = i;
  if (score <= list[worst].score) return;
  list[worst] = { pack, score };
  fits++;
}
for (const r0 of threes) {
  for (const r1 of threes) {
    if (r0 === r1 || clueKey(r0) === clueKey(r1)) continue;
    const e0 = byPrefix.get(r0[0] + r1[0]) || [];
    const e1 = byPrefix.get(r0[1] + r1[1]) || [];
    for (const d0 of e0) for (const d1 of e1) {
      const pack = [r0, r1, d0, d1];
      if (!distinctPack(pack)) continue;
      addCorner(0, r0[2] + r1[2] + d0[2] + d1[2], pack);
    }
    const s0 = byPrefix.get(r0[1] + r1[1]) || [];
    const s1 = byPrefix.get(r0[2] + r1[2]) || [];
    for (const d0 of s0) for (const d1 of s1) {
      const pack = [r0, r1, d0, d1];
      if (!distinctPack(pack)) continue;
      addCorner(1, r0[0] + r1[0] + d0[2] + d1[2], pack);
    }
    const l0 = bySuffix.get(r0[0] + r1[0]) || [];
    const l1 = bySuffix.get(r0[1] + r1[1]) || [];
    for (const d0 of l0) for (const d1 of l1) {
      const pack = [r0, r1, d0, d1];
      if (!distinctPack(pack)) continue;
      addCorner(2, r0[2] + r1[2] + d0[0] + d1[0], pack);
    }
    const b0 = bySuffix.get(r0[1] + r1[1]) || [];
    const b1 = bySuffix.get(r0[2] + r1[2]) || [];
    for (const d0 of b0) for (const d1 of b1) {
      const pack = [r0, r1, d0, d1];
      if (!distinctPack(pack)) continue;
      addCorner(3, r0[0] + r1[0] + d0[0] + d1[0], pack);
    }
  }
}
for (const bucket of cornerIndex) {
  for (const list of bucket.values()) {
    list.sort((a, b) => b.score - a.score);
    list.length = Math.min(list.length, 24);
  }
}
console.log('fits', fits, 'keys', cornerIndex.map((m) => m.size).join('/'));

function options(mode, key, used) {
  const all = cornerIndex[mode].get(key) || [];
  const out = [];
  for (const item of all) {
    const pack = item.pack;
    if (pack.some((word) => used.has(word))) continue;
    if (new Set(pack.map(clueKey)).size < 4) continue;
    const clues = new Set([...used].map(clueKey));
    if (pack.some((word) => clues.has(clueKey(word)))) continue;
    out.push(pack);
    if (out.length >= 8) break;
  }
  return out;
}

const byEnds = new Map();
for (const word of sevens) {
  const key = word[2] + word[4];
  if (!byEnds.has(key)) byEnds.set(key, []);
  byEnds.get(key).push(word);
}
const endCount = {};
for (const word of threes) endCount[word.at(-1)] = (endCount[word.at(-1)] || 0) + 1;
const fertile = new Set(Object.entries(endCount).filter(([, count]) => count >= 6).map(([letter]) => letter));
console.log('fertile', [...fertile].sort().join(''), endCount);
const enderList = sevens.filter((word) => !BLOCK.has(word) && [0, 1, 5, 6].every((index) => fertile.has(word[index])));
console.log('auto enders', enderList.length);
const found = [];
const seen = new Set();
const longUse = new Map();
let centers = 0;
let c0 = 0;
const t0 = Date.now();
for (const row2 of enderList) {
  if (found.length >= 80 || Date.now() - t0 > 50000) break;
  for (const col2 of enderList) {
    if (col2 === row2) continue;
    if (col2[2] !== row2[2]) continue;
    if ((longUse.get(row2) || 0) >= 3 || (longUse.get(col2) || 0) >= 3) continue;
    for (const row4 of sevens) {
      if (row4 === row2 || row4 === col2) continue;
      if (col2[4] !== row4[2]) continue;
      const col4s = (byEnds.get(row2[4] + row4[4]) || []).filter((word) => word !== row2 && word !== row4 && word !== col2);
      for (const col4 of col4s) {
        for (const mid of threes) {
          if (mid[0] !== row2[3] || mid[2] !== row4[3]) continue;
          const across = col2[3] + mid[1] + col4[3];
          if (!threeSet.has(across)) continue;
          const core = [row2, row4, col2, col4, mid, across];
          if (new Set(core).size < 6) continue;
          if (new Set(core.map(clueKey)).size < 6) continue;
          centers++;
          const used = new Set(core);
          const a0 = options(0, col2[0] + col2[1] + row2[0] + row2[1], used);
          if (!a0.length) continue;
          c0++;
          let placed = false;
          for (const p0 of a0) {
            const u1 = new Set([...used, ...p0]);
            const a1 = options(1, col4[0] + col4[1] + row2[5] + row2[6], u1);
            if (!a1.length) continue;
            for (const p1 of a1) {
              const u2 = new Set([...u1, ...p1]);
              const a2 = options(2, col2[5] + col2[6] + row4[0] + row4[1], u2);
              if (!a2.length) continue;
              for (const p2 of a2) {
                const u3 = new Set([...u2, ...p2]);
                const a3 = options(3, col4[5] + col4[6] + row4[5] + row4[6], u3);
                if (!a3.length) continue;
                const p3 = a3[0];
                const grid = Array.from({ length: 7 }, () => Array(7).fill('.'));
                const put = (r, c, ch) => { grid[r][c] = ch; };
                // p0 across end with col2[0], col2[1], downs end row2[0], row2[1]
                // pack is [r0, r1, d0, d1]
                put(0, 0, p0[0][0]); put(0, 1, p0[0][1]); put(0, 2, col2[0]);
                put(1, 0, p0[1][0]); put(1, 1, p0[1][1]); put(1, 2, col2[1]);
                put(0, 4, col4[0]); put(0, 5, p1[0][1]); put(0, 6, p1[0][2]);
                put(1, 4, col4[1]); put(1, 5, p1[1][1]); put(1, 6, p1[1][2]);
                for (let i = 0; i < 7; i++) put(2, i, row2[i]);
                put(3, 0, '#'); put(3, 1, '#'); put(3, 2, col2[3]); put(3, 3, mid[1]); put(3, 4, col4[3]); put(3, 5, '#'); put(3, 6, '#');
                for (let i = 0; i < 7; i++) put(4, i, row4[i]);
                put(5, 0, p2[0][0]); put(5, 1, p2[0][1]); put(5, 2, col2[5]);
                put(6, 0, p2[1][0]); put(6, 1, p2[1][1]); put(6, 2, col2[6]);
                put(5, 4, col4[5]); put(5, 5, p3[0][1]); put(5, 6, p3[0][2]);
                put(6, 4, col4[6]); put(6, 5, p3[1][1]); put(6, 6, p3[1][2]);
                put(0, 3, '#'); put(1, 3, '#'); put(5, 3, '#'); put(6, 3, '#');
                const rows = grid.map((row) => row.join(''));
                if (rows.some((row) => row.includes('.'))) continue;
                const sig = rows.join('/');
                if (seen.has(sig)) continue;
                const words = gridWords(rows);
                if (words.length !== 22) continue;
                if (words.some((word) => !dict.has(word) || BLOCK.has(word))) continue;
                if (new Set(words).size !== 22) continue;
                const glue = words.filter((word) => GLUE.has(word)).length;
                const vivid = words.filter((word) => VIVID.has(word)).length;
                if (glue > 5) continue;
                if (words.some((word) => word.length === 7 && BLOCK.has(word))) continue;
                seen.add(sig);
                for (const word of [row2, row4, col2, col4]) longUse.set(word, (longUse.get(word) || 0) + 1);
                found.push({ rows, glue, vivid, words });
                console.log('found', found.length, rows.join('/'), 'vivid', vivid, 'glue', glue);
                placed = true;
                break;
              }
              if (placed) break;
            }
            if (placed) break;
          }
        }
      }
    }
  }
}
function gridWords(rows) {
  const words = [];
  for (const row of rows) for (const part of row.split('#')) if (part) words.push(part);
  for (let c = 0; c < 7; c++) {
    let cur = '';
    for (let r = 0; r < 7; r++) {
      const ch = rows[r][c];
      if (ch === '#') { if (cur) words.push(cur); cur = ''; }
      else cur += ch;
    }
    if (cur) words.push(cur);
  }
  return words;
}
console.log('done', found.length, 'centers', centers, 'c0', c0, 'ms', Date.now() - t0);
writeFileSync('/tmp/midi-found.json', JSON.stringify(found.slice(0, 50), null, 2));
