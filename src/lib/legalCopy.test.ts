import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LegalPage } from '../components/LegalPage';
import { Settings } from '../components/Settings';
import { DEFAULT_SETTINGS } from '../types';
import { privacyDraft, termsDraft } from './legalCopy';
import { settingsAboutRows, settingsPlusDesc } from './settingsCopy';
import { SELLER_NAME, SUPPORT_EMAIL, formatPlusPrice } from './plus/offerConfig';
import { landingHref, landingLegalHref, withPlusReview } from './launchRoutes';

function publicCopy(commerceEnabled: boolean): string {
  return [...privacyDraft(commerceEnabled), ...termsDraft(commerceEnabled)].join(' ');
}

function renderLegal(kind: 'privacy' | 'terms', commerceEnabled: boolean): string {
  return renderToStaticMarkup(
    createElement(LegalPage, { kind, commerceEnabled, onBack: () => undefined }),
  );
}

function renderSettings(commerceEnabled: boolean): string {
  return renderToStaticMarkup(
    createElement(Settings, {
      settings: DEFAULT_SETTINGS,
      onChange: () => undefined,
      commerceEnabled,
    }),
  );
}

function expectNoCommerceCopy(text: string) {
  expect(text).not.toContain('Plus');
  expect(text).not.toContain('$4.99');
  expect(text.toLowerCase()).not.toContain('refund');
}

describe('legal drafts', () => {
  const production = publicCopy(false);
  const reviewPrivacy = privacyDraft(true).join(' ');
  const reviewTerms = termsDraft(true).join(' ');
  const review = `${reviewPrivacy} ${reviewTerms}`;

  it('stays marked as drafts and avoids placeholder brackets', () => {
    expect(production).toMatch(/draft/i);
    expect(review).toMatch(/draft/i);
    expect(production).not.toMatch(/\[.+\]/);
    expect(review).not.toMatch(/\[.+\]/);
  });

  it('keeps production privacy accurate without Plus commerce copy', () => {
    const privacy = privacyDraft(false).join(' ');
    expect(privacy).toContain('WordSeek works without an account.');
    expect(privacy).toMatch(/Google Fonts/);
    expect(privacy).toMatch(/GitHub Pages/);
    expect(privacy).toMatch(/local storage/);
    expect(privacy).toMatch(/cache/);
    expect(privacy).toContain(SELLER_NAME);
    expect(privacy).toContain(SUPPORT_EMAIL);
    expect(privacy).not.toMatch(/Plus unlock flag|session storage|test simulator/);
    expectNoCommerceCopy(privacy);
  });

  it('keeps production terms complete without Plus commerce copy', () => {
    const terms = termsDraft(false).join(' ');
    expect(terms).toContain(SELLER_NAME);
    expect(terms).toContain(SUPPORT_EMAIL);
    expect(terms).toMatch(/playable for free/);
    expect(terms.match(new RegExp(SUPPORT_EMAIL, 'g'))).toHaveLength(1);
    expectNoCommerceCopy(terms);
  });

  it('shows Plus, price, and refund copy in review mode', () => {
    expect(review).toContain('Plus');
    expect(review).toContain(formatPlusPrice());
    expect(review.toLowerCase()).toContain('refund');
    expect(reviewTerms).toMatch(/Full refund within 14 days/);
    expect(reviewTerms.match(/Full refund within 14 days/g)).toHaveLength(1);
    expect(reviewTerms.match(new RegExp(SUPPORT_EMAIL, 'g'))).toHaveLength(1);
    expect(reviewPrivacy).toContain('WordSeek works without an account.');
    expect(review).toContain(SELLER_NAME);
    expect(review).not.toMatch(/LLC|street address|phone number/i);
  });

  it('renders production legal screens without Plus, price, or refund', () => {
    expectNoCommerceCopy(renderLegal('privacy', false));
    expectNoCommerceCopy(renderLegal('terms', false));
    expect(renderLegal('privacy', false)).toContain('WordSeek works without an account.');
  });

  it('renders review legal screens with Plus, price, and refund', () => {
    const privacy = renderLegal('privacy', true);
    const terms = renderLegal('terms', true);
    expect(privacy).toContain('Plus');
    expect(terms).toContain('Plus');
    expect(terms).toContain('$4.99');
    expect(terms.toLowerCase()).toContain('refund');
  });

  it('does not use em dashes', () => {
    expect(production.includes('\u2014')).toBe(false);
    expect(review.includes('\u2014')).toBe(false);
  });
});

describe('settings about rows', () => {
  it('keeps production Settings free of Plus, price, and refund wording', () => {
    const rows = settingsAboutRows(false);
    expect(rows).toContain('How free play works');
    expect(rows).toContain('Questions, bugs, or saved progress');
    expectNoCommerceCopy(rows);
    expectNoCommerceCopy(renderSettings(false));
  });

  it('keeps review Settings wording with Plus, price, and refund', () => {
    const html = renderSettings(true);
    expect(settingsAboutRows(true)).toContain('Plus');
    expect(settingsAboutRows(true).toLowerCase()).toContain('refund');
    expect(settingsPlusDesc(false)).toContain('$4.99');
    expect(html).toContain('Plus');
    expect(html).toContain('$4.99');
    expect(html.toLowerCase()).toContain('refund');
    expect(html).toContain('Free play, Plus, and refunds');
    expect(html).toContain('Email support about play, saves, or Plus');
  });
});

describe('landing legal review links', () => {
  it('keeps plus=1 on landing legal links in review mode', () => {
    const reviewSearch = withPlusReview('?plus=1', true);
    expect(landingLegalHref('privacy', reviewSearch)).toBe(
      '/word-search/landing/?plus=1&legal=privacy',
    );
    expect(landingLegalHref('terms', reviewSearch)).toBe('/word-search/landing/?plus=1&legal=terms');
    expect(landingHref(reviewSearch)).toBe('/word-search/landing/?plus=1');
    expect(withPlusReview('', true)).toBe('?plus=1');
    expect(landingLegalHref('terms', withPlusReview('', true))).toBe(
      '/word-search/landing/?plus=1&legal=terms',
    );
  });
});
