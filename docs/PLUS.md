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

- One game: $4.99 USD per year. The player picks Word Search, Crossword, or Phrase Flip.
- All Access: $9.99 USD per year for every game, including future games. The paywall marks it Best value and Save $4.98.
- Renewal: each plan renews yearly until the player cancels. Canceling keeps access until the paid period ends.
- Refunds: full refund within 14 days of that charge, on request to support. A refund removes only the access that purchase granted.
- Earlier one-time Plus purchases stay unlocked for every game. Restore by email still works for those purchases.
- Support: `agarman.938@mail.grokbot.com`
- Seller: AWG Rentals

The seller name stays in that one constant. AWG Rentals, LLC was confirmed Active in Indiana on December 31, 2026. Legal pages stay marked as drafts. Do not add a street address, phone number, or a legal suffix.

## Review mode

The paywall is off in the production build.

Turn it on with either:

- URL query: `https://agarman42.github.io/word-search/?plus=1`
- Local env: `VITE_PLUS_ENABLED=true` before `npm run dev` or `npm run build`

`?plus=1` is stored in sessionStorage for that tab so in-app navigation keeps review mode. Use `?plus=0` to turn it off.

Review mode may show the yearly prices and the 14 day refund line. Production does not show Plus, the price, a refund line, or a paywall.

If `VITE_PLUS_API_URL` is set and review mode is on, checkout goes through the Plus worker. If that URL is missing, review mode keeps the local test adapter. The site reads that URL only from the build. It never reads a worker URL from the query string. A normal visit still hides Plus when the variable is set.

Production Settings rows stay on free-play wording. Terms says "How free play works". Support says "Questions, bugs, or saved progress". Review mode may keep the Plus wording on those rows.

Public privacy and terms drafts hide Plus, the price, the refund policy, test checkout, and purchase-data wording unless Plus commerce is enabled. Review mode shows those paragraphs on the in-game legal screens and on the landing privacy and terms pages. Landing links between the landing page and its legal pages keep `?plus=1` in review mode. Production drafts still cover storage, caching, Google Fonts, hosting, the seller, and support. They also say WordSeek works without an account.

## Payment adapter

`src/lib/plus/payments.ts` exposes `PaymentAdapter` with `purchasePlus`, `restorePurchases`, and `openPortal`.

The production default adapter is `testPaymentAdapter`. Review mode can swap in the Stripe Checkout adapter from `getPaymentAdapter()` when the worker URL is set. Keep the Plus screen on that interface.

The client sends a plan id (`word-search`, `crossword`, `phrase-flip`, or `all-access`). It never sends a price or a list of games. The worker creates a Stripe subscription Checkout Session for 499 cents, or 999 cents for All Access. Test mode only. A live Stripe key is refused before checkout or the billing portal.

## Purchase flow

The worker lives in `workers/plus`. Persistent storage is D1 on Cloudflare, or local SQLite through `scripts/plus-local-server.ts`.

1. The review client asks the worker to create a Checkout Session.
2. The worker sets the amount from `offerConfig.ts` and returns a confirm nonce. The client keeps that nonce by session id, with a short expiry, and does not place it in a URL. If the nonce cannot be saved, checkout stops with a clear message.
3. Stripe, or the local test checkout page, collects the checkout email.
4. A signed webhook is the source of truth. The worker grants the session plan only when the signature, test mode, paid status, the server price for that plan, `wordseek_plus` metadata, and a Checkout Session this worker created all match. A legacy session with no plan id still grants the earlier one-time Plus purchase. An event cannot relabel that session as a cheaper plan.
5. The client confirms with the session id and nonce, including after a page reload, and stores a signed server token.
6. A full refund is stored by payment intent even if it arrives before the paid event. The purchase insert decides paid or refunded in the same statement, so a refund that lands during grant cannot leave the purchase paid. A refunded purchase stays refunded. Later entitlement checks lock Plus.
7. Restore asks for the checkout email and always returns the same generic message after the same minimum response time. Lookup, token write, and email send happen after the response. No token is written for an invalid, unknown, or rate limited email. Expired restore tokens are deleted. A send failure does not change the response. Local mode writes a one-time restore link to the local mailbox.

The worker rejects live Stripe keys and live events. Duplicate webhook ids are ignored. Old signed timestamps are treated as replays. Applying a webhook and recording its id is written so a retry is safe if the process stops between those steps.

Entitlement tokens expire after 24 hours. Refresh is allowed when the presented token itself was issued within the last 30 days. Each successful refresh issues a new token with a new issue time, so an active buyer never has to restore. Only a device that has not refreshed for more than 30 days needs email restore. A refund still locks Plus on the next refresh. The client evaluates stored expiry before first render, when the app returns to the foreground, and after a canceled checkout. If the worker cannot be reached, Plus stays available for a 7 day offline grace period from the last successful check. After that, Plus locks but the signed token stays so the next online load can refresh it. A local test unlock is not locked by that grace. With commerce off, the client adds no focus or visibility listener and makes no entitlement network call. A 5xx, 429, or network error does not delete the entitlement. The client clears it only after a successful response that says Plus is false.

The deployed Worker accepts browser calls only from `https://agarman42.github.io`. It uses `CF-Connecting-IP` for restore rate limits. It rejects requests when a required secret is missing, including the webhook secret. Restore mail uses an email sender interface. With `RESEND_API_KEY` set, the deployed worker sends the restore link through Resend. Without that key, `POST /v1/restore/start` still fails closed with `email_sender_not_configured`. Checkout, webhooks, and `/health` do not need the Resend key. The deployed worker does not serve `/local/checkout` or `/local/mailbox`.

## Local test

```
npm run plus:server
VITE_PLUS_API_URL=http://127.0.0.1:8787 npm run dev
```

Open `http://127.0.0.1:5173/word-search/?plus=1&open=plus`.

Local checkout is a labeled test page. After restore starts, read the one-time link from `http://127.0.0.1:8787/local/mailbox`. That mailbox route and `/local/checkout` exist only on the local entry point. The deployed Worker returns 404 for both.

`npm test` covers forged and replayed webhooks, duplicate events, wrong amount, unpaid sessions, live mode, refunds, restore, out-of-order refunds, confirm nonce checks, and the deployed mailbox 404.

## Hosted test (Stripe test mode only)

This repo does not deploy the worker, create accounts, or store secret values. The worker rejects live Stripe keys and live events. Stay on test mode.

The Pages app has no Content Security Policy. The service worker precaches the game and does not intercept calls to the worker origin, so review mode can call the worker without a policy change.

### D1

Run these from `workers/plus`, in order. The free D1 database is enough.

1. `npx wrangler d1 create wordseek-plus`
2. Copy the printed `database_id` into both `database_id` and `D1_DATABASE_ID` in `workers/plus/wrangler.toml`. Replace the placeholder `00000000-0000-0000-0000-000000000000`. Do not add a second `[[d1_databases]]` block.
3. `npx wrangler d1 execute wordseek-plus --remote --file=schema.sql`
4. From the repo root, `npx tsx scripts/check-plus-d1.ts`. It exits with an error while the placeholder id is still present, or if the two ids differ. `npm test` does not run that script, so local tests stay green with the placeholder committed.
5. Deploy only after that check passes. If the placeholder var is still deployed, every route, including `/health`, returns 503 `d1_database_id_placeholder`.

### Secrets

Set these with `npx wrangler secret put` from `workers/plus`. Do not commit the values. Do not paste them into `wrangler.toml`.

- `STRIPE_SECRET_KEY` with an `sk_test_` prefix only
- `STRIPE_WEBHOOK_SECRET`
- `ENTITLEMENT_SIGNING_KEY` from `openssl rand -hex 32`
- `EMAIL_PEPPER` from a second `openssl rand -hex 32`
- `RESEND_API_KEY`

`npx wrangler deploy` updates the script and the plain `[vars]`. It leaves secrets already stored on the worker in place. Do not pass `--secrets-file` unless that file contains every secret you still need. Secrets omitted from a secrets file are kept. Removing a secret is `npx wrangler secret delete`, which is separate from deploy.

The worker needs `STRIPE_WEBHOOK_SECRET` before it will serve requests, and Stripe needs the worker URL before it can create the webhook. Use a temporary non-empty value for `STRIPE_WEBHOOK_SECRET`, deploy, create the webhook, then `npx wrangler secret put STRIPE_WEBHOOK_SECRET` again with the signing secret Stripe shows. That update does not remove the other secrets, and you do not need a code deploy for it.

### Stripe test webhook

In Stripe test mode, add an endpoint at `https://<worker-host>/v1/webhooks/stripe` for these events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `invoice.payment_failed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.refunded`

`invoice.paid` extends the paid period. `invoice.payment_failed` marks the plan past due and removes access until a later paid invoice. `customer.subscription.updated` with cancel at period end keeps access until that period ends. `customer.subscription.deleted` ends access. A full refund inside 14 days of that charge removes only that purchase. A refund after the window does not.

### Stripe API version

The sandbox account `acct_1Usk1NJZ4JL8oImu` could not be read from this repo. No Stripe secret is stored here, and the local Wrangler login expired on December 31, 2026, so the account default and the webhook endpoint version are unknown.

Every Stripe request from the Worker sends `Stripe-Version: 2025-03-31.basil`. Set the test webhook endpoint to that same version so payload shapes stay fixed. The Worker also accepts the older field names from an endpoint created before Basil.

Basil (`2025-03-31.basil`) moved these fields. The Worker reads both shapes:

- `subscription.current_period_end` and `current_period_start` on the subscription, or on `subscription.items.data[]`
- `invoice.subscription`, or `invoice.parent.subscription_details.subscription` when `invoice.parent.type` is `subscription_details`
- `invoice.payment_intent`, or `invoice_payment.payment.payment_intent` from `GET /v1/invoice_payments` when the event omits it
- Checkout Sessions in `mode=subscription` leave `payment_intent` null. The Worker stores the invoice payment's payment intent so a refund can match, including a refund that arrives before the purchase
- `charge.invoice` on older charges, and `charge.payment_intent` plus the invoice payment list on newer charges. If the stored payment intent is missing, the Worker follows that link to the invoice and subscription

Do not switch the Stripe account to live mode.

The manage screen calls `POST /v1/billing/portal` with the device entitlement token. The worker ignores any customer id in the body and opens the Stripe customer portal for the customer stored on that player's own purchase. A bad token is rejected. A legacy purchase with no Stripe customer has no portal. Canceling in the portal keeps access until the paid period ends.

No new secret is required. Prices are sent as inline `price_data` on the Checkout Session, so there is no price id variable. The existing secret names stay:

- `STRIPE_SECRET_KEY` (`sk_test_` only)
- `STRIPE_WEBHOOK_SECRET`
- `ENTITLEMENT_SIGNING_KEY`
- `EMAIL_PEPPER`
- `RESEND_API_KEY`

Plain vars stay `PUBLIC_APP_URL`, `ALLOWED_ORIGINS`, and `RESEND_FROM`.

Fresh local databases pick up the yearly columns from `schema.sql`. An existing D1 database needs `workers/plus/migrate-yearly.sql` once, run by hand. A second run fails on the duplicate columns. This repo does not deploy the Worker or run that migration.

### Purchase, restore, then refund

Open `https://agarman42.github.io/word-search/?plus=1` after the Pages build includes the worker URL.

1. Buy a yearly plan with Stripe test card `4242 4242 4242 4242`, any future expiry, and any CVC. While `RESEND_FROM` is `WordSeek <onboarding@resend.dev>`, use the email address on the Resend account. Resend only delivers that sender to the account's own email. A verified sender is required before sending to buyers. Set that sender in `RESEND_FROM` and deploy the script again. The API key stays put.
2. Confirm the paid games unlock on that device. Today's daily stays free either way.
3. Open Manage or cancel and continue into the Stripe test customer portal. Only that buyer can open it.
4. Restore before any refund. Ask for a restore link with the checkout email. The public reply is the same generic message for every email. The subject is `WordSeek restore link` and the body is only the link. Open the link. It loads `https://agarman42.github.io/word-search/?plus=1&restore=...` and finishes restore on that device.
5. After restore works, refund the payment in full in the Stripe test dashboard within 14 days. The `charge.refunded` webhook removes that plan on the next refresh and leaves any other valid purchase in place.

Do not switch the Stripe account to live mode.

### Deploy and health

From `workers/plus`, `npx wrangler deploy`. Note the `workers.dev` host. `GET https://<worker-host>/health` should return `{"ok":true,"mode":"test"}`.

### Connect review mode

GitHub Pages stays the frontend host. Add a repository variable named `VITE_PLUS_API_URL` (Settings, Secrets and variables, Actions, Variables). Set it to the worker origin only, for example `https://wordseek-plus.<account>.workers.dev`. No path and no query. The Deploy workflow passes `vars.VITE_PLUS_API_URL` into `npm run build`.

If that variable is unset or empty, the build matches today: a normal visit hides Plus, and `?plus=1` keeps the local test adapter. Do not set `VITE_PLUS_ENABLED` on the Pages build. Changing the variable needs a new Pages build. This repository does not set the variable.

The worker does not log API keys, email addresses, or restore tokens. A non-success response from Resend is a send failure and does not change the public restore reply.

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
Review mode adds Plus, the yearly prices, renewal and cancellation, the 14 day refund policy, test checkout, hashed checkout email, and restore.
The refund policy and support address each appear once on the review terms draft.
