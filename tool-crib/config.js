/* ============================================================
   CribDesk configuration
   ============================================================ */
window.CRIBDESK_CONFIG = {
  APP_NAME: 'CribDesk',
  APP_URL: 'https://muckandcollc.com/tool-crib/',
  PRICE_DISPLAY: '$69',
  SUPPORT_EMAIL: 'support@muckandcollc.com',

  /* STRIPE PAYMENT LINK — live Stripe Payment Link (approved Dec 29, 2026).
     If empty, the Pro buttons fall back to the in-app Pro modal. */
  PAY_LINK: 'https://buy.stripe.com/14AbJ1aQI2as4vI0HFcfK08',

  /* Unlock codes are stored only as SHA-256 hashes (checked case-insensitively). */
  PRO_UNLOCK_CODE_HASHES: [
    '6258313f194645229d3a76a5a08374b42be9dca449d65525e3fefad122e96ddc',
    'facd0ff1306dcf9efe84079d3ec87e584969351e949d746944ebdfe08ec86186'
  ],

  FREE_MAX_PARTS: 50,
  FREE_MAX_MACHINES: 3,
  FREE_MAX_LABELS: 4,

  REVIEW_URL: 'mailto:support@muckandcollc.com?subject=Review%3A%20CribDesk%20Pro&body=What%20did%20you%20like%20about%20CribDesk%20Pro%3F%0A%0AWhat%20could%20be%20better%3F%0A%0AStar%20rating%20%281-5%29%3A%20'
};
