import { useState } from 'react';
import { canPlayPhraseDate } from '../../lib/phrase/rules';
import { ARCHIVE_DAYS, archiveDates } from '../../lib/phrase/select';
import { dailyKey, loadPhraseProgress } from '../../lib/phrase/storage';
import { IconBack } from '../Icons';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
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
          const clear = progress.clears[dailyKey(date)];
          return (
            <li key={date}>
              <button
                type="button"
                className="panel-card pf-archive-row"
                data-pf-date={date}
                onClick={() => (allowed ? onPlay(date) : onOpenPlus())}
              >
                <span>{date === today ? 'Today' : shortDate(date)}</span>
                <span>{clear ? clear.score : allowed ? 'Play' : 'Plus'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
