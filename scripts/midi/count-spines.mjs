/** Fast pattern A spine count over vivid, concrete, and extra common sevens. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const midiDir = join(root, 'scripts', 'midi');
const BUDGET_MS = Math.min(180000, Math.max(8000, Number(process.argv[2] ?? 45) * 1000));
const BLOCK = new Set('ESNE ALEE ETUI ANOA ERNE OLEO SMEE NENE STOA AIT EFT OCA UTE SERA EPEE ADIT AMAH ANIL APER SHIT FUCK DAMN HELL PORN SLUT PISS CRAP DICK COCK ASS SEX'.split(/\s+/));
const GLUE = new Set('THE AND FOR ARE BUT NOT YOU ALL CAN WAS ONE OUR OUT HAS HIS HER HIM ITS SHE WHO HOW WHY DID NOW OLD OFF NEW ANY TOO TWO'.split(/\s+/));
const SOFT = new Set('STY SOD PEW AYE ORC LAG COG PRO CON ION DUO COO PER NUN BOA RUT TOT'.split(/\s+/));
const DULL7 = new Set('PLANNER PROCESS PRODUCT PRODUCE SYSTEMS NETWORK METHODS STORAGE CONNECT EDITION DISPLAY INITIAL RELEASE GENERAL CONTROL CURRENT INCLUDE RELATED RESULTS SECTION SERVICE SEVERAL SIMILAR SUBJECT SUPPORT SURFACE WHETHER HOWEVER FURTHER ALREADY PERHAPS QUALITY PROVIDE PROJECT PROBLEM PROMOTE REVIEWS PROGRAM DETAILS RESULTS ADDRESS SUBJECT PROJECT VERSION MEMBERS DIGITAL COMPARE ARTICLE PAYMENT OPTIONS RELEASE REQUEST MILLION REPORTS COUNCIL ARCHIVE UPDATED AVERAGE MINUTES GETTING VARIOUS RECEIVE METHODS CHAPTER MANAGER LICENSE EFFECTS CREATED SUMMARY OVERALL PRINTER SELLERS RETURNS CHANNEL LOCATED CAMERAS SOURCES REGULAR RENTALS IMPROVE DISEASE COMMAND MAXIMUM HOUSING INSTEAD LEADING GREATER DEVELOP ARTISTS SESSION REQUIRE MISSION VIRTUAL OFFERED SURFACE CLASSES OFFICER ECONOMY HIGHEST LARGEST ADVANCE AUCTION MONITOR TRADING DISCUSS MARKETS CONTEXT INITIAL ITALIAN EFFORTS DEFENSE SUGGEST TOWARDS RESERVE FAILURE POSTERS SPONSOR OBJECTS PROMOTE BINDING CREDITS ENLARGE MEASURE COVERED'.split(/\s+/));
const EXTRA = `THROUGH BECAUSE BETWEEN HISTORY ANOTHER COUNTRY SPECIAL ENGLISH COLLEGE EXAMPLE MEETING NATURAL KINGDOM THOUGHT WESTERN SOMEONE BELIEVE NOTHING CERTAIN CULTURE COURSES AIRPORT OUTSIDE CLASSIC EXPRESS SUCCESS FORWARD OPINION CENTURY VEHICLE OUTDOOR PLAYING ANSWERS VARIETY FINALLY FICTION COMPLEX HELPFUL MUSICAL CHANGED JUSTICE CORRECT SPECIES FASHION PATIENT BALANCE QUICKLY DRIVING FREEDOM HEARING SERIOUS PROTECT FINDING TALKING ELEMENT MISSING OPENING READERS LEADERS EARLIER DECIDED DESIGNS WINNING VINTAGE EXACTLY EXPLORE REALITY FITNESS BENEFIT RESPECT LEATHER SECONDS`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

function loadThrees() {
  const set = new Set();
  for (const file of [join(root, 'src/lib/crossword/clues.tsv'), join(midiDir, 'midi-lexicon.tsv'), join(midiDir, 'midi-new-clues.tsv'), join(midiDir, 'midi-extra-words.tsv'), join(midiDir, 'midi-allow.tsv')]) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const word = line.split('\t')[0]?.trim().toUpperCase() ?? '';
      if (/^[A-Z]{3}$/.test(word) && !BLOCK.has(word)) set.add(word);
    }
  }
  return [...set];
}

function main() {
  const threes = loadThrees();
  const set = new Set(threes);
  const allow = [];
  for (const line of readFileSync(join(midiDir, 'midi-allow.tsv'), 'utf8').split('\n')) {
    const word = line.split('\t')[0]?.trim().toUpperCase() ?? '';
    if (word.length === 7 && !BLOCK.has(word) && !DULL7.has(word)) allow.push(word);
  }
  const rng = mulberry32(20270102);
  const sevens = [...new Set(allow)];
  for (let i = sevens.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [sevens[i], sevens[j]] = [sevens[j], sevens[i]];
  }
  const index = { byEnd: buckets(threes, 2), byStart: buckets(threes, 0), set };
  const byOuter = new Map();
  for (const word of threes) {
    const key = word[0] + word[2];
    let list = byOuter.get(key);
    if (!list) { list = []; byOuter.set(key, list); }
    list.push(word);
  }
  const byPos = buckets(sevens, 2);
  const byPair = new Map();
  for (const word of sevens) {
    const key = word[2] + word[4];
    let list = byPair.get(key);
    if (!list) { list = []; byPair.set(key, list); }
    list.push(word);
  }
  console.log('sevens', sevens.length, 'threes', threes.length);
  const spines = new Map();
  const deadline = Date.now() + BUDGET_MS;
  let tuples = 0;
  let hits = 0;
  outer: for (const h1 of sevens) {
    if (Date.now() > deadline) break;
    for (const v1 of byPos.get(h1[2]) ?? []) {
      if (v1 === h1) continue;
      for (const v2 of byPos.get(h1[4]) ?? []) {
        if (v2 === h1 || v2 === v1) continue;
        for (const h2 of byPair.get(v1[4] + v2[4]) ?? []) {
          if (new Set([h1, v1, h2, v2]).size < 4) continue;
          tuples += 1;
          if ((tuples & 1023) === 0 && Date.now() > deadline) break outer;
          const key = [h1, v1, h2, v2].sort().join('|');
          if (spines.has(key)) continue;
          const mids = centers(v1[3], v2[3], h1[3], h2[3], byOuter, set);
          if (!mids.length) continue;
          const lists = [
            allPacks(0, [v1[0], v1[1], h1[0], h1[1]], index),
            allPacks(1, [v2[0], v2[1], h1[5], h1[6]], index),
            allPacks(2, [v1[5], v1[6], h2[0], h2[1]], index),
            allPacks(3, [v2[5], v2[6], h2[5], h2[6]], index),
          ];
          if (lists.some((list) => list.length === 0)) continue;
          hits += 1;
          const scorePack = (pack) => pack.reduce((sum, word) => sum + (SOFT.has(word) ? -20 : 0) + (GLUE.has(word) ? -4 : 1), 0);
          const trimmed = lists.map((packs) => packs
            .map((pack) => ({ pack, score: scorePack(pack) }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 8)
            .map((item) => item.pack));
          const spineWords = new Set([h1, v1, h2, v2]);
          let ok = false;
          let nodes = 0;
          const blocked = new Set(spineWords);
          function walk(i) {
            if (ok || nodes > 2000) return;
            if (i === 4) {
              nodes += 1;
              const glue = [...blocked].filter((word) => GLUE.has(word)).length;
              const soft = [...blocked].filter((word) => SOFT.has(word)).length;
              if (glue <= 3 && soft <= 1) ok = true;
              return;
            }
            for (const pack of trimmed[i]) {
              if (pack.some((word) => blocked.has(word))) continue;
              for (const word of pack) blocked.add(word);
              walk(i + 1);
              for (const word of pack) blocked.delete(word);
              if (ok || nodes > 2000) return;
            }
          }
          const rankedMids = mids
            .map((mid) => ({ mid, score: scorePack(mid) }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 4);
          for (const { mid } of rankedMids) {
            if (spineWords.has(mid[0]) || spineWords.has(mid[1]) || mid[0] === mid[1]) continue;
            blocked.add(mid[0]); blocked.add(mid[1]);
            walk(0);
            blocked.delete(mid[0]); blocked.delete(mid[1]);
            if (ok) break;
          }
          if (ok) spines.set(key, [h1, v1, h2, v2]);
        }
      }
    }
  }
  mkdirSync(join(midiDir, 'out'), { recursive: true });
  writeFileSync(join(midiDir, 'out', 'spines.json'), JSON.stringify({ tuples, hits, count: spines.size, spines: [...spines.values()] }, null, 2));
  console.log('tuples', tuples, 'hits', hits, 'spines', spines.size);
  const hubs = new Set('SPIDERS READING SEASALT STARTED RAINHAT SEASIDE PLANETS LETTERS'.split(' '));
  for (const words of spines.values()) {
    const sorted = words.slice().sort();
    const mark = sorted.some((word) => hubs.has(word)) ? '' : 'INDEP ';
    console.log(mark + sorted.join(' '));
  }
}

main();
