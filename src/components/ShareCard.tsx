import { useState } from 'react';
import type { GameRecord, PuzzleOptions } from '../types';
import { APP_NAME } from '../lib/brand';
import { formatTime } from '../lib/gameLogic';
import {
  copyToClipboard,
  generateChallengeUrl,
  generateShareText,
  shareOrCopy,
} from '../lib/share';
import {
  foundWordLengths,
  renderShareImage,
  type ShareBoardSnapshot,
} from '../lib/shareImage';
import { isFlawlessResult } from '../lib/microcopy';
import { shareTileColor } from '../lib/shareGrid';
import { getCategory } from '../lib/wordLists';
import { trackEvent } from '../lib/plus/analytics';
import { IconSpark, IconStreak } from './Icons';

interface ShareCardProps {
  record: GameRecord;
  dailyNumber?: number;
  seed: string;
  streak?: number;
  challengeExtras?: {
    gridSize: number;
    wordCount: number;
    options: PuzzleOptions;
  };
  snapshot?: ShareBoardSnapshot | null;
  onClose: () => void;
}

export function ShareCard({
  record,
  dailyNumber,
  seed,
  streak = 0,
  challengeExtras,
  snapshot,
  onClose,
}: ShareCardProps) {
  const [status, setStatus] = useState<string | null>(null);
  const wordLengths = foundWordLengths(snapshot);
  const shareText = generateShareText(record, dailyNumber, { streak, wordLengths });
  const challengeUrl = generateChallengeUrl(seed, record.category, challengeExtras);
  const flawless = isFlawlessResult(record);
  const categoryLabel = snapshot?.categoryLabel ?? getCategory(record.category).name;

  const flash = (msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(null), 2200);
  };

  const copyResult = async () => {
    const ok = await copyToClipboard(shareText);
    if (ok) trackEvent('share', { method: 'copy' });
    flash(ok ? 'Copied!' : 'Copy failed');
  };

  const shareTextResult = async () => {
    const result = await shareOrCopy(shareText);
    if (result === 'shared' || result === 'copied') {
      trackEvent('share', { method: result });
    }
    flash(result === 'shared' ? 'Shared!' : result === 'copied' ? 'Copied!' : 'Could not share');
  };

  const shareImage = async () => {
    const blob = await renderShareImage(record, dailyNumber, streak, snapshot);
    if (blob && typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], 'wordseek-daily.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: APP_NAME,
            text: shareText,
          });
          flash('Shared!');
          return;
        }
      } catch {
        /* fall through */
      }
    }
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wordseek-daily.png';
      a.click();
      URL.revokeObjectURL(url);
      flash('Image saved!');
      return;
    }
    await shareTextResult();
  };

  const copyLink = async () => {
    const ok = await copyToClipboard(challengeUrl);
    flash(ok ? 'Link copied!' : 'Copy failed');
  };

  return (
    <div
      className="share-card-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
    >
      <div className="share-card-visual glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="share-visual-card">
          <header className="share-visual-header">
            <span className="share-visual-brand">{APP_NAME}</span>
            <span className="share-visual-daily">
              {dailyNumber ? `Daily #${dailyNumber}` : ''}
              {`${dailyNumber ? ' · ' : ''}${categoryLabel}`}
            </span>
          </header>
          {wordLengths.length > 0 && (
            <div className="share-emoji-grid" aria-label="Spoiler-free result grid">
              {wordLengths.map((len, i) => (
                <div key={`${len}-${i}`} className="share-emoji-row">
                  {Array.from({ length: len }).map((_, c) => (
                    <span
                      key={c}
                      className="share-emoji-tile"
                      style={{ background: shareTileColor(i) }}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
          <p className="share-visual-spoiler-note">Letters stay hidden so the puzzle stays fair.</p>
          <div className="share-visual-stats">
            <div className="share-visual-stat">
              <span className="share-visual-val">{formatTime(record.timeMs)}</span>
              <span className="share-visual-lbl">Time</span>
            </div>
            <div className="share-visual-stat">
              <span className="share-visual-val">{flawless ? '💎' : record.wrongAttempts}</span>
              <span className="share-visual-lbl">{flawless ? 'Flawless' : 'Misses'}</span>
            </div>
            {streak > 0 && (
              <div className="share-visual-stat">
                <span className="share-visual-val share-streak-val">
                  <IconStreak size={14} /> {streak}
                </span>
                <span className="share-visual-lbl">Streak</span>
              </div>
            )}
          </div>
          {flawless && (
            <div className="share-visual-badge">
              <IconSpark size={14} /> Perfect run
            </div>
          )}
        </div>

        <h3 id="share-card-title">Share your result</h3>
        <p className="share-summary">
          {formatTime(record.timeMs)}
          {flawless ? ' · Flawless' : ` · ${record.wrongAttempts} miss${record.wrongAttempts === 1 ? '' : 'es'}`}
          {streak > 0 ? ` · ${streak}-day streak` : ''}
        </p>
        {status && <p className="share-status">{status}</p>}
        <div className="share-actions">
          <button className="btn btn-primary btn-glow" onClick={copyResult}>
            Copy result
          </button>
          <button className="btn btn-glass" onClick={shareTextResult}>
            Share result
          </button>
          <button className="btn btn-glass" onClick={shareImage}>
            Share image
          </button>
          <button className="btn btn-glass" onClick={copyLink}>
            Copy challenge link
          </button>
        </div>
        <button className="share-close" onClick={onClose}>
          Continue
        </button>
      </div>
    </div>
  );
}
