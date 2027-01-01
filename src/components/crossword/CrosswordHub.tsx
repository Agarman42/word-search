import { useState } from 'react';
import { formatDuration, formatTime } from '../../lib/gameLogic';
import { puzzleForDate } from '../../lib/crossword/select';
import { crosswordDailyStreak, dailyKey, loadCrosswordProgress } from '../../lib/crossword/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

interface CrosswordHubProps {
  date: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  onBack: () => void;
  onPlayDaily: () => void;
  onOpenArchive: () => void;
  onOpenPlus: () => void;
}

export function CrosswordHub({
  date,
  hasPlus,
  commerceEnabled,
  onBack,
  onPlayDaily,
  onOpenArchive,
  onOpenPlus,
}: CrosswordHubProps) {
  const [progress] = useState(() => loadCrosswordProgress());
  const puzzle = puzzleForDate(date);
  const clear = progress.clears[dailyKey(date)];
  const active = progress.active?.key === dailyKey(date) ? progress.active : null;
  const streak = crosswordDailyStreak(progress, date);
  let status = 'New puzzle';
  let action = 'Play';
  if (clear) {
    status = `Solved ${formatTime(clear.timeMs)}`;
    action = 'Play again';
  } else if (active && active.letters.some(Boolean)) {
    status = 'In progress';
    action = 'Resume';
  }

  return (
    <div className="screen xw-hub" data-xw-hub>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to games" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Mini Crossword</h1>
          <p className="wheel-hub-sub">A small grid. Fair clues.</p>
        </div>
      </header>
      <div className="wheel-hub-grid">
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Today</span>
          <h2 className="wheel-hub-card-title display-font">{shortDate(date)}</h2>
          <p className="wheel-hub-meta">{puzzle.size} by {puzzle.size}</p>
          <p className="wheel-hub-status">{status}</p>
          <button type="button" className="btn btn-primary wheel-action" data-xw-play-daily onClick={onPlayDaily}>
            {action}
          </button>
        </article>
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Archive</span>
          <h2 className="wheel-hub-card-title display-font">{hasPlus || !commerceEnabled ? 'Open' : 'Plus'}</h2>
          <p className="wheel-hub-meta">Earlier dailies</p>
          <p className="wheel-hub-status">{hasPlus ? 'Full archive' : 'Today stays free'}</p>
          <button
            type="button"
            className="btn btn-primary wheel-action"
            data-xw-archive-open
            onClick={() => (hasPlus || !commerceEnabled ? onOpenArchive() : onOpenPlus())}
          >
            {hasPlus || !commerceEnabled ? 'Browse' : 'Plus'}
          </button>
        </article>
      </div>
      <div className="wheel-stat-grid" aria-label="Mini crossword stats">
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.solved}</span>
          <span className="wheel-stat-lbl">Solved</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{streak}</span>
          <span className="wheel-stat-lbl">Streak</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.bestDailyMs == null ? 'None' : formatTime(progress.stats.bestDailyMs)}</span>
          <span className="wheel-stat-lbl">Best</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{formatDuration(progress.stats.totalTimeMs)}</span>
          <span className="wheel-stat-lbl">Play time</span>
        </div>
      </div>
      {commerceEnabled && !hasPlus && (
        <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
          <span className="plus-lock-kicker">Plus</span>
          <span className="plus-lock-title">Archive and unlimited reveals</span>
          <span className="plus-lock-copy">Today's mini stays free. Two reveals on the house.</span>
        </button>
      )}
    </div>
  );
}
