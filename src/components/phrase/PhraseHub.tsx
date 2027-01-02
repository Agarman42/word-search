import { useState } from 'react';
import { DIFFICULTY_LABEL, difficultyForDate, resumeDifficulty } from '../../lib/phrase/difficulty';
import { phraseMilestoneLine } from '../../lib/gameMilestones';
import { CATEGORY_LABEL } from '../../lib/phrase/model';
import { puzzleForDate } from '../../lib/phrase/select';
import { dailyKey, loadPhraseProgress, phraseDailyStreak, trioKey } from '../../lib/phrase/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

interface PhraseHubProps {
  date: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  onBack: () => void;
  onPlayDaily: () => void;
  onPlayTrio: () => void;
  onOpenArchive: () => void;
  onOpenPlus: () => void;
}

export function PhraseHub({
  date,
  hasPlus,
  commerceEnabled,
  onBack,
  onPlayDaily,
  onPlayTrio,
  onOpenArchive,
  onOpenPlus,
}: PhraseHubProps) {
  const [progress] = useState(() => loadPhraseProgress());
  const puzzle = puzzleForDate(date);
  const difficulty = DIFFICULTY_LABEL[difficultyForDate(date)];
  const clear = progress.clears[dailyKey(date)];
  const active = progress.actives[dailyKey(date)];
  const trioClear = progress.clears[trioKey(date)];
  const trioActive = progress.actives[trioKey(date)];
  const streak = phraseDailyStreak(progress, date);
  const trioLevel = resumeDifficulty('trio', date, trioActive?.level, Boolean(trioActive));
  const trioOpen = hasPlus || !commerceEnabled;
  let status = 'New puzzle';
  let action = 'Play';
  if (clear?.outcome === 'failed') {
    status = 'Lost';
    action = 'See result';
  } else if (clear) {
    status = `Solved ${clear.score}`;
    action = 'Play again';
  } else if (active && (Object.keys(active.called).length > 0 || active.strikes > 0 || active.solving)) {
    status = 'In progress';
    action = 'Resume';
  }
  let trioStatus = 'Three phrases, three minutes';
  let trioAction = trioOpen ? 'Play' : 'Plus';
  if (trioClear?.outcome === 'failed') {
    trioStatus = 'Lost';
    trioAction = trioOpen ? 'See result' : 'Plus';
  } else if (trioClear) {
    trioStatus = `Best ${trioClear.score}`;
    trioAction = trioOpen ? 'Play again' : 'Plus';
  } else if (trioActive && (trioActive.trioSolved > 0 || Object.keys(trioActive.called).length > 0)) {
    trioStatus = 'In progress';
    trioAction = trioOpen ? 'Resume' : 'Plus';
  }

  return (
    <div className="screen pf-hub" data-pf-hub>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to games" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Phrase Flip</h1>
          <p className="wheel-hub-sub">Call letters. Flip the tiles.</p>
        </div>
      </header>
      <div className="wheel-hub-grid">
        <article className="panel-card wheel-hub-card pf-today">
          <span className="games-kicker">Today</span>
          <h2 className="wheel-hub-card-title display-font">{shortDate(date)}</h2>
          <p className="wheel-hub-meta">{CATEGORY_LABEL[puzzle.category]} · {difficulty}</p>
          <p className="wheel-hub-status">{status}</p>
          <button type="button" className="btn btn-primary wheel-action" data-pf-play-daily onClick={onPlayDaily}>
            {action}
          </button>
        </article>
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Trio</span>
          <h2 className="wheel-hub-card-title display-font">{trioOpen ? '3:00' : 'Plus'}</h2>
          <p className="wheel-hub-meta">Bonus round · {DIFFICULTY_LABEL[trioLevel]}</p>
          <p className="wheel-hub-status">{trioStatus}</p>
          <button
            type="button"
            className="btn btn-primary wheel-action"
            data-pf-play-trio
            onClick={() => (trioOpen ? onPlayTrio() : onOpenPlus())}
          >
            {trioAction}
          </button>
        </article>
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Archive</span>
          <h2 className="wheel-hub-card-title display-font">{trioOpen ? 'Open' : 'Plus'}</h2>
          <p className="wheel-hub-meta">Earlier dailies</p>
          <p className="wheel-hub-status">{hasPlus ? 'Full archive' : 'Today stays free'}</p>
          <button
            type="button"
            className="btn btn-primary wheel-action"
            data-pf-archive-open
            onClick={() => (trioOpen ? onOpenArchive() : onOpenPlus())}
          >
            {trioOpen ? 'Browse' : 'Plus'}
          </button>
        </article>
      </div>
      <div className="wheel-stat-grid" aria-label="Phrase Flip stats">
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.solved}</span>
          <span className="wheel-stat-lbl">Solved</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{streak}</span>
          <span className="wheel-stat-lbl">Streak</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.bestDailyScore ?? 'None'}</span>
          <span className="wheel-stat-lbl">Best</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.bestStrikes ?? 'None'}</span>
          <span className="wheel-stat-lbl">Strikes</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.bestVowels ?? 'None'}</span>
          <span className="wheel-stat-lbl">Vowels</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.stats.trios}</span>
          <span className="wheel-stat-lbl">Trios</span>
        </div>
      </div>
      <p className="depth-line" data-pf-milestones>{phraseMilestoneLine(progress)}</p>
      {commerceEnabled && !hasPlus && (
        <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
          <span className="plus-lock-kicker">Plus</span>
          <span className="plus-lock-title">Archive and Trio</span>
          <span className="plus-lock-copy">Today's phrase stays free. Trio is three phrases on a clock.</span>
        </button>
      )}
    </div>
  );
}
