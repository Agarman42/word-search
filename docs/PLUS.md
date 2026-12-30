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

Price is not set. Copy on the Plus screen says a likely range of $4.99 to $6.99.

## Review mode

The paywall is off in the production build.

Turn it on with either:

- URL query: `https://agarman42.github.io/word-search/?plus=1`
- Local env: `VITE_PLUS_ENABLED=true` before `npm run dev` or `npm run build`

`?plus=1` is stored in sessionStorage for that tab so in-app navigation keeps review mode. Use `?plus=0` to turn it off.

The Plus screen labels checkout as test mode. The test adapter writes a local entitlement and never calls a payment network.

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

## Analytics

`trackEvent` sends `paywall_view`, `plus_tap`, `test_purchase`, `daily_complete`, and `share` to an interface. The default client is a no-op. No analytics vendor is included.

## Landing page

The public landing page lives at `https://agarman42.github.io/word-search/landing/`.
The game home stays the default entry at `/word-search/`, including installed apps.

The landing call to action opens today's free Daily. Privacy and terms drafts are linked from the landing page.
Plus appears on the landing page only in review mode, and that card does not show a price.

## Plus placement

Production keeps Plus hidden.

In review mode:

- A new player does not see a Plus sales prompt before the first Daily is finished
- After a finished puzzle, Plus may be offered
- Archive, locked content, Settings, and the landing review card are intentional Plus entries

## Privacy and terms

Draft pages live in the app under Settings and on the landing page. They are plain-language drafts, not legal advice.
