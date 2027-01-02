import { APP_NAME } from '../../lib/brand';
import { LogoMark } from '../Icons';
import { ThemeToggle } from '../ThemeToggle';

function SearchArt() {
  return (
    <svg className="games-art-svg" viewBox="0 0 64 64" aria-hidden="true">
      {Array.from({ length: 25 }, (_, i) => {
        const row = Math.floor(i / 5);
        const col = i % 5;
        const on = row === 2 || (col === 1 && row > 0 && row < 4);
        return <rect key={i} className={on ? 'is-on' : ''} x={6 + col * 11} y={6 + row * 11} width="8" height="8" rx="1.6" />;
      })}
    </svg>
  );
}

function PhraseArt() {
  return (
    <svg className="games-art-svg" viewBox="0 0 64 64" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const on = i === 0 || i === 5 || i === 7;
        return <rect key={i} className={on ? 'is-on' : ''} x={6 + col * 14} y={12 + row * 22} width="12" height="16" rx="2.2" />;
      })}
    </svg>
  );
}

function CrosswordArt() {
  const ink = new Set([0, 1, 5, 6, 8, 13, 18, 20, 24, 27, 30, 35]);
  return (
    <svg className="games-art-svg" viewBox="0 0 64 64" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const row = Math.floor(i / 6);
        const col = i % 6;
        return <rect key={i} className={ink.has(i) ? 'is-ink' : 'is-paper'} x={5 + col * 9.2} y={5 + row * 9.2} width="8" height="8" rx="1.2" />;
      })}
    </svg>
  );
}

const ART = {
  'word-search': SearchArt,
  phrase: PhraseArt,
  crossword: CrosswordArt,
} as const;

const GAMES = [
  {
    id: 'word-search',
    title: 'Word Search',
    kicker: 'Play',
    copy: 'Find the hidden words.',
    enabled: true,
  },
  {
    id: 'phrase',
    title: 'Phrase Flip',
    kicker: 'Play',
    copy: 'Call letters. Flip the tiles.',
    enabled: true,
  },
  {
    id: 'crossword',
    title: 'Mini Crossword',
    kicker: 'Play',
    copy: 'Choose Mini or Midi.',
    enabled: true,
  },
] as const;

interface GameSwitcherProps {
  lightBackground: boolean;
  onToggleLight: (light: boolean) => void;
  onWordSearch: () => void;
  onPhraseFlip: () => void;
  onMiniCrossword: () => void;
}

export function GameSwitcher({
  lightBackground,
  onToggleLight,
  onWordSearch,
  onPhraseFlip,
  onMiniCrossword,
}: GameSwitcherProps) {
  const open = (id: (typeof GAMES)[number]['id']) => {
    if (id === 'word-search') onWordSearch();
    if (id === 'phrase') onPhraseFlip();
    if (id === 'crossword') onMiniCrossword();
  };

  return (
    <div className="screen games-screen" data-game-switcher>
      <header className="home-brand">
        <div className="home-brand-mark">
          <LogoMark size={32} />
          <div>
            <h1 className="home-brand-name display-font">{APP_NAME}</h1>
            <p className="home-brand-welcome">Choose a game</p>
          </div>
        </div>
        <ThemeToggle lightBackground={lightBackground} onChange={onToggleLight} compact />
      </header>
      <div className="games-list">
        {GAMES.map((game) => {
          const Art = ART[game.id];
          return (
            <button
              key={game.id}
              type="button"
              className={`panel-card games-card${game.enabled ? '' : ' is-soon'}`}
              data-games-word-search={game.id === 'word-search' ? '' : undefined}
              data-games-phrase={game.id === 'phrase' ? '' : undefined}
              data-games-crossword={game.id === 'crossword' ? '' : undefined}
              disabled={!game.enabled}
              onClick={() => open(game.id)}
            >
              <span className="games-art"><Art /></span>
              <span className="games-kicker">{game.kicker}</span>
              <span className="games-title display-font">{game.title}</span>
              <span className="games-copy">{game.copy}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GatedSwitcher({
  commerceEnabled,
  ...rest
}: GameSwitcherProps & { commerceEnabled: boolean }) {
  if (!commerceEnabled) return null;
  return <GameSwitcher {...rest} />;
}
