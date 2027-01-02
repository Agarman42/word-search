import { useEffect, useRef, useState } from 'react';
import type { CategoryId, ChallengeParams, GameMode, PuzzleTab, Screen } from './types';
import { todayString } from './lib/rng';
import { useAppState } from './hooks/useAppState';
import { getDailyCategory } from './lib/daily';
import { canPlayDailyDate, canPlayPack, canUseBoardTheme, canUseDifficulty } from './lib/plus/access';
import { getPack } from './lib/packs';
import { canOpenPackOnPublicSurface, getPackPlayState, getPackReplayRound } from './lib/packPlay';
import { getActiveSeason, resolveSeasonalPlay } from './lib/seasonal';
import { getPostDailyGoal } from './lib/homeGoals';
import { parseChallengeFromHash, clearChallengeHash } from './lib/challenge';
import { readLaunchIntent, stripLaunchParams } from './lib/launchRoutes';
import { isPlusCommerceEnabled } from './lib/plus/flags';
import { bootScreen, coerceReviewScreen } from './lib/reviewGate';
import { hasFinishedFirstDaily, shouldShowPlusOffer } from './lib/plus/placement';
import { shouldShowDailyNudge } from './lib/dailyNudge';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { Home } from './components/Home';
import { DailyArchive } from './components/DailyArchive';
import { PuzzleHub } from './components/PuzzleHub';
import { Game } from './components/Game';
import { Settings } from './components/Settings';
import { StatsPanel } from './components/StatsPanel';
import { AchievementsPanel } from './components/AchievementsPanel';
import { WeeklyRecap } from './components/WeeklyRecap';
import { Navigation } from './components/Navigation';
import { ScreenHeader } from './components/ScreenHeader';
import { AmbientBackground } from './components/AmbientBackground';
import { VersionFooter } from './components/VersionFooter';
import { AchievementUnlock } from './components/AchievementUnlock';
import { UpdateBanner } from './components/UpdateBanner';
import { NewPacksPopup } from './components/NewPacksPopup';
import { dismissNewPacksWave, shouldShowNewPacksPopup } from './lib/newPacksWave';
import { usePlus } from './hooks/usePlus';
import { PlusScreen } from './components/PlusScreen';
import { ManageScreen } from './components/ManageScreen';
import { LegalPage } from './components/LegalPage';
import { GatedSwitcher } from './components/games/GameSwitcher';
import { PhraseHub } from './components/phrase/PhraseHub';
import { PhraseArchive } from './components/phrase/PhraseArchive';
import { PhrasePlay } from './components/phrase/PhrasePlay';
import { CrosswordHub } from './components/crossword/CrosswordHub';
import { CrosswordArchive } from './components/crossword/CrosswordArchive';
import { CrosswordPlay } from './components/crossword/CrosswordPlay';
import { CLASSIC_PUZZLES } from './lib/crossword/puzzles';
import { classicKey, loadCrosswordProgress } from './lib/crossword/storage';
import { ReviewUnlockToggle } from './components/ReviewUnlockToggle';
import type { CrosswordSelection } from './lib/crossword/select';

type NavDirection = 'forward' | 'back' | 'tab';

const SCREEN_DEPTH: Partial<Record<Screen, number>> = {
  home: 0,
  games: 0,
  stats: 0,
  settings: 0,
  phrase: 1,
  crossword: 1,
  puzzles: 1,
  categories: 1,
  packs: 1,
  atlas: 1,
  weekly: 1,
  achievements: 1,
  archive: 1,
  plus: 1,
  privacy: 1,
  terms: 1,
  game: 2,
};

const TAB_SCREENS = new Set<Screen>(['home', 'puzzles', 'stats', 'settings']);

export default function App() {
  const {
    state,
    unlockQueue,
    dismissUnlock,
    patchSettings,
    onWordFound,
    onHintUsed,
    onGameComplete,
    onToggleFavorite,
    onStartPackReplay,
  } = useAppState();
  const [screen, setScreen] = useState<Screen>(() => {
    if (typeof window === 'undefined') return 'home';
    const intent = readLaunchIntent(window.location.search);
    return bootScreen(intent, isPlusCommerceEnabled());
  });
  const [pfPhase, setPfPhase] = useState<'hub' | 'archive' | 'play'>('hub');
  const [pfMode, setPfMode] = useState<'daily' | 'trio'>('daily');
  const [pfDate, setPfDate] = useState(() => todayString());
  const [xwPhase, setXwPhase] = useState<'hub' | 'archive' | 'play'>('hub');
  const [xwSelection, setXwSelection] = useState<CrosswordSelection>(() => ({ kind: 'mini', date: todayString() }));
  const [xwBack, setXwBack] = useState<'hub' | 'archive'>('hub');
  const [navDirection, setNavDirection] = useState<NavDirection>('forward');
  const [puzzleTab, setPuzzleTab] = useState<PuzzleTab>('categories');
  const [activeCategory, setActiveCategory] = useState<CategoryId | null>(null);
  const [isDaily, setIsDaily] = useState(false);
  const [dailyDate, setDailyDate] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<ChallengeParams | null>(null);
  const [packSession, setPackSession] = useState<{
    packId: string;
    level: number;
    replayRound: number;
  } | null>(null);
  const [initialLayoutKey, setInitialLayoutKey] = useState(0);
  const [showDailyNudge, setShowDailyNudge] = useState(false);
  const [showNewPacks, setShowNewPacks] = useState(false);
  const [returnScreen, setReturnScreen] = useState<Screen>('home');
  const [statsTab, setStatsTab] = useState<'overview' | 'weekly' | 'achievements'>('overview');
  const [plusReturn, setPlusReturn] = useState<Screen>('settings');
  const [legalReturn, setLegalReturn] = useState<Screen>('settings');
  const prevScreen = useRef(screen);
  const plus = usePlus();
  const phrasePlus = plus.hasGame('phrase-flip');
  const crossPlus = plus.hasGame('crossword');

  const { lightBackground } = state.settings;
  const {
    canInstall,
    installMode,
    isStandalone,
    install,
    dismiss,
    canShowCompleteNudge,
    dismissCompleteNudge,
  } = useInstallPrompt();
  const dailyCompleted = state.stats.completedDailyDates.includes(todayString());
  const finishedDaily = hasFinishedFirstDaily(state.stats.completedDailyDates);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-dark', !lightBackground);
    const theme = canUseBoardTheme(state.settings.boardTheme, plus.commerceEnabled, plus.hasPlus)
      ? state.settings.boardTheme
      : 'classic';
    if (theme === 'classic') {
      document.documentElement.removeAttribute('data-board-theme');
    } else {
      document.documentElement.setAttribute('data-board-theme', theme);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', lightBackground ? '#f3efe6' : '#0a0a10');
  }, [lightBackground, state.settings.boardTheme, plus.commerceEnabled, plus.hasPlus]);

  useEffect(() => {
    if (!canUseDifficulty(state.settings.difficultyPreset, plus.commerceEnabled, plus.hasPlus)) {
      patchSettings({ difficultyPreset: 'medium', gridSize: 10, wordCount: 12, allowBackwards: false });
    }
  }, [state.settings.difficultyPreset, plus.commerceEnabled, plus.hasPlus, patchSettings]);

  // Prefer OS reduced-motion if user has not customized (we still honor setting when true)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches && !state.settings.reduceMotion) {
      patchSettings({ reduceMotion: true });
    }
    // only on first mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const parsed = parseChallengeFromHash();
    if (parsed) {
      setActiveCategory(parsed.category);
      setChallenge(parsed);
      setIsDaily(false);
      setDailyDate(null);
      setPackSession(null);
      setReturnScreen('home');
      setNavDirection('forward');
      setScreen('game');
      clearChallengeHash();
      return;
    }

    const intent = readLaunchIntent(window.location.search);
    if (intent.legal) {
      setLegalReturn('home');
      setScreen(intent.legal);
    } else if (intent.openPlus && plus.commerceEnabled) {
      setPlusReturn('home');
      setScreen('plus');
    } else if (intent.daily) {
      setActiveCategory(getDailyCategory(todayString()));
      setIsDaily(true);
      setDailyDate(todayString());
      setChallenge(null);
      setPackSession(null);
      setInitialLayoutKey(0);
      setReturnScreen('home');
      setScreen('game');
    } else if (intent.packs) {
      setPuzzleTab('packs');
      setScreen('puzzles');
    }

    if (intent.legal || intent.openPlus || intent.daily || intent.packs) {
      const next = `${window.location.pathname}${stripLaunchParams(window.location.search)}${window.location.hash}`;
      window.history.replaceState(null, '', next);
    }
    // Launch intent is read once on first mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const next = coerceReviewScreen(screen, plus.commerceEnabled);
    if (next !== screen) setScreen(next);
  }, [screen, plus.commerceEnabled]);

  useEffect(() => {
    if (shouldShowDailyNudge(dailyCompleted, state.stats.totalPuzzlesCompleted)) {
      setShowDailyNudge(true);
    }
  }, [dailyCompleted, state.stats.totalPuzzlesCompleted]);

  useEffect(() => {
    if (shouldShowNewPacksPopup(state.stats)) {
      setShowNewPacks(true);
    }
  }, [state.stats]);

  const navigateTo = (target: Screen) => {
    const from = prevScreen.current;
    const fromDepth = SCREEN_DEPTH[from] ?? 0;
    const toDepth = SCREEN_DEPTH[target] ?? 0;

    if (TAB_SCREENS.has(target) && TAB_SCREENS.has(from) && target !== from) {
      setNavDirection('tab');
    } else if (toDepth > fromDepth) {
      setNavDirection('forward');
    } else if (toDepth < fromDepth) {
      setNavDirection('back');
    } else {
      setNavDirection('forward');
    }

    prevScreen.current = target;
    setScreen(target);
  };

  const startGame = (
    category: CategoryId,
    daily = false,
    challengeParams: ChallengeParams | null = null,
    layoutKey = 0,
    from: Screen = 'home',
  ) => {
    setActiveCategory(category);
    setIsDaily(daily);
    setDailyDate(daily ? todayString() : null);
    setChallenge(challengeParams);
    setPackSession(null);
    setInitialLayoutKey(layoutKey);
    setReturnScreen(from);
    navigateTo('game');
  };

  const openPlus = (from: Screen = screen) => {
    setPlusReturn(from);
    navigateTo('plus');
  };

  const startDailyForDate = (date: string, from: Screen = 'archive') => {
    if (!canPlayDailyDate(date, todayString(), plus.commerceEnabled, plus.hasPlus)) {
      if (plus.commerceEnabled) openPlus(from);
      return;
    }
    setActiveCategory(getDailyCategory(date));
    setIsDaily(true);
    setDailyDate(date);
    setChallenge(null);
    setPackSession(null);
    setInitialLayoutKey(0);
    setReturnScreen(from);
    navigateTo('game');
  };

  const startPackGame = (packId: string, level: number, category: CategoryId) => {
    if (!canOpenPackOnPublicSurface(packId, plus.commerceEnabled)) return;
    if (!canPlayPack(packId, plus.commerceEnabled, plus.hasPlus)) {
      openPlus('puzzles');
      return;
    }
    const play = getPackPlayState(state.stats, packId);
    let replayRound = getPackReplayRound(state.stats, packId);
    if (play?.status === 'complete' && level === 0) {
      onStartPackReplay(packId);
      replayRound += 1;
    }
    setActiveCategory(category);
    setPackSession({ packId, level, replayRound: play?.status === 'complete' ? replayRound : 0 });
    setIsDaily(false);
    setDailyDate(null);
    setChallenge(null);
    setInitialLayoutKey(0);
    setReturnScreen('puzzles');
    setPuzzleTab('packs');
    navigateTo('game');
  };

  const goToPuzzles = (tab: PuzzleTab = 'categories') => {
    setPuzzleTab(tab);
    navigateTo('puzzles');
  };

  const handleBack = () => {
    const wasPack = !!packSession;
    const backTo = wasPack ? 'puzzles' : returnScreen;
    setActiveCategory(null);
    setIsDaily(false);
    setDailyDate(null);
    setChallenge(null);
    setPackSession(null);
    if (wasPack || backTo === 'puzzles') {
      setPuzzleTab(wasPack ? 'packs' : puzzleTab);
      navigateTo('puzzles');
    } else if (backTo === 'weekly' || backTo === 'achievements' || backTo === 'archive' || backTo === 'plus') {
      navigateTo(backTo);
    } else {
      navigateTo('home');
    }
  };

  const handleMainMenu = () => {
    if (unlockQueue[0]) dismissUnlock();
    setActiveCategory(null);
    setIsDaily(false);
    setDailyDate(null);
    setChallenge(null);
    setPackSession(null);
    navigateTo('home');
  };

  /** After completing a puzzle: next level / next free puzzle / leave daily. */
  const handleGameContinue = () => {
    if (unlockQueue[0]) dismissUnlock();

    if (packSession) {
      const pack = getPack(packSession.packId);
      if (pack && packSession.level + 1 < pack.puzzleCount) {
        setActiveCategory(pack.category);
        setPackSession({
          packId: packSession.packId,
          level: packSession.level + 1,
          replayRound: packSession.replayRound,
        });
        setIsDaily(false);
        setDailyDate(null);
        setChallenge(null);
        setInitialLayoutKey(0);
        setReturnScreen('puzzles');
        setPuzzleTab('packs');
        navigateTo('game');
        return;
      }
      setActiveCategory(null);
      setIsDaily(false);
      setChallenge(null);
      setPackSession(null);
      setPuzzleTab('packs');
      navigateTo('puzzles');
      return;
    }

    if (isDaily) {
      if (returnScreen === 'archive') {
        setActiveCategory(null);
        setIsDaily(false);
        setDailyDate(null);
        setChallenge(null);
        setPackSession(null);
        navigateTo('archive');
        return;
      }
      handleMainMenu();
      return;
    }

    if (activeCategory) {
      startGame(activeCategory, false, null, Date.now() % 1_000_000 + 1, returnScreen);
      return;
    }

    handleMainMenu();
  };

  const handleDaily = () => {
    startDailyForDate(todayString(), 'home');
  };

  const handleArchive = () => {
    navigateTo('archive');
  };

  const handleStartMode = (mode: GameMode) => {
    patchSettings({ gameMode: mode });
    const cat = getDailyCategory(todayString());
    startGame(cat, false, null, Date.now() % 1_000_000 + 1, 'home');
  };

  const handlePostDailyGoal = () => {
    const goal = getPostDailyGoal(state.stats);
    if (goal.type === 'pack' && goal.packId != null && goal.packLevel != null) {
      startPackGame(goal.packId, goal.packLevel, goal.category);
    } else {
      startGame(goal.category, false, null, Date.now() % 1_000_000 + 1, 'home');
    }
  };

  const handleSeasonalPlay = () => {
    const season = getActiveSeason();
    if (!season) return;
    const target = resolveSeasonalPlay(season, state.stats.packProgress);
    if (!target) return;
    if (target.type === 'pack') {
      startPackGame(target.packId, target.level, target.category);
    } else {
      startGame(target.category, false, null, 0, 'home');
    }
  };

  const handleInstall = async () => {
    const accepted = await install();
    if (accepted) dismiss();
  };

  const handleNavigate = (target: Screen) => {
    if (target === 'home' && plus.commerceEnabled) {
      setPfPhase('hub');
      navigateTo('games');
      return;
    }
    if (target === 'categories' || target === 'atlas' || target === 'packs') {
      const tab: PuzzleTab =
        target === 'packs' ? 'packs' : target === 'atlas' ? 'atlas' : 'categories';
      goToPuzzles(tab);
      return;
    }
    if (target === 'weekly') {
      setStatsTab('weekly');
      navigateTo('stats');
      return;
    }
    if (target === 'achievements') {
      setStatsTab('achievements');
      navigateTo('stats');
      return;
    }
    if (target === 'stats') {
      setStatsTab('overview');
    }
    navigateTo(target);
  };

  return (
    <div
      className={[
        'app',
        state.settings.reduceMotion && 'reduce-motion',
        state.settings.highContrast && 'high-contrast',
      ].filter(Boolean).join(' ')}
      data-screen={
        screen === 'phrase' && pfPhase === 'play'
          ? 'phraseplay'
          : screen === 'crossword' && xwPhase === 'play'
            ? 'crosswordplay'
            : screen
      }
    >
      <AmbientBackground />
      {plus.commerceEnabled && (
        <div className="plus-review-bar">
          <div className="plus-review-chip" role="status">
            Review only
          </div>
          <ReviewUnlockToggle
            reviewMode={plus.reviewMode}
            unlocked={plus.reviewUnlock}
            onChange={plus.setReviewUnlock}
          />
        </div>
      )}
      <UpdateBanner />
      <main
        key={screen}
        className={`app-main screen-enter screen-${navDirection}`}
      >
        {screen === 'home' && (
          <Home
            stats={state.stats}
            settings={state.settings}
            lightBackground={lightBackground}
            onToggleLight={(v) => patchSettings({ lightBackground: v })}
            onPlay={() => goToPuzzles('categories')}
            onDaily={handleDaily}
            onArchive={handleArchive}
            onContinue={(cat) => startGame(cat, false, null, Date.now() % 1_000_000 + 1, 'home')}
            onPacks={() => goToPuzzles('packs')}
            onWeekly={() => {
              setStatsTab('weekly');
              navigateTo('stats');
            }}
            onAchievements={() => {
              setStatsTab('achievements');
              navigateTo('stats');
            }}
            onStartMode={handleStartMode}
            onPostDailyGoal={handlePostDailyGoal}
            dailyCompleted={dailyCompleted}
            showDailyNudge={showDailyNudge}
            onDismissDailyNudge={() => setShowDailyNudge(false)}
            canInstall={canInstall}
            installMode={installMode}
            onInstall={handleInstall}
            onDismissInstall={dismiss}
            onSeasonalPlay={handleSeasonalPlay}
            commerceEnabled={plus.commerceEnabled}
            hasPlus={plus.hasPlus}
            hasFinishedDaily={finishedDaily}
            onOpenPlus={() => openPlus('home')}
            onOpenGames={plus.commerceEnabled ? () => navigateTo('games') : undefined}
            onPlayPhrase={plus.commerceEnabled ? () => {
              setPfDate(todayString());
              setPfMode('daily');
              setPfPhase('play');
              navigateTo('phrase');
            } : undefined}
            onPlayCrossword={plus.commerceEnabled ? () => {
              setXwSelection({ kind: 'mini', date: todayString() });
              setXwBack('hub');
              setXwPhase('play');
              navigateTo('crossword');
            } : undefined}
          />
        )}
        {screen === 'games' && (
          <GatedSwitcher
            commerceEnabled={plus.commerceEnabled}
            lightBackground={lightBackground}
            onToggleLight={(v) => patchSettings({ lightBackground: v })}
            onWordSearch={() => navigateTo('home')}
            onPhraseFlip={() => {
              setPfPhase('hub');
              setPfDate(todayString());
              navigateTo('phrase');
            }}
            onMiniCrossword={() => {
              setXwPhase('hub');
              setXwSelection({ kind: 'mini', date: todayString() });
              navigateTo('crossword');
            }}
          />
        )}
        {screen === 'phrase' && plus.commerceEnabled && pfPhase === 'hub' && (
          <PhraseHub
            date={todayString()}
            hasPlus={phrasePlus}
            commerceEnabled={plus.commerceEnabled}
            onBack={() => navigateTo('games')}
            onPlayDaily={() => {
              setPfDate(todayString());
              setPfMode('daily');
              setPfPhase('play');
            }}
            onPlayTrio={() => {
              setPfDate(todayString());
              setPfMode('trio');
              setPfPhase('play');
            }}
            onOpenArchive={() => setPfPhase('archive')}
            onOpenPlus={() => openPlus('phrase')}
          />
        )}
        {screen === 'phrase' && plus.commerceEnabled && pfPhase === 'archive' && (
          <PhraseArchive
            today={todayString()}
            hasPlus={phrasePlus}
            commerceEnabled={plus.commerceEnabled}
            onBack={() => setPfPhase('hub')}
            onPlay={(nextDate) => {
              setPfDate(nextDate);
              setPfMode('daily');
              setPfPhase('play');
            }}
            onOpenPlus={() => openPlus('phrase')}
          />
        )}
        {screen === 'phrase' && plus.commerceEnabled && pfPhase === 'play' && (
          <PhrasePlay
            key={`${pfMode}-${pfDate}`}
            mode={pfMode}
            date={pfDate}
            today={todayString()}
            hasPlus={phrasePlus}
            commerceEnabled={plus.commerceEnabled}
            haptics={state.settings.haptics}
            reduceMotion={state.settings.reduceMotion}
            onBack={() => setPfPhase(pfMode === 'daily' && pfDate !== todayString() ? 'archive' : 'hub')}
            onPlayTarget={(nextDate, nextMode) => {
              setPfDate(nextDate);
              setPfMode(nextMode);
              setPfPhase('play');
            }}
            onArchive={() => {
              if (phrasePlus) {
                setPfPhase('archive');
                return;
              }
              setPfPhase('hub');
              openPlus('phrase');
            }}
            onHome={() => {
              setPfPhase('hub');
              navigateTo('games');
            }}
          />
        )}
        {screen === 'crossword' && plus.commerceEnabled && xwPhase === 'hub' && (
          <CrosswordHub
            date={todayString()}
            hasPlus={crossPlus}
            commerceEnabled={plus.commerceEnabled}
            onBack={() => navigateTo('games')}
            onPlayDaily={() => {
              setXwSelection({ kind: 'mini', date: todayString() });
              setXwBack('hub');
              setXwPhase('play');
            }}
            onPlayMidi={() => {
              setXwSelection({ kind: 'midi', date: todayString() });
              setXwBack('hub');
              setXwPhase('play');
            }}
            onPlayClassic={() => {
              if (!(crossPlus || !plus.commerceEnabled)) {
                openPlus('crossword');
                return;
              }
              const progress = loadCrosswordProgress();
              const next = CLASSIC_PUZZLES.find((puzzle) => {
                const clear = progress.clears[classicKey(puzzle.id)];
                return !clear || clear.outcome === 'revealed';
              }) ?? CLASSIC_PUZZLES[0];
              if (!next) return;
              setXwSelection({ kind: 'classic', id: next.id });
              setXwBack('hub');
              setXwPhase('play');
            }}
            onOpenArchive={() => setXwPhase('archive')}
            onOpenPlus={() => openPlus('crossword')}
          />
        )}
        {screen === 'crossword' && plus.commerceEnabled && xwPhase === 'archive' && (
          <CrosswordArchive
            today={todayString()}
            hasPlus={crossPlus}
            commerceEnabled={plus.commerceEnabled}
            onBack={() => setXwPhase('hub')}
            onPlay={(selection) => {
              setXwSelection(selection);
              setXwBack('archive');
              setXwPhase('play');
            }}
            onOpenPlus={() => openPlus('crossword')}
          />
        )}
        {screen === 'crossword' && plus.commerceEnabled && xwPhase === 'play' && (
          <CrosswordPlay
            key={`${xwSelection.kind}-${'date' in xwSelection ? xwSelection.date : xwSelection.id}`}
            selection={xwSelection}
            today={todayString()}
            hasPlus={crossPlus}
            commerceEnabled={plus.commerceEnabled}
            onBack={() => setXwPhase(xwBack)}
            onPlayAnother={(nextDate) => {
              setXwSelection({ kind: 'mini', date: nextDate });
              setXwBack('archive');
              setXwPhase('play');
            }}
            onArchive={() => {
              if (crossPlus) {
                setXwPhase('archive');
                return;
              }
              setXwPhase('hub');
              openPlus('crossword');
            }}
            onHome={() => {
              setXwPhase('hub');
              navigateTo('games');
            }}
            haptics={state.settings.haptics}
            reduceMotion={state.settings.reduceMotion}
            onOpenPlus={() => {
              setXwPhase('hub');
              openPlus('crossword');
            }}
          />
        )}
        {screen === 'archive' && (
          <DailyArchive
            stats={state.stats}
            commerceEnabled={plus.commerceEnabled}
            hasPlus={plus.hasPlus}
            onBack={() => navigateTo('home')}
            onPlayDate={(date) => startDailyForDate(date, date === todayString() ? 'home' : 'archive')}
            onOpenPlus={() => openPlus('archive')}
          />
        )}
        {screen === 'puzzles' && (
          <PuzzleHub
            stats={state.stats}
            initialTab={puzzleTab}
            onSelectCategory={(cat) => startGame(cat, false, null, 0, 'puzzles')}
            onShuffleCategory={(cat) =>
              startGame(cat, false, null, Date.now() % 1_000_000 + 1, 'puzzles')
            }
            onSelectPack={startPackGame}
            includePlus={plus.commerceEnabled}
            hasPlus={plus.hasPlus}
            onLockedPack={() => openPlus('puzzles')}
          />
        )}
        {screen === 'game' && activeCategory && (
          <Game
            key={`${activeCategory}-${packSession?.packId ?? ''}-${packSession?.level ?? ''}-${packSession?.replayRound ?? 0}-${initialLayoutKey}-${isDaily}-${dailyDate ?? ''}-${challenge?.seed ?? ''}`}
            category={activeCategory}
            initialLayoutKey={initialLayoutKey}
            settings={state.settings}
            isDaily={isDaily}
            dailyDate={dailyDate}
            challenge={challenge}
            packId={packSession?.packId}
            packLevel={packSession?.level}
            packReplayRound={packSession?.replayRound ?? 0}
            onBack={() => {
              if (unlockQueue[0]) dismissUnlock();
              handleBack();
            }}
            onComplete={onGameComplete}
            onWordFound={onWordFound}
            onHintUsed={onHintUsed}
            onToggleFavorite={onToggleFavorite}
            favoriteWords={state.stats.favoriteWords}
            blitzHighScore={state.stats.blitzHighScore}
            dailyStreak={state.stats.dailyStreak}
            bestStreak={state.stats.longestDailyStreak}
            totalPuzzlesCompleted={state.stats.totalPuzzlesCompleted}
            recentWords={state.stats.recentWords ?? []}
            newAchievement={unlockQueue[0] ?? null}
            showInstallNudge={canShowCompleteNudge}
            installMode={installMode}
            onInstall={handleInstall}
            onDismissInstall={dismissCompleteNudge}
            onToggleLight={(v) => patchSettings({ lightBackground: v })}
            onToggleMute={() => {
              const muted = !state.settings.sound || state.settings.soundPack === 'off';
              patchSettings(
                muted
                  ? {
                      sound: true,
                      soundPack:
                        state.settings.soundPack === 'off' ? 'classic' : state.settings.soundPack,
                    }
                  : { sound: false },
              );
            }}
            onContinueNext={handleGameContinue}
            onMainMenu={handleMainMenu}
            continueGoesHome={!(isDaily && returnScreen === 'archive')}
            offerPlus={shouldShowPlusOffer({
              commerceEnabled: plus.commerceEnabled,
              hasPlus: plus.hasPlus,
              hasFinishedDaily: finishedDaily,
              surface: 'complete',
              justFinishedDaily: isDaily,
            })}
            onOpenPlus={() => openPlus('home')}
            onPlayAnother={
              isDaily && activeCategory
                ? () => startGame(activeCategory, false, null, Date.now() % 1_000_000 + 1, 'home')
                : undefined
            }
            onTryArchive={isDaily ? handleArchive : undefined}
            hasNextPackLevel={
              !!packSession &&
              !!getPack(packSession.packId) &&
              packSession.level + 1 < (getPack(packSession.packId)?.puzzleCount ?? 0)
            }
          />
        )}
        {screen === 'settings' && (
          <Settings
            settings={state.settings}
            onChange={patchSettings}
            showInstallInSettings={!isStandalone && !!installMode}
            installMode={installMode}
            onInstall={handleInstall}
            commerceEnabled={plus.commerceEnabled}
            hasPlus={plus.hasPlus}
            hasAnyPlus={plus.hasAnyPlus}
            onOpenPlus={() => openPlus('settings')}
            onOpenPrivacy={() => {
              setLegalReturn('settings');
              navigateTo('privacy');
            }}
            onOpenTerms={() => {
              setLegalReturn('settings');
              navigateTo('terms');
            }}
          />
        )}
        {screen === 'plus' && (
          <PlusScreen
            hasPlus={plus.hasAnyPlus}
            busy={plus.busy}
            status={plus.status}
            adapter={plus.adapter}
            onBack={() => navigateTo(plusReturn === 'plus' ? 'settings' : plusReturn)}
            onPurchase={(plan) => {
              void plus.purchase(plan);
            }}
            onManage={() => navigateTo('manage')}
            onRestore={(email) => {
              void plus.restore(email);
            }}
            onOpenPrivacy={() => {
              setLegalReturn('plus');
              navigateTo('privacy');
            }}
            onOpenTerms={() => {
              setLegalReturn('plus');
              navigateTo('terms');
            }}
          />
        )}
        {screen === 'manage' && plus.commerceEnabled && (
          <ManageScreen
            entitlement={plus.entitlement}
            busy={plus.busy}
            status={plus.status}
            onBack={() => navigateTo('plus')}
            onOpenPortal={() => {
              void plus.openPortal();
            }}
            onEntitlement={plus.replaceEntitlement}
          />
        )}
        {screen === 'privacy' && (
          <LegalPage
            kind="privacy"
            commerceEnabled={plus.commerceEnabled}
            onBack={() => navigateTo(legalReturn)}
          />
        )}
        {screen === 'terms' && (
          <LegalPage
            kind="terms"
            commerceEnabled={plus.commerceEnabled}
            onBack={() => navigateTo(legalReturn)}
          />
        )}
        {screen === 'stats' && (
          <div className="screen stats-hub-screen">
            <ScreenHeader title="Stats" subtitle="Streaks, records, and awards" />
            <div className="stats-hub-tabs" role="tablist">
              {(
                [
                  { id: 'overview' as const, label: 'Overview' },
                  { id: 'weekly' as const, label: 'Weekly' },
                  { id: 'achievements' as const, label: 'Awards' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  className={`stats-hub-tab ${statsTab === t.id ? 'active' : ''}`}
                  aria-selected={statsTab === t.id}
                  onClick={() => setStatsTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {statsTab === 'overview' && (
              <StatsPanel
                stats={state.stats}
                embedded
                commerceEnabled={plus.commerceEnabled}
                hasPlus={plus.hasPlus}
                hasFinishedDaily={finishedDaily}
                onOpenPlus={() => openPlus('stats')}
              />
            )}
            {statsTab === 'weekly' && (
              <WeeklyRecap
                stats={state.stats}
                embedded
                onPlayCategory={(cat) => startGame(cat, false, null, Date.now() % 1_000_000 + 1, 'stats')}
              />
            )}
            {statsTab === 'achievements' && (
              <AchievementsPanel achievements={state.achievements} stats={state.stats} embedded />
            )}
          </div>
        )}
      </main>
      <VersionFooter />
      <Navigation
        screen={screen}
        hide={
          screen === 'game' ||
          (screen === 'phrase' && pfPhase === 'play') ||
          (screen === 'crossword' && xwPhase === 'play')
        }
        onNavigate={handleNavigate}
      />
      {showNewPacks && screen === 'home' && (
        <NewPacksPopup
          onSelectPack={(packId, level, category) => {
            dismissNewPacksWave();
            setShowNewPacks(false);
            startPackGame(packId, level, category);
          }}
          onDismiss={() => {
            dismissNewPacksWave();
            setShowNewPacks(false);
          }}
        />
      )}
      {unlockQueue[0] && screen !== 'game' && (
        <AchievementUnlock achievement={unlockQueue[0]} onDismiss={dismissUnlock} />
      )}
    </div>
  );
}
