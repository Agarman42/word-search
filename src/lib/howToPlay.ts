export type HowToGame = 'word-search' | 'phrase' | 'crossword';

export interface HowToRow {
  id: string;
  title: string;
  body: string;
}

export interface HowToContent {
  title: string;
  rows: HowToRow[];
}

const STORAGE_PREFIX = 'wordseek-howto-seen-v1:';

const memorySeen = new Set<HowToGame>();

export function howToStorageKey(game: HowToGame): string {
  return `${STORAGE_PREFIX}${game}`;
}

export function hasSeenHowTo(game: HowToGame): boolean {
  if (memorySeen.has(game)) return true;
  try {
    return globalThis.localStorage?.getItem(howToStorageKey(game)) === '1';
  } catch {
    return false;
  }
}

export function markHowToSeen(game: HowToGame): void {
  memorySeen.add(game);
  try {
    globalThis.localStorage?.setItem(howToStorageKey(game), '1');
  } catch {
    /* storage unavailable */
  }
}

export function resetHowToSeenForTests(): void {
  memorySeen.clear();
}

export const HOW_TO: Record<HowToGame, HowToContent> = {
  'word-search': {
    title: 'Word Search',
    rows: [
      {
        id: 'swipe',
        title: 'Swipe a line',
        body: 'Drag through letters in a straight line. Across, down, and diagonal all count.',
      },
      {
        id: 'list',
        title: 'Use the list',
        body: 'Tap a word to pulse it on the grid. Find every word to finish.',
      },
      {
        id: 'miss',
        title: 'Misses are fair',
        body: 'Dismiss a wrong swipe and it will not count. Misses never block a finish.',
      },
      {
        id: 'daily',
        title: 'Daily and streaks',
        body: 'A new daily arrives at midnight. A streak freeze covers one missed day.',
      },
      {
        id: 'hint',
        title: 'One hint',
        body: 'The hint shows the first letter of a word that is still hidden.',
      },
    ],
  },
  phrase: {
    title: 'Phrase Flip',
    rows: [
      {
        id: 'strikes',
        title: '5 strikes',
        body: 'A wrong letter costs one. The fifth strike ends the puzzle.',
      },
      {
        id: 'coins',
        title: '3 vowel coins',
        body: 'Each puzzle starts with 3. A coin flips every copy of that vowel and costs points. You cannot earn more.',
      },
      {
        id: 'consonants',
        title: 'Consonants are free',
        body: 'Call them at no cost. A missing letter is a strike. A missing vowel costs a coin too.',
      },
      {
        id: 'solve',
        title: 'Solve',
        body: 'Type the whole answer. Vowels in that guess are free. A wrong solve costs 1 strike, then you keep going.',
      },
      {
        id: 'score',
        title: 'Score',
        body: 'Higher when you call fewer letters, use fewer coins, and take fewer strikes.',
      },
      {
        id: 'trio',
        title: 'Trio',
        body: 'Three phrases in 3 minutes.',
      },
    ],
  },
  crossword: {
    title: 'Mini Crossword',
    rows: [
      {
        id: 'type',
        title: 'Type the answers',
        body: 'Type into the highlighted square. The cursor moves along the word.',
      },
      {
        id: 'clues',
        title: 'Move between clues',
        body: 'Use the arrows beside the clue, or tap the clue to switch across and down.',
      },
      {
        id: 'reveal',
        title: 'Check and reveal',
        body: 'Check marks mistakes. Reveal fills a letter, a word, or the grid. Two reveals are free. Plus removes the cap.',
      },
      {
        id: 'timer',
        title: 'Timer',
        body: 'The clock starts when you type. It pauses while this card is open.',
      },
      {
        id: 'sizes',
        title: 'Mini and Midi',
        body: 'The daily Mini is a free 5x5. Every Saturday, a bigger 7x7 Midi is free too.',
      },
      {
        id: 'archive',
        title: 'Archive',
        body: 'Today is free. Plus opens earlier puzzles and every 7x7 Midi.',
      },
    ],
  },
};
