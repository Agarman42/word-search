import { isVowel } from '../../lib/phrase/model';
import { IconBackspace } from '../Icons';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

interface PhraseKeyboardProps {
  called: Record<string, 'hit' | 'miss'>;
  solving: boolean;
  vowelsLeft: number;
  locked: boolean;
  onLetter: (letter: string) => void;
  onBackspace: () => void;
}

export function PhraseKeyboard({
  called,
  solving,
  vowelsLeft,
  locked,
  onLetter,
  onBackspace,
}: PhraseKeyboardProps) {
  const stateOf = (letter: string) => {
    const mark = called[letter];
    const vowel = isVowel(letter);
    const broke = !solving && vowel && !mark && vowelsLeft <= 0;
    const disabled = locked || (!solving && Boolean(mark)) || (solving && mark === 'hit');
    let label = letter;
    if (mark === 'hit') label = `${letter}, found`;
    else if (mark === 'miss') label = solving ? `${letter}, missed, available for the guess` : `${letter}, missed`;
    else if (broke) label = `${letter}, no vowel coins left. Tap for what to do next`;
    else if (vowel && !solving) label = `${letter}, vowel, costs a coin`;
    return { mark, vowel, broke, disabled, label, coin: vowel && !mark && !broke && !solving };
  };

  return (
    <div className="pf-keys" aria-label="Phrase keyboard">
      {ROWS.map((row) => (
        <div className="pf-key-row" key={row}>
          {row.split('').map((letter) => {
            const state = stateOf(letter);
            return (
              <button
                key={letter}
                type="button"
                className={[
                  'pf-key',
                  state.mark === 'hit' ? 'is-hit' : '',
                  state.mark === 'miss' ? 'is-miss' : '',
                  state.coin ? 'is-vowel' : '',
                  state.broke ? 'is-broke' : '',
                ].filter(Boolean).join(' ')}
                data-pf-key={letter}
                aria-label={state.label}
                disabled={state.disabled}
                onClick={() => onLetter(letter)}
              >
                {state.coin ? <span className="pf-coin" aria-hidden="true" /> : null}
                {letter}
              </button>
            );
          })}
          {row.startsWith('Z') && (
            <button
              type="button"
              className="pf-key pf-key-wide"
              data-pf-key="BACK"
              aria-label="Backspace"
              disabled={locked || !solving}
              onClick={onBackspace}
            >
              <IconBackspace />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
