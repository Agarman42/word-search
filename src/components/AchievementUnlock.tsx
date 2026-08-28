import type { Achievement } from '../types';
import { AchievementIcon } from './Icons';

interface AchievementUnlockProps {
  achievement: Achievement;
  onDismiss: () => void;
}

export function AchievementUnlock({ achievement, onDismiss }: AchievementUnlockProps) {
  return (
    <button
      type="button"
      className="unlock-toast"
      onClick={onDismiss}
      aria-label={`Unlocked ${achievement.title}. Dismiss.`}
    >
      <AchievementIcon id={achievement.id} size={28} />
      <span className="unlock-toast-copy">
        <span className="unlock-toast-kicker">Unlocked</span>
        <span className="unlock-toast-title">{achievement.title}</span>
      </span>
    </button>
  );
}
