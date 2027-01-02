import { useMemo, useState, type CSSProperties } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { revealLabel } from '../../lib/microcopy';
import { copyToClipboard } from '../../lib/share';
import { crosswordClassicStreak, crosswordDailyStreak, crosswordMidiStreak, loadCrosswordProgress } from '../../lib/crossword/storage';
import { IconTrophy } from '../Icons';

interface CrosswordCompleteProps {
  date: string;
  label: string;
  kind: 'mini' | 'midi' | 'classic';
  elapsedMs: number;
  reveals: number;
  revealed?: boolean;
  personalBest?: boolean;
  milestoneNote?: string;
  reduceMotion?: boolean;
  shareText?: string;
  hasPlus: boolean;
  onArchive: () => void;
  onPlayAnother?: () => void;
  onHome: () => void;
}

export function CrosswordComplete({ date, label, kind, elapsedMs, reveals, revealed = false, personalBest = false, milestoneNote = '', reduceMotion = false, shareText = '', hasPlus, onArchive, onPlayAnother, onHome }: CrosswordCompleteProps) {
  const progress = useMemo(() => loadCrosswordProgress(), []);
  const streak = kind === 'midi'
    ? crosswordMidiStreak(progress, date)
    : kind === 'classic'
      ? crosswordClassicStreak(progress, date)
      : crosswordDailyStreak(progress, date);
  const headline = revealed ? 'Revealed' : 'Puzzle complete';
  const [shareLabel, setShareLabel] = useState('Share result');
  const share = async () => {
    if (!shareText) return;
    const ok = await copyToClipboard(shareText);
    setShareLabel(ok ? 'Copied' : 'Could not share');
    window.setTimeout(() => setShareLabel('Share result'), 2000);
  };
  return (
    <div className="game-complete-overlay xw-finish" data-xw-complete data-xw-outcome={revealed ? 'revealed' : 'solved'} role="dialog" aria-modal="true" aria-label={headline}>
      <div className="game-complete-card">
        <div className="complete-scroll">
          <div className="complete-hero">
            {!revealed && !reduceMotion && (
              <div className="wheel-burst" aria-hidden="true">
                {Array.from({ length: 16 }, (_, i) => (
                  <span key={i} className="wheel-burst-bit" style={{ '--i': i } as CSSProperties} />
                ))}
              </div>
            )}
            <div className="complete-check-ring">
              <IconTrophy size={32} className="complete-check-icon" />
            </div>
            <p className="complete-eyebrow">{label}</p>
            <h2 className="complete-headline">{headline}</h2>
          </div>
          <div className="complete-hero-stat">
            <span className="complete-hero-value">{formatTime(elapsedMs)}</span>
            <span className="complete-hero-label">time</span>
          </div>
          <div className="complete-stat-row">
            {!revealed && (
              <div className="complete-stat-pill">
                <span className="complete-stat-pill-val">{streak}</span>
                <span className="complete-stat-pill-lbl">Streak</span>
              </div>
            )}
            <div className="complete-stat-pill">
              <span className="complete-stat-pill-val">{reveals}</span>
              <span className="complete-stat-pill-lbl">{revealLabel(reveals)}</span>
            </div>
          </div>
          {!revealed && personalBest && <p className="finish-note" data-xw-best>New personal best</p>}
          {!revealed && milestoneNote && <p className="finish-note" data-xw-milestone>{milestoneNote}</p>}
          <div className="complete-actions">
            {onPlayAnother && (
              <button type="button" className="btn btn-primary btn-complete-primary" data-play-another autoFocus onClick={onPlayAnother}>
                Play another
              </button>
            )}
            <button
              type="button"
              className={`btn ${onPlayAnother ? 'btn-glass btn-complete-secondary' : 'btn-primary btn-complete-primary'}`}
              data-try-archive
              data-plus={hasPlus ? '1' : '0'}
              autoFocus={!onPlayAnother}
              onClick={onArchive}
            >
              Try the archive
            </button>
            {shareText && (
              <button type="button" className="btn btn-glass btn-complete-secondary" data-share-result onClick={share}>
                {shareLabel}
              </button>
            )}
            <button type="button" className="btn btn-glass btn-complete-secondary" onClick={onHome}>
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
