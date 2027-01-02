import { useState } from 'react';
import { formatDuration, formatTime } from '../../lib/gameLogic';
import { isSaturday, midiForDate, puzzleForDate } from '../../lib/crossword/select';
import { MIDI_PUZZLES } from '../../lib/crossword/puzzles';
import {
  crosswordDailyStreak,
  crosswordMidiStreak,
  dailyKey,
  loadCrosswordProgress,
  midiKey,
} from '../../lib/crossword/storage';
import { crosswordMilestoneLine, midiNoRevealBadge } from '../../lib/gameMilestones';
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
  onPlayMidi: () => void;
  onPlayClassic: () => void;
  onOpenArchive: () => void;
  onOpenPlus: () => void;
}

export function CrosswordHub({
  date,
  hasPlus,
  commerceEnabled,
  onBack,
  onPlayDaily,
  onPlayMidi,
  onPlayClassic,
  onOpenArchive,
  onOpenPlus,
}: CrosswordHubProps) {
  const [progress] = useState(() => loadCrosswordProgress());
  const puzzle = puzzleForDate(date);
  const clear = progress.clears[dailyKey(date)];
  const savedMini = progress.actives[puzzle.id];
  const active = savedMini && !savedMini.done && savedMini.revision === puzzle.revision ? savedMini : null;
  const streak = crosswordDailyStreak(progress, date);
  let status = 'New puzzle';
  let action = 'Play';
  if (clear?.outcome === 'revealed') {
    status = 'Revealed';
    action = 'Play again';
  } else if (clear) {
    status = `Solved ${formatTime(clear.timeMs)}`;
    action = 'Play again';
  } else if (active && active.letters.some(Boolean)) {
    status = 'In progress';
    action = 'Resume';
  }

  const saturday = isSaturday(date);
  const midiUnlocked = hasPlus || !commerceEnabled;
  const midiFreeToday = saturday && MIDI_PUZZLES.length > 0;
  const midiOpen = midiFreeToday || midiUnlocked;
  const midiPuzzle = MIDI_PUZZLES.length > 0 ? midiForDate(date) : null;
  const midiClear = progress.clears[midiKey(date)];
  const savedMidi = midiPuzzle ? progress.actives[midiPuzzle.id] : undefined;
  const midiActive = savedMidi && !savedMidi.done && midiPuzzle && savedMidi.revision === midiPuzzle.revision ? savedMidi : null;
  let midiStatus = saturday ? 'Saturday puzzle' : midiOpen ? 'Full set' : 'Free on Saturday';
  let midiAction = midiOpen ? (saturday ? 'Play' : 'Browse') : 'Plus';
  if (midiFreeToday && midiClear?.outcome === 'revealed') {
    midiStatus = 'Revealed';
    midiAction = 'Play again';
  } else if (midiFreeToday && midiClear) {
    midiStatus = `Solved ${formatTime(midiClear.timeMs)}`;
    midiAction = 'Play again';
  } else if (midiFreeToday && midiActive && midiActive.letters.some(Boolean)) {
    midiStatus = 'In progress';
    midiAction = 'Resume';
  }
  const midiStreak = crosswordMidiStreak(progress, date);
  const midiClean = midiNoRevealBadge(progress);
  const classicOpen = hasPlus || !commerceEnabled;

  return (
    <div className="screen xw-hub" data-xw-hub>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to games" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Mini Crossword</h1>
          <p className="wheel-hub-sub">Choose a grid size.</p>
        </div>
      </header>
      <div data-xw-sizes>
      <div className="xw-size-picker" role="group" aria-label="Grid size">
        <button
          type="button"
          className="btn btn-glass"
          data-xw-size="4"
          onClick={() => (classicOpen ? onPlayClassic() : onOpenPlus())}
        >
          <span>4x4</span>
          {!classicOpen && <span className="plus-lock-chip xw-lock">Plus</span>}
        </button>
        <button type="button" className="btn btn-glass" data-xw-size="5" onClick={onPlayDaily}>
          5x5
        </button>
        <button
          type="button"
          className="btn btn-glass"
          data-xw-size="7"
          onClick={() => (midiOpen ? onPlayMidi() : onOpenPlus())}
        >
          <span>7x7</span>
          {!midiOpen && <span className="plus-lock-chip xw-lock">Plus</span>}
        </button>
      </div>
      <div className="wheel-hub-grid">
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">Mini</span>
          <h2 className="wheel-hub-card-title display-font">{shortDate(date)}</h2>
          <p className="wheel-hub-meta">{puzzle.size} by {puzzle.size}</p>
          <p className="wheel-hub-status">{status}</p>
          <button type="button" className="btn btn-primary wheel-action" data-xw-play-daily onClick={onPlayDaily}>
            {action}
          </button>
        </article>
        <article className="panel-card wheel-hub-card">
          <span className="games-kicker">
            Midi
            {midiClean && <span className="xw-clean-badge" data-xw-no-reveals>No reveals</span>}
            {!midiOpen && <span className="plus-lock-chip xw-lock">Plus</span>}
          </span>
          <h2 className="wheel-hub-card-title display-font">{midiFreeToday ? shortDate(date) : 'Midi'}</h2>
          <p className="wheel-hub-meta">7 by 7</p>
          <p className="wheel-hub-status">{midiStatus}</p>
          <button
            type="button"
            className="btn btn-primary wheel-action"
            data-xw-play-midi
            data-xw-midi-locked={midiOpen ? '0' : '1'}
            onClick={() => {
              if (!midiOpen) {
                onOpenPlus();
                return;
              }
              if (saturday) onPlayMidi();
              else onOpenArchive();
            }}
          >
            {midiAction}
          </button>
        </article>
      </div>
      </div>
      <button
        type="button"
        className="btn btn-glass xw-archive-launch"
        data-xw-archive-open
        onClick={() => (hasPlus || !commerceEnabled ? onOpenArchive() : onOpenPlus())}
      >
        Archive
        {!(hasPlus || !commerceEnabled) && <span className="plus-lock-chip xw-lock">Plus</span>}
      </button>
      <p className="games-kicker">Mini</p>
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
      <p className="depth-line" data-xw-milestones>{crosswordMilestoneLine(progress, 'mini')}</p>
      <p className="games-kicker">Midi</p>
      <div className="wheel-stat-grid" aria-label="Midi crossword stats">
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.midiStats.solved}</span>
          <span className="wheel-stat-lbl">Solved</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{midiStreak}</span>
          <span className="wheel-stat-lbl">Streak</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{progress.midiStats.bestDailyMs == null ? 'None' : formatTime(progress.midiStats.bestDailyMs)}</span>
          <span className="wheel-stat-lbl">Best</span>
        </div>
        <div className="panel-card wheel-stat">
          <span className="wheel-stat-val">{formatDuration(progress.midiStats.totalTimeMs)}</span>
          <span className="wheel-stat-lbl">Play time</span>
        </div>
      </div>
      <p className="depth-line" data-xw-midi-milestones>{crosswordMilestoneLine(progress, 'midi')}</p>
    </div>
  );
}
