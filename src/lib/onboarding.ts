const ONBOARDING_KEY = 'lexis-onboarding-v3';

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === 'done';
  } catch {
    return true;
  }
}

export function markOnboardingComplete(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, 'done');
  } catch {
    /* ignore */
  }
}

export type OnboardingStepType = 'welcome' | 'demo-swipe' | 'demo-wrong' | 'explore';

export const ONBOARDING_STEPS: {
  type: OnboardingStepType;
  title: string;
  body: string;
}[] = [
  {
    type: 'welcome',
    title: 'Swipe. Find. Done.',
    body: "A straight-line hunt. Today's daily is waiting — skip anytime.",
  },
  {
    type: 'demo-swipe',
    title: 'Drag a straight line',
    body: 'Press a letter and swipe through the word. Horizontal, vertical, or diagonal — if it matches the list, it counts.',
  },
  {
    type: 'demo-wrong',
    title: 'Misses are fair',
    body: 'A wrong swipe can be dismissed in 2.5 seconds so it never hits your stats. Then play Daily, a pack, or any category.',
  },
];