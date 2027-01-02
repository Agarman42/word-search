import {
  SELLER_NAME,
  SUPPORT_EMAIL,
  formatPlusPrice,
  plusRefundLine,
} from './plus/offerConfig';

export function privacyDraft(commerceEnabled = false): string[] {
  const paragraphs = [
    'This is a draft privacy note for WordSeek, a small independent word search game. It is not legal advice.',
    `WordSeek is offered by ${SELLER_NAME}. WordSeek works without an account. Puzzle progress, streaks, settings, achievements, and in-progress boards stay on this device in local storage. The game does not set advertising cookies.`,
    'Daily puzzles are generated from the calendar date, so the board is the same for everyone. The game does not need your name, email, or location to play.',
    'The installed app can cache game files in the browser so WordSeek can open again from this device. Clearing site data removes that cache and local progress.',
    'The pages load Fraunces and Sora from Google Fonts. That request goes to Google and can include standard browser details such as IP address. WordSeek itself does not add a font account or a tracking pixel.',
    'The public site is hosted on GitHub Pages. GitHub may receive standard request logs for page loads, as described in GitHub documentation. WordSeek does not run its own server for play.',
    'Share uses the device share sheet or clipboard. The game does not upload the result. A challenge link can carry a puzzle seed in the page address so another player can open the same board.',
    'Optional analytics hooks exist in the code for events like finishing a daily. The default is a no-op: nothing is sent to a third-party analytics vendor.',
    'You can clear local progress by clearing site data for this game in your browser.',
    `Support: ${SUPPORT_EMAIL}.`,
  ];

  if (!commerceEnabled) return paragraphs;

  return [
    paragraphs[0],
    `WordSeek is offered by ${SELLER_NAME}. WordSeek works without an account. Puzzle progress, streaks, settings, achievements, in-progress boards, and a Plus unlock flag stay on this device in local storage. Review mode for Plus uses session storage for the current tab. The game does not set advertising cookies.`,
    paragraphs[2],
    paragraphs[3],
    paragraphs[4],
    paragraphs[5],
    paragraphs[6],
    'If Plus checkout is on, a payment provider processes the card. WordSeek stores a hashed checkout email, a purchase receipt id, the plan, and whether that purchase is paid, canceled, or refunded. Card numbers stay with the payment provider. The billing portal uses the same customer. Restore uses that email and a one-time link. WordSeek does not say whether an email bought Plus.',
    'The current Plus checkout is test mode. It does not take a live payment. Plans renew yearly until canceled. Production currently hides Plus.',
    'Optional analytics hooks exist in the code for events like opening the Plus screen or finishing a daily. The default is a no-op: nothing is sent to a third-party analytics vendor.',
    'You can clear local progress by clearing site data for this game in your browser. Restore can unlock Plus on another device with the checkout email. No account is required.',
    paragraphs[9],
  ];
}

export function termsDraft(commerceEnabled = false): string[] {
  if (!commerceEnabled) {
    return [
      'This is a draft terms note for WordSeek, a small independent word search game. It is not legal advice.',
      `WordSeek is offered by ${SELLER_NAME}. Today's daily, streaks, sharing, categories, the current packs, Paper and Night looks, and core stats stay playable for free.`,
      'Please play fairly. Do not try to break the game, scrape it at scale, or resell it.',
      'The game is provided as-is. Boards, streaks, and local saves can be lost if site data is cleared or a device fails.',
      `These draft terms can change. Support: ${SUPPORT_EMAIL}.`,
    ];
  }

  return [
    'This is a draft terms note for WordSeek, a small independent word search game. It is not legal advice.',
    `WordSeek is offered by ${SELLER_NAME}. Today's daily for each game stays free. Streaks, sharing, categories, the current packs, Paper and Night looks, and core stats stay playable without Plus.`,
    `Plus is a yearly plan. One game is ${formatPlusPrice()} per year for Word Search, Crossword, or Phrase Flip. All Access is $9.99 per year for every game, including future games. A plan renews each year until you cancel. Cancel in the billing portal. Access stays until the paid period ends. Earlier one-time Plus purchases stay unlocked.`,
    `Refunds: ${plusRefundLine()} A refund removes only the access that purchase granted. Contact ${SUPPORT_EMAIL}.`,
    'Until live payments are turned on, any Plus checkout you see is a labeled test. A test unlock is not a real purchase.',
    'Plus is tied to the purchase record. Restore can re-check that record on another device with the checkout email. Only the player who owns the purchase can open its billing portal.',
    'Please play fairly. Do not try to break the game, scrape it at scale, or resell it.',
    'The game is provided as-is. Boards, streaks, and local saves can be lost if site data is cleared or a device fails.',
    'These draft terms can change before Plus goes on sale.',
  ];
}
