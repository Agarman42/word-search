import type { CSSProperties } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { IconTrophy } from '../Icons';

interface WheelCompleteProps {
  kind: 'daily' | 'level';
  level: number;
  elapsedMs: number;
  words: number;
  bonus: number;
  hints: number;
  nextLocked: boolean;
  onNext: () => void;
  onBack: () => void;
  onLevels: () => void;
}

export function WheelComplete({
  kind,
  level,
  elapsedMs,
  words,
  bonus,
  hints,
  nextLocked,
  onNext,
  onBack,
  onLevels,
}: WheelCompleteProps) {
  const daily = kind === 'daily';
  return (
    <div className="game-complete-overlay" data-wheel-complete role="dialog" aria-modal="true" aria-label="Puzzle complete">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="confetti-piece" style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <div className="game-complete-card">
        <div className="complete-hero">
          <div className="complete-check-ring">
            <IconTrophy size={32} className="complete-check-icon" />
          </div>
          <p className="complete-eyebrow">{daily ? 'Daily' : `Level ${level}`}</p>
          <h2 className="complete-headline">Puzzle complete</h2>
        </div>
        <div className="complete-hero-stat">
          <span className="complete-hero-value">{formatTime(elapsedMs)}</span>
          <span className="complete-hero-label">time</span>
        </div>
        <div className="complete-stat-row">
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{words}</span>
            <span className="complete-stat-pill-lbl">Words</span>
          </div>
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{bonus}</span>
            <span className="complete-stat-pill-lbl">Bonus</span>
          </div>
        </div>
        <div className="complete-stat-row">
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{hints}</span>
            <span className="complete-stat-pill-lbl">Hints</span>
          </div>
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{daily ? 'Daily' : level}</span>
            <span className="complete-stat-pill-lbl">{daily ? 'Puzzle' : 'Level'}</span>
          </div>
        </div>
        <div className="complete-actions">
          {daily ? (
            <>
              <button type="button" className="btn btn-primary btn-complete-primary" autoFocus onClick={onBack}>
                Back
              </button>
              <button type="button" className="btn btn-glass btn-complete-secondary" onClick={onLevels}>
                Play a level
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-complete-primary" autoFocus onClick={onNext}>
                {nextLocked ? 'Unlock with Plus' : 'Next level'}
              </button>
              <button type="button" className="btn btn-glass btn-complete-secondary" onClick={onBack}>
                Back
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
