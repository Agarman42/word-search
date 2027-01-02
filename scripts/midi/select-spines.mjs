/** Pick a diverse, lively set of pattern A spines. Seed 20270102. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const midiDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'midi');
const BAN = new Set('ENABLED FOLDERS STARTED WRITTEN PRIVATE BETWEEN FITNESS STUDENT REALITY LEADERS READERS PROCESS PRODUCT SYSTEMS SERVICE SUPPORT NETWORK METHODS STORAGE GENERAL CONTROL CURRENT INCLUDE RELATED RESULTS SECTION SEVERAL SIMILAR SUBJECT SURFACE WHETHER HOWEVER FURTHER ALREADY PERHAPS QUALITY PROVIDE PROJECT PROBLEM PROMOTE SOLDIER NUCLEAR WEAPONS ENEMIES VICTIMS ILLNESS ATTACKS KILLING SLIPPER PLANTER FEATURE SKIPPED TRIPPED SLIPPED WRAPPED COLDEST WILDEST SLOWEST FASTEST LOUDEST DEEPEST HOTTEST NEAREST HARDEST DARKEST WHITEST GREATEST THIRSTY HOSTESS SKILLED TEASING TRAPPED STAMPED SHAPING STAMMER STAMINA SPIRITS STUDIES TEACUPS WELFARE PERMITS ENHANCE OPERATE TACTICS DECLINE ATTENDS DECLARE OBTAINS REPAIRS CLINICS RECEIPT LECTURE TOURIST DUSTPAN PREPARE PREVENT ELEMENT RESPECT COMPETE TRUSTED COUNTED EDUCATE PATROLS DRAWERS LITTERS BLASTED GRANITE FRISBEE EXTENDS DISMISS PREDICT TRAINER TRAINED ENFORCE SERVANT BOOKBAG CLARITY CLEARLY KNEELED WEALTHY WEIGHED ELEVATE PRESSED BANKERS SUCCESS UNPACKS EXPANSE TROOPER EXACTLY'.split(/\s+/));
const LOCK = [
  'BEDTIME FLIGHTS HEIGHTS WEDDING',
  'BUTTONS MASCOTS PLEASED WREATHS',
  'FLOWERS SPIDERS WELCOME YELLING',
  'GLIDING GLITTER HATCHED RAINHAT',
  'LEOPARD PLANETS STORIES WRITERS',
  'MEETING PAINTED TREETOP WEEKEND',
  'HELMETS SCARLET TUNNELS YEARNED',
  'HAPPIER PLUMBER RABBITS TRUMPET',
  'CLIMATE LETTERS PRAYERS TWISTED',
  'CAPTURE GLANCES PICTURE PLAYPEN',
  'KNITTED OATMEAL STIRRED STREETS',
  'COUNTRY PERFORM PERFUME SPOTTED',
  'DRAWING FABRICS GRABBED ORIGINS',
  'EAGERLY ENGAGED LEGENDS PARENTS',
  'EMPTIED EXPECTS FAIRIES PICNICS',
  'ENCHANT SEAGULL TACKLED WALNUTS',
  'CANYONS SAILORS SEASIDE STAINED',
];
const FORCE = LOCK;
const CHEER = new Set('FLOWERS TEAPOTS ORCHARD ORCHIDS GLITTER GORILLA GRANOLA HAMMOCK AVOCADO RABBITS TRUMPET HOTDOGS WREATHS TREETOP WEEKEND PLAYPEN DAISIES RAINHAT SPIDERS LEOPARD WEDDING BEDTIME CUPCAKE COOKIES GUMBALL BUBBLES DOLPHIN KITTENS PUPPIES SANDALS ORANGES MEADOWS CASTLES LANTERN CANDLES WONDERS TUNNELS STORIES GRANDMA SISTERS RAINBOW BALLOON BLOSSOM PICNIC MUFFINS CUPCAKE KITCHEN HOLIDAY CHICKEN MONKEYS DONKEYS ZEBRAS GIRAFFE TURKEYS BUTTONS CRAYONS COWBOYS PIRATES MERMAID PEACOCK PENGUIN ROCKETS POCKETS JACKETS SWEATER MITTENS SCARLET HELMETS WELCOME YELLING LAUGHED PEANUTS FLIGHTS HEIGHTS SKATING DRAWING DRIVING WRITING READING OATMEAL PANCAKE WAFFLES POPCORN LEMONADE LIMEADE FAUCETS STAPLER BICYCLE BLANKET PILLOWS WINDOWS GARDENS FIREFLY FIREFLY BUBBLES CLOWNS CIRCUS JUGGLER TROMBONE VIOLINS PAINTER PICTURE RAILWAY SAILING SAILORS SEASIDE SEASALT SHOWERS SEASONS PLANETS LETTERS PLAYERS PRAYERS FLORIST CHARITY PERFUME MASCOTS PLEASED PLUMBER HATCHED GLIDING GROWING GLOWING CLIMATE FANTASY COMPASS MEETING PAINTED POINTED HOPPING STREETS DEPARTS CRUISES CAPTAIN IMAGINE HOBBIES VICTORY LIBERTY CITIZEN CABINET COLLECT EXHIBIT VISIBLE HEALING STUDIOS ROLLING CRYSTAL COMFORT ACHIEVE AMAZING FEELING BEDROOM COMPACT MATCHES ENGINES EXPLAIN ORGANIC LEISURE LEARNED CONCERT DELIVER CONFIRM REPLACE EPISODE PLANNED GOURMET CONTEST CHAMBER ROMANCE BARGAIN HUNTING WRITERS CHOICES ANTIQUE TRAILER HUNDRED STRANGE DOCTORS MASSAGE MONSTER CRUISES CAPTAIN LANTERN CANDLES WONDERS'.split(/\s+/));

function tooClose(words) {
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i];
      const b = words[j];
      if (a.slice(0, 5) === b.slice(0, 5)) return true;
    }
  }
  return false;
}

function scoreWord(word) {
  if (BAN.has(word)) return -30;
  if (CHEER.has(word)) return 8;
  if (word.endsWith('ING') || word.endsWith('ED')) return 1;
  return 3;
}

function main() {
  const spines = JSON.parse(readFileSync(join(midiDir, 'out', 'spines.json'), 'utf8')).spines;
  const ranked = spines
    .map((words) => {
      const key = words.slice().sort().join(' ');
      const force = FORCE.some((hint) => hint.split(' ').every((word) => words.includes(word)));
      const score = words.reduce((sum, word) => sum + scoreWord(word), 0) + (force ? 40 : 0);
      return { words, score, key, force };
    })
    .filter((item) => item.words.every((word) => !BAN.has(word)) && !tooClose(item.words) && (item.score >= 10 || item.force))
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const chosen = [];
  const used = new Set();
  const byKey = new Map(spines.map((words) => [words.slice().sort().join(' '), words]));
  for (const line of LOCK) {
    const words = byKey.get(line.split(' ').sort().join(' '));
    if (!words) { console.log('MISSING LOCK', line); continue; }
    chosen.push({ words, score: 100, key: line, force: true });
    for (const word of words) used.add(word);
  }
  for (const item of ranked) {
    if (item.words.some((word) => used.has(word))) continue;
    chosen.push(item);
    for (const word of item.words) used.add(word);
    if (chosen.length >= 24) break;
  }
  if (chosen.length < 24) {
    const usedCount = new Map();
    for (const word of used) usedCount.set(word, 1);
    for (const item of ranked) {
      if (chosen.some((picked) => picked.key === item.key)) continue;
      if (item.words.some((word) => (usedCount.get(word) ?? 0) >= 2)) continue;
      chosen.push(item);
      for (const word of item.words) usedCount.set(word, (usedCount.get(word) ?? 0) + 1);
      if (chosen.length >= 24) break;
    }
  }
  console.log('candidates', ranked.length, 'picked', chosen.length);
  chosen.forEach((item, i) => console.log(String(i + 1).padStart(2, '0'), item.score, item.words.slice().sort().join(' ')));
  mkdirSync(join(midiDir, 'out'), { recursive: true });
  writeFileSync(join(midiDir, 'out', 'chosen-spines.json'), JSON.stringify(chosen.map((item) => item.words), null, 2));
}

main();
