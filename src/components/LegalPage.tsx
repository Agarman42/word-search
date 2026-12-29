import { IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
  onBack: () => void;
}

const PRIVACY = [
  'This is a draft privacy note for WordSeek, a small independent word search game. It is not legal advice.',
  'WordSeek is built to work without an account. Puzzle progress, streaks, settings, and a Plus unlock flag stay on this device in local storage. The game does not set advertising cookies.',
  'Daily puzzles are generated from the calendar date, so the board is the same for everyone. The game does not need your name, email, or location to play.',
  'If you later buy Plus, a payment provider such as Stripe would process the payment. WordSeek would receive only what it needs to confirm that the unlock is paid, such as a purchase receipt id. Card numbers would stay with the payment provider.',
  'The current Plus checkout is a test simulator. It does not contact a payment service and does not charge a card.',
  'Optional analytics hooks exist in the code for events like opening the Plus screen or finishing a daily. The default is a no-op: nothing is sent to a third-party analytics vendor.',
  'You can clear local progress by clearing site data for this game in your browser. A restore button can re-apply a Plus unlock stored on this device.',
  'Questions about this draft can go to the game maker through the public project page for WordSeek.',
];

const TERMS = [
  'This is a draft terms note for WordSeek, a small independent word search game. It is not legal advice.',
  'WordSeek is offered as a free daily puzzle with optional extra content. Today\'s daily, streaks, sharing, categories, and the current packs stay playable without Plus.',
  'Plus is planned as a one-time unlock for extra archive days, Plus packs, larger boards, board themes, and deeper stats. The live price is not set yet.',
  'Until payments are turned on, any Plus checkout you see is a labeled test. A test unlock is not a real purchase and does not create a refund right.',
  'When real payments launch, Plus will be a digital unlock for this game. Access is tied to the purchase record. A restore option will re-check that record.',
  'Please play fairly. Do not try to break the game, scrape it at scale, or resell it.',
  'The game is provided as-is. Boards, streaks, and local saves can be lost if site data is cleared or a device fails.',
  'These draft terms can change before Plus goes on sale. Continued play after a published update means you accept the posted terms.',
];

export function LegalPage({ kind, onBack }: LegalPageProps) {
  const title = kind === 'privacy' ? 'Privacy draft' : 'Terms draft';
  const paragraphs = kind === 'privacy' ? PRIVACY : TERMS;

  return (
    <div className="screen legal-screen">
      <div className="plus-top">
        <button type="button" className="btn-icon-only" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <ScreenHeader title={title} subtitle="Plain language draft. Not legal advice." />
      </div>
      <article className="legal-card panel-card">
        <p className="legal-draft-flag">Draft for review. Not legal advice.</p>
        {paragraphs.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </article>
    </div>
  );
}
