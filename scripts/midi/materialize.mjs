/** Build the best pattern A grid for each discovered spine. Seed 20270102. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED = 20270102;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const midiDir = join(root, 'scripts', 'midi');
const BLOCK = new Set('ESNE ALEE ETUI ANOA ERNE OLEO SMEE NENE STOA AIT EFT OCA UTE SERA EPEE ADIT AMAH ANIL APER AAL ALA NTH ETH ESS ERS EDH SHIT FUCK DAMN HELL PORN SLUT PISS CRAP DICK COCK ASS SEX'.split(/\s+/));
const GLUE = new Set('THE AND FOR ARE BUT NOT YOU ALL CAN WAS ONE OUR OUT HAS HIS HER HIM ITS SHE WHO HOW WHY DID NOW OLD OFF NEW ANY TOO TWO'.split(/\s+/));
const SOFT = new Set('STY SOD PEW AYE ORC LAG COG PRO CON ION DUO COO PER NUN BOA RUT TOT'.split(/\s+/));
const BAN = new Set('SLIPPER PLANTER PRIVATE WRITTEN FEATURE'.split(' '));

function loadClues() {
  const clues = new Map();
  for (const file of [join(root, 'src/lib/crossword/clues.tsv'), join(midiDir, 'midi-lexicon.tsv'), join(midiDir, 'midi-new-clues.tsv'), join(midiDir, 'midi-extra-words.tsv'), join(midiDir, 'midi-allow.tsv')]) {
    let text = '';
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line.trim() || line.startsWith('#')) continue;
      const tab = line.indexOf('\t');
      const word = (tab < 0 ? line : line.slice(0, tab)).trim().toUpperCase();
      const clue = tab < 0 ? '' : line.slice(tab + 1).trim();
      if (!/^[A-Z]+$/.test(word) || BLOCK.has(word)) continue;
      if (!clues.has(word)) clues.set(word, clue);
      else if (!clues.get(word) && clue) clues.set(word, clue);
    }
  }
  return clues;
}

function buckets(words, index) {
  const map = new Map();
  for (const word of words) {
    let list = map.get(word[index]);
    if (!list) { list = []; map.set(word[index], list); }
    list.push(word);
  }
  return map;
}

function allPacks(mode, fixed, index) {
  const { byEnd, byStart, set } = index;
  const out = [];
  const push = (top, bot, d1, d2) => {
    if (set.has(d1) && set.has(d2) && new Set([top, bot, d1, d2]).size === 4) out.push([top, bot, d1, d2]);
  };
  if (mode === 0) {
    const [a, b, c, d] = fixed;
    for (const top of byEnd.get(a) ?? []) for (const bot of byEnd.get(b) ?? []) push(top, bot, top[0] + bot[0] + c, top[1] + bot[1] + d);
  } else if (mode === 1) {
    const [a, b, c, d] = fixed;
    for (const top of byStart.get(a) ?? []) for (const bot of byStart.get(b) ?? []) push(top, bot, top[1] + bot[1] + c, top[2] + bot[2] + d);
  } else if (mode === 2) {
    const [a, b, c, d] = fixed;
    for (const top of byEnd.get(a) ?? []) for (const bot of byEnd.get(b) ?? []) push(top, bot, c + top[0] + bot[0], d + top[1] + bot[1]);
  } else {
    const [a, b, c, d] = fixed;
    for (const top of byStart.get(a) ?? []) for (const bot of byStart.get(b) ?? []) push(top, bot, c + top[1] + bot[1], d + top[2] + bot[2]);
  }
  return out;
}

function centers(left, right, up, down, byOuter, set) {
  const out = [];
  for (const word of byOuter.get(left + right) ?? []) {
    const downWord = up + word[1] + down;
    if (set.has(downWord) && downWord !== word) out.push([word, downWord]);
  }
  return out;
}

function assemble(h1, v1, h2, v2, corners, center) {
  const [tl, tr, bl, br] = corners;
  return [
    tl[0][0] + tl[0][1] + v1[0] + '#' + tr[0],
    tl[1][0] + tl[1][1] + v1[1] + '#' + tr[1],
    h1,
    '##' + center[0] + '##',
    h2,
    bl[0] + '#' + br[0],
    bl[1] + '#' + br[1],
  ];
}

function entriesOf(rows) {
  const words = [];
  const push = (chars) => {
    let cur = '';
    for (const ch of chars) {
      if (ch === '#') { if (cur.length >= 3) words.push(cur); cur = ''; }
      else cur += ch;
    }
    if (cur.length >= 3) words.push(cur);
  };
  for (const row of rows) push(row);
  for (let c = 0; c < rows.length; c++) push(rows.map((row) => row[c]).join(''));
  return words;
}

const TIRED = new Set('SPY WAR FOE ROT MOB COP ILL NIP GAS KEG ROB TAX'.split(' '));
const usedCounts = new Map();

function packScore(pack) {
  return pack.reduce((sum, word) => {
    const used = usedCounts.get(word) ?? 0;
    return sum - (SOFT.has(word) ? 24 : 0) - (GLUE.has(word) ? 6 : 0) - (TIRED.has(word) ? 10 : 0) - used * 8 + 1;
  }, 0);
}

function measure(words) {
  return {
    soft: words.filter((word) => SOFT.has(word)).length,
    glue: words.filter((word) => GLUE.has(word)).length,
  };
}

function better(a, b) {
  return a.score > b.score;
}

function solve(sevens, index, byOuter, set) {
  const uniq = [...new Set(sevens)];
  const perms = [];
  const used = Array(uniq.length).fill(false);
  const cur = [];
  function permute() {
    if (cur.length === uniq.length) { perms.push([...cur]); return; }
    for (let i = 0; i < uniq.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(uniq[i]);
      permute();
      cur.pop();
      used[i] = false;
    }
  }
  permute();
  let best = null;
  for (const [h1, v1, h2, v2] of perms) {
    if (v1[2] !== h1[2] || v2[2] !== h1[4] || h2[2] !== v1[4] || h2[4] !== v2[4]) continue;
    const mids = centers(v1[3], v2[3], h1[3], h2[3], byOuter, set);
    const lists = [
      allPacks(0, [v1[0], v1[1], h1[0], h1[1]], index),
      allPacks(1, [v2[0], v2[1], h1[5], h1[6]], index),
      allPacks(2, [v1[5], v1[6], h2[0], h2[1]], index),
      allPacks(3, [v2[5], v2[6], h2[5], h2[6]], index),
    ].map((packs) => packs.map((pack) => ({ pack, score: packScore(pack) })).sort((a, b) => b.score - a.score).slice(0, 12).map((item) => item.pack));
    if (!mids.length || lists.some((list) => list.length === 0)) continue;
    const spine = new Set([h1, v1, h2, v2]);
    const ranked = mids.map((mid) => ({ mid, score: packScore(mid) })).sort((a, b) => b.score - a.score).slice(0, 5);
    for (const { mid } of ranked) {
      if (spine.has(mid[0]) || spine.has(mid[1])) continue;
      const chosen = [];
      const blocked = new Set([mid[0], mid[1], ...spine]);
      function walk(i) {
        if (i === 4) {
          const rows = assemble(h1, v1, h2, v2, chosen, mid);
          const words = entriesOf(rows);
          if (words.length !== 22 || new Set(words).size !== 22) return;
          const stats = measure(words);
          const tired = words.filter((word) => TIRED.has(word)).length;
          if (stats.soft > 1 || stats.glue > 4 || tired > 2) return;
          const reuse = words.filter((word) => word.length === 3).reduce((sum, word) => sum + (usedCounts.get(word) ?? 0), 0);
          const score = -(stats.soft * 40 + stats.glue * 10 + tired * 14 + reuse * 4);
          const candidate = { ...stats, rows, words, sevens: [h1, v1, h2, v2], score };
          if (!best || better(candidate, best)) best = candidate;
          return;
        }
        for (const pack of lists[i]) {
          if (pack.some((word) => blocked.has(word))) continue;
          for (const word of pack) blocked.add(word);
          chosen.push(pack);
          walk(i + 1);
          chosen.pop();
          for (const word of pack) blocked.delete(word);
        }
      }
      walk(0);
    }
  }
  return best;
}

function main() {
  const clues = loadClues();
  const threes = [...clues.keys()].filter((word) => word.length === 3);
  const set = new Set(threes);
  const index = { byEnd: buckets(threes, 2), byStart: buckets(threes, 0), set };
  const byOuter = new Map();
  for (const word of threes) {
    const key = word[0] + word[2];
    let list = byOuter.get(key);
    if (!list) { list = []; byOuter.set(key, list); }
    list.push(word);
  }
  const spines = JSON.parse(readFileSync(join(midiDir, 'out', 'chosen-spines.json'), 'utf8'));
  console.log('seed', SEED, 'spines', spines.length);
  const grids = [];
  for (const sevens of spines) {
    const hit = solve(sevens, index, byOuter, set);
    if (!hit) { console.log('MISS', sevens.slice().sort().join(' ')); continue; }
    grids.push(hit);
    for (const word of hit.words) if (word.length === 3) usedCounts.set(word, (usedCounts.get(word) ?? 0) + 1);
    console.log(`s=${hit.soft} g=${hit.glue}`, hit.rows.join(' / '));
    console.log('   ', sevens.slice().sort().join(' '));
  }
  mkdirSync(join(midiDir, 'out'), { recursive: true });
  writeFileSync(join(midiDir, 'out', 'materialized.json'), JSON.stringify({ seed: SEED, count: grids.length, puzzles: grids }, null, 2));
  console.log('kept', grids.length);
}

main();
