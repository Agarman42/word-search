export type HomeAnnouncement = 'install' | 'daily' | 'seasonal';

export interface HomeAnnouncementInput {
  canInstall: boolean;
  showDailyNudge: boolean;
  dailyCompleted: boolean;
  hasSeason: boolean;
}

/**
 * Home shows one announcement at a time.
 * Daily is already the hero CTA, so it never occupies the rail.
 */
export function pickHomeAnnouncements(input: HomeAnnouncementInput): HomeAnnouncement[] {
  if (input.hasSeason) return ['seasonal'];
  if (input.canInstall) return ['install'];
  return [];
}
