import { useMemo, useState } from 'react';
import type { Stats } from '../types';
import { CATEGORIES } from '../lib/wordLists';
import { formatDuration, formatTime } from '../lib/gameLogic';
import { todayString } from '../lib/rng';
import { crosswordDailyStreak, loadCrosswordProgress } from '../lib/crossword/storage';
import { loadPhraseProgress, phraseDailyStreak } from '../lib/phrase/storage';
import {
  crosswordBestStreak,
  crosswordCleanSolves,
  crosswordMilestones,
  midiNoRevealBadge,
  milestoneSummary,
  phraseBestStreak,
  phraseCleanSolves,
  phraseMilestones,
} from '../lib/gameMilestones';
import { getBestCategory } from '../lib/statsActivity';
import {
  crosswordTotals,
  phraseTotals,
  totalsForFilter,
  wordSearchTotals,
  type StatsGameFilter,
} from '../lib/statsTotals';
import { ScreenHeader } from './ScreenHeader';
import { getEmptyStatsMessage } from '../lib/microcopy';
import { CategoryIcon, IconSpark } from './Icons';
import {
  getStreakFreezeLabel,
  getStreakFreezes,
  getVisibleDailyStreak,
} from '../lib/streakFreeze';
import { DailyCalendar } from './DailyCalendar';
import { getPlusStatsSummary } from '../lib/plus/stats';
import { shouldShowPlusOffer } from '../lib/plus/placement';
import {
  SOLVE_TIME_LABELS,
  bucketSolveTimes,
  crosswordSolveTimes,
  phraseSolveTimes,
  wordSearchSolveTimes,
} from '../lib/solveTimes';

function TimeSpread({ label, times }: { label: string; times: number[] }) {
  const counts = bucketSolveTimes(times);
  const peak = Math.max(...counts, 1);
  return (
    <div className="time-spread-game" data-time-game={label}>
      <span className="time-spread-name">{label}</span>
      <div className="time-bars" aria-hidden="true">
        {SOLVE_TIME_LABELS.map((bucket, index) => (
          <div key={bucket} className="time-bar">
            <span className="time-bar-count">{counts[index]}</span>
            <span className="time-bar-fill" style={{ height: `${Math.max(4, (counts[index] / peak) * 28)}px` }} />
            <span className="time-bar-label">{bucket}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const GAME_FILTERS: { id: StatsGameFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'word-search', label: 'Word Search' },
  { id: 'crossword', label: 'Crossword' },
  { id: 'phrase', label: 'Phrase Flip' },
];

function OtherGameStats({ showPhrase, showCross }: { showPhrase: boolean; showCross: boolean }) {
  const today = todayString();
  const phrase = loadPhraseProgress();
  const cross = loadCrosswordProgress();
  const phraseOn = showPhrase && (phrase.stats.solved > 0 || phrase.stats.trios > 0 || Object.keys(phrase.clears).length > 0);
  const crossOn = showCross && (cross.stats.solved > 0 || cross.midiStats.solved > 0 || Object.keys(cross.clears).length > 0);
  if (!phraseOn && !crossOn) return null;
  return (
    <section className="stats-section" data-other-game-stats>
      {phraseOn && (
        <>
          <h3>Phrase Flip</h3>
          <div className="record-list">
            <div className="record-row"><span>Solved</span><span>{phrase.stats.solved}</span></div>
            <div className="record-row"><span>Streak</span><span>{phraseDailyStreak(phrase, today)}</span></div>
            <div className="record-row"><span>Best streak</span><span>{phraseBestStreak(phrase)}</span></div>
            <div className="record-row"><span>Best score</span><span>{phrase.stats.bestDailyScore ?? 'None'}</span></div>
            <div className="record-row"><span>Clean solves</span><span>{phraseCleanSolves(phrase)}</span></div>
            <div className="record-row"><span>Trios</span><span>{phrase.stats.trios}</span></div>
            <div className="record-row"><span>Milestones</span><span>{milestoneSummary(phraseMilestones(phrase), 5)}</span></div>
          </div>
        </>
      )}
      {crossOn && (
        <>
          <h3>Mini Crossword</h3>
          <div className="record-list">
            <div className="record-row"><span>Solved</span><span>{cross.stats.solved}</span></div>
            <div className="record-row"><span>Streak</span><span>{crosswordDailyStreak(cross, today)}</span></div>
            <div className="record-row"><span>Best streak</span><span>{crosswordBestStreak(cross)}</span></div>
            <div className="record-row"><span>Best time</span><span>{cross.stats.bestDailyMs == null ? 'None' : formatTime(cross.stats.bestDailyMs)}</span></div>
            <div className="record-row"><span>Clean solves</span><span>{crosswordCleanSolves(cross)}</span></div>
            <div className="record-row"><span>Midi solved</span><span>{cross.midiStats.solved}</span></div>
            <div className="record-row"><span>Milestones</span><span>{milestoneSummary(crosswordMilestones(cross), 5)}</span></div>
            {midiNoRevealBadge(cross) && (
              <div className="record-row" data-xw-no-reveals><span>Midi</span><span>No reveals</span></div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

interface StatsPanelProps {
  stats: Stats;
  embedded?: boolean;
  commerceEnabled?: boolean;
  hasPlus?: boolean;
  hasFinishedDaily?: boolean;
  onOpenPlus?: () => void;
}

export function StatsPanel({
  stats,
  embedded,
  commerceEnabled = false,
  hasPlus = false,
  hasFinishedDaily = false,
  onOpenPlus,
}: StatsPanelProps) {
  const accuracy =
    stats.totalWordsFound + stats.totalWrongAttempts > 0
      ? Math.round(
          (stats.totalWordsFound / (stats.totalWordsFound + stats.totalWrongAttempts)) * 100,
        )
      : 100;

  const [filter, setFilter] = useState<StatsGameFilter>('all');
  const now = useMemo(() => Date.now(), []);
  const phraseState = useMemo(() => loadPhraseProgress(), []);
  const crossState = useMemo(() => loadCrosswordProgress(), []);
  const totals = totalsForFilter(filter, {
    wordSearch: wordSearchTotals(
      stats.totalPuzzlesCompleted,
      stats.totalPlayTimeMs,
      stats.recentGames,
      now,
    ),
    crossword: crosswordTotals(
      crossState.stats.solved,
      crossState.midiStats.solved,
      crossState.stats.totalTimeMs + crossState.midiStats.totalTimeMs,
      Object.values(crossState.clears),
      now,
    ),
    phrase: phraseTotals(Object.values(phraseState.clears), now),
  });
  const weekActivity = totals.weekly;
  const maxWeek = Math.max(...weekActivity, 1);
  const bestCat = getBestCategory(stats);
  const visibleStreak = getVisibleDailyStreak(stats);
  const isEmpty = totals.finished === 0;
  const showWordSearch = filter === 'all' || filter === 'word-search';
  const showPhrase = filter === 'all' || filter === 'phrase';
  const showCross = filter === 'all' || filter === 'crossword';

  const body = (
    <>
      <div className="stats-game-filter" role="tablist" aria-label="Game totals">
        {GAME_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`stats-game-filter-btn ${filter === item.id ? 'is-on' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isEmpty && (
        <div className="empty-state panel-card stats-empty-chart">
          <span className="empty-icon"><IconSpark size={28} /></span>
          <p>{getEmptyStatsMessage()}</p>
        </div>
      )}

      {filter === 'word-search' && (
        <div className="stats-streak-pair">
          <div className="stats-highlight panel-card">
            <span className="stats-highlight-value">{visibleStreak}</span>
            <span className="stats-highlight-label">current streak</span>
          </div>
          <div className="stats-highlight panel-card">
            <span className="stats-highlight-value">{stats.longestDailyStreak}</span>
            <span className="stats-highlight-label">best streak</span>
          </div>
        </div>
      )}

      {!isEmpty && (
        <div className="stats-highlight panel-card" data-stats-finished={totals.finished}>
          <span className="stats-highlight-meta">
            {totals.finished} finished
            {filter === 'word-search' ? ` · ${accuracy}% accurate` : ''}
            {filter === 'word-search' && bestCat ? ` · ${bestCat.name}` : ''}
          </span>
          {filter === 'word-search' && (
            <span className="stats-highlight-meta">{getStreakFreezeLabel(stats)}</span>
          )}
        </div>
      )}

      {showWordSearch && (
        <DailyCalendar
          completedDates={stats.completedDailyDates}
          dailyResults={stats.dailyResults}
        />
      )}

      {shouldShowPlusOffer({
        commerceEnabled,
        hasPlus,
        hasFinishedDaily,
        surface: 'stats',
      }) && !hasPlus && (
        <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
          <span className="plus-lock-kicker">WordSeek Plus</span>
          <span className="plus-lock-title">Deeper stats</span>
          <span className="plus-lock-copy">See 30-day daily rate, average time, and favorite category.</span>
        </button>
      )}

      {commerceEnabled && hasPlus && (() => {
        const plus = getPlusStatsSummary(stats);
        return (
          <section className="stats-section">
            <h3>Plus stats</h3>
            <div className="plus-stats-grid">
              <div className="plus-stat panel-card">
                <strong>{plus.dailyRate30}%</strong>
                <span>dailies in 30 days</span>
              </div>
              <div className="plus-stat panel-card">
                <strong>{plus.averageDailyMs != null ? formatTime(plus.averageDailyMs) : 'None yet'}</strong>
                <span>average daily time</span>
              </div>
              <div className="plus-stat panel-card">
                <strong>{plus.dailiesSolved30}</strong>
                <span>dailies solved lately</span>
              </div>
              <div className="plus-stat panel-card">
                <strong>{plus.accuracy}%</strong>
                <span>overall accuracy</span>
              </div>
            </div>
          </section>
        );
      })()}

      {!isEmpty && (
        <div className="stats-sparkline-card panel-card">
          <span className="sparkline-label">This week</span>
          <div className="sparkline">
            {weekActivity.map((val, i) => (
              <span
                key={i}
                className="spark-bar"
                style={{ height: `${Math.max(8, (val / maxWeek) * 100)}%` }}
                title={`${val} finished`}
              />
            ))}
          </div>
        </div>
      )}

      <OtherGameStats showPhrase={showPhrase} showCross={showCross} />

      <section className="stats-section" data-time-spread>
        <h3>Solve times</h3>
        <div className="time-spread">
          {showWordSearch && <TimeSpread label="Word search" times={wordSearchSolveTimes(stats)} />}
          {showPhrase && <TimeSpread label="Phrase Flip" times={phraseSolveTimes(phraseState.clears)} />}
          {showCross && <TimeSpread label="Crossword" times={crosswordSolveTimes(crossState.clears)} />}
        </div>
      </section>

      <section className="stats-section">
        <h3>Records</h3>
        <div className="record-list">
          <div className="record-row" data-play-time>
            <span>Total Play Time</span>
            <span>{formatDuration(totals.playTimeMs)}</span>
          </div>
          {showWordSearch && (
            <>
              <div className="record-row">
                <span>Longest Streak</span>
                <span>{stats.longestDailyStreak} {stats.longestDailyStreak === 1 ? 'day' : 'days'}</span>
              </div>
              <div className="record-row">
                <span>Streak freeze</span>
                <span>{getStreakFreezes(stats) > 0 ? 'Ready' : 'Used'}</span>
              </div>
              <div className="record-row">
                <span>Daily Challenges</span>
                <span>{stats.completedDailyDates.length}</span>
              </div>
              {stats.bestTimes.overall && (
                <div className="record-row highlight record-gold">
                  <span>Best Time (Overall)</span>
                  <span>{formatTime(stats.bestTimes.overall)}</span>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {showWordSearch && CATEGORIES.some((cat) => (stats.categoryCompletions[cat.id] ?? 0) > 0) && (
      <section className="stats-section">
        <h3>Mastery</h3>
        <div className="category-stats">
          {CATEGORIES.filter((cat) => (stats.categoryCompletions[cat.id] ?? 0) > 0).map((cat) => {
            const count = stats.categoryCompletions[cat.id] ?? 0;
            const best = stats.bestTimes[cat.id];
            return (
              <div key={cat.id} className="category-stat-row">
                <span className="cat-stat-icon"><CategoryIcon id={cat.id} size={18} /></span>
                <span className="cat-stat-name">{cat.name}</span>
                <span className="cat-stat-count">{count}</span>
                {best && <span className="cat-stat-best">{formatTime(best)}</span>}
              </div>
            );
          })}
        </div>
      </section>
      )}

      {showWordSearch && stats.recentGames.length > 0 && (
        <section className="stats-section">
          <h3>Recent</h3>
          <div className="recent-games">
            {stats.recentGames.slice(0, 5).map((game) => {
              const cat = CATEGORIES.find((c) => c.id === game.category);
              return (
                <div key={game.id} className="recent-game-row">
                  <span>
                    <CategoryIcon id={game.category} size={16} />{' '}
                    {game.isDaily ? 'Daily' : cat?.name}
                  </span>
                  <span className="recent-meta">
                    {formatTime(game.timeMs)} · {game.wordCount} words
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );

  if (embedded) {
    return <div className="stats-embedded">{body}</div>;
  }

  return (
    <div className="screen stats-screen">
      <ScreenHeader title="Statistics" subtitle="Your journey so far" />
      {body}
    </div>
  );
}