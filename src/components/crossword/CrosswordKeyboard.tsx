import { useState, type PointerEvent } from 'react';
import { IconBackspace } from '../Icons';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

interface CrosswordKeyboardProps {
  onLetter: (letter: string) => void;
  onBackspace: () => void;
}

export function CrosswordKeyboard({ onLetter, onBackspace }: CrosswordKeyboardProps) {
  const [pressed, setPressed] = useState('');

  const press = (event: PointerEvent<HTMLButtonElement>, key: string, action: () => void) => {
    event.preventDefault();
    setPressed(key);
    action();
  };

  const release = () => setPressed('');

  return (
    <div className="xw-keys" aria-label="Crossword keyboard">
      {ROWS.map((row) => (
        <div className="xw-key-row" key={row}>
          {row.split('').map((letter) => (
            <button
              key={letter}
              type="button"
              className={`xw-key${pressed === letter ? ' is-pressed' : ''}`}
              data-xw-key={letter}
              aria-label={letter}
              onPointerDown={(event) => press(event, letter, () => onLetter(letter))}
              onPointerUp={release}
              onPointerCancel={release}
              onPointerLeave={release}
            >
              {letter}
            </button>
          ))}
          {row.startsWith('Z') && (
            <button
              type="button"
              className={`xw-key xw-key-wide${pressed === 'BACK' ? ' is-pressed' : ''}`}
              data-xw-key="BACK"
              aria-label="Backspace"
              onPointerDown={(event) => press(event, 'BACK', onBackspace)}
              onPointerUp={release}
              onPointerCancel={release}
              onPointerLeave={release}
            >
              <IconBackspace />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
