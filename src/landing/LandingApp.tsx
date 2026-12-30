import { useEffect, useMemo, useState } from 'react';
import { APP_NAME } from '../lib/brand';
import { APP_VERSION } from '../lib/version';
import { isPlusCommerceEnabled } from '../lib/plus/flags';
import { shouldShowPlusOffer } from '../lib/plus/placement';
import {
  gameHomeHref,
  landingHref,
  landingLegalHref,
  playDailyHref,
  plusScreenHref,
  readLaunchIntent,
} from '../lib/launchRoutes';
import { PRIVACY_DRAFT, TERMS_DRAFT } from '../lib/legalCopy';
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

  const playHref = playDailyHref(search);
  const homeHref = gameHomeHref(search);
  const privacyHref = landingLegalHref('privacy', search);
  const termsHref = landingLegalHref('terms', search);

  if (legal) {
    const paragraphs = legal === 'privacy' ? PRIVACY_DRAFT : TERMS_DRAFT;
    const title = legal === 'privacy' ? 'Privacy draft' : 'Terms draft';
    return (
      <div className="landing-page">
        <AmbientBackground />
        <div className="landing-shell">
          <header className="landing-top">
            <a className="landing-brand" href={landingHref(search)}>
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
            <a href={landingHref(search)}>Back to WordSeek</a>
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
          <div className="landing-brand">
            <LogoMark size={36} />
            <div>
              <p className="landing-kicker">Daily word search</p>
              <h1 className="display-font">{APP_NAME}</h1>
            </div>
          </div>
          <ThemeToggle lightBackground={lightBackground} onChange={setLightBackground} compact />
        </header>

        <section className="landing-hero panel-card">
          <p className="landing-hero-copy">
            One shared puzzle each day. Swipe letters, keep a local streak, and share a spoiler-free result.
          </p>
          <div className="landing-hero-actions">
            <a className="btn btn-primary btn-glow btn-large landing-cta" href={playHref}>
              Play today's free Daily
            </a>
            <a className="btn btn-glass btn-large landing-cta" href={homeHref}>
              Open the game
            </a>
          </div>
        </section>

        <section className="landing-shots" aria-label="WordSeek screenshots">
          <figure className="landing-shot panel-card">
            <img
              src={screenshotSrc(lightBackground ? 'home-light.webp' : 'home-dark.webp')}
              alt="WordSeek home screen with today's Daily ready to play"
              width={390}
              height={844}
            />
            <figcaption>Home keeps today's Daily one tap away.</figcaption>
          </figure>
          <figure className="landing-shot panel-card">
            <img
              src={screenshotSrc(lightBackground ? 'daily-light.webp' : 'daily-dark.webp')}
              alt="WordSeek daily puzzle board with a word list"
              width={390}
              height={844}
            />
            <figcaption>The Daily board is the same for everyone that day.</figcaption>
          </figure>
        </section>

        <section className="landing-points">
          <article className="panel-card landing-point">
            <h2>Free Daily</h2>
            <p>Today's puzzle, streaks, and sharing stay free. No account is required.</p>
          </article>
          <article className="panel-card landing-point">
            <h2>On this device</h2>
            <p>Progress and settings stay in this browser. Clear site data to reset them.</p>
          </article>
        </section>

        {showPlus && (
          <section className="panel-card landing-plus">
            <p className="plus-entry-kicker">WordSeek Plus</p>
            <h2>Optional extra shelf</h2>
            <p>
              Review mode can show Plus for a longer archive, extra packs, larger boards, themes, and deeper stats.
              Today's Daily stays free. Checkout here is a test and does not take payment.
            </p>
            <a className="btn btn-glass landing-cta" href={plusScreenHref(search)}>
              See Plus in the game
            </a>
          </section>
        )}

        <footer className="landing-footer">
          <a href={privacyHref}>Privacy draft</a>
          <a href={termsHref}>Terms draft</a>
          <span>v{APP_VERSION}</span>
        </footer>
      </div>
    </div>
  );
}
