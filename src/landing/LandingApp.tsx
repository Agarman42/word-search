import { useEffect, useMemo, useState } from 'react';
import { APP_NAME } from '../lib/brand';
import { APP_VERSION } from '../lib/version';
import { isPlusCommerceEnabled } from '../lib/plus/flags';
import { shouldShowPlusOffer } from '../lib/plus/placement';
import {
  browsePacksHref,
  landingHref,
  landingLegalHref,
  playDailyHref,
  plusScreenHref,
  readLaunchIntent,
  withPlusReview,
} from '../lib/launchRoutes';
import { privacyDraft, termsDraft } from '../lib/legalCopy';
import { plusPriceLine, plusRefundLine, supportMailtoHref } from '../lib/plus/offerConfig';
import { AmbientBackground } from '../components/AmbientBackground';
import { LogoMark } from '../components/Icons';
import { ThemeToggle } from '../components/ThemeToggle';

function screenshotSrc(name: string): string {
  return `${import.meta.env.BASE_URL}screenshots/${name}`;
}

export function LandingApp() {
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const intent = readLaunchIntent(search);
  const commerceEnabled = useMemo(() => isPlusCommerceEnabled(), []);
  const showPlus = shouldShowPlusOffer({
    commerceEnabled,
    hasPlus: false,
    hasFinishedDaily: false,
    surface: 'landing',
  });
  const [lightBackground, setLightBackground] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const legal = intent.legal;

  useEffect(() => {
    document.documentElement.classList.toggle('theme-dark', !lightBackground);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', lightBackground ? '#f3efe6' : '#0a0a10');
  }, [lightBackground]);

  const reviewSearch = withPlusReview(search, commerceEnabled);
  const playHref = playDailyHref(reviewSearch);
  const packsHref = browsePacksHref(reviewSearch);
  const privacyHref = landingLegalHref('privacy', reviewSearch);
  const termsHref = landingLegalHref('terms', reviewSearch);
  const boardSrc = screenshotSrc(lightBackground ? 'daily-light.webp' : 'daily-dark.webp');

  if (legal) {
    const paragraphs = legal === 'privacy' ? privacyDraft(commerceEnabled) : termsDraft(commerceEnabled);
    const title = legal === 'privacy' ? 'Privacy draft' : 'Terms draft';
    return (
      <div className="landing-page">
        <AmbientBackground />
        <div className="landing-shell">
          <header className="landing-top">
            <a className="landing-brand" href={landingHref(reviewSearch)}>
              <LogoMark size={32} />
              <span className="display-font">{APP_NAME}</span>
            </a>
            <ThemeToggle lightBackground={lightBackground} onChange={setLightBackground} compact />
          </header>
          <article className="legal-card panel-card">
            <p className="legal-draft-flag">Draft for review. Not legal advice.</p>
            <h1 className="display-font">{title}</h1>
            {paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </article>
          <p className="landing-legal-back">
            <a href={landingHref(reviewSearch)}>Back to WordSeek</a>
          </p>
          <p className="landing-version">v{APP_VERSION}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-page">
      <AmbientBackground />
      <div className="landing-shell">
        {commerceEnabled && (
          <div className="plus-review-chip" role="status">
            Plus review mode. Test checkout only. Production stays hidden.
          </div>
        )}
        <header className="landing-top">
          <a className="landing-brand" href={landingHref(reviewSearch)}>
            <LogoMark size={36} />
            <span className="display-font">{APP_NAME}</span>
          </a>
          <ThemeToggle lightBackground={lightBackground} onChange={setLightBackground} compact />
        </header>

        <section className="landing-hero">
          <div className="landing-hero-copyblock">
            <h1 className="display-font landing-headline">Today's word search is ready</h1>
            <p className="landing-hero-copy">
              One free Daily. The same board for everyone today. No account needed.
            </p>
            <a className="btn btn-primary btn-glow landing-cta" href={playHref}>
              Play today's free Daily
            </a>
            <a className="landing-quiet-link" href={packsHref}>
              Browse puzzle packs
            </a>
          </div>
          <figure className="landing-hero-board panel-card">
            <img
              src={boardSrc}
              alt="Today's WordSeek Daily board with letters and a word list"
              width={390}
              height={640}
            />
          </figure>
        </section>

        <section className="landing-points">
          <article className="panel-card landing-point">
            <h2>A new puzzle every day</h2>
            <p>Play today's free Daily, then share a spoiler-free result if you want.</p>
          </article>
          <article className="panel-card landing-point">
            <h2>Come back for the streak</h2>
            <p>Finish today, then return tomorrow for the next board.</p>
          </article>
        </section>

        {showPlus && (
          <section className="panel-card landing-plus">
            <p className="plus-entry-kicker">WordSeek Plus</p>
            <h2>Optional extra shelf</h2>
            <p>
              {plusPriceLine()} {plusRefundLine()} Today's Daily stays free. Checkout here is a test and does not take payment.
            </p>
            <a className="btn btn-glass landing-cta" href={plusScreenHref(reviewSearch)}>
              See Plus in the game
            </a>
          </section>
        )}

        <section className="landing-close panel-card">
          <h2 className="display-font">Ready when you are</h2>
          <p>Today's board is waiting. One tap starts the free Daily.</p>
          <a className="btn btn-primary btn-glow landing-cta" href={playHref}>
            Play today's free Daily
          </a>
        </section>

        <footer className="landing-footer">
          <a href={privacyHref}>Privacy draft</a>
          <a href={termsHref}>Terms draft</a>
          <a href={supportMailtoHref()}>Support</a>
          <span>v{APP_VERSION}</span>
        </footer>
      </div>
    </div>
  );
}
