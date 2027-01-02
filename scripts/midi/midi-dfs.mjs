import { readFileSync } from 'node:fs';

const BLOCK = new Set('TAD EELS OBOE ESNE ALEE OLEO ANOA ERNE NTH ETH ESS ERS AAL ALA STOA SMOKE AGO RYE TAR OWE RAG EEL LEA NIT NIL REE TAT THY YEA MAW ROE PAP PUS SHIT FUCK DAMN HELL PORN SLUT PISS CRAP DICK COCK ESSE NENE EFT OCA UTE SERA EPEE ADIT AMAH ANIL APER EDH AINE OKE ETUI SMEE AIT'.split(/\s+/));

function load() {
  const dict = new Map();
  const chunks = [
    readFileSync('/home/adam/.grok/worktrees/gf-wordseek-midi/src/lib/crossword/clues.tsv', 'utf8'),
    readFileSync('/tmp/midi-fill.mjs', 'utf8').split('const added = `')[1].split('`.trim()')[0],
    readFileSync('/tmp/midi-lexicon.tsv', 'utf8'),
    readFileSync('/tmp/midi-search.mjs', 'utf8').split('const extra = `')[1].split('`;')[0],
  ];
  for (const text of chunks) {
    for (const line of text.split('\n')) {
      if (!line.includes('\t')) continue;
      const word = line.split('\t')[0].trim().toUpperCase();
      const clue = line.split('\t').slice(1).join('\t').trim();
      if (!word || !clue || BLOCK.has(word) || dict.has(word)) continue;
      if (clue.toUpperCase().replace(/[^A-Z]/g, '').includes(word)) continue;
      dict.set(word, clue);
    }
  }
  const skip = new Set('HTTP HTTPS HTML EMAIL LOGIN ADMIN users john mike david james robert maria sarah chris alex steve brian kevin jason justin aaron scott kelly kelly nancy susan laura linda sarah'.toUpperCase().split(/\s+/));
  for (const raw of readFileSync('/tmp/common-words.txt', 'utf8').split('\n')) {
    const word = raw.trim().toUpperCase();
    if (![4, 5, 6].includes(word.length) || dict.has(word) || BLOCK.has(word) || skip.has(word)) continue;
    if (!/[AEIOU]/.test(word)) continue;
    dict.set(word, 'PENDINGCLUE');
  }
  return dict;
}

const dict = load();
const GLUE = new Set('THE AND FOR ARE BUT NOT YOU ALL CAN HER WAS ONE OUR OUT HAS HIS HIM ITS SHE WHO HOW WHY DID SEE TOO TWO GOT MAY LET PUT SAY ANY OFF NEW NOW OLD WAY STY SLY LIE ATE SOD HAD PER VIA AND TOO'.split(/\s+/));
function wordScore(word) {
  let score = dict.get(word) === 'PENDINGCLUE' ? 0 : 3;
  if (GLUE.has(word)) score -= 4;
  if (word.endsWith('ING') || word.endsWith('ED') || word.endsWith('LY')) score -= 1;
  return score;
}
const byLen = new Map();
const pos = new Map();
const ranked = [...dict.keys()].filter((word) => word.length >= 3 && word.length <= 7).sort((a, b) => wordScore(b) - wordScore(a) || a.localeCompare(b));
for (const word of ranked) {
  if (!byLen.has(word.length)) byLen.set(word.length, []);
  byLen.get(word.length).push(word);
  for (let i = 0; i < word.length; i++) {
    const key = word.length + ':' + i + ':' + word[i];
    if (!pos.has(key)) pos.set(key, new Set());
    pos.get(key).add(word);
  }
}
console.log('lens', [...byLen.entries()].map(([k, v]) => k + ':' + v.length).join(' '));

function runs(mask) {
  const slots = [];
  for (let r = 0; r < 7; r++) {
    let start = null;
    for (let c = 0; c <= 7; c++) {
      const black = c === 7 || mask[r * 7 + c] === '#';
      if (!black && start === null) start = c;
      if (black && start !== null) {
        const cells = [];
        for (let k = start; k < c; k++) cells.push(r * 7 + k);
        slots.push(cells);
        start = null;
      }
    }
  }
  for (let c = 0; c < 7; c++) {
    let start = null;
    for (let r = 0; r <= 7; r++) {
      const black = r === 7 || mask[r * 7 + c] === '#';
      if (!black && start === null) start = r;
      if (black && start !== null) {
        const cells = [];
        for (let k = start; k < r; k++) cells.push(k * 7 + c);
        slots.push(cells);
        start = null;
      }
    }
  }
  return slots;
}

function masks() {
  const free = [];
  for (let i = 0; i < 49; i++) {
    const r = Math.floor(i / 7);
    const c = i % 7;
    const j = (6 - r) * 7 + (6 - c);
    if (i <= j) free.push(i);
  }
  const out = [];
  function place(k, blacks, chars) {
    if (blacks > 12) return;
    if (k === free.length) {
      if (blacks >= 8) {
        const mask = chars.join('');
        const slots = runs(mask);
        if (slots.every((cells) => cells.length >= 3) && connected(mask)) out.push(mask);
      }
      return;
    }
    const i = free[k];
    const r = Math.floor(i / 7);
    const c = i % 7;
    const j = (6 - r) * 7 + (6 - c);
    chars[i] = '.';
    if (j !== i) chars[j] = '.';
    place(k + 1, blacks, chars);
    chars[i] = '#';
    if (j !== i) chars[j] = '#';
    place(k + 1, blacks + (j === i ? 1 : 2), chars);
    chars[i] = '.';
    if (j !== i) chars[j] = '.';
  }
  place(0, 0, Array(49).fill('.'));
  return out;
}

function connected(mask) {
  const start = mask.indexOf('.');
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const i = stack.pop();
    if (seen.has(i) || mask[i] !== '.') continue;
    seen.add(i);
    const r = Math.floor(i / 7);
    const c = i % 7;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr > 6 || cc > 6) continue;
      stack.push(rr * 7 + cc);
    }
  }
  let whites = 0;
  for (const ch of mask) if (ch === '.') whites += 1;
  return seen.size === whites;
}

function candidates(grid, cells) {
  const sets = [];
  for (let i = 0; i < cells.length; i++) {
    const ch = grid[cells[i]];
    if (ch !== '.') {
      const set = pos.get(cells.length + ':' + i + ':' + ch);
      if (!set) return [];
      sets.push(set);
    }
  }
  if (!sets.length) return byLen.get(cells.length) ?? [];
  sets.sort((a, b) => a.size - b.size);
  const out = [];
  for (const word of sets[0]) {
    let ok = true;
    for (let s = 1; s < sets.length; s++) {
      if (!sets[s].has(word)) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(word);
  }
  return out;
}

function solve(mask, limit, nodeCap) {
  const slots = runs(mask).sort((a, b) => b.length - a.length);
  const grid = mask.split('');
  const used = new Set();
  const filled = new Set();
  const solutions = [];
  let nodes = 0;
  function rec() {
    if (solutions.length >= limit || nodes > nodeCap) return;
    nodes += 1;
    let best = null;
    let bestList = null;
    let bestScore = Infinity;
    for (let s = 0; s < slots.length; s++) {
      if (filled.has(s)) continue;
      const list = candidates(grid, slots[s]).filter((word) => !used.has(word));
      if (list.length === 0) return;
      const score = list.length / (slots[s].length * slots[s].length);
      if (score < bestScore) {
        best = s;
        bestList = list;
        bestScore = score;
        if (list.length === 1) break;
      }
    }
    if (best === null) {
      solutions.push(grid.join(''));
      return;
    }
    const cells = slots[best];
    for (const word of bestList) {
      if (solutions.length >= limit || nodes > nodeCap) return;
      const prev = cells.map((i) => grid[i]);
      for (let i = 0; i < cells.length; i++) grid[cells[i]] = word[i];
      used.add(word);
      filled.add(best);
      rec();
      filled.delete(best);
      used.delete(word);
      for (let i = 0; i < cells.length; i++) grid[cells[i]] = prev[i];
    }
  }
  const t = Date.now();
  rec();
  return { solutions, nodes, ms: Date.now() - t };
}

const all = masks();
console.log('masks', all.length);
const mask = all.find((item) => item.match(/.{7}/g).join('/') === '##...../##...../#....../...#.../......#/.....##/.....##');
const BAD = new Set('HANSEN GREGORY MICHAEL WILLIAM RICHARD CHARLES JOHNSON JACKSON STEPHEN BERNARD ELLIOTT HEWLETT FLORIDA GEORGIA ARIZONA SAMSUNG SHOTGUN ASSAULT MURDER SUICIDE COCAINE HEROIN PORN SEXY NAKED BREAST PENIS VAGINA WHORE SLUT FUCK SHIT DAMN HELL CRAP'.split(/\s+/));
const longUse = new Map();
function wordsOf(filled) {
  return runs(mask).map((cells) => cells.map((i) => filled[i]).join(''));
}
function acceptable(filled) {
  const words = wordsOf(filled);
  if (words.some((word) => BAD.has(word) || !/[AEIOU]/.test(word))) return false;
  if (words.filter((word) => GLUE.has(word)).length > 5) return false;
  if (words.filter((word) => dict.get(word) === 'PENDINGCLUE').length > 8) return false;
  if (words.some((word) => word.length >= 6 && (longUse.get(word) ?? 0) >= 2)) return false;
  return true;
}
const harvested = [];
const seedSlot = runs(mask).find((cells) => cells.length === 7 && cells.every((i) => i % 7 === 2));
const seeds = (byLen.get(7) ?? []).filter((word) => dict.get(word) !== 'PENDINGCLUE' && !BAD.has(word));
console.log('seeds', seeds.length, 'slot', seedSlot);
const started = Date.now();
for (const seed of seeds) {
  if (harvested.length >= 40 || Date.now() - started > 70000) break;
  const slots = runs(mask);
  const grid = mask.split('');
  const used = new Set([seed]);
  const filled = new Set();
  const seedIndex = slots.findIndex((cells) => cells === seedSlot || (cells.length === seedSlot.length && cells.every((cell, i) => cell === seedSlot[i])));
  for (let i = 0; i < seedSlot.length; i++) grid[seedSlot[i]] = seed[i];
  filled.add(seedIndex);
  let nodes = 0;
  let hit = null;
  function rec() {
    if (hit || nodes > 20000) return;
    nodes += 1;
    let best = -1;
    let bestList = null;
    let bestScore = Infinity;
    for (let s = 0; s < slots.length; s++) {
      if (filled.has(s)) continue;
      const list = candidates(grid, slots[s]).filter((word) => !used.has(word));
      if (!list.length) return;
      const score = list.length / (slots[s].length * slots[s].length);
      if (score < bestScore) {
        best = s;
        bestList = list;
        bestScore = score;
        if (list.length === 1) break;
      }
    }
    if (best < 0) {
      const snap = grid.join('');
      if (acceptable(snap)) hit = snap;
      return;
    }
    const cells = slots[best];
    const cap = Math.min(bestList.length, 40);
    for (let n = 0; n < cap; n++) {
      if (hit || nodes > 20000) return;
      const word = bestList[n];
      const prev = cells.map((i) => grid[i]);
      for (let i = 0; i < cells.length; i++) grid[cells[i]] = word[i];
      used.add(word);
      filled.add(best);
      rec();
      filled.delete(best);
      used.delete(word);
      for (let i = 0; i < cells.length; i++) grid[cells[i]] = prev[i];
    }
  }
  rec();
  if (!hit) continue;
  harvested.push(hit);
  for (const word of wordsOf(hit)) {
    if (word.length >= 6) longUse.set(word, (longUse.get(word) ?? 0) + 1);
  }
  console.log('found', harvested.length, seed, 'nodes', nodes, 'ms', Date.now() - started);
  console.log(hit.match(/.{7}/g).join('/'));
}
console.log('total', harvested.length);
