import type { Stats } from '../types';
import { getArchiveSummary, getDailyArchive, type DailyArchiveEntry } from '../lib/dailyArchive';
import { todayString } from '../lib/rng';
import { CategoryIcon, IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';

interface DailyArchiveProps {
  stats: Stats;
  onBack: () => void;
  onPlayDate: (date: string) => void;
}

function ArchiveRow({
  entry,
  onPlay,
}: {
  entry: DailyArchiveEntry;
  onPlay: (date: string) => void;
}) {
  const status = entry.completed ? 'Done' : entry.isToday ? 'Play today' : 'Play';
  return (
    <button
      type="button"
      className={`archive-card panel-card ${entry.completed ? 'is-done' : ''} ${entry.isToday ? 'is-today' : ''}`}
      onClick={() => onPlay(entry.date)}
    >
      <span className="archive-card-mark" aria-hidden="true">
        <CategoryIcon id={entry.category} size={22} />
      </span>
      <span className="archive-card-body">
        <span className="archive-card-kicker">
          Daily #{entry.dailyNumber}
          {entry.isToday ? ' · Today' : ''}
        </span>
        <span className="archive-card-title">{entry.label}</span>
        <span className="archive-card-sub">
          {entry.categoryName}
          {entry.completed ? ' · Solved' : ' · Words stay hidden until you play'}
        </span>
      </span>
      <span className={`archive-card-status ${entry.completed ? 'is-done' : ''}`}>{status}</span>
    </button>
  );
}

export function DailyArchive({ stats, onBack, onPlayDate }: DailyArchiveProps) {
  const today = todayString();
  const entries = getDailyArchive(stats.completedDailyDates, today);
  const summary = getArchiveSummary(entries);
  const todayEntry = entries[0];
  const pastEntries = entries.slice(1);

  return (
    <div className="screen archive-screen">
      <div className="archive-top">
        <button type="button" className="btn-icon-only archive-back" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <ScreenHeader
          title="Daily archive"
          subtitle="Catch up on recent puzzles. Today's daily stays the main path."
        />
      </div>

      <div className="archive-summary panel-card">
        <div>
          <span className="archive-summary-value">
            {summary.completed}/{summary.total}
          </span>
          <span className="archive-summary-label">solved in the last {summary.total} days</span>
        </div>
        <p className="archive-summary-copy">
          {summary.pastOpen > 0
            ? `${summary.pastOpen} past ${summary.pastOpen === 1 ? 'daily is' : 'dailies are'} still open.`
            : 'Every recent daily on this list is solved.'}
        </p>
      </div>

      {todayEntry && (
        <section className="archive-section" aria-label="Today">
          <h3 className="archive-section-title">Today</h3>
          <ArchiveRow entry={todayEntry} onPlay={onPlayDate} />
        </section>
      )}

      <section className="archive-section" aria-label="Past dailies">
        <h3 className="archive-section-title">Past dailies</h3>
        <div className="archive-list">
          {pastEntries.map((entry) => (
            <ArchiveRow key={entry.date} entry={entry} onPlay={onPlayDate} />
          ))}
        </div>
      </section>
    </div>
  );
}
