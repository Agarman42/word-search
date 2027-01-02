export type CategoryId =
  | 'animals'
  | 'food'
  | 'sports'
  | 'movies'
  | 'geography'
  | 'kids'
  | 'holiday'
  | 'science'
  | 'music'
  | 'nature'
  | 'space'
  | 'books'
  | 'mythology'
  | 'history'
  | 'travel'
  | 'technology';

export type GameMode = 'relaxed' | 'timed' | 'daily' | 'blitz' | 'zen' | 'coop';

export type DifficultyPreset =
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert'
  | 'longform'
  | 'giant'
  | 'marathon'
  | 'custom';

export type WordLengthPreset = 'short' | 'mixed' | 'long' | 'epic';

export type MasteryTier = 'none' | 'bronze' | 'silver' | 'gold' | 'diamond';

export type SoundPack = 'classic' | 'minimal' | 'off';

export type BoardThemeId = 'classic' | 'forest' | 'ocean' | 'dusk' | 'ember';

export type Screen =
  | 'home'
  | 'games'
  | 'phrase'
  | 'crossword'
  | 'puzzles'
  | 'categories'
  | 'game'
  | 'settings'
  | 'stats'
  | 'achievements'
  | 'atlas'
  | 'weekly'
  | 'packs'
  | 'archive'
  | 'plus'
  | 'manage'
  | 'privacy'
  | 'terms';

export type PuzzleTab = 'categories' | 'packs' | 'atlas';

export interface Category {
  id: CategoryId;
  name: string;
  icon: string;
  description: string;
  color: string;
  atlasX: number;
  atlasY: number;
}

export interface Settings {
  gridSize: number;
  wordCount: number;
  gameMode: GameMode;
  difficultyPreset: DifficultyPreset;
  wordLengthPreset: WordLengthPreset;
  allowBackwards: boolean;
  haptics: boolean;
  sound: boolean;
  soundPack: SoundPack;
  reduceMotion: boolean;
  colorblindMode: boolean;
  highContrast: boolean;
  fontScale: number;
  oneHandMode: boolean;
  lightBackground: boolean;
  showFacts: boolean;
  boardTheme: BoardThemeId;
}

export interface PuzzleOptions {
  allowBackwards: boolean;
  minWordLength: number;
  maxWordLength: number;
}

export interface Cell {
  row: number;
  col: number;
}

export interface PlacedWord {
  word: string;
  cells: Cell[];
  direction: string;
}

export interface Puzzle {
  grid: string[][];
  words: PlacedWord[];
  category: CategoryId;
  seed: string;
  gridSize: number;
}

export interface GameRecord {
  id: string;
  category: CategoryId;
  mode: GameMode;
  gridSize: number;
  wordCount: number;
  timeMs: number;
  wrongAttempts: number;
  completedAt: number;
  isDaily: boolean;
  wordsFound?: number;
  /** Words that appeared on this board (for anti-repeat). */
  wordsPlayed?: string[];
  packId?: string;
  packLevel?: number;
  /** First-letter hint. Still a solve: keeps streak, personal best, and stats, and drops a star. */
  usedHint?: boolean;
  /** A whole word or the puzzle was revealed. Not a solve. */
  revealed?: boolean;
  /** Calendar date of the daily puzzle, including archive catch-up. */
  dailyDate?: string;
  /** Letter counts for a spoiler-free share grid. */
  wordLengths?: number[];
}

export interface DailyResult {
  timeMs: number;
  wrongAttempts: number;
  completedAt: number;
  wordLengths: number[];
  dailyNumber: number;
  /** Missing on older saves. False means the recorded solve did not use a hint. */
  usedHint?: boolean;
  /** Missing on older saves. A full reveal is not stored as a solve. */
  revealed?: boolean;
}

export interface Stats {
  totalPuzzlesCompleted: number;
  totalWordsFound: number;
  totalPlayTimeMs: number;
  totalWrongAttempts: number;
  bestTimes: Partial<Record<CategoryId | 'overall', number>>;
  categoryCompletions: Partial<Record<CategoryId, number>>;
  categoryMastery: Partial<Record<CategoryId, MasteryTier>>;
  dailyStreak: number;
  longestDailyStreak: number;
  lastDailyDate: string | null;
  /** 1 when a single missed day can still keep the streak. */
  streakFreezes: number;
  /** Consecutive daily finishes toward restoring a used freeze. */
  streakFreezeRestore: number;
  /** Date a freeze last saved the streak, if any. */
  lastStreakFreezeDate: string | null;
  completedDailyDates: string[];
  /** Finish times for solved dailies, keyed by local YYYY-MM-DD. */
  dailyResults?: Partial<Record<string, DailyResult>>;
  recentGames: GameRecord[];
  favoriteWords: string[];
  /** Recently seen puzzle words (most recent first), used to avoid immediate repeats. */
  recentWords: string[];
  blitzHighScore: number;
  weekWordsFound: number;
  weekStartDate: string | null;
  packProgress: Partial<Record<string, number>>;
  /** Incremented each time a finished pack is replayed, so the board is fresh. */
  packReplayRound?: Partial<Record<string, number>>;
  /** Best star rating (1 to 3) for each pack level. Missing on older saves. */
  packStars?: Partial<Record<string, number[]>>;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: number | null;
}

export interface AppState {
  settings: Settings;
  stats: Stats;
  achievements: Achievement[];
  /** Bumped when the save shape changes. Missing on older saves. */
  schemaVersion?: number;
}

export interface ChallengeParams {
  seed: string;
  category: CategoryId;
  /** Encoded so shared puzzles match for every player. */
  gridSize?: number;
  wordCount?: number;
  allowBackwards?: boolean;
  minWordLength?: number;
  maxWordLength?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  gridSize: 10,
  wordCount: 12,
  gameMode: 'relaxed',
  difficultyPreset: 'medium',
  wordLengthPreset: 'mixed',
  allowBackwards: false,
  haptics: true,
  sound: true,
  soundPack: 'classic',
  reduceMotion: false,
  colorblindMode: false,
  highContrast: false,
  fontScale: 1,
  oneHandMode: false,
  lightBackground: true,
  showFacts: true,
  boardTheme: 'classic',
};