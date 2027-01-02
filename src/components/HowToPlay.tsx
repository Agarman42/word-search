import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { HOW_TO, hasSeenHowTo, markHowToSeen, type HowToGame } from '../lib/howToPlay';

interface HowToPlayProps {
  game?: HowToGame;
  onClose: () => void;
}

function RowIcon({ id }: { id: string }) {
  const dot = (x: number, on: boolean) => (
    <circle key={x} cx={x} cy="16" r="2.2" className={on ? 'is-on' : ''} />
  );
  let marks = <rect x="6" y="8" width="20" height="16" rx="3" />;
  if (id === 'strikes') marks = <>{[4, 10, 16, 22, 28].map((x, i) => dot(x, i === 0))}</>;
  else if (id === 'coins') marks = <><circle cx="16" cy="16" r="8" /><text x="16" y="19" textAnchor="middle">A</text></>;
  else if (id === 'consonants' || id === 'type') marks = <><rect x="5" y="10" width="6" height="8" rx="1.4" /><rect x="13" y="10" width="6" height="8" rx="1.4" className="is-on" /><rect x="21" y="10" width="6" height="8" rx="1.4" /></>;
  else if (id === 'solve') marks = <><path d="M8 22 L16 8 L24 22" /><path d="M11 17 H21" /></>;
  else if (id === 'score') marks = <><rect x="7" y="18" width="4" height="6" /><rect x="14" y="12" width="4" height="12" className="is-on" /><rect x="21" y="8" width="4" height="16" className="is-on" /></>;
  else if (id === 'trio' || id === 'timer') marks = <><circle cx="16" cy="16" r="8" /><path d="M16 11 V16 L20 18" /></>;
  else if (id === 'swipe') marks = <><path d="M6 22 L22 8" /><path d="M14 8 H22 V16" /></>;
  else if (id === 'list') marks = <><path d="M8 10 H24" /><path d="M8 16 H24" /><path d="M8 22 H18" /></>;
  else if (id === 'miss') marks = <><path d="M10 10 L22 22" /><path d="M22 10 L10 22" /></>;
  else if (id === 'daily') marks = <><rect x="7" y="8" width="18" height="16" rx="2" /><path d="M7 13 H25" /><path d="M12 6 V10" /><path d="M20 6 V10" /></>;
  else if (id === 'hint') marks = <><circle cx="16" cy="13" r="5" /><path d="M13 19 H19" /><path d="M14 22 H18" /></>;
  else if (id === 'clues') marks = <><path d="M8 16 H24" /><path d="M12 12 L8 16 L12 20" /><path d="M20 12 L24 16 L20 20" /></>;
  else if (id === 'reveal') marks = <><path d="M5 16 Q16 8 27 16 Q16 24 5 16 Z" /><circle cx="16" cy="16" r="2.4" className="is-on" /></>;
  else if (id === 'archive') marks = <><rect x="8" y="8" width="16" height="4" rx="1" /><rect x="6" y="14" width="20" height="4" rx="1" className="is-on" /><rect x="8" y="20" width="16" height="4" rx="1" /></>;
  return (
    <svg className="howto-icon-svg" viewBox="0 0 32 32" aria-hidden="true">
      {marks}
    </svg>
  );
}

export function HowToPlay({ game = 'word-search', onClose }: HowToPlayProps) {
  const content = HOW_TO[game];
  const dialogRef = useRef<HTMLDivElement>(null);
  const gotItRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    gotItRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea')]
        .filter((node) => !node.hasAttribute('disabled'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      previous?.focus();
    };
  }, [onClose]);

  const dialog = (
    <div className="how-to-play-overlay" data-howto={game} onClick={onClose}>
      <div
        ref={dialogRef}
        className="how-to-play-card panel-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="howto-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="how-to-play-header">
          <div>
            <h2 id="howto-title" className="display-font">How to play</h2>
            <p className="howto-game">{content.title}</p>
          </div>
          <button type="button" className="how-to-play-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <ul className="howto-rows">
          {content.rows.map((row) => (
            <li key={row.id} className="howto-row">
              <span className="howto-icon"><RowIcon id={row.id} /></span>
              <span className="howto-copy">
                <strong>{row.title}</strong>
                <span>{row.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <button ref={gotItRef} type="button" className="btn btn-primary btn-glow how-to-play-done" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}

export function HowToButton({
  open,
  onClick,
  buttonRef,
}: {
  open: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="btn-icon-only howto-help"
      data-howto-open
      aria-label="How to play"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onClick}
    >
      ?
    </button>
  );
}

export function useHowToIntro(game: HowToGame) {
  const [open, setOpen] = useState(() => !hasSeenHowTo(game));
  const openRef = useRef(open);
  const buttonRef = useRef<HTMLButtonElement>(null);
  openRef.current = open;
  const close = useCallback(() => {
    markHowToSeen(game);
    setOpen(false);
    window.setTimeout(() => buttonRef.current?.focus(), 0);
  }, [game]);
  const show = useCallback(() => setOpen(true), []);
  return { open, openRef, close, show, buttonRef };
}
