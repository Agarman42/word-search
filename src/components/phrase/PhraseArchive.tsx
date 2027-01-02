import { useState } from 'react';
import { DIFFICULTY_LABEL, difficultyForDate } from '../../lib/phrase/difficulty';
import { canPlayPhraseDate } from '../../lib/phrase/rules';
import { ARCHIVE_DAYS, archiveDates } from '../../lib/phrase/select';
import { archiveKey, dailyKey, loadPhraseProgress, type PhraseClear, type PhraseRun } from '../../lib/phrase/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

function clearFor(clears: Record<string, PhraseClear>, date: string, today: string): PhraseClear | undefined {
  if (date === today) return clears[dailyKey(date)];
  return clears[archiveKey(date)] ?? clears[dailyKey(date)];
}

function activeFor(actives: Record<string, PhraseRun>, date: string, today: string): PhraseRun | undefined {
  if (date === today) return actives[dailyKey(date)];
  return actives[archiveKey(date)] ?? actives[dailyKey(date)];
}

interface PhraseArchiveProps {
  today: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  onBack: () => void;
  onPlay: (date: string) => void;
  onOpenPlus: () => void;
}

export function PhraseArchive({ today, hasPlus, commerceEnabled, onBack, onPlay, onOpenPlus }: PhraseArchiveProps) {
  const [progress] = useState(() => loadPhraseProgress());
  const dates = archiveDates(today, ARCHIVE_DAYS);

  return (
    <div className="screen pf-archive" data-pf-archive>
      <header className="wheel-hub-bar">
        <button type="button" className="btn-icon-only" aria-label="Back to puzzles" onClick={onBack}>
          <IconBack />
        </button>
        <div>
          <h1 className="wheel-hub-title display-font">Archive</h1>
          <p className="wheel-hub-sub">Earlier Phrase Flip dailies</p>
        </div>
      </header>
      <ul className="pf-archive-list">
        {dates.map((date) => {
          const allowed = canPlayPhraseDate(date, today, commerceEnabled, hasPlus, ARCHIVE_DAYS);
          const clear = clearFor(progress.clears, date, today);
          const active = activeFor(progress.actives, date, today);
          const started = Boolean(active && (Object.keys(active.called).length > 0 || active.strikes > 0 || active.solving));
          const label = `${date === today ? 'Today' : shortDate(date)} · ${DIFFICULTY_LABEL[difficultyForDate(date)]}`;
          let result = allowed ? 'Play' : 'Plus';
          if (clear?.outcome === 'failed') result = 'Lost';
          else if (clear) result = String(clear.score);
          else if (started) result = 'Resume';
          return (
            <li key={date}>
              <button
                type="button"
                className="panel-card pf-archive-row"
                data-pf-date={date}
                onClick={() => (allowed ? onPlay(date) : onOpenPlus())}
              >
                <span>{label}</span>
                <span>{result}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
