import { privacyDraft, termsDraft } from '../lib/legalCopy';
import { IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
  commerceEnabled?: boolean;
  onBack: () => void;
}

export function LegalPage({ kind, commerceEnabled = false, onBack }: LegalPageProps) {
  const title = kind === 'privacy' ? 'Privacy draft' : 'Terms draft';
  const paragraphs = kind === 'privacy' ? privacyDraft(commerceEnabled) : termsDraft(commerceEnabled);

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
