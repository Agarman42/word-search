import { useMemo, type CSSProperties } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { levelKey, loadWheelProgress, wheelDailyStreak } from '../../lib/wheel/storage';
import { IconTrophy } from '../Icons';

interface WheelCompleteProps {
  kind: 'daily' | 'level';
  date: string;
  level: number;
  elapsedMs: number;
  words: number;
  bonusWords: readonly string[];
  hints: number;
  nextLocked: boolean;
  onNext: () => void;
  onHome: () => void;
  onPlayLevel: () => void;
}

export function WheelComplete({
  kind,
  date,
  level,
  elapsedMs,
  words,
  bonusWords,
  hints,
  nextLocked,
  onNext,
  onHome,
  onPlayLevel,
}: WheelCompleteProps) {
  const daily = kind === 'daily';
  const progress = useMemo(() => loadWheelProgress(), []);
  const streak = wheelDailyStreak(progress, date);
  const bestMs = progress.clears[levelKey(level)]?.timeMs ?? elapsedMs;
  const shownBonus = bonusWords.slice(0, 8);
  const extraBonus = bonusWords.length - shownBonus.length;

  return (
    <div className="game-complete-overlay wheel-finish" data-wheel-complete role="dialog" aria-modal="true" aria-label="Puzzle complete">
      <div className="game-complete-card">
        <div className="complete-hero">
          <div className="wheel-burst" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <span key={i} className="wheel-burst-bit" style={{ '--i': i } as CSSProperties} />
            ))}
          </div>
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
            <span className="complete-stat-pill-val">{bonusWords.length}</span>
            <span className="complete-stat-pill-lbl">Bonus</span>
          </div>
        </div>
        <div className="complete-stat-row">
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{hints}</span>
            <span className="complete-stat-pill-lbl">Hints</span>
          </div>
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val">{daily ? streak : formatTime(bestMs)}</span>
            <span className="complete-stat-pill-lbl">{daily ? 'Streak' : 'Best'}</span>
          </div>
        </div>
        <div className="wheel-found-bonus">
          <p className="wheel-found-bonus-label">Bonus words</p>
          {shownBonus.length === 0 ? (
            <p className="wheel-found-bonus-empty">None this round</p>
          ) : (
            <ul className="wheel-found-bonus-list">
              {shownBonus.map((word) => (
                <li key={word}>{word}</li>
              ))}
              {extraBonus > 0 && <li>+{extraBonus}</li>}
            </ul>
          )}
        </div>
        <div className="complete-actions">
          {daily ? (
            <button type="button" className="btn btn-primary btn-complete-primary" autoFocus onClick={onPlayLevel}>
              Play a level
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-complete-primary" autoFocus onClick={onNext}>
              {nextLocked ? 'Unlock with Plus' : 'Next level'}
            </button>
          )}
          <button type="button" className="btn btn-glass btn-complete-secondary" onClick={onHome}>
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
