interface ReviewUnlockToggleProps {
  reviewMode: boolean;
  unlocked: boolean;
  onChange: (on: boolean) => void;
}

export function ReviewUnlockToggle({ reviewMode, unlocked, onChange }: ReviewUnlockToggleProps) {
  if (!reviewMode) return null;
  return (
    <label className="review-unlock" data-review-unlock>
      <input
        type="checkbox"
        checked={unlocked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="review-unlock-copy">
        <span className="review-unlock-kicker">Review tool</span>
        <span className="review-unlock-label">Unlock everything</span>
      </span>
    </label>
  );
}
