import { useState } from 'react';
import type { Achievement, CategoryId } from '../types';
import { formatTime } from '../lib/gameLogic';
import { APP_NAME } from '../lib/brand';
import type { InstallMode } from '../lib/install';
import { AchievementIcon, CategoryIcon, IconDiamond, IconTrophy } from './Icons';
import { CountUp } from './CountUp';
import { InstallPrompt } from './InstallPrompt';

interface GameCompleteProps {
  isBlitz: boolean;
  completionMsg: string;
  elapsedMs: number;
  wordsFound: number;
  wrongAttempts: number;
  isPerfect: boolean;
  newAchievement?: Achievement | null;
  isDaily: boolean;
  isPack: boolean;
  category?: CategoryId;
  confettiColors?: string[];
  reduceMotion?: boolean;
  modeLabel?: string;
  showInstallNudge?: boolean;
  installMode?: InstallMode | null;
  onInstall?: () => void;
  onDismissInstall?: () => void;
  onShare?: () => void;
  onCopyResult?: () => void | Promise<void>;
  onCopyChallenge?: () => void | Promise<void>;
  onPlayAgain?: () => void;
  playAgainLabel?: string;
  onPlayAnother?: () => void;
  onTryArchive?: () => void;
  onContinue: () => void;
  continueLabel?: string;
  onMainMenu: () => void;
  hasNextPackLevel?: boolean;
  starsEarned?: number;
  dailyStreak?: number;
  bestStreak?: number;
  tomorrowLabel?: string;
  nextDailyIn?: string;
  offerPlus?: boolean;
  onOpenPlus?: () => void;
  hideHomeLink?: boolean;
  revealed?: boolean;
}

export function GameComplete({
  isBlitz,
  completionMsg,
  elapsedMs,
  wordsFound,
  wrongAttempts,
  isPerfect,
  newAchievement,
  isDaily,
  isPack,
  category,
  confettiColors,
  reduceMotion = false,
  modeLabel,
  showInstallNudge,
  installMode,
  onInstall,
  onDismissInstall,
  onShare,
  onCopyResult,
  onCopyChallenge,
  onPlayAgain,
  playAgainLabel = 'Play again',
  onPlayAnother,
  onTryArchive,
  onContinue,
  continueLabel = 'Continue',
  onMainMenu,
  hasNextPackLevel = false,
  starsEarned = 0,
  dailyStreak = 0,
  bestStreak = 0,
  tomorrowLabel,
  nextDailyIn,
  offerPlus = false,
  onOpenPlus,
  hideHomeLink = false,
  revealed = false,
}: GameCompleteProps) {
  const [challengeCopied, setChallengeCopied] = useState(false);
  const [resultCopied, setResultCopied] = useState(false);
  const headline = revealed
    ? 'Revealed'
    : isBlitz
      ? wordsFound > 0
        ? 'Blitz complete!'
        : 'Time is up'
      : 'You found them all!';
  const eyebrow = revealed
    ? 'Revealed'
    : isBlitz
      ? "Time's up"
      : isDaily
        ? 'Daily complete'
        : isPack
          ? 'Level clear'
          : 'Puzzle solved';

  const handleCopyChallenge = async () => {
    if (!onCopyChallenge) return;
    await onCopyChallenge();
    setChallengeCopied(true);
    setTimeout(() => setChallengeCopied(false), 2000);
  };

  const handleCopyResult = async () => {
    if (!onCopyResult) return;
    await onCopyResult();
    setResultCopied(true);
    setTimeout(() => setResultCopied(false), 2000);
  };

  return (
    <div className="game-complete-overlay ws-finish" data-ws-outcome={revealed ? 'revealed' : 'solved'}>
      {!reduceMotion && !revealed && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 28 }).map((_, i) => {
            const colors = confettiColors?.length
              ? confettiColors
              : ['#7c3aed', '#0891b2', '#f59e0b', '#ec4899', '#22c55e'];
            const color = colors[i % colors.length];
            return (
              <span
                key={i}
                className="confetti-piece"
                style={{ '--i': i, '--confetti-color': color } as React.CSSProperties}
              />
            );
          })}
        </div>
      )}

      <div className="game-complete-card">
        <div className="complete-scroll" tabIndex={0} aria-label="Puzzle result">
        <div className="complete-hero">
          <div className="complete-check-ring">
            {isPerfect ? (
              <IconDiamond size={32} className="complete-check-icon" />
            ) : category ? (
              <CategoryIcon id={category} size={32} className="complete-check-icon" />
            ) : (
              <IconTrophy size={32} className="complete-check-icon" />
            )}
          </div>
          <p className="complete-eyebrow">
            {eyebrow}
            {!revealed && !isDaily && modeLabel ? ` · ${modeLabel}` : ''}
          </p>
          <h2 className="complete-headline">{headline}</h2>
          {!revealed && <p className="complete-message">{completionMsg}</p>}
        </div>

        {!revealed && newAchievement && (
          <div className="complete-achievement-banner">
            <AchievementIcon id={newAchievement.id} size={24} />
            <div>
              <span className="complete-ach-eyebrow">New achievement</span>
              <span className="complete-ach-title">{newAchievement.title}</span>
            </div>
          </div>
        )}

        <div className="complete-hero-stat">
          <span className="complete-hero-value">
            {isBlitz ? <CountUp value={wordsFound} /> : formatTime(elapsedMs)}
          </span>
          <span className="complete-hero-label">
            {isBlitz ? 'words found' : 'your time'}
          </span>
        </div>

        <div className="complete-stat-row">
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val"><CountUp value={wordsFound} /></span>
            <span className="complete-stat-pill-lbl">Words</span>
          </div>
          <div className="complete-stat-pill">
            <span className="complete-stat-pill-val"><CountUp value={wrongAttempts} /></span>
            <span className="complete-stat-pill-lbl">Misses</span>
          </div>
        </div>

        {isPerfect && !revealed && (
          <div className="complete-flawless-chip">
            <IconDiamond size={14} />
            Flawless run, zero misses
          </div>
        )}

        {isPack && starsEarned > 0 && (
          <div className="complete-stars" aria-label={`${starsEarned} of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <span key={n} className={`complete-star ${n <= starsEarned ? 'is-on' : ''}`}>
                ★
              </span>
            ))}
          </div>
        )}

        {isDaily && !revealed && (
          <div className="complete-return-card">
            {dailyStreak > 0 && (
              <p className="complete-return-streak">
                {dailyStreak}-day streak locked in
                {bestStreak > 0 ? ` · Best ${bestStreak}` : ''}
              </p>
            )}
            {tomorrowLabel && (
              <p className="complete-return-next">Tomorrow: {tomorrowLabel}</p>
            )}
            {nextDailyIn && (
              <p className="complete-return-wait">Next daily in {nextDailyIn}</p>
            )}
          </div>
        )}

        {offerPlus && onOpenPlus && (
          <button type="button" className="plus-lock-card panel-card" onClick={onOpenPlus}>
            <span className="plus-lock-kicker">WordSeek Plus</span>
            <span className="plus-lock-title">Want a longer archive or extra packs?</span>
            <span className="plus-lock-copy">Today's Daily stays free. Plus is optional.</span>
          </button>
        )}

        {showInstallNudge && installMode && onDismissInstall && (
          <div className="complete-install-nudge">
            <p className="complete-install-label">Enjoying {APP_NAME}? Keep it one tap away.</p>
            <InstallPrompt
              mode={installMode}
              onInstall={installMode === 'native' ? onInstall : undefined}
              onDismiss={onDismissInstall}
              compact
            />
          </div>
        )}

        </div>
        <div className="complete-actions">
          {isDaily && (
            <button className="btn btn-primary btn-glow btn-complete-primary" onClick={onContinue}>
              {continueLabel}
            </button>
          )}
          {isPack && (
            <button className="btn btn-primary btn-glow btn-complete-primary" onClick={onContinue}>
              {hasNextPackLevel ? 'Next level' : continueLabel}
            </button>
          )}
          {!isDaily && !isPack && (
            <button className="btn btn-primary btn-glow btn-complete-primary" onClick={onContinue}>
              {continueLabel}
            </button>
          )}
          {isDaily && onShare && (
            <button className="btn btn-glass btn-complete-secondary" onClick={onShare}>
              Share daily
            </button>
          )}
          {onCopyResult && (
            <button className="btn btn-glass btn-complete-secondary" onClick={handleCopyResult}>
              {resultCopied ? 'Copied result' : 'Copy result'}
            </button>
          )}
          {!isDaily && !isPack && onPlayAgain && (
            <button className="btn btn-glass btn-complete-secondary" onClick={onPlayAgain}>
              {playAgainLabel}
            </button>
          )}
          {onPlayAnother && (
            <button type="button" className="btn btn-glass btn-complete-secondary" data-play-another onClick={onPlayAnother}>
              Play another
            </button>
          )}
          {onTryArchive && (
            <button type="button" className="btn btn-glass btn-complete-secondary" data-try-archive onClick={onTryArchive}>
              Try the archive
            </button>
          )}
          {!isDaily && !isPack && onShare && (
            <button className="btn btn-glass btn-complete-secondary" onClick={onShare}>
              Share result
            </button>
          )}
          {!isDaily && !isPack && onCopyChallenge && (
            <button className="btn btn-glass btn-complete-secondary" onClick={handleCopyChallenge}>
              {challengeCopied ? 'Copied!' : 'Copy challenge link'}
            </button>
          )}
          {!hideHomeLink && (
            <button className="btn-complete-home-link" onClick={onMainMenu}>
              Home
            </button>
          )}
        </div>
      </div>
    </div>
  );
}