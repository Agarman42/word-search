import { useState } from 'react';
import { getActiveSeason } from '../lib/seasonal';
import { dismissSeason, isSeasonDismissed } from '../lib/seasonalDismiss';
import { pickHomeAnnouncements } from '../lib/homeAnnouncements';
import { InstallPrompt } from './InstallPrompt';
import type { InstallMode } from '../lib/install';

interface AnnouncementRailProps {
  canInstall: boolean;
  installMode?: InstallMode | null;
  onInstall: () => void;
  onDismissInstall: () => void;
  showDailyNudge: boolean;
  dailyCompleted: boolean;
  onDaily: () => void;
  onDismissDailyNudge: () => void;
  onSeasonalPlay: () => void;
}

export function AnnouncementRail(props: AnnouncementRailProps) {
  const [seasonDismissed, setSeasonDismissed] = useState(false);
  const season = getActiveSeason();
  const hasSeason = Boolean(season && !isSeasonDismissed(season.id) && !seasonDismissed);
  const [active] = pickHomeAnnouncements({
    canInstall: props.canInstall,
    showDailyNudge: props.showDailyNudge,
    dailyCompleted: props.dailyCompleted,
    hasSeason,
  });

  if (!active) return null;

  return (
    <div className="announcement-rail">
      {active === 'install' && props.installMode && (
        <InstallPrompt
          mode={props.installMode}
          onInstall={props.installMode === 'native' ? props.onInstall : undefined}
          onDismiss={props.onDismissInstall}
        />
      )}

      {active === 'seasonal' && season && (
        <div
          className="announcement-card panel-card seasonal-announce"
          style={{ '--season-color': season.color } as React.CSSProperties}
        >
          <span className="announce-emoji">{season.icon}</span>
          <div className="announce-body">
            <span className="announce-title">{season.name}</span>
            <span className="announce-desc">{season.description}</span>
          </div>
          <button className="btn btn-primary btn-sm" onClick={props.onSeasonalPlay}>
            {season.ctaLabel}
          </button>
          <button
            className="announce-dismiss"
            onClick={() => {
              dismissSeason(season.id);
              setSeasonDismissed(true);
            }}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
