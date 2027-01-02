import { useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { lossHeadline } from '../../lib/phrase/score';
import { phraseDailyStreak, loadPhraseProgress, type PhraseRecap } from '../../lib/phrase/storage';
import { copyToClipboard, phraseShareText, phraseWordLengths } from '../../lib/share';
import { IconTrophy } from '../Icons';

interface PhraseCompleteProps {
  date: string;
  label: string;
  outcome: 'solved' | 'failed' | 'time';
  score: number;
  letters: number;
  strikes: number;
  phrase: string;
  phrases?: PhraseRecap[];
  hasPlus: boolean;
  personalBest?: boolean;
  milestoneNote?: string;
  revealRatio?: number;
  reduceMotion?: boolean;
  onArchive: () => void;
  onPlayAnother?: () => void;
  onHome: () => void;
}

export function PhraseComplete({
  date,
  label,
  outcome,
  score,
  letters,
  strikes,
  phrase,
  phrases,
  hasPlus,
  personalBest = false,
  milestoneNote = '',
  revealRatio = 0,
  reduceMotion = false,
  onArchive,
  onPlayAnother,
  onHome,
}: PhraseCompleteProps) {
  const progress = useMemo(() => loadPhraseProgress(), []);
  const streak = phraseDailyStreak(progress, date);
  const headline = outcome === 'failed' ? lossHeadline(revealRatio) : outcome === 'time' ? 'Time is up' : 'Puzzle complete';
  const shareText = outcome === 'solved'
    ? phraseShareText({ label, wordLengths: phraseWordLengths(phrase), score, strikes })
    : '';
  const [shareLabel, setShareLabel] = useState('Share result');
  const share = async () => {
    if (!shareText) return;
    const ok = await copyToClipboard(shareText);
    setShareLabel(ok ? 'Copied' : 'Could not share');
    window.setTimeout(() => setShareLabel('Share result'), 2000);
  };

  const dialog = (
    <div className="game-complete-overlay pf-finish" data-pf-complete role="dialog" aria-modal="true" aria-label={headline}>
      <div className="game-complete-card">
        <div className="complete-scroll">
          <div className="complete-hero">
            {outcome === 'solved' && !reduceMotion && (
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
            <span className="complete-hero-value" data-pf-final-score>{score}</span>
            <span className="complete-hero-label">score</span>
          </div>
          <div className="complete-stat-row">
            <div className="complete-stat-pill">
              <span className="complete-stat-pill-val">{letters}</span>
              <span className="complete-stat-pill-lbl">Letters called</span>
            </div>
            <div className="complete-stat-pill">
              <span className="complete-stat-pill-val">{strikes}</span>
              <span className="complete-stat-pill-lbl">Strikes</span>
            </div>
            <div className="complete-stat-pill">
              <span className="complete-stat-pill-val">{streak}</span>
              <span className="complete-stat-pill-lbl">Streak</span>
            </div>
          </div>
          {phrases && phrases.length > 0 ? (
            <ul className="pf-phrase-list" data-pf-phrases>
              {phrases.map((line) => (
                <li key={line.text}>
                  <span className="pf-phrase-text">{line.text}</span>
                  <span className="pf-phrase-letters">
                    {line.letters} {line.letters === 1 ? 'letter' : 'letters'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pf-answer" data-pf-answer>{phrase}</p>
          )}
          {personalBest && <p className="pf-best" data-pf-best>New personal best</p>}
          {milestoneNote && <p className="pf-best" data-pf-milestone>{milestoneNote}</p>}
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

  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}
