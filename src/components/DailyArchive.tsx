import type { Stats } from '../types';
import { getArchiveSummary, getDailyArchive, type DailyArchiveEntry } from '../lib/dailyArchive';
import { todayString } from '../lib/rng';
import { formatTime } from '../lib/gameLogic';
import { getArchiveWindowDays, isDailyDateLocked } from '../lib/plus/access';
import { PLUS_ARCHIVE_DAYS } from '../lib/dailyArchive';
import { CategoryIcon, IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';
import { DailyCalendar } from './DailyCalendar';

interface DailyArchiveProps {
  stats: Stats;
  commerceEnabled: boolean;
  hasPlus: boolean;
  onBack: () => void;
  onPlayDate: (date: string) => void;
  onOpenPlus: () => void;
}

function ArchiveRow({
  entry,
  timeMs,
  locked,
  onPlay,
}: {
  entry: DailyArchiveEntry;
  timeMs?: number;
  locked?: boolean;
  onPlay: (date: string) => void;
}) {
  const status = locked ? 'Plus' : entry.completed ? 'Done' : entry.isToday ? 'Play today' : 'Play';
  return (
    <button
      type="button"
      className={`archive-card panel-card ${entry.completed ? 'is-done' : ''} ${entry.isToday ? 'is-today' : ''} ${locked ? 'is-locked' : ''}`}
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
          {locked
            ? ' · Unlock Plus to replay this daily'
            : entry.completed
              ? timeMs != null
                ? ` · Solved in ${formatTime(timeMs)}`
                : ' · Solved'
              : ' · Words stay hidden until you play'}
        </span>
      </span>
      <span className={`archive-card-status ${entry.completed ? 'is-done' : ''}`}>{status}</span>
    </button>
  );
}

export function DailyArchive({
  stats,
  commerceEnabled,
  hasPlus,
  onBack,
  onPlayDate,
  onOpenPlus,
}: DailyArchiveProps) {
  const today = todayString();
  const windowDays = getArchiveWindowDays(commerceEnabled, hasPlus);
  const listDays = commerceEnabled && !hasPlus ? PLUS_ARCHIVE_DAYS : windowDays;
  const entries = getDailyArchive(stats.completedDailyDates, today, listDays);
  const summary = getArchiveSummary(entries.slice(0, windowDays));
  const todayEntry = entries[0];
  const pastEntries = entries.slice(1);
  const lockedDates = new Set(
    entries.filter((entry) => isDailyDateLocked(entry.date, today, commerceEnabled, hasPlus)).map((entry) => entry.date),
  );

  const handlePlay = (date: string) => {
    if (isDailyDateLocked(date, today, commerceEnabled, hasPlus)) {
      onOpenPlus();
      return;
    }
    onPlayDate(date);
  };

  return (
    <div className="screen archive-screen">
      <div className="archive-top">
        <button type="button" className="btn-icon-only archive-back" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <ScreenHeader
          title="Daily calendar"
          subtitle="Catch up on recent puzzles. Today's daily stays the main path."
        />
      </div>

      <DailyCalendar
        completedDates={stats.completedDailyDates}
        dailyResults={stats.dailyResults}
        onPlayDate={handlePlay}
        archiveDays={windowDays}
        lockedDates={lockedDates}
        onLockedDate={() => onOpenPlus()}
      />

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

      {commerceEnabled && !hasPlus && (
        <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
          <span className="plus-lock-kicker">WordSeek Plus</span>
          <span className="plus-lock-title">Unlock the full daily archive</span>
          <span className="plus-lock-copy">The last 14 days stay free. Plus opens up to 90 days.</span>
        </button>
      )}

      {todayEntry && (
        <section className="archive-section" aria-label="Today">
          <h3 className="archive-section-title">Today</h3>
          <ArchiveRow
            entry={todayEntry}
            timeMs={stats.dailyResults?.[todayEntry.date]?.timeMs}
            onPlay={handlePlay}
          />
        </section>
      )}

      <section className="archive-section" aria-label="Past dailies">
        <h3 className="archive-section-title">Past dailies</h3>
        <div className="archive-list">
          {pastEntries.map((entry) => (
            <ArchiveRow
              key={entry.date}
              entry={entry}
              locked={lockedDates.has(entry.date)}
              timeMs={stats.dailyResults?.[entry.date]?.timeMs}
              onPlay={handlePlay}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
