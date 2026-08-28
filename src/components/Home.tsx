import type { CategoryId, GameMode, Settings, Stats } from '../types';
import { todayString } from '../lib/rng';
import {
  getDailyCommentary,
  getDailyNumber,
  getDailyCategory,
  getTomorrowDateString,
} from '../lib/daily';
import { getContinueLabel, getContinueSession } from '../lib/continueSession';
import { APP_NAME, APP_TAGLINE } from '../lib/brand';
import { getCategory } from '../lib/wordLists';
import { HomeBackground } from './HomeBackground';
import { AnnouncementRail } from './AnnouncementRail';
import type { InstallMode } from '../lib/install';
import {
  IconCalendar,
  IconContinue,
  IconPack,
  IconPlay,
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
}

export function Home({
  stats,
  settings,
  lightBackground,
  onToggleLight,
  onPlay,
  onDaily,
  onContinue,
  onPacks,
  onWeekly,
  onStartMode,
  dailyCompleted,
  showDailyNudge,
  onDismissDailyNudge,
  canInstall,
  installMode,
  onInstall,
  onDismissInstall,
  onSeasonalPlay,
}: HomeProps) {
  const today = todayString();
  const dailyCat = getDailyCategory(today);
  const commentary = getDailyCommentary(today, dailyCat);
  const isNewPlayer = stats.totalPuzzlesCompleted === 0;
  const continueSession = getContinueSession(stats, settings);
  const tomorrowCat = getCategory(getDailyCategory(getTomorrowDateString(today)));
  const streakAtRisk = stats.dailyStreak >= 2 && !dailyCompleted;
  const dailyNumber = getDailyNumber(today);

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
          <ThemeToggle lightBackground={lightBackground} onChange={onToggleLight} compact />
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
          <section className="home-primary">
            <button
              className={`home-daily-btn ${dailyCompleted ? 'is-done' : ''} ${streakAtRisk ? 'is-risk' : ''}`}
              onClick={onDaily}
            >
              <span className="home-daily-kicker">
                {dailyCompleted ? "Today's puzzle" : `Daily #${dailyNumber}`}
              </span>
              <span className="home-daily-title">
                {dailyCompleted ? 'Done' : 'Play today'}
              </span>
              <span className="home-daily-sub">
                {dailyCompleted
                  ? `Tomorrow is ${tomorrowCat.name}`
                  : commentary}
              </span>
              {stats.dailyStreak > 0 && (
                <span className={`home-daily-streak ${streakAtRisk ? 'is-risk' : ''}`}>
                  <IconStreak size={14} />
                  {streakAtRisk
                    ? `${stats.dailyStreak}-day streak at risk`
                    : dailyCompleted
                      ? `${stats.dailyStreak}-day streak locked in`
                      : `${stats.dailyStreak}-day streak`}
                </span>
              )}
            </button>
          </section>

          <aside className="home-rail">
            {continueSession && (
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
        </div>

        <nav className="home-links" aria-label="More">
          <button type="button" onClick={onPacks}>
            <IconPack size={14} /> Packs
          </button>
          <button type="button" onClick={onPlay}>
            <IconPlay size={14} /> Browse
          </button>
          <button type="button" onClick={onWeekly}>
            <IconCalendar size={14} /> Weekly
          </button>
        </nav>

        {!isNewPlayer && (
          <p className="home-stats-quiet">
            {stats.totalPuzzlesCompleted} finished · {stats.totalWordsFound} words found
          </p>
        )}
      </div>
    </div>
  );
}
