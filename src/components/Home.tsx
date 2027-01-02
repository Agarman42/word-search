import { useEffect, useState } from 'react';
import type { CategoryId, GameMode, Settings, Stats } from '../types';
import { todayString } from '../lib/rng';
import {
  formatCountdown,
  getDailyCommentary,
  getDailyNumber,
  getDailyCategory,
  getTomorrowDateString,
  msUntilNextLocalMidnight,
} from '../lib/daily';
import { getAllStarTotal } from '../lib/packStars';
import { DAILY_ARCHIVE_DAYS, getArchiveSummary, getDailyArchive } from '../lib/dailyArchive';
import { getRecentDailyStrip } from '../lib/dailyCalendar';
import { getPostDailyGoal } from '../lib/homeGoals';
import { foundCountLabel, getDailyInProgress } from '../lib/inProgress';
import { getPublicPacks } from '../lib/packs';
import { getPackPlayState } from '../lib/packPlay';
import { getContinueLabel, getContinueSession } from '../lib/continueSession';
import {
  freezeWouldSaveStreak,
  getStreakFreezeDetail,
  getStreakFreezeLabel,
  getStreakFreezes,
  getVisibleDailyStreak,
} from '../lib/streakFreeze';
import { APP_NAME, APP_TAGLINE } from '../lib/brand';
import { getDailyPuzzleConfig } from '../lib/dailyPuzzle';
import { getCategory } from '../lib/wordLists';
import { formatTime } from '../lib/gameLogic';
import { copyToClipboard, generateDailyShareText } from '../lib/share';
import { trackEvent } from '../lib/plus/analytics';
import { shouldShowPlusOffer } from '../lib/plus/placement';
import { HomeBackground } from './HomeBackground';
import { AnnouncementRail } from './AnnouncementRail';
import type { InstallMode } from '../lib/install';
import {
  IconContinue,
  IconStreak,
  LogoMark,
} from './Icons';
import { ThemeToggle } from './ThemeToggle';

interface HomeProps {
  stats: Stats;
  settings: Settings;
  lightBackground: boolean;
  onToggleLight: (light: boolean) => void;
  onPlay: () => void;
  onDaily: () => void;
  onArchive: () => void;
  onContinue: (category: CategoryId) => void;
  onPacks: () => void;
  onWeekly: () => void;
  onAchievements: () => void;
  onStartMode: (mode: GameMode) => void;
  onPostDailyGoal: () => void;
  dailyCompleted: boolean;
  showDailyNudge: boolean;
  onDismissDailyNudge: () => void;
  canInstall: boolean;
  installMode?: InstallMode | null;
  onInstall: () => void;
  onDismissInstall: () => void;
  onSeasonalPlay: () => void;
  commerceEnabled?: boolean;
  hasPlus?: boolean;
  hasFinishedDaily?: boolean;
  onOpenPlus?: () => void;
  onOpenGames?: () => void;
  onPlayPhrase?: () => void;
  onPlayCrossword?: () => void;
}

export function Home({
  stats,
  settings,
  lightBackground,
  onToggleLight,
  onDaily,
  onArchive,
  onContinue,
  onPacks,
  onWeekly,
  onStartMode,
  onPostDailyGoal,
  dailyCompleted,
  showDailyNudge,
  onDismissDailyNudge,
  canInstall,
  installMode,
  onInstall,
  onDismissInstall,
  onSeasonalPlay,
  commerceEnabled = false,
  hasPlus = false,
  hasFinishedDaily = false,
  onOpenPlus,
  onOpenGames,
  onPlayPhrase,
  onPlayCrossword,
}: HomeProps) {
  const today = todayString();
  const dailyCat = getDailyCategory(today);
  const commentary = getDailyCommentary(today, dailyCat);
  const isNewPlayer = stats.totalPuzzlesCompleted === 0;
  const continueSession = getContinueSession(stats, settings);
  const tomorrowCat = getCategory(getDailyCategory(getTomorrowDateString(today)));
  const visibleStreak = getVisibleDailyStreak(stats, today);
  const bestStreak = stats.longestDailyStreak;
  const freezeReady = getStreakFreezes(stats) > 0;
  const freezeSaving = freezeWouldSaveStreak(stats, today);
  const streakAtRisk = visibleStreak >= 2 && !dailyCompleted;
  const dailyNumber = getDailyNumber(today);
  const archive = getDailyArchive(stats.completedDailyDates, today, DAILY_ARCHIVE_DAYS);
  const dailyResume = dailyCompleted ? null : getDailyInProgress(today);
  const dailyResumeLabel = foundCountLabel(dailyResume);
  const postDailyGoal = dailyCompleted ? getPostDailyGoal(stats) : null;
  const archiveSummary = getArchiveSummary(archive);
  const weekStrip = getRecentDailyStrip(stats.completedDailyDates, today);
  const todayResult = stats.dailyResults?.[today];
  const publicPacks = getPublicPacks();
  const packsComplete = publicPacks.filter((pack) => getPackPlayState(stats, pack.id)?.status === 'complete').length;
  const packsOpen = publicPacks.length - packsComplete;
  const starTotal = getAllStarTotal(stats);
  const [nextDailyIn, setNextDailyIn] = useState(() => formatCountdown(msUntilNextLocalMidnight()));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const tick = () => setNextDailyIn(formatCountdown(msUntilNextLocalMidnight()));
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);

  const copyTodayResult = async () => {
    if (!todayResult) return;
    const text = generateDailyShareText(today, todayResult, visibleStreak);
    const ok = await copyToClipboard(text);
    if (ok) {
      trackEvent('share', { method: 'home_copy' });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="screen home-screen">
      <HomeBackground />

      <div className="home-shell">
        <header className="home-brand">
          <div className="home-brand-mark">
            <LogoMark size={32} />
            <div>
              <h1 className="home-brand-name display-font">{APP_NAME}</h1>
              {isNewPlayer && <p className="home-brand-welcome">{APP_TAGLINE}</p>}
            </div>
          </div>
          <div className="home-brand-tools">
            {onOpenGames && (
              <button type="button" className="btn btn-glass home-games-btn" onClick={onOpenGames}>
                Games
              </button>
            )}
            <ThemeToggle lightBackground={lightBackground} onChange={onToggleLight} compact />
          </div>
        </header>

        <AnnouncementRail
          canInstall={canInstall}
          installMode={installMode}
          onInstall={onInstall}
          onDismissInstall={onDismissInstall}
          showDailyNudge={showDailyNudge}
          dailyCompleted={dailyCompleted}
          onDaily={onDaily}
          onDismissDailyNudge={onDismissDailyNudge}
          onSeasonalPlay={onSeasonalPlay}
        />

        <div className="home-stage">
          {onPlayPhrase && onPlayCrossword && (
            <div className="home-review-games" data-home-review-games>
              <button type="button" className="panel-card home-review-card" data-home-phrase onClick={onPlayPhrase}>
                <span className="home-review-kicker">Play</span>
                <span className="home-review-title display-font">Phrase Flip</span>
                <span className="home-review-copy">Call letters. Flip the tiles.</span>
                <span className="home-review-go">Play</span>
              </button>
              <button type="button" className="panel-card home-review-card" data-home-crossword onClick={onPlayCrossword}>
                <span className="home-review-kicker">Play</span>
                <span className="home-review-title display-font">Mini Crossword</span>
                <span className="home-review-copy">Fill a tiny grid.</span>
                <span className="home-review-go">Play</span>
              </button>
            </div>
          )}
          <section className="home-primary">
            <button
              className={`home-daily-btn ${dailyCompleted ? 'is-done' : ''} ${streakAtRisk ? 'is-risk' : ''}`}
              onClick={dailyCompleted ? onArchive : onDaily}
            >
              <span className="home-daily-kicker">
                {dailyCompleted
                  ? `Daily #${dailyNumber} solved`
                  : `Daily #${dailyNumber} · ${getDailyPuzzleConfig(today).difficultyLabel}`}
              </span>
              <span className="home-daily-title">
                {dailyCompleted
                  ? todayResult
                    ? formatTime(todayResult.timeMs)
                    : 'Solved'
                  : dailyResumeLabel
                    ? 'Continue'
                    : 'Play today'}
              </span>
              <span className="home-daily-sub">
                {dailyCompleted
                  ? `Tomorrow is ${tomorrowCat.name} · next daily in ${nextDailyIn}`
                  : dailyResumeLabel
                    ? `${dailyResumeLabel} · pick up where you left off`
                    : commentary}
              </span>
              <span className={`home-daily-streak ${streakAtRisk ? 'is-risk' : ''}`}>
                <IconStreak size={14} />
                {visibleStreak <= 0
                  ? dailyCompleted
                    ? 'Streak started'
                    : 'Start a streak today'
                  : freezeSaving
                    ? `${visibleStreak}-day streak saved by a freeze if you play today`
                    : streakAtRisk
                      ? `${visibleStreak}-day streak at risk`
                      : dailyCompleted
                        ? `${visibleStreak}-day streak locked in`
                        : `${visibleStreak}-day streak`}
                {bestStreak > 0 ? ` · Best ${bestStreak}` : ''}
              </span>
            </button>

            {dailyCompleted && todayResult && (
              <button type="button" className="btn btn-glass home-copy-result" onClick={copyTodayResult}>
                {copied ? 'Copied result' : 'Copy result'}
              </button>
            )}

            {dailyCompleted && postDailyGoal && (
              <button type="button" className="home-continue" onClick={onPostDailyGoal}>
                <IconContinue size={18} />
                <span>
                  <span className="home-continue-label">{postDailyGoal.label}</span>
                  <span className="home-continue-sub">{postDailyGoal.sublabel}</span>
                </span>
              </button>
            )}
          </section>

          <aside className="home-rail">
            {continueSession && !dailyCompleted && (
              <button
                className="home-continue"
                onClick={() => onContinue(continueSession.category)}
              >
                <IconContinue size={18} />
                <span>
                  <span className="home-continue-label">Continue</span>
                  <span className="home-continue-sub">
                    {getContinueLabel(continueSession)} · {continueSession.completedAgo}
                  </span>
                </span>
              </button>
            )}

            {(visibleStreak > 0 || freezeSaving) && (
              <div className={`home-freeze-card panel-card ${freezeReady ? 'is-ready' : 'is-used'}`}>
                <span className="home-archive-kicker">Streak freeze</span>
                <span className="home-archive-title">{getStreakFreezeLabel(stats, today)}</span>
                <span className="home-freeze-detail">{getStreakFreezeDetail(stats)}</span>
              </div>
            )}

            <button type="button" className="home-archive-card panel-card" onClick={onArchive}>
              <span className="home-archive-copy">
                <span className="home-archive-kicker">Daily calendar</span>
                <span className="home-archive-title">
                  {isNewPlayer
                    ? 'See recent Dailies'
                    : archiveSummary.pastOpen > 0
                      ? `${archiveSummary.pastOpen} past ${archiveSummary.pastOpen === 1 ? 'daily' : 'dailies'} to catch up`
                      : 'Recent dailies are solved'}
                </span>
                <span className="home-archive-days" aria-hidden="true">
                  {weekStrip.map((day) => (
                    <span
                      key={day.date}
                      className={`home-archive-day ${day.completed ? 'is-done' : ''} ${day.isToday ? 'is-today' : ''}`}
                      title={day.date}
                    >
                      {day.weekday}
                    </span>
                  ))}
                </span>
              </span>
              <span className="home-archive-cta">Open</span>
            </button>

            {shouldShowPlusOffer({
              commerceEnabled,
              hasPlus,
              hasFinishedDaily,
              surface: 'home',
            }) && (
              <button type="button" className="plus-entry-card panel-card" onClick={onOpenPlus}>
                <span className="plus-entry-kicker">WordSeek Plus</span>
                <span className="plus-entry-title">{hasPlus ? 'Plus is unlocked' : 'See what Plus adds'}</span>
                <span className="plus-entry-copy">
                  {hasPlus
                    ? 'Archive, packs, boards, themes, and deeper stats'
                    : 'Today stays free. Extra archive and packs wait here.'}
                </span>
              </button>
            )}

            <button type="button" className="home-packs-card panel-card" onClick={onPacks}>
              <span className="home-archive-kicker">Puzzle packs</span>
              <span className="home-archive-title">
                {starTotal > 0
                  ? `${starTotal} stars · ${packsOpen} packs still open`
                  : packsComplete > 0
                    ? `${packsComplete} finished · ${packsOpen} still open`
                    : `${publicPacks.length} themed packs to play`}
              </span>
              <span className="home-archive-cta">
                {packsComplete > 0 ? 'Replay or continue' : 'Browse packs'}
              </span>
            </button>
          </aside>
        </div>

        <div className="home-modes" aria-label="Other modes">
          <button type="button" className="home-mode-chip" onClick={() => onStartMode('blitz')}>
            Blitz
          </button>
          <button type="button" className="home-mode-chip" onClick={() => onStartMode('zen')}>
            Zen
          </button>
          <button type="button" className="home-mode-chip" onClick={() => onStartMode('timed')}>
            Timed
          </button>
          <button type="button" className="home-mode-chip" onClick={() => onStartMode('coop')}>
            Co-op
          </button>
          <button type="button" className="home-mode-chip" onClick={onWeekly}>
            Weekly
          </button>
        </div>

        {!isNewPlayer && (
          <p className="home-stats-quiet">
            {stats.totalPuzzlesCompleted} finished · {stats.totalWordsFound} words found
            {bestStreak > 0 ? ` · Best streak ${bestStreak}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
