/* ============================================================
   Wedding Planner Studio configuration — the only file Brad needs to edit.
   ============================================================ */
window.WEDDING_PLANNER_CONFIG = {
  APP_NAME: 'Wedding Planner Studio',
  APP_URL: 'https://muckandcollc.com/wedding-planner/',
  PRICE_DISPLAY: '$19',

  /* STRIPE PAYMENT LINK (live)
     1. In Stripe (acct_1UrPHbE6JIn4P5CE): create a $19 one-time product + Payment Link.
     2. Paste the live buy.stripe.com link below, replacing the placeholder.
     3. After payment, redirect to:
        https://muckandcollc.com/wedding-planner/?unlock=WEDDING-…  (exact code is in README.md)
     While the placeholder is here, the Pro modal shows an unlock-code field only. */
  STRIPE_PAYMENT_LINK: 'https://buy.stripe.com/aFadR9bUM7uMaU68a7cfK05',

  /* Unlock codes are SHA-256 hashes so plain codes are not in page source.
     To add a code: node -e "console.log(require('crypto').createHash('sha256').update('YOUR-CODE'.toLowerCase()).digest('hex'))"
     Codes are checked case-insensitively. */
  PRO_UNLOCK_CODE_HASHES: [
    '19db7099d4983b138d775ac4b092568bfc3a8289d47b38b8f4959e1e8ee7d5ff',
    '9e449f89d64694a64944f7d3087736bd7f7724c3c788cc1f996ac7fed30dc68b'
  ],

  FREE_MAX_GUESTS: 50,
  FREE_MAX_TABLES: 6,
  WATERMARK_TEXT: 'Made with Wedding Planner Studio • muckandcollc.com/wedding-planner',

  /* REVIEW LINK: shown in the small "Enjoying it? Leave a review" prompt after Pro unlock.
     To switch to a Google review link later, change only this one value. */
  REVIEW_URL: 'mailto:muckandcollc@gmail.com?subject=Review%3A%20Wedding%20Planner%20Studio%20Pro&body=What%20did%20you%20like%20about%20Wedding%20Planner%20Studio%20Pro%3F%0A%0AWhat%20could%20be%20better%3F%0A%0AStar%20rating%20%281-5%29%3A%20'
};
