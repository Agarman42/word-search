import {
  PLUS_CURRENCY,
  PLUS_REFUND_DAYS,
  SELLER_NAME,
  SUPPORT_EMAIL,
  formatPlusPrice,
  plusRefundLine,
} from './plus/offerConfig';

export const PRIVACY_DRAFT = [
  'This is a draft privacy note for WordSeek, a small independent word search game. It is not legal advice.',
  `WordSeek is offered by ${SELLER_NAME}. Puzzle progress, streaks, settings, achievements, in-progress boards, and a Plus unlock flag stay on this device in local storage. Review mode for Plus uses session storage for the current tab. The game does not set advertising cookies.`,
  'Daily puzzles are generated from the calendar date, so the board is the same for everyone. The game does not need your name, email, or location to play.',
  'The installed app can cache game files in the browser so WordSeek can open again from this device. Clearing site data removes that cache and local progress.',
  'The pages load Fraunces and Sora from Google Fonts. That request goes to Google and can include standard browser details such as IP address. WordSeek itself does not add a font account or a tracking pixel.',
  'The public site is hosted on GitHub Pages. GitHub may receive standard request logs for page loads, as described in GitHub documentation. WordSeek does not run its own server for play.',
  'Share uses the device share sheet or clipboard. The game does not upload the result. A challenge link can carry a puzzle seed in the page address so another player can open the same board.',
  'If Plus later takes real payments, a payment provider would process the payment. WordSeek would receive only what it needs to confirm that the unlock is paid, such as a purchase receipt id. Card numbers would stay with the payment provider.',
  'The current Plus checkout is a test simulator. It does not contact a payment service and does not charge a card. Production currently hides Plus.',
  'Optional analytics hooks exist in the code for events like opening the Plus screen or finishing a daily. The default is a no-op: nothing is sent to a third-party analytics vendor.',
  'You can clear local progress by clearing site data for this game in your browser. A restore button can re-apply a Plus unlock stored on this device.',
  `Support: ${SUPPORT_EMAIL}.`,
];

export const TERMS_DRAFT = [
  'This is a draft terms note for WordSeek, a small independent word search game. It is not legal advice.',
  `WordSeek is offered by ${SELLER_NAME}. Today's daily, streaks, sharing, categories, the current packs, Paper and Night looks, and core stats stay playable without Plus.`,
  'Plus is a one-time unlock for a longer daily archive, Plus packs, Giant and Marathon boards, extra board themes, and deeper stats. There is no subscription. Production currently hides Plus. Review mode can show a labeled test checkout.',
  `The Plus price is ${formatPlusPrice()} ${PLUS_CURRENCY}.`,
  `Refunds: ${plusRefundLine()} Contact ${SUPPORT_EMAIL}.`,
  'Until payments are turned on, any Plus checkout you see is a labeled test. A test unlock is not a real purchase.',
  'When real payments launch, Plus will be a digital unlock for this game. Access is tied to the purchase record. A restore option will re-check that record.',
  'Please play fairly. Do not try to break the game, scrape it at scale, or resell it.',
  'The game is provided as-is. Boards, streaks, and local saves can be lost if site data is cleared or a device fails.',
  `These draft terms can change before Plus goes on sale. Support: ${SUPPORT_EMAIL}. The refund window is ${PLUS_REFUND_DAYS} days.`,
];
