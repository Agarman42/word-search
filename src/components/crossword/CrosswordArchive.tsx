import { useState } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { CLASSIC_PUZZLES, MIDI_PUZZLES } from '../../lib/crossword/puzzles';
import { canPlayCrosswordDate, canPlayCrosswordSelection } from '../../lib/crossword/rules';
import { ARCHIVE_DAYS, archiveDates, isSaturday, midiForDate, type CrosswordSelection } from '../../lib/crossword/select';
import { classicKey, dailyKey, loadCrosswordProgress, midiKey, midiPuzzleKey } from '../../lib/crossword/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

interface CrosswordArchiveProps {
  today: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  onBack: () => void;
  onPlay: (selection: CrosswordSelection) => void;
  onOpenPlus: () => void;
}

export function CrosswordArchive({ today, hasPlus, commerceEnabled, onBack, onPlay, onOpenPlus }: CrosswordArchiveProps) {
  const [progress] = useState(() => loadCrosswordProgress());
  const dates = archiveDates(today, ARCHIVE_DAYS);
  const showFullMidi = hasPlus || !commerceEnabled;
  const freeMidiId = isSaturday(today) && MIDI_PUZZLES.length ? midiForDate(today).id : null;
  const midis = showFullMidi ? MIDI_PUZZLES : MIDI_PUZZLES.filter((puzzle) => puzzle.id === freeMidiId);
  const classics = showFullMidi ? CLASSIC_PUZZLES : [];

  const open = (selection: CrosswordSelection) => {
    if (canPlayCrosswordSelection(selection, today, commerceEnabled, hasPlus, ARCHIVE_DAYS)) onPlay(selection);
    else onOpenPlus();
  };

  return (
    <div className="screen xw-archive" data-xw-archive>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to puzzles" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Archive</h1>
          <p className="wheel-hub-sub">Mini, classic, and midi</p>
        </div>
      </header>
      <h2 className="games-kicker">Mini</h2>
      <ul className="xw-archive-list">
        {dates.map((date) => {
          const allowed = canPlayCrosswordDate(date, today, commerceEnabled, hasPlus, ARCHIVE_DAYS);
          const clear = progress.clears[dailyKey(date)];
          return (
            <li key={date}>
              <button
                type="button"
                className="panel-card xw-archive-row"
                data-xw-date={date}
                onClick={() => open({ kind: 'mini', date })}
              >
                <span>{date === today ? 'Today' : shortDate(date)}</span>
                <span>{clear ? (clear.outcome === 'revealed' ? 'Revealed' : formatTime(clear.timeMs)) : allowed ? 'Play' : 'Plus'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {classics.length > 0 && (
        <>
          <h2 className="games-kicker">Classic</h2>
          <ul className="xw-archive-list">
            {classics.map((puzzle) => {
              const clear = progress.clears[classicKey(puzzle.id)];
              return (
                <li key={puzzle.id}>
                  <button
                    type="button"
                    className="panel-card xw-archive-row"
                    data-xw-classic={puzzle.id}
                    onClick={() => open({ kind: 'classic', id: puzzle.id })}
                  >
                    <span>4 by 4 · {puzzle.id}</span>
                    <span>{clear ? (clear.outcome === 'revealed' ? 'Revealed' : formatTime(clear.timeMs)) : 'Play'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {midis.length > 0 && (
        <>
          <h2 className="games-kicker">Midi</h2>
          <ul className="xw-archive-list">
            {midis.map((puzzle) => {
              const clear = progress.clears[midiPuzzleKey(puzzle.id)] ?? (puzzle.id === freeMidiId ? progress.clears[midiKey(today)] : undefined);
              return (
                <li key={puzzle.id}>
                  <button
                    type="button"
                    className="panel-card xw-archive-row"
                    data-xw-midi={puzzle.id}
                    onClick={() => open(puzzle.id === freeMidiId ? { kind: 'midi', date: today } : { kind: 'midi-puzzle', id: puzzle.id })}
                  >
                    <span>7 by 7 · {puzzle.id}</span>
                    <span>{clear ? (clear.outcome === 'revealed' ? 'Revealed' : formatTime(clear.timeMs)) : 'Play'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
