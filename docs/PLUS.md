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

These values live in `src/lib/plus/offerConfig.ts`. Screens, drafts, docs, and the checkout worker read from that module.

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

Review mode may show the $4.99 price and the 14 day refund line. Production does not show Plus, the price, a refund line, or a paywall.

If `VITE_PLUS_API_URL` is set and review mode is on, checkout goes through the Plus worker. If that URL is missing, review mode keeps the local test adapter.

Production Settings rows stay on free-play wording. Terms says "How free play works". Support says "Questions, bugs, or saved progress". Review mode may keep the Plus wording on those rows.

Public privacy and terms drafts hide Plus, the price, the refund policy, test checkout, and purchase-data wording unless Plus commerce is enabled. Review mode shows those paragraphs on the in-game legal screens and on the landing privacy and terms pages. Landing links between the landing page and its legal pages keep `?plus=1` in review mode. Production drafts still cover storage, caching, Google Fonts, hosting, the seller, and support. They also say WordSeek works without an account.

## Payment adapter

`src/lib/plus/payments.ts` exposes `PaymentAdapter` with `purchasePlus` and `restorePurchases`.

The production default adapter is `testPaymentAdapter`. Review mode can swap in the Stripe Checkout adapter from `getPaymentAdapter()` when the worker URL is set. Keep the Plus screen on that interface.

The client never sends a price. The worker creates the Checkout Session for 499 cents.

## Purchase flow

The worker lives in `workers/plus`. Persistent storage is D1 on Cloudflare, or local SQLite through `scripts/plus-local-server.ts`.

1. The review client asks the worker to create a Checkout Session.
2. The worker sets the amount from `offerConfig.ts` and returns a confirm nonce. The client keeps that nonce by session id, with a short expiry, and does not place it in a URL. If the nonce cannot be saved, checkout stops with a clear message.
3. Stripe, or the local test checkout page, collects the checkout email.
4. A signed webhook is the source of truth. The worker grants Plus only when the signature, test mode, paid status, fixed amount, `wordseek_plus` metadata, and a Checkout Session this worker created all match.
5. The client confirms with the session id and nonce, including after a page reload, and stores a signed server token.
6. A full refund is stored by payment intent even if it arrives before the paid event. The purchase insert decides paid or refunded in the same statement, so a refund that lands during grant cannot leave the purchase paid. A refunded purchase stays refunded. Later entitlement checks lock Plus.
7. Restore asks for the checkout email and always returns the same generic message after the same minimum response time. Lookup, token write, and email send happen after the response. No token is written for an invalid, unknown, or rate limited email. Expired restore tokens are deleted. A send failure does not change the response. Local mode writes a one-time restore link to the local mailbox.

The worker rejects live Stripe keys and live events. Duplicate webhook ids are ignored. Old signed timestamps are treated as replays. Applying a webhook and recording its id is written so a retry is safe if the process stops between those steps.

Entitlement tokens expire after 24 hours. Refresh is allowed when the presented token itself was issued within the last 30 days. Each successful refresh issues a new token with a new issue time, so an active buyer never has to restore. Only a device that has not refreshed for more than 30 days needs email restore. A refund still locks Plus on the next refresh. The client evaluates stored expiry before first render, when the app returns to the foreground, and after a canceled checkout. If the worker cannot be reached, Plus stays available for a 7 day offline grace period from the last successful check. After that, Plus locks but the signed token stays so the next online load can refresh it. A local test unlock is not locked by that grace. With commerce off, the client adds no focus or visibility listener and makes no entitlement network call. A 5xx, 429, or network error does not delete the entitlement. The client clears it only after a successful response that says Plus is false.

The deployed Worker accepts browser calls only from `https://agarman42.github.io`. It uses `CF-Connecting-IP` for restore rate limits. It rejects requests when a required secret is missing, including the webhook secret. Restore mail uses an email sender interface. The deployed default fails closed with `email_sender_not_configured` until a provider is added.

## Local test

```
npm run plus:server
VITE_PLUS_API_URL=http://127.0.0.1:8787 npm run dev
```

Open `http://127.0.0.1:5173/word-search/?plus=1&open=plus`.

Local checkout is a labeled test page. After restore starts, read the one-time link from `http://127.0.0.1:8787/local/mailbox`. That mailbox route exists only on the local entry point. The deployed Worker returns 404 for it.

`npm test` covers forged and replayed webhooks, duplicate events, wrong amount, unpaid sessions, live mode, refunds, restore, out-of-order refunds, confirm nonce checks, and the deployed mailbox 404.

## What the owner would need later

Do not create these in this version. This repo stays on test mode and does not deploy the worker.

Accounts:

- A Cloudflare account for the Worker and a D1 database
- A Stripe account with test mode keys first
- An email sender account, such as Resend, Postmark, or Amazon SES, if restore mail should leave the local mailbox

Credentials and secrets, stored only in the Worker or local env, never in git:

- `STRIPE_SECRET_KEY` with a `sk_test_` prefix
- `STRIPE_WEBHOOK_SECRET` from the Stripe test webhook endpoint
- `ENTITLEMENT_SIGNING_KEY`
- `EMAIL_PEPPER`
- Later, an email API key for the chosen sender
- A restore email sender wired to the Worker interface. Until then the deployed Worker fails closed and does not send mail.

Email sending setup later:

- Verify a sending domain or sender address
- Send only the restore link, with no purchase details in the subject
- Keep the public restore response the same whether or not the email bought Plus
- Do not turn on live Stripe keys until a separate launch decision

GitHub Pages stays the frontend host. Point `VITE_PLUS_API_URL` at the Worker only for a review build. Leave it unset for the production default.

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
Review mode adds Plus, the $4.99 price, the 14 day refund policy, test checkout, hashed checkout email, and restore.
The refund policy and support address each appear once on the review terms draft.
