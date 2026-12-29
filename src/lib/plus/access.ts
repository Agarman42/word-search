import type { DifficultyPreset } from '../../types';
import { DAILY_ARCHIVE_DAYS, PLUS_ARCHIVE_DAYS, isPlayableDailyDate } from '../dailyArchive';
import { isPlusPack } from '../packs';
import { isPlusBoardTheme, isPlusDifficulty, type BoardThemeId } from './catalog';

export function canUsePlusContent(commerceEnabled: boolean, hasPlus: boolean): boolean {
  if (!commerceEnabled) return true;
  return hasPlus;
}

export function getArchiveWindowDays(commerceEnabled: boolean, hasPlus: boolean): number {
  if (commerceEnabled && hasPlus) return PLUS_ARCHIVE_DAYS;
  return DAILY_ARCHIVE_DAYS;
}

export function isDailyDateLocked(
  dateStr: string,
  today: string,
  commerceEnabled: boolean,
  hasPlus: boolean,
): boolean {
  if (!commerceEnabled || hasPlus) return false;
  const inPlusWindow = isPlayableDailyDate(dateStr, today, PLUS_ARCHIVE_DAYS);
  const inFreeWindow = isPlayableDailyDate(dateStr, today, DAILY_ARCHIVE_DAYS);
  return inPlusWindow && !inFreeWindow;
}

export function canPlayDailyDate(
  dateStr: string,
  today: string,
  commerceEnabled: boolean,
  hasPlus: boolean,
): boolean {
  return isPlayableDailyDate(dateStr, today, getArchiveWindowDays(commerceEnabled, hasPlus));
}

export function canPlayPack(
  packId: string,
  commerceEnabled: boolean,
  hasPlus: boolean,
): boolean {
  if (!isPlusPack(packId)) return true;
  return commerceEnabled && hasPlus;
}

export function canUseDifficulty(
  preset: DifficultyPreset,
  commerceEnabled: boolean,
  hasPlus: boolean,
): boolean {
  if (!isPlusDifficulty(preset)) return true;
  return commerceEnabled && hasPlus;
}

export function canUseBoardTheme(
  theme: BoardThemeId,
  commerceEnabled: boolean,
  hasPlus: boolean,
): boolean {
  if (!isPlusBoardTheme(theme)) return true;
  return commerceEnabled && hasPlus;
}

export function shouldShowPlusEntry(commerceEnabled: boolean): boolean {
  return commerceEnabled;
}
