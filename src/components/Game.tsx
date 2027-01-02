import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Achievement,
  CategoryId,
  Cell,
  ChallengeParams,
  GameMode,
  GameRecord,
  PlacedWord,
  Puzzle,
  PuzzleOptions,
  Settings,
} from '../types';
import { generatePuzzle, getDailySeed } from '../lib/puzzleGenerator';
import { generateDailyPuzzle, getDailyPuzzleConfig } from '../lib/dailyPuzzle';
import { formatTime } from '../lib/gameLogic';
import { getCategory } from '../lib/wordLists';
import { todayString } from '../lib/rng';
import {
  playCompleteSound,
  playHintSound,
  playLastWordSound,
  playMilestoneSound,
  triggerHaptic,
} from '../lib/feedback';
import { getPuzzleOptions, getEffectiveGridSettings } from '../lib/difficulty';
import {
  formatCountdown,
  getDailyCategory,
  getDailyNumber,
  getTomorrowDateString,
  msUntilNextLocalMidnight,
} from '../lib/daily';
import { scoreLevelStars } from '../lib/packStars';
import { CATEGORY_THEMES } from '../lib/categoryThemes';
import { getWordFact, getGenericFact } from '../lib/facts';
import { getCompletionMessage, getWordFoundMessage, getBlitzEndMessage } from '../lib/microcopy';
import { copyToClipboard, generateChallengeUrl, generateShareText } from '../lib/share';
import { foundWordLengths } from '../lib/shareImage';
import type { ShareBoardSnapshot } from '../lib/shareImage';
import { getPack } from '../lib/packs';
import { trackEvent } from '../lib/plus/analytics';
import { getPackPlaySeed } from '../lib/packPlay';
import {
  clearInProgress,
  loadInProgress,
  makeProgressKey,
  saveInProgress,
} from '../lib/inProgress';
import { resolvePackLevelConfig } from '../lib/resolvePackLevel';
import { dismissSwipeHint, isSwipeHintDismissed, shouldShowSwipeHint } from '../lib/swipeHint';
import { isCuratedPack } from '../lib/curatedPacks';
import { displayWord } from '../lib/wordDisplay';
import { CategoryIcon, IconBack, IconHint, IconMute, IconPack, IconShuffle, IconSound, IconSpark } from './Icons';
import { Grid, getFoundColor, getFoundPattern } from './Grid';
import { WordList } from './WordList';
import { ShareCard } from './ShareCard';
import { ToastDock, type ToastItem } from './ToastDock';
import { GameComplete } from './GameComplete';
import { HowToButton, HowToPlay, useHowToIntro } from './HowToPlay';
import { GridSkeleton } from './GridSkeleton';
import type { InstallMode } from '../lib/install';

interface GameProps {
  category: CategoryId;
  settings: Settings;
  isDaily: boolean;
  dailyDate?: string | null;
  challenge?: ChallengeParams | null;
  packId?: string;
  packLevel?: number;
  packReplayRound?: number;
  onBack: () => void;
  onComplete: (record: GameRecord) => void;
  onWordFound: () => void;
  onHintUsed?: () => void;
  onToggleFavorite: (word: string) => void;
  favoriteWords: string[];
  blitzHighScore: number;
  dailyStreak: number;
  bestStreak?: number;
  totalPuzzlesCompleted: number;
  /** Recently seen words. Skip for free play / packs so boards feel fresh. */
  recentWords?: string[];
  newAchievement?: Achievement | null;
  showInstallNudge?: boolean;
  installMode?: InstallMode | null;
  onInstall?: () => void;
  onDismissInstall?: () => void;
  onToggleLight?: (light: boolean) => void;
  onToggleMute?: () => void;
  initialLayoutKey?: number;
  /** After complete: next pack level, new free-play layout, or exit daily. */
  onContinueNext: () => void;
  onMainMenu: () => void;
  continueGoesHome?: boolean;
  hasNextPackLevel?: boolean;
  offerPlus?: boolean;
  onOpenPlus?: () => void;
  onPlayAnother?: () => void;
  onTryArchive?: () => void;
}

const BLITZ_DURATION_MS = 60000;
const UNDO_DELAY_MS = 2500;

const MODE_LABELS: Record<GameMode, string> = {
  relaxed: 'Relaxed',
  timed: 'Timed',
  daily: 'Daily',
  blitz: 'Blitz',
  zen: 'Zen',
  coop: 'Co-op',
};

export function Game({
  category,
  settings,
  isDaily,
  dailyDate: dailyDateProp,
  challenge,
  packId,
  packLevel,
  packReplayRound = 0,
  onBack,
  onComplete,
  onWordFound,
  onHintUsed,
  onToggleFavorite,
  favoriteWords,
  blitzHighScore,
  dailyStreak,
  bestStreak = 0,
  totalPuzzlesCompleted,
  recentWords = [],
  newAchievement,
  showInstallNudge,
  installMode,
  onInstall,
  onDismissInstall,
  initialLayoutKey = 0,
  onContinueNext,
  onMainMenu,
  continueGoesHome = true,
  hasNextPackLevel = false,
  onToggleMute,
  offerPlus = false,
  onOpenPlus,
  onPlayAnother,
  onTryArchive,
}: GameProps) {
  const isPack = packId != null && packLevel != null;
  const pack = isPack ? getPack(packId) : undefined;
  const theme = CATEGORY_THEMES[category];

  const mode: GameMode = isDaily ? 'daily' : isPack ? 'relaxed' : settings.gameMode;
  const isBlitz = mode === 'blitz';
  const isZen = mode === 'zen';
  const isCoop = mode === 'coop';
  const [layoutKey, setLayoutKey] = useState(initialLayoutKey);
  const sessionSalt = useRef(`${Date.now()}-${Math.random()}`);

  const canShuffle = !isDaily && !challenge;

  const dailyDate = dailyDateProp || todayString();

  const progressKey = makeProgressKey({
    category,
    isDaily,
    dailyDate,
    packId,
    packLevel,
    packReplayRound,
    challengeSeed: challenge?.seed,
  });
  const [savedProgress] = useState(() => loadInProgress(progressKey));

  const computedSeed = useMemo(() => {
    if (isDaily) return getDailySeed(dailyDate);
    if (challenge?.seed) return challenge.seed;
    if (isPack) {
      return getPackPlaySeed(packId!, packLevel!, packReplayRound, layoutKey);
    }
    return `${category}-${sessionSalt.current}-layout-${layoutKey}`;
  }, [category, isDaily, dailyDate, challenge, isPack, packId, packLevel, packReplayRound, layoutKey]);

  const seed = useMemo(() => {
    if (!savedProgress?.seed) return computedSeed;
    if (isDaily || isPack || challenge) {
      return savedProgress.seed === computedSeed ? savedProgress.seed : computedSeed;
    }
    if (layoutKey !== initialLayoutKey) return computedSeed;
    return savedProgress.seed;
  }, [savedProgress, computedSeed, isDaily, isPack, challenge, layoutKey, initialLayoutKey]);

  const resumeActive =
    !!savedProgress &&
    savedProgress.seed === seed &&
    (savedProgress.found.length > 0 || savedProgress.hintUsed || savedProgress.revealed === true);

  const packLevelConfig = useMemo(() => {
    if (isPack && packId != null && packLevel != null) {
      return resolvePackLevelConfig(packId, packLevel);
    }
    return null;
  }, [isPack, packId, packLevel]);

  const { gridSize, wordCount } = useMemo(() => {
    if (isDaily) {
      const dailyConfig = getDailyPuzzleConfig(dailyDate);
      return { gridSize: dailyConfig.gridSize, wordCount: dailyConfig.wordCount };
    }
    if (challenge?.gridSize && challenge?.wordCount) {
      return { gridSize: challenge.gridSize, wordCount: challenge.wordCount };
    }
    if (packLevelConfig) {
      return { gridSize: packLevelConfig.gridSize, wordCount: packLevelConfig.wordCount };
    }
    return getEffectiveGridSettings(settings);
  }, [isDaily, dailyDate, challenge, settings, packLevelConfig]);

  const puzzleOptions: PuzzleOptions = useMemo(() => {
    if (isDaily) return getDailyPuzzleConfig(dailyDate).options;
    if (
      challenge &&
      challenge.minWordLength != null &&
      challenge.maxWordLength != null
    ) {
      return {
        allowBackwards: challenge.allowBackwards ?? false,
        minWordLength: challenge.minWordLength,
        maxWordLength: Math.min(challenge.maxWordLength, gridSize),
      };
    }
    if (packLevelConfig) return packLevelConfig.options;
    return getPuzzleOptions(settings, gridSize);
  }, [isDaily, dailyDate, challenge, packLevelConfig, settings, gridSize]);

  // Daily / challenge boards stay shared. Never filter by local history.
  const excludeWords = useMemo(
    () => (isDaily || challenge || isCuratedPack(packId) ? [] : recentWords),
    [isDaily, challenge, packId, recentWords],
  );

  const puzzle: Puzzle = useMemo(
    () =>
      isDaily
        ? generateDailyPuzzle(dailyDate)
        : generatePuzzle(
            category,
            gridSize,
            wordCount,
            seed,
            puzzleOptions,
            0,
            packLevelConfig?.wordPool,
            excludeWords,
          ),
    [isDaily, dailyDate, category, gridSize, wordCount, seed, puzzleOptions, packLevelConfig?.wordPool, excludeWords],
  );

  const soundSettings = useMemo(
    () => ({ sound: settings.sound, soundPack: settings.soundPack }),
    [settings.sound, settings.soundPack],
  );

  const [foundWords, setFoundWords] = useState<Map<string, string>>(() => {
    const next = new Map<string, string>();
    if (!resumeActive || !savedProgress) return next;
    for (const item of savedProgress.found) next.set(item.word, item.color);
    return next;
  });
  const [foundPatterns, setFoundPatterns] = useState<Map<string, number>>(() => {
    const next = new Map<string, number>();
    if (!resumeActive || !savedProgress) return next;
    for (const item of savedProgress.found) next.set(item.word, item.pattern);
    return next;
  });
  const [wrongAttempts, setWrongAttempts] = useState(() =>
    resumeActive && savedProgress ? savedProgress.wrongAttempts : 0,
  );
  const [elapsed, setElapsed] = useState(() =>
    resumeActive && savedProgress ? savedProgress.elapsedMs : 0,
  );
  const [blitzRemaining, setBlitzRemaining] = useState(() =>
    resumeActive && savedProgress?.blitzRemainingMs != null
      ? savedProgress.blitzRemainingMs
      : BLITZ_DURATION_MS,
  );
  const [completed, setCompleted] = useState(false);
  const [progressSweep, setProgressSweep] = useState(false);
  const [lastFound, setLastFound] = useState<string | null>(null);
  const [wordFact, setWordFact] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [coopPlayer, setCoopPlayer] = useState(1);
  const [completionMsg, setCompletionMsg] = useState('');
  const [hintCell, setHintCell] = useState<Cell | null>(null);
  const [hintWord, setHintWord] = useState<string | null>(() =>
    resumeActive && savedProgress ? savedProgress.hintWord : null,
  );
  const [hintUsed, setHintUsed] = useState(() =>
    resumeActive && savedProgress ? savedProgress.hintUsed === true : false,
  );
  const [puzzleRevealed, setPuzzleRevealed] = useState(() =>
    resumeActive && savedProgress ? savedProgress.revealed === true : false,
  );
  const [swipeHintDismissed, setSwipeHintDismissed] = useState(() => isSwipeHintDismissed());
  const [showUndo, setShowUndo] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [gridReady, setGridReady] = useState(false);
  const help = useHowToIntro('word-search');
  const helpPauseRef = useRef<number | null>(null);
  const [pulseCells, setPulseCells] = useState<Cell[]>([]);
  const pulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTime = useRef(
    resumeActive && savedProgress ? Date.now() - savedProgress.elapsedMs : Date.now(),
  );
  const finishingRef = useRef(false);
  const blitzEnded = useRef(false);
  const foundCountRef = useRef(0);
  const undoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWrongRef = useRef(false);
  const wrongAttemptsRef = useRef(0);
  const finalTimeRef = useRef(0);

  foundCountRef.current = foundWords.size;
  wrongAttemptsRef.current = wrongAttempts;
  const foundWordsRef = useRef(foundWords);
  const foundPatternsRef = useRef(foundPatterns);
  if (foundWords.size === 0 || foundWords.size >= foundWordsRef.current.size) {
    foundWordsRef.current = foundWords;
    foundPatternsRef.current = foundPatterns;
  }

  useEffect(() => {
    const mq = window.matchMedia('(orientation: landscape) and (max-height: 520px)');
    const update = () => setIsLandscape(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    setGridReady(false);
    const id = requestAnimationFrame(() => setGridReady(true));
    return () => cancelAnimationFrame(id);
  }, [seed, category, gridSize, wordCount]);

  useEffect(() => {
    return () => {
      if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
      if (pulseTimeoutRef.current) clearTimeout(pulseTimeoutRef.current);
    };
  }, []);

  const handleWordTap = useCallback((word: PlacedWord) => {
    if (foundWords.has(word.word)) return;
    if (pulseTimeoutRef.current) clearTimeout(pulseTimeoutRef.current);
    setPulseCells(word.cells[0] ? [word.cells[0]] : []);
    pulseTimeoutRef.current = setTimeout(() => {
      setPulseCells([]);
      pulseTimeoutRef.current = null;
    }, 1800);
  }, [foundWords]);

  const resetPuzzleState = useCallback(() => {
    if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
    undoTimeoutRef.current = null;
    pendingWrongRef.current = false;
    setCompleted(false);
    setFoundWords(new Map());
    setFoundPatterns(new Map());
    setWrongAttempts(0);
    setHintUsed(false);
    setPuzzleRevealed(false);
    setHintCell(null);
    setHintWord(null);
    setShowUndo(false);
    setLastFound(null);
    setWordFact(null);
    setPulseCells([]);
    setElapsed(0);
    setBlitzRemaining(BLITZ_DURATION_MS);
    startTime.current = Date.now();
    blitzEnded.current = false;
    finishingRef.current = false;
  }, []);

  const persistProgress = useCallback(() => {
    const savedFound = foundWordsRef.current;
    const savedPatterns = foundPatternsRef.current;
    if (completed || finishingRef.current || savedFound.size === 0) return;
    if (!isBlitz && savedFound.size >= puzzle.words.length && puzzle.words.length > 0) return;
    saveInProgress({
      key: progressKey,
      seed,
      category,
      isDaily,
      dailyDate: isDaily ? dailyDate : undefined,
      packId,
      packLevel,
      packReplayRound,
      challengeSeed: challenge?.seed,
      found: [...savedFound.entries()].map(([word, color]) => ({
        word,
        color,
        pattern: savedPatterns.get(word) ?? 0,
      })),
      hintUsed,
      revealed: puzzleRevealed,
      hintWord,
      wrongAttempts,
      elapsedMs: isBlitz ? BLITZ_DURATION_MS - blitzRemaining : Date.now() - startTime.current,
      blitzRemainingMs: isBlitz ? blitzRemaining : undefined,
      startedAt: startTime.current,
      savedAt: Date.now(),
    });
  }, [
    completed,
    progressKey,
    seed,
    category,
    isDaily,
    dailyDate,
    packId,
    packLevel,
    packReplayRound,
    challenge?.seed,
    hintUsed,
    puzzleRevealed,
    hintWord,
    wrongAttempts,
    isBlitz,
    blitzRemaining,
    puzzle.words.length,
  ]);

  const persistRef = useRef(persistProgress);
  persistRef.current = persistProgress;

  useEffect(() => {
    persistRef.current();
  }, [foundWords, hintUsed, puzzleRevealed, wrongAttempts, completed]);

  useEffect(() => {
    const id = window.setInterval(() => persistRef.current(), 2000);
    const saveSoon = () => {
      queueMicrotask(() => persistRef.current());
    };
    window.addEventListener('pagehide', saveSoon);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', saveSoon);
      persistRef.current();
    };
  }, []);

  useEffect(() => {
    const allowed = new Set(puzzle.words.map((w) => w.word));
    setFoundWords((prev) => {
      const next = new Map([...prev].filter(([word]) => allowed.has(word)));
      return next.size === prev.size ? prev : next;
    });
    setFoundPatterns((prev) => {
      const next = new Map([...prev].filter(([word]) => allowed.has(word)));
      return next.size === prev.size ? prev : next;
    });
    if (resumeActive && savedProgress && savedProgress.found.length >= puzzle.words.length && puzzle.words.length > 0) {
      clearInProgress(progressKey);
    }
  }, [puzzle, resumeActive, savedProgress, progressKey]);

  useEffect(() => {
    if (!resumeActive || !hintWord) return;
    const placed = puzzle.words.find((w) => w.word === hintWord);
    if (placed) setHintCell(placed.cells[0] ?? null);
  }, [resumeActive, hintWord, puzzle.words]);

  const handleNewLayout = useCallback(() => {
    if (!canShuffle) return;
    clearInProgress(progressKey);
    setLayoutKey((k) => k + 1);
    resetPuzzleState();
  }, [canShuffle, progressKey, resetPuzzleState]);

  const finishGame = useCallback(
    (wordsFoundCount: number) => {
      finishingRef.current = true;
      clearInProgress(progressKey);
      // Commit any pending miss so flawless / stats stay consistent
      let misses = wrongAttemptsRef.current;
      if (pendingWrongRef.current) {
        misses += 1;
        pendingWrongRef.current = false;
        if (undoTimeoutRef.current) {
          clearTimeout(undoTimeoutRef.current);
          undoTimeoutRef.current = null;
        }
        setWrongAttempts(misses);
        setShowUndo(false);
      }

      const timeMs = isBlitz ? BLITZ_DURATION_MS : Math.max(0, Date.now() - startTime.current);
      finalTimeRef.current = timeMs;
      setElapsed(timeMs);
      setProgressSweep(true);
      setTimeout(() => {
        setCompleted(true);
        setProgressSweep(false);
      }, 450);
      setCompletionMsg(
        isBlitz
          ? getBlitzEndMessage(wordsFoundCount, blitzHighScore)
          : getCompletionMessage(misses, timeMs),
      );
      playCompleteSound(soundSettings, wordsFoundCount);

      const wordsPlayed = isBlitz
        ? [...foundWords.keys()]
        : puzzle.words.map((w) => w.word);
      const record: GameRecord = {
        id: `${Date.now()}`,
        category,
        mode,
        gridSize,
        wordCount: isBlitz ? wordsFoundCount : puzzle.words.length,
        wordsFound: wordsFoundCount,
        wordsPlayed,
        timeMs,
        wrongAttempts: misses,
        completedAt: Date.now(),
        isDaily,
        wordLengths: wordsPlayed.map((w) => w.length),
        ...(isDaily ? { dailyDate } : {}),
        ...(isPack ? { packId, packLevel } : {}),
        ...(hintUsed ? { usedHint: true } : {}),
        ...(puzzleRevealed ? { revealed: true } : {}),
      };
      onComplete(record);
      if (isDaily) {
        trackEvent('daily_complete', { date: dailyDate ?? '' });
      }
    },
    [
      isBlitz,
      blitzHighScore,
      soundSettings,
      gridSize,
      category,
      mode,
      puzzle.words,
      foundWords,
      isDaily,
      dailyDate,
      isPack,
      packId,
      packLevel,
      hintUsed,
      puzzleRevealed,
      onComplete,
      progressKey,
    ],
  );

  // Track elapsed for all non-blitz modes (used on completion screen & timed HUD)
  useEffect(() => {
    if (help.open) {
      if (helpPauseRef.current == null) helpPauseRef.current = Date.now();
      return;
    }
    if (helpPauseRef.current != null) {
      startTime.current += Date.now() - helpPauseRef.current;
      helpPauseRef.current = null;
      if (!isBlitz) setElapsed(Date.now() - startTime.current);
    }
  }, [help.open, isBlitz]);

  useEffect(() => {
    if (completed || isBlitz || help.open) return;
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime.current);
    }, 100);
    return () => clearInterval(interval);
  }, [completed, isBlitz, help.open]);

  useEffect(() => {
    if (!isBlitz || completed || help.open) return;
    const interval = setInterval(() => {
      const rem = BLITZ_DURATION_MS - (Date.now() - startTime.current);
      setBlitzRemaining(Math.max(0, rem));
      if (rem <= 0 && !blitzEnded.current) {
        blitzEnded.current = true;
        finishGame(foundCountRef.current);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [isBlitz, completed, finishGame, help.open]);

  const handleWordFound = useCallback(
    (word: PlacedWord) => {
      if (foundWordsRef.current.has(word.word)) return;

      const color = getFoundColor(foundWordsRef.current.size, category);
      const pattern = getFoundPattern(foundWordsRef.current.size);
      const next = new Map(foundWordsRef.current);
      const nextPatterns = new Map(foundPatternsRef.current);
      next.set(word.word, color);
      nextPatterns.set(word.word, pattern);
      foundWordsRef.current = next;
      foundPatternsRef.current = nextPatterns;
      setFoundWords(next);
      setFoundPatterns(nextPatterns);
      setLastFound(word.word);
      onWordFound();

      const total = puzzle.words.length;
      const foundCount = next.size;
      const half = Math.floor(total / 2);
      if (!isBlitz && foundCount === half && half > 0) {
        playMilestoneSound(soundSettings);
        setWordFact(`Halfway · ${total - foundCount} to go`);
        setTimeout(() => setWordFact(null), 2200);
      }
      if (!isBlitz && foundCount === total - 1 && total > 1) {
        playMilestoneSound(soundSettings);
        setWordFact('One word left!');
        setTimeout(() => setWordFact(null), 2200);
      }
      if (!isBlitz && foundCount === total) {
        playLastWordSound(soundSettings);
        triggerHaptic(settings.haptics, 'success');
      }

      if (hintWord === word.word || (hintCell && cellMatchesHint(word, hintCell))) {
        setHintCell(null);
        setHintWord(null);
      }

      if (isCoop) setCoopPlayer((p) => (p === 1 ? 2 : 1));

      if (settings.showFacts && foundCount !== half && foundCount !== total - 1) {
        const fact = getWordFact(word.word) ?? getGenericFact(category);
        setWordFact(fact);
        setTimeout(() => setWordFact(null), 3500);
      }

      setTimeout(() => setLastFound(null), 1400);

      if (!isBlitz && foundCount === total) {
        finishGame(total);
      }
    },
    [
      hintCell,
      hintWord,
      puzzle.words.length,
      onWordFound,
      isCoop,
      settings.showFacts,
      settings.haptics,
      soundSettings,
      category,
      isBlitz,
      finishGame,
    ],
  );

  const handleWrong = useCallback(() => {
    // Only one pending miss at a time; committed misses counted only at game end
    if (pendingWrongRef.current) return;
    pendingWrongRef.current = true;
    setShowUndo(true);

    undoTimeoutRef.current = setTimeout(() => {
      setWrongAttempts((w) => {
        const next = w + 1;
        wrongAttemptsRef.current = next;
        return next;
      });
      setShowUndo(false);
      pendingWrongRef.current = false;
      undoTimeoutRef.current = null;
    }, UNDO_DELAY_MS);
  }, []);

  const handleUndo = useCallback(() => {
    if (undoTimeoutRef.current) {
      clearTimeout(undoTimeoutRef.current);
      undoTimeoutRef.current = null;
    }
    setShowUndo(false);
    pendingWrongRef.current = false;
  }, []);

  const useHint = useCallback(() => {
    if (hintUsed || completed) return;
    const unfound = puzzle.words.filter((w) => !foundWords.has(w.word));
    if (unfound.length === 0) return;
    const pick = unfound[Math.floor(Math.random() * unfound.length)];
    // Light hint: flash the first letter only. This does not reveal the word.
    setHintCell(pick.cells[0]);
    setHintWord(pick.word);
    setHintUsed(true);
    playHintSound(soundSettings);
    onHintUsed?.();
  }, [hintUsed, completed, puzzle.words, foundWords, soundSettings, onHintUsed]);

  const cat = getCategory(category);
  const progress = (foundWords.size / puzzle.words.length) * 100;

  const headerTitle = isDaily
    ? `Daily #${getDailyNumber(dailyDate)}`
    : isPack && pack
      ? pack.name
      : cat.name;

  const headerSub = isPack && pack
    ? packReplayRound > 0
      ? `Replay · Level ${packLevel! + 1}/${pack.puzzleCount}`
      : `Level ${packLevel! + 1}/${pack.puzzleCount}`
    : isDaily && dailyDate !== todayString()
      ? 'Archive puzzle'
      : null;

  const toasts: ToastItem[] = [];
  if (showUndo) {
    toasts.push({
      id: 'undo',
      priority: 'undo',
      content: (
        <span className="toast-miss-text">
          <strong>Not in this puzzle</strong>
          <span className="toast-miss-sub">Undo and it won&apos;t count.</span>
        </span>
      ),
      action: { label: 'Undo', onClick: handleUndo },
    });
  }
  if (lastFound) {
    toasts.push({
      id: `found-${lastFound}`,
      priority: 'found',
      content: (
        <>
          <IconSpark size={14} className="toast-spark-icon" />
          {getWordFoundMessage(lastFound)} <strong>{displayWord(lastFound)}</strong>
        </>
      ),
    });
  }

  const modeLabel = isPack
    ? 'Pack'
    : isDaily
      ? `${MODE_LABELS[mode]} · ${getDailyPuzzleConfig(dailyDate).difficultyLabel}`
      : MODE_LABELS[mode];
  const coopSuffix = isCoop ? ` · P${coopPlayer}` : '';

  const wordsLeft = puzzle.words.length - foundWords.size;
  const showThumbBar = settings.oneHandMode;
  const shareSnapshot: ShareBoardSnapshot = {
    grid: puzzle.grid,
    categoryLabel: cat.name,
    found: [...foundWords.entries()].flatMap(([word, color]) => {
      const placed = puzzle.words.find((p) => p.word === word);
      return placed ? [{ word, color, cells: placed.cells }] : [];
    }),
  };

  return (
    <div
      className={[
        'screen',
        'game-screen',
        `cat-world-${category}`,
        isLandscape && 'landscape-layout',
        isZen && 'zen-mode',
        settings.oneHandMode && 'one-hand-mode',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--cat-tint': theme.tint, '--cat-bar': theme.bar, '--cat-accent': theme.accent } as React.CSSProperties}
      {...(help.open ? { inert: '' as const } : {})}
    >
      <div className="game-cat-bar" aria-hidden="true" />

      <header className="game-header-compact panel-card">
        <button className="btn-icon-only" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <div className="game-header-center">
          <span className="game-category" title={headerTitle}>
            <span className="game-cat-icon">
              {isPack && pack ? <IconPack size={18} /> : <CategoryIcon id={category} size={18} />}
            </span>
            <span className="game-category-text">
              <span className="game-category-name">{headerTitle}</span>
              {headerSub && <span className="game-category-sub">{headerSub}</span>}
            </span>
          </span>
          <div className="game-header-chips">
            <span className="game-chip mode-chip">{modeLabel}{coopSuffix}</span>
            {layoutKey > 0 && canShuffle && (
              <span className="game-chip shuffle-chip">New layout</span>
            )}
            <span className="game-chip count-chip">{foundWords.size}/{puzzle.words.length}</span>
          </div>
        </div>
        <div className="game-header-actions">
          <HowToButton open={help.open} onClick={help.show} buttonRef={help.buttonRef} />
          {onToggleMute && (
            <button
              className="btn-icon-only btn-mute"
              onClick={onToggleMute}
              aria-label={settings.sound && settings.soundPack !== 'off' ? 'Mute sound' : 'Unmute sound'}
              title={settings.sound && settings.soundPack !== 'off' ? 'Mute' : 'Unmute'}
            >
              {settings.sound && settings.soundPack !== 'off' ? <IconSound size={18} /> : <IconMute size={18} />}
            </button>
          )}
          {canShuffle && (
            <button
              className="btn-icon-only btn-shuffle"
              onClick={handleNewLayout}
              disabled={completed}
              aria-label="New layout"
              title="New layout, same theme, fresh puzzle"
            >
              <IconShuffle size={18} />
            </button>
          )}
          <button
            className={`btn-hint-v2 ${hintUsed ? 'used' : ''}`}
            onClick={useHint}
            disabled={hintUsed || completed}
            aria-label="Use hint"
            title={hintUsed ? 'Hint used' : 'Reveal first letter of a word'}
          >
            <span className="hint-ring" />
            <IconHint size={18} />
            {!hintUsed && <span className="hint-label">1</span>}
          </button>
        </div>
      </header>

      <div className={`game-progress-wrap ${progressSweep ? 'sweep' : ''}`} aria-hidden="true">
        <div className="game-progress-bar">
          <div className="game-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="game-progress-segments">
          {puzzle.words.map((_, i) => (
            <span key={i} className={`progress-seg ${i < foundWords.size ? 'filled' : ''}`} />
          ))}
        </div>
      </div>

      {isBlitz && (
        <div className="game-timer-bar blitz-bar">
          <span className="game-timer blitz-timer">{formatTime(blitzRemaining)}</span>
          <span className="blitz-score">Found: {foundWords.size} · Best: {blitzHighScore}</span>
        </div>
      )}

      {mode === 'timed' && (
        <div className="game-timer-bar">
          <span className="game-timer">{formatTime(elapsed)}</span>
        </div>
      )}

      {isZen && !completed && (
        <div className="zen-hud" aria-live="polite">
          {wordsLeft === 0 ? 'All found' : `${wordsLeft} left`}
        </div>
      )}

      {totalPuzzlesCompleted === 0 && !swipeHintDismissed && !completed && (
        <div className="swipe-hint-slot">
          {shouldShowSwipeHint({
            totalPuzzlesCompleted,
            foundCount: foundWords.size,
            completed,
            dismissed: swipeHintDismissed,
          }) && (
            <div className="swipe-hint panel-card" role="status">
              <p>Drag a straight line through a listed word.</p>
              <button
                type="button"
                className="swipe-hint-dismiss"
                onClick={() => {
                  dismissSwipeHint();
                  setSwipeHintDismissed(true);
                }}
              >
                Got it
              </button>
            </div>
          )}
        </div>
      )}

      <div className="game-play-area">
        <div className="game-board-column">
          <div className={`game-board-wrap ${lastFound ? 'is-found-pulse' : ''}`}>
            {!gridReady ? (
              <GridSkeleton size={gridSize} />
            ) : (
              <Grid
                grid={puzzle.grid}
                placedWords={puzzle.words}
                foundWords={foundWords}
                foundPatterns={foundPatterns}
                settings={settings}
                category={category}
                hintCell={hintCell}
                pulseCells={pulseCells}
                onWordFound={handleWordFound}
                onWrongAttempt={handleWrong}
              />
            )}
          </div>
          <div className="game-message-slot">
            <ToastDock toasts={toasts} variant="inline" />
            {settings.showFacts && !(toasts.length > 0) && wordFact && (
              <p className="game-fact-caption has-fact">
                <span className="fact-label">Did you know?</span> {wordFact}
              </p>
            )}
          </div>
        </div>

        <WordList
          words={puzzle.words}
          foundWords={foundWords}
          settings={settings}
          zenMode={isZen}
          hintWord={hintWord}
          favoriteWords={favoriteWords}
          onToggleFavorite={onToggleFavorite}
          onWordTap={handleWordTap}
        />
      </div>

      {showThumbBar && (
        <div className="game-thumb-bar">
          {canShuffle && (
            <button
              className="btn-icon-only btn-shuffle"
              onClick={handleNewLayout}
              disabled={completed}
              aria-label="New layout"
            >
              <IconShuffle size={18} />
              <span>Shuffle</span>
            </button>
          )}
          <button
            className={`btn-hint-v2 ${hintUsed ? 'used' : ''}`}
            onClick={useHint}
            disabled={hintUsed || completed}
            aria-label="Use hint"
          >
            <span className="hint-ring" />
            <IconHint size={18} />
            <span>{hintUsed ? 'Used' : 'Hint'}</span>
          </button>
        </div>
      )}

      {completed && (
        <GameComplete
          isBlitz={isBlitz}
          completionMsg={completionMsg}
          elapsedMs={elapsed}
          wordsFound={foundWords.size}
          wrongAttempts={wrongAttempts}
          isPerfect={wrongAttempts === 0 && !isBlitz}
          newAchievement={puzzleRevealed ? null : newAchievement}
          revealed={puzzleRevealed}
          isDaily={isDaily}
          isPack={isPack}
          category={category}
          confettiColors={theme.foundColors}
          reduceMotion={settings.reduceMotion}
          modeLabel={modeLabel}
          showInstallNudge={
            showInstallNudge &&
            totalPuzzlesCompleted <= 1 &&
            !isBlitz
          }
          installMode={installMode}
          onInstall={onInstall}
          onDismissInstall={onDismissInstall}
          onShare={() => setShowShare(true)}
          onCopyResult={async () => {
            const record: GameRecord = {
              id: '',
              category,
              mode,
              gridSize,
              wordCount: puzzle.words.length,
              timeMs: finalTimeRef.current || elapsed,
              wrongAttempts: wrongAttemptsRef.current,
              completedAt: Date.now(),
              isDaily,
              dailyDate: isDaily ? dailyDate : undefined,
              wordLengths: puzzle.words.map((w) => w.word.length),
            };
            const text = generateShareText(
              record,
              isDaily ? getDailyNumber(dailyDate) : undefined,
              {
                streak: isDaily ? dailyStreak : 0,
                wordLengths: foundWordLengths(shareSnapshot),
              },
            );
            await copyToClipboard(text);
          }}
          bestStreak={bestStreak}
          hasNextPackLevel={isPack && hasNextPackLevel}
          starsEarned={
            isPack
              ? scoreLevelStars({ wrongAttempts, usedHint: hintUsed || puzzleRevealed })
              : 0
          }
          dailyStreak={dailyStreak}
          tomorrowLabel={
            isDaily
              ? getCategory(getDailyCategory(getTomorrowDateString(dailyDate))).name
              : undefined
          }
          nextDailyIn={isDaily ? formatCountdown(msUntilNextLocalMidnight()) : undefined}
          onCopyChallenge={
            !isDaily && !isPack
              ? async () => {
                  const url = generateChallengeUrl(seed, category, {
                    gridSize,
                    wordCount: puzzle.words.length,
                    options: puzzleOptions,
                  });
                  await navigator.clipboard.writeText(url);
                }
              : undefined
          }
          onPlayAgain={canShuffle ? handleNewLayout : undefined}
          playAgainLabel="New layout"
          onPlayAnother={isDaily ? onPlayAnother : undefined}
          onTryArchive={isDaily ? onTryArchive : undefined}
          onContinue={onContinueNext}
          offerPlus={offerPlus}
          onOpenPlus={onOpenPlus}
          continueLabel={
            isPack
              ? hasNextPackLevel
                ? 'Next level'
                : 'Back to packs'
              : isDaily
                ? 'Done for today'
                : 'Next puzzle'
          }
          onMainMenu={onMainMenu}
          hideHomeLink={isDaily && continueGoesHome}
        />
      )}

      {showShare && (
        <ShareCard
          record={{
            id: '',
            category,
            mode,
            gridSize,
            wordCount: puzzle.words.length,
            timeMs: finalTimeRef.current || elapsed,
            wrongAttempts: wrongAttemptsRef.current,
            completedAt: Date.now(),
            isDaily,
            dailyDate: isDaily ? dailyDate : undefined,
            wordLengths: puzzle.words.map((w) => w.word.length),
          }}
          dailyNumber={isDaily ? getDailyNumber(dailyDate) : undefined}
          seed={seed}
          streak={isDaily ? dailyStreak : 0}
          challengeExtras={{
            gridSize,
            wordCount: puzzle.words.length,
            options: puzzleOptions,
          }}
          onClose={() => setShowShare(false)}
          snapshot={shareSnapshot}
        />
      )}
      {help.open && <HowToPlay game="word-search" onClose={help.close} />}
    </div>
  );
}

function cellMatchesHint(word: PlacedWord, hint: Cell): boolean {
  return word.cells.some((c) => c.row === hint.row && c.col === hint.col);
}
