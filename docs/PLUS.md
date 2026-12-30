# WordSeek Plus

Plus is built and hidden. Production stays on the free game until review mode is turned on.

## What stays free

- Today's daily, streaks, calendar for the last 14 days, and share text
- Categories, current packs, current difficulties, Paper and Night looks
- Core stats

## What Plus includes

- Daily archive out to 90 days
- Plus packs: Night Market, Clockwork, Wild Orchard, Deep Archive
- Giant (16x16) and Marathon (18x18) boards
- Forest, Ocean, Dusk, and Ember board themes
- Deeper stats: 30-day daily rate, average daily time, favorite category

## Decided offer

These values live in `src/lib/plus/offerConfig.ts`. Screens, drafts, and docs should read from that module.

- Price: $4.99 USD, one-time unlock, no subscription
- Refunds: full refund within 14 days of purchase, on request to support
- Support: `agarman.938@mail.grokbot.com`
- Seller: AWG Rentals

The seller name stays in that one constant. Indiana good standing is not yet confirmed. Legal pages stay marked as drafts. Do not add a street address, phone number, or a legal suffix.

## Review mode

The paywall is off in the production build.

Turn it on with either:

- URL query: `https://agarman42.github.io/word-search/?plus=1`
- Local env: `VITE_PLUS_ENABLED=true` before `npm run dev` or `npm run build`

`?plus=1` is stored in sessionStorage for that tab so in-app navigation keeps review mode. Use `?plus=0` to turn it off.

The Plus screen labels checkout as test mode. The test adapter writes a local entitlement and never calls a payment network. Review mode may show the $4.99 price and the 14 day refund line. Production does not show Plus, the price, a refund line, or a paywall.

Production Settings rows stay on free-play wording. Terms says "How free play works". Support says "Questions, bugs, or saved progress". Review mode may keep the Plus wording on those rows.

Public privacy and terms drafts hide Plus, the price, the refund policy, and test checkout unless Plus commerce is enabled. Review mode shows those paragraphs on the in-game legal screens and on the landing privacy and terms pages. Landing links between the landing page and its legal pages keep `?plus=1` in review mode. Production drafts still cover storage, caching, Google Fonts, hosting, the seller, and support. They also say WordSeek works without an account.

## Payment adapter

`src/lib/plus/payments.ts` exposes `PaymentAdapter` with `purchasePlus` and `restorePurchases`.

The shipped adapter is `testPaymentAdapter`. Later, add a Stripe Checkout or Payment Links adapter and return it from `getPaymentAdapter()`. Keep the Plus screen on that interface.

## Entitlement and later server checks

The unlock lives in `localStorage` under `wordseek-plus-entitlement-v1`.

A later server path should:

1. Start Checkout on the server or with a Payment Link.
2. Receive the paid session or receipt id.
3. Verify it on a trusted server. Do not trust a client-only flag for real money.
4. Save `source: "server"` and `verifiedAt` after the check.

`entitlementNeedsServerCheck()` marks non-test grants that still need that step. This repo does not build the server.

## What real payments still need

- A payment provider account
- A server receipt check
- Restoring a purchase on another device
- Confirmed seller details

Do not build those in this version.

## Analytics

`trackEvent` sends `paywall_view`, `plus_tap`, `test_purchase`, `daily_complete`, and `share` to an interface. The default client is a no-op. No analytics vendor is included.

## Landing page

The public landing page lives at `https://agarman42.github.io/word-search/landing/`.
The game home stays the default entry at `/word-search/`, including installed apps.

The landing call to action opens today's free Daily. Privacy and terms drafts are linked from the landing page.
Plus appears on the landing page only in review mode. That review card may show the decided price.
The landing footer Support link may appear in production and opens email to the support address.
Landing privacy and terms links keep `?plus=1` while review mode is on.

## Plus placement

Production keeps Plus hidden.

In review mode:

- A new player does not see a Plus sales prompt before the first Daily is finished
- After a finished puzzle, Plus may be offered
- Archive, locked content, Settings, and the landing review card are intentional Plus entries

## Privacy and terms

Draft pages live in the app under Settings and on the landing page. They are plain-language drafts, not legal advice.
Production drafts describe free play, local storage, caching, Google Fonts, GitHub Pages hosting, the seller, and support.
Review mode adds Plus, the $4.99 price, the 14 day refund policy, and the test checkout.
The refund policy and support address each appear once on the review terms draft.
