import { APP_NAME } from '../../lib/brand';
import { LogoMark } from '../Icons';
import { ThemeToggle } from '../ThemeToggle';

const GAMES = [
  {
    id: 'word-search',
    title: 'Word Search',
    kicker: 'Play',
    copy: 'Find the hidden words.',
    enabled: true,
  },
  {
    id: 'wheel',
    title: 'Letter Wheel',
    kicker: 'Play',
    copy: 'Trace letters into words.',
    enabled: true,
  },
  {
    id: 'crossword',
    title: 'Mini Crossword',
    kicker: 'Coming soon',
    copy: 'A compact grid is next.',
    enabled: false,
  },
] as const;

interface GameSwitcherProps {
  lightBackground: boolean;
  onToggleLight: (light: boolean) => void;
  onWordSearch: () => void;
  onLetterWheel: () => void;
}

export function GameSwitcher({
  lightBackground,
  onToggleLight,
  onWordSearch,
  onLetterWheel,
}: GameSwitcherProps) {
  const open = (id: (typeof GAMES)[number]['id']) => {
    if (id === 'word-search') onWordSearch();
    if (id === 'wheel') onLetterWheel();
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
        {GAMES.map((game) => (
          <button
            key={game.id}
            type="button"
            className={`panel-card games-card${game.enabled ? '' : ' is-soon'}`}
            data-games-word-search={game.id === 'word-search' ? '' : undefined}
            data-games-wheel={game.id === 'wheel' ? '' : undefined}
            data-games-crossword={game.id === 'crossword' ? '' : undefined}
            disabled={!game.enabled}
            onClick={() => open(game.id)}
          >
            <span className="games-kicker">{game.kicker}</span>
            <span className="games-title display-font">{game.title}</span>
            <span className="games-copy">{game.copy}</span>
          </button>
        ))}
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
