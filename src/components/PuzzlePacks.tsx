import { getShelfPacks, isPlusPack } from '../lib/packs';
import { getPackSeasonChip, sortPacksForSeason } from '../lib/seasonal';
import { getPackPlayState } from '../lib/packPlay';
import { getLevelStars, getPackStarTotal } from '../lib/packStars';
import type { CategoryId, Stats } from '../types';
import { ScreenHeader } from './ScreenHeader';

interface PuzzlePacksProps {
  stats: Stats;
  onSelectPack: (packId: string, level: number, category: CategoryId) => void;
  embedded?: boolean;
  includePlus?: boolean;
  hasPlus?: boolean;
  onLockedPack?: () => void;
}

function PackProgressArc({ pct, color }: { pct: number; color: string }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <svg className="pack-arc" width="44" height="44" viewBox="0 0 44 44">
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--border)" strokeWidth="3" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 22 22)"
      />
      <text x="22" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor">
        {pct}%
      </text>
    </svg>
  );
}

export function PuzzlePacks({
  stats,
  onSelectPack,
  embedded,
  includePlus = false,
  hasPlus = false,
  onLockedPack,
}: PuzzlePacksProps) {
  const content = (
    <div className="packs-list-vertical">
      {sortPacksForSeason(getShelfPacks(includePlus)).map((pack) => {
        const play = getPackPlayState(stats, pack.id);
        if (!play) return null;
        const { progress, puzzleCount, pct, nextLevel, status, statusLabel, ctaLabel } = play;
        const seasonChip = getPackSeasonChip(pack.id);
        const starTotal = getPackStarTotal(stats, pack.id);
        const maxStars = puzzleCount * 3;
        const locked = isPlusPack(pack.id) && !hasPlus;

        return (
          <button
            key={pack.id}
            className={`pack-cover-card pack-cover-vertical panel-card ${status === 'complete' ? 'complete' : status === 'in-progress' ? 'in-progress' : 'not-started'} ${locked ? 'is-locked' : ''}`}
            style={{
              '--pack-color': pack.color,
              '--pack-cover': pack.coverGradient,
            } as React.CSSProperties}
            onClick={() => {
              if (locked) {
                onLockedPack?.();
                return;
              }
              onSelectPack(pack.id, nextLevel, pack.category);
            }}
          >
            <div className="pack-cover-art pack-cover-art-side">
              <span className="pack-cover-emoji">{pack.icon}</span>
              <span className="pack-cover-pattern" aria-hidden="true" />
              {status === 'complete' && <span className="pack-crown" aria-hidden="true">👑</span>}
            </div>
            <div className="pack-cover-body">
              <span className={`pack-status-chip is-${status}`}>{locked ? 'Plus' : statusLabel}</span>
              {isPlusPack(pack.id) && <span className="pack-plus-chip">Plus pack</span>}
              {seasonChip && <span className={`pack-season-chip ${seasonChip === 'In season' ? 'is-in' : 'is-out'}`}>{seasonChip}</span>}
              <span className="pack-cover-name">{pack.name}</span>
              <span className="pack-cover-desc">{pack.description}</span>
              <div className="pack-level-dots" aria-hidden="true">
                {Array.from({ length: pack.puzzleCount }).map((_, i) => {
                  const stars = getLevelStars(stats, pack.id, i);
                  return (
                    <span
                      key={i}
                      className={`pack-level-dot ${i < progress ? 'done' : i === nextLevel && status !== 'complete' ? 'next' : ''} ${stars >= 3 ? 'is-perfect' : ''}`}
                      title={stars > 0 ? `${stars} stars` : undefined}
                    />
                  );
                })}
              </div>
              {starTotal > 0 && (
                <span className="pack-star-total">{starTotal}/{maxStars} stars</span>
              )}
              <div className="pack-cover-footer">
                <PackProgressArc pct={pct} color={pack.color} />
                <div className="pack-cover-progress-copy">
                  <span className="pack-cover-progress">
                    {progress}/{puzzleCount} levels
                  </span>
                  <span className="pack-cover-cta">{locked ? 'Unlock with Plus' : ctaLabel}</span>
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  if (embedded) return content;

  return (
    <div className="screen packs-screen">
      <ScreenHeader title="Puzzle Packs" subtitle="Curated hunts, start to finish" />
      {content}
    </div>
  );
}
