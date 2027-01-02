import { useState } from 'react';
import type { BoardThemeId, DifficultyPreset, GameMode, Settings as SettingsType, SoundPack } from '../types';
import { DIFFICULTY_PRESETS, applyDifficultyPreset } from '../lib/difficulty';
import { BOARD_THEMES, isPlusDifficulty } from '../lib/plus/catalog';
import { canUseBoardTheme, canUseDifficulty } from '../lib/plus/access';
import { WORD_LENGTH_PRESETS } from '../lib/wordLength';
import type { WordLengthPreset } from '../types';
import type { InstallMode } from '../lib/install';
import { playSoundPackPreview } from '../lib/feedback';
import { supportMailtoHref } from '../lib/plus/offerConfig';
import { settingsPlusDesc, settingsSupportDesc, settingsTermsDesc } from '../lib/settingsCopy';
import { loadCrosswordProgress, setCrosswordSkipFilled } from '../lib/crossword/storage';
import { loadPhrasePrefs, savePhrasePrefs } from '../lib/phrase/prefs';
import { ScreenHeader } from './ScreenHeader';
import { HowToPlay } from './HowToPlay';
import { markHowToSeen } from '../lib/howToPlay';
import { InstallPrompt } from './InstallPrompt';

interface SettingsProps {
  settings: SettingsType;
  onChange: (patch: Partial<SettingsType>) => void;
  showInstallInSettings?: boolean;
  installMode?: InstallMode | null;
  onInstall?: () => void;
  commerceEnabled?: boolean;
  hasPlus?: boolean;
  hasAnyPlus?: boolean;
  onOpenPlus?: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
}

const GRID_SIZES = [8, 10, 12, 15];
const WORD_COUNTS = [8, 10, 12, 15, 18, 20];
const FONT_SCALES = [
  { value: 1, label: 'S' },
  { value: 1.15, label: 'M' },
  { value: 1.3, label: 'L' },
];

const SOUND_PACKS: { value: SoundPack; label: string; desc: string }[] = [
  { value: 'classic', label: 'Classic', desc: 'Found-word chimes' },
  { value: 'minimal', label: 'Minimal', desc: 'Soft ticks' },
  { value: 'off', label: 'Off', desc: 'Silent' },
];

const GAME_MODES: { value: GameMode; label: string; desc: string }[] = [
  { value: 'relaxed', label: 'Relaxed', desc: 'No timer' },
  { value: 'timed', label: 'Timed', desc: 'Race the clock' },
  { value: 'blitz', label: 'Blitz', desc: '60 seconds' },
  { value: 'zen', label: 'Zen', desc: 'Hidden list' },
  { value: 'coop', label: 'Co-op', desc: 'Pass and play' },
];

export function Settings({
  settings,
  onChange,
  showInstallInSettings,
  installMode,
  onInstall,
  commerceEnabled = false,
  hasPlus = false,
  hasAnyPlus = false,
  onOpenPlus,
  onOpenPrivacy,
  onOpenTerms,
}: SettingsProps) {
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [howToGame, setHowToGame] = useState<'word-search' | 'crossword' | 'phrase'>('word-search');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [skipFilled, setSkipFilled] = useState(() => {
    try {
      return loadCrosswordProgress().skipFilled;
    } catch {
      return true;
    }
  });
  const [largeKeys, setLargeKeys] = useState(() => {
    try {
      return loadPhrasePrefs().largeKeys;
    } catch {
      return false;
    }
  });

  const applyPreset = (preset: keyof typeof DIFFICULTY_PRESETS) => {
    if (!canUseDifficulty(preset, commerceEnabled, hasPlus)) {
      onOpenPlus?.();
      return;
    }
    onChange(applyDifficultyPreset(preset));
  };

  const applyTheme = (theme: BoardThemeId) => {
    if (!canUseBoardTheme(theme, commerceEnabled, hasPlus)) {
      onOpenPlus?.();
      return;
    }
    onChange({ boardTheme: theme });
  };

  const difficultyKeys = (Object.keys(DIFFICULTY_PRESETS) as (keyof typeof DIFFICULTY_PRESETS)[]).filter(
    (key) => commerceEnabled || !isPlusDifficulty(key as DifficultyPreset),
  );

  const currentDifficulty =
    DIFFICULTY_PRESETS[settings.difficultyPreset as keyof typeof DIFFICULTY_PRESETS]?.label ??
    settings.difficultyPreset;
  const currentLength = WORD_LENGTH_PRESETS[settings.wordLengthPreset]?.label ?? settings.wordLengthPreset;
  const currentMode = GAME_MODES.find((m) => m.value === settings.gameMode)?.label ?? settings.gameMode;
  const soundLabel = SOUND_PACKS.find((p) => p.value === settings.soundPack)?.label ?? settings.soundPack;
  const letterSize = FONT_SCALES.find((s) => s.value === settings.fontScale)?.label ?? 'S';

  return (
    <div className="screen settings-screen">
      <ScreenHeader title="Settings" subtitle="Scan once. Change what you need." />

      <div className="settings-sections">
        <div className="settings-games">
        <section className="settings-section" aria-label="Word Search settings">
          <h3>Word Search</h3>
          <p className="settings-current">
            {currentDifficulty} · {currentLength} · {currentMode}
            {settings.allowBackwards ? ' · backwards' : ''}
          </p>
          <div className="setting-options difficulty-grid">
            {difficultyKeys.map((key) => {
              const locked = !canUseDifficulty(key, commerceEnabled, hasPlus);
              return (
              <button
                key={key}
                className={`mode-btn ${settings.difficultyPreset === key ? 'active' : ''} ${locked ? 'is-locked' : ''}`}
                onClick={() => applyPreset(key)}
              >
                <span className="mode-label">{DIFFICULTY_PRESETS[key].label}{locked ? ' · Plus' : ''}</span>
                <span className="mode-desc">{DIFFICULTY_PRESETS[key].desc}</span>
              </button>
              );
            })}
          </div>

          <p className="settings-hint settings-hint-inline">Word length · {currentLength}</p>
          <div className="setting-options word-length-options">
            {(Object.keys(WORD_LENGTH_PRESETS) as WordLengthPreset[]).map((key) => (
              <button
                key={key}
                className={`mode-btn ${settings.wordLengthPreset === key ? 'active' : ''}`}
                onClick={() => onChange({ wordLengthPreset: key })}
              >
                <span className="mode-label">{WORD_LENGTH_PRESETS[key].label}</span>
                <span className="mode-desc">{WORD_LENGTH_PRESETS[key].desc}</span>
              </button>
            ))}
          </div>

          <p className="settings-hint settings-hint-inline">Mode · {currentMode}</p>
          <div className="mode-options">
            {GAME_MODES.map((mode) => (
              <button
                key={mode.value}
                className={`mode-btn ${settings.gameMode === mode.value ? 'active' : ''}`}
                onClick={() => onChange({ gameMode: mode.value })}
              >
                <span className="mode-label">{mode.label}</span>
                <span className="mode-desc">{mode.desc}</span>
              </button>
            ))}
          </div>

          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Allow backwards</span>
              <span className="setting-desc">{settings.allowBackwards ? 'On' : 'Forward only'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.allowBackwards}
              onChange={(e) => onChange({ allowBackwards: e.target.checked })}
            />
          </label>

          {commerceEnabled && (
            <div className="setting-row">
              <span className="setting-label">Board theme · {BOARD_THEMES.find((t) => t.id === settings.boardTheme)?.label ?? 'Classic'}</span>
              <div className="setting-options">
                {BOARD_THEMES.map((theme) => {
                  const locked = !canUseBoardTheme(theme.id, commerceEnabled, hasPlus);
                  return (
                    <button
                      key={theme.id}
                      className={`option-btn ${settings.boardTheme === theme.id ? 'active' : ''} ${locked ? 'is-locked' : ''}`}
                      onClick={() => applyTheme(theme.id)}
                    >
                      {theme.label}{locked ? ' · Plus' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {settings.difficultyPreset === 'custom' && (
            <div className="settings-advanced">
              <button
                type="button"
                className="settings-collapse-trigger"
                onClick={() => setAdvancedOpen((o) => !o)}
                aria-expanded={advancedOpen}
              >
                <h3>Custom grid</h3>
                <span>{advancedOpen ? '▾' : '▸'}</span>
              </button>
              {advancedOpen && (
                <div className="settings-collapse-body">
                  <div className="setting-row">
                    <span className="setting-label">Grid size · {settings.gridSize}×{settings.gridSize}</span>
                    <div className="setting-options">
                      {GRID_SIZES.map((size) => (
                        <button
                          key={size}
                          className={`option-btn ${settings.gridSize === size ? 'active' : ''}`}
                          onClick={() => onChange({ gridSize: size })}
                        >
                          {size}×{size}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="setting-row">
                    <span className="setting-label">Word count · {settings.wordCount}</span>
                    <div className="setting-options">
                      {WORD_COUNTS.map((count) => (
                        <button
                          key={count}
                          className={`option-btn ${settings.wordCount === count ? 'active' : ''}`}
                          onClick={() => onChange({ wordCount: count })}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            className="settings-action-row"
            onClick={() => {
              setHowToGame('word-search');
              setShowHowToPlay(true);
            }}
          >
            <span className="settings-action-label">How to play</span>
            <span className="settings-action-desc">Swipe, misses, and hints</span>
            <span className="settings-action-chevron">→</span>
          </button>
        </section>

        {commerceEnabled && (
        <div className="settings-game-pair">
        <section className="settings-section" aria-label="Crossword settings">
          <h3>Crossword</h3>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Skip filled squares</span>
              <span className="setting-desc">{skipFilled ? 'Jump ahead' : 'Stop on every square'}</span>
            </div>
            <input
              type="checkbox"
              checked={skipFilled}
              onChange={(event) => {
                const next = event.target.checked;
                setSkipFilled(next);
                setCrosswordSkipFilled(next);
              }}
            />
          </label>
          <button
            className="settings-action-row"
            onClick={() => {
              setHowToGame('crossword');
              setShowHowToPlay(true);
            }}
          >
            <span className="settings-action-label">How to play</span>
            <span className="settings-action-desc">Type, check, and reveal</span>
            <span className="settings-action-chevron">→</span>
          </button>
        </section>

        <section className="settings-section" aria-label="Phrase Flip settings">
          <h3>Phrase Flip</h3>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Large keys</span>
              <span className="setting-desc">{largeKeys ? 'Bigger letter keys' : 'Standard keys'}</span>
            </div>
            <input
              type="checkbox"
              checked={largeKeys}
              onChange={(event) => {
                const next = event.target.checked;
                setLargeKeys(next);
                savePhrasePrefs({ largeKeys: next });
              }}
            />
          </label>
          <button
            className="settings-action-row"
            onClick={() => {
              setHowToGame('phrase');
              setShowHowToPlay(true);
            }}
          >
            <span className="settings-action-label">How to play</span>
            <span className="settings-action-desc">Call letters and solve</span>
            <span className="settings-action-chevron">→</span>
          </button>
        </section>
        </div>
        )}
        </div>

        <section className="settings-section">
          <h3>Feel</h3>
          <p className="settings-current">
            {settings.lightBackground ? 'Paper' : 'Night'} · {soundLabel}
            {settings.haptics ? ' · haptics' : ''}
            {settings.showFacts ? ' · facts' : ''}
          </p>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Theme</span>
              <span className="setting-desc">{settings.lightBackground ? 'Paper, every game' : 'Night, every game'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.lightBackground}
              onChange={(e) => onChange({ lightBackground: e.target.checked })}
            />
          </label>

          <div className="setting-row">
            <span className="setting-label">Sound · {soundLabel}</span>
            <div className="setting-options sound-pack-row">
              {SOUND_PACKS.map((pack) => (
                <button
                  key={pack.value}
                  className={`option-btn ${settings.soundPack === pack.value ? 'active' : ''}`}
                  onClick={() => {
                    onChange({
                      soundPack: pack.value,
                      sound: pack.value !== 'off',
                    });
                    if (pack.value !== 'off') {
                      playSoundPackPreview({ sound: true, soundPack: pack.value });
                    }
                  }}
                >
                  {pack.label}
                </button>
              ))}
            </div>
          </div>

          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Haptics</span>
              <span className="setting-desc">{settings.haptics ? 'On' : 'Off'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.haptics}
              onChange={(e) => onChange({ haptics: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Did-you-know facts</span>
              <span className="setting-desc">{settings.showFacts ? 'On, under the board' : 'Off'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.showFacts}
              onChange={(e) => onChange({ showFacts: e.target.checked })}
            />
          </label>
        </section>

        <section className="settings-section">
          <h3>Access</h3>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Reduce motion</span>
              <span className="setting-desc">{settings.reduceMotion ? 'On' : 'Off'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => onChange({ reduceMotion: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">Colorblind patterns</span>
              <span className="setting-desc">{settings.colorblindMode ? 'On' : 'Color only'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.colorblindMode}
              onChange={(e) => onChange({ colorblindMode: e.target.checked })}
            />
          </label>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">High contrast</span>
              <span className="setting-desc">{settings.highContrast ? 'On' : 'Off'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => onChange({ highContrast: e.target.checked })}
            />
          </label>
          <div className="setting-row">
            <span className="setting-label">Letter size · {letterSize}</span>
            <div className="setting-options">
              {FONT_SCALES.map((s) => (
                <button
                  key={s.value}
                  className={`option-btn ${settings.fontScale === s.value ? 'active' : ''}`}
                  onClick={() => onChange({ fontScale: s.value })}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <label className="toggle-row">
            <div className="setting-info">
              <span className="setting-label">One-hand mode</span>
              <span className="setting-desc">{settings.oneHandMode ? 'Thumb-zone controls' : 'Off'}</span>
            </div>
            <input
              type="checkbox"
              checked={settings.oneHandMode}
              onChange={(e) => onChange({ oneHandMode: e.target.checked })}
            />
          </label>
        </section>

        {showInstallInSettings && installMode && (
          <section className="settings-section settings-install">
            <h3>Install</h3>
            <InstallPrompt
              mode={installMode}
              onInstall={installMode === 'native' ? onInstall : undefined}
              compact
              showDismiss={false}
            />
          </section>
        )}

        {commerceEnabled && (
          <section className="settings-section">
            <h3>WordSeek Plus</h3>
            <button className="settings-action-row" onClick={onOpenPlus}>
              <span className="settings-action-label">{hasAnyPlus ? 'Plus is unlocked' : 'See Plus'}</span>
              <span className="settings-action-desc">
                {settingsPlusDesc(hasAnyPlus)}
              </span>
              <span className="settings-action-chevron">→</span>
            </button>
          </section>
        )}

        <section className="settings-section settings-about">
          <h3>About</h3>
          <p className="about-text">
            Progress stays on this device. Daily puzzles are the same for everyone.
          </p>
          <button className="settings-action-row" onClick={onOpenPrivacy}>
            <span className="settings-action-label">Privacy draft</span>
            <span className="settings-action-desc">What stays on this device</span>
            <span className="settings-action-chevron">→</span>
          </button>
          <button className="settings-action-row" onClick={onOpenTerms}>
            <span className="settings-action-label">Terms draft</span>
            <span className="settings-action-desc">{settingsTermsDesc(commerceEnabled)}</span>
            <span className="settings-action-chevron">→</span>
          </button>
          <a className="settings-action-row" href={supportMailtoHref()}>
            <span className="settings-action-label">Support</span>
            <span className="settings-action-desc">{settingsSupportDesc(commerceEnabled)}</span>
            <span className="settings-action-chevron">→</span>
          </a>
        </section>
      </div>

      {showHowToPlay && (
        <HowToPlay
          game={howToGame}
          onClose={() => {
            markHowToSeen(howToGame);
            setShowHowToPlay(false);
          }}
        />
      )}
    </div>
  );
}
