import { useState } from 'react';
import { formatDuration, formatTime } from '../../lib/gameLogic';
import { dailyWheelSpec, wheelLevelSpec } from '../../lib/wheel/generate';
import { canPlayWheelLevel } from '../../lib/wheel/rules';
import { dailyKey, levelKey, loadWheelProgress } from '../../lib/wheel/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  const month = MONTHS[(parts[1] ?? 1) - 1] ?? '';
  return `${month} ${parts[2] ?? ''}`.trim();
}

interface WheelHubProps {
  date: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  onBack: () => void;
  onPlayDaily: () => void;
  onPlayLevel: (level: number) => void;
  onOpenPlus: () => void;
}

export function WheelHub({
  date,
  hasPlus,
  commerceEnabled,
  onBack,
  onPlayDaily,
  onPlayLevel,
  onOpenPlus,
}: WheelHubProps) {
  const [progress] = useState(() => loadWheelProgress());
  const [pick, setPick] = useState(progress.unlockedLevel);
  const dailyClear = progress.clears[dailyKey(date)];
  const dailyActive = progress.active?.key === dailyKey(date) ? progress.active : null;
  const level = Math.min(Math.max(1, pick), progress.unlockedLevel);
  const locked = !canPlayWheelLevel(level, commerceEnabled, hasPlus);
  const spec = wheelLevelSpec(level);
  const levelClear = progress.clears[levelKey(level)];
  const best = progress.stats.bestDailyMs;

  let dailyStatus = 'New puzzle';
  let dailyAction = 'Play';
  if (dailyClear) {
    dailyStatus = `Solved ${formatTime(dailyClear.timeMs)}`;
    dailyAction = 'Play again';
  } else if (dailyActive) {
    dailyStatus = `${dailyActive.found.length} found`;
    dailyAction = 'Resume';
  }

  return (
    <div className="screen wheel-hub" data-wheel-hub>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to games" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Letter Wheel</h1>
          <p className="wheel-hub-sub">Trace a word. Fill the grid.</p>
        </div>
      </header>

      <div className="wheel-hub-grid">
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Today</span>
          <h2 className="wheel-hub-card-title display-font">{shortDate(date)}</h2>
          <p className="wheel-hub-meta">{dailyWheelSpec().letters} letters</p>
          <p className="wheel-hub-status">{dailyStatus}</p>
          <button type="button" className="btn btn-primary wheel-action" onClick={onPlayDaily}>
            {dailyAction}
          </button>
        </article>
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Level</span>
          <h2 className="wheel-hub-card-title display-font">{level}</h2>
          <p className="wheel-hub-meta">{spec.letters} letters</p>
          <p className="wheel-hub-status">{levelClear ? `Cleared ${formatTime(levelClear.timeMs)}` : 'Not cleared'}</p>
          <div className="wheel-level-step">
            <button type="button" className="btn btn-glass wheel-step" aria-label="Previous level" disabled={level <= 1} onClick={() => setPick(level - 1)}>
              Prev
            </button>
            <button
              type="button"
              className="btn btn-glass wheel-step"
              aria-label="Next level"
              disabled={level >= progress.unlockedLevel}
              onClick={() => setPick(level + 1)}
            >
              Next
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary wheel-action"
            onClick={() => (locked ? onOpenPlus() : onPlayLevel(level))}
          >
            {locked ? 'Plus' : levelClear ? 'Replay' : 'Play'}
          </button>
        </article>
      </div>

      {hasPlus && (
        <div className="wheel-stat-grid" aria-label="Letter wheel stats">
          <div className="panel-card wheel-stat">
            <span className="wheel-stat-val">{progress.stats.solved}</span>
            <span className="wheel-stat-lbl">Solved</span>
          </div>
          <div className="panel-card wheel-stat">
            <span className="wheel-stat-val">{progress.stats.bonusFound}</span>
            <span className="wheel-stat-lbl">Bonus</span>
          </div>
          <div className="panel-card wheel-stat">
            <span className="wheel-stat-val">{best == null ? 'None' : formatTime(best)}</span>
            <span className="wheel-stat-lbl">Best daily</span>
          </div>
          <div className="panel-card wheel-stat">
            <span className="wheel-stat-val">{formatDuration(progress.stats.totalTimeMs)}</span>
            <span className="wheel-stat-lbl">Play time</span>
          </div>
        </div>
      )}

      {commerceEnabled && !hasPlus && (
        <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
          <span className="plus-lock-kicker">Plus</span>
          <span className="plus-lock-title">Unlimited hints and later levels</span>
          <span className="plus-lock-copy">Levels 1 to 20 stay free. Two hints each puzzle, plus two you earn.</span>
        </button>
      )}
    </div>
  );
}
