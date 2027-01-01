import type { PointerEvent } from 'react';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

interface CrosswordKeyboardProps {
  onLetter: (letter: string) => void;
  onBackspace: () => void;
}

export function CrosswordKeyboard({ onLetter, onBackspace }: CrosswordKeyboardProps) {
  const press = (event: PointerEvent<HTMLButtonElement>, action: () => void) => {
    event.preventDefault();
    action();
  };

  return (
    <div className="xw-keys" aria-label="Crossword keyboard">
      {ROWS.map((row) => (
        <div className="xw-key-row" key={row}>
          {row.split('').map((letter) => (
            <button
              key={letter}
              type="button"
              className="xw-key"
              data-xw-key={letter}
              aria-label={letter}
              onPointerDown={(event) => press(event, () => onLetter(letter))}
            >
              {letter}
            </button>
          ))}
          {row.startsWith('Z') && (
            <button
              type="button"
              className="xw-key xw-key-wide"
              data-xw-key="BACK"
              aria-label="Backspace"
              onPointerDown={(event) => press(event, onBackspace)}
            >
              Delete
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
