export type PlusSurface =
  | 'home'
  | 'stats'
  | 'settings'
  | 'archive'
  | 'locked'
  | 'complete'
  | 'landing';

export function hasFinishedFirstDaily(completedDailyDates: string[] | undefined): boolean {
  return (completedDailyDates?.length ?? 0) > 0;
}

/**
 * Sales prompts stay hidden until a new player finishes a Daily.
 * Archive, locked content, Settings, and the landing review card are intentional entries.
 */
export function shouldShowPlusOffer(input: {
  commerceEnabled: boolean;
  hasPlus: boolean;
  hasFinishedDaily: boolean;
  surface: PlusSurface;
  justFinishedDaily?: boolean;
}): boolean {
  if (!input.commerceEnabled) return false;

  if (input.surface === 'settings' || input.surface === 'archive' || input.surface === 'locked') {
    return true;
  }

  if (input.surface === 'landing') {
    return true;
  }

  if (input.hasPlus) {
    return input.surface === 'home';
  }

  if (input.surface === 'complete') {
    return input.hasFinishedDaily || Boolean(input.justFinishedDaily);
  }

  return input.hasFinishedDaily;
}
