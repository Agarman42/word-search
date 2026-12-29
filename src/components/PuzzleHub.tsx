import { useEffect, useState } from 'react';
import type { CategoryId, PuzzleTab, Stats } from '../types';
import { CategoryPicker } from './CategoryPicker';
import { PuzzlePacks } from './PuzzlePacks';
import { Atlas } from './Atlas';
import { ScreenHeader } from './ScreenHeader';

interface PuzzleHubProps {
  stats: Stats;
  initialTab?: PuzzleTab;
  onSelectCategory: (cat: CategoryId) => void;
  onShuffleCategory?: (cat: CategoryId) => void;
  onSelectPack: (packId: string, level: number, category: CategoryId) => void;
  includePlus?: boolean;
  hasPlus?: boolean;
  onLockedPack?: () => void;
}

const TABS: { id: PuzzleTab; label: string }[] = [
  { id: 'categories', label: 'Categories' },
  { id: 'packs', label: 'Packs' },
  { id: 'atlas', label: 'Atlas' },
];

export function PuzzleHub({
  stats,
  initialTab = 'categories',
  onSelectCategory,
  onShuffleCategory,
  onSelectPack,
  includePlus,
  hasPlus,
  onLockedPack,
}: PuzzleHubProps) {
  const [tab, setTab] = useState<PuzzleTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="screen puzzles-screen">
      <ScreenHeader title="Puzzles" subtitle="Pick a destination" />

      <div className="puzzle-tabs puzzle-tabs-sticky" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`puzzle-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="puzzle-tab-panel" role="tabpanel">
        {tab === 'categories' && (
          <CategoryPicker
            embedded
            completions={stats.categoryCompletions}
            mastery={stats.categoryMastery}
            lastPlayed={stats.recentGames[0]?.category ?? null}
            onSelect={onSelectCategory}
            onShuffle={onShuffleCategory}
          />
        )}
        {tab === 'packs' && (
          <PuzzlePacks
            embedded
            stats={stats}
            onSelectPack={onSelectPack}
            includePlus={includePlus}
            hasPlus={hasPlus}
            onLockedPack={onLockedPack}
          />
        )}
        {tab === 'atlas' && (
          <Atlas embedded stats={stats} onSelectCategory={onSelectCategory} />
        )}
      </div>
    </div>
  );
}