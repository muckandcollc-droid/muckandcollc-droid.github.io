/* ============================================================
   BayDesk configuration — update STRIPE_PAYMENT_LINK at launch.
   ============================================================ */
window.BAYDESK_CONFIG = {
  APP_NAME: 'BayDesk',
  APP_URL: 'https://muckandcollc.com/plant-contractor/',
  PRICE_DISPLAY: '$49',

  /* STRIPE PAYMENT LINK — live
     1. In Stripe (acct_1UrPHbE6JIn4P5CE): create a $49 one-time product + Payment Link.
     2. Paste the live buy.stripe.com link below, replacing the placeholder.
     3. After payment, redirect to:
        https://muckandcollc.com/plant-contractor/?unlock=PLANT-… (exact code is in local README.md)
     While the placeholder is here, the Pro modal shows an unlock-code field only. */
  STRIPE_PAYMENT_LINK: 'https://buy.stripe.com/7sY6oHaQI2as9Q2bmjcfK07',

  /* Unlock codes are SHA-256 hashes so plain codes are not in page source.
     Codes are checked case-insensitively. */
  PRO_UNLOCK_CODE_HASHES: [
    '7febee1d2b0a5a16738f83c62923d1e857b7c6a8655e39cbba87e1f81059854f',
    '770f3762332ef35b7d4f00a656dbf12ae11625c9f322576f8529684726f3314a'
  ],

  FREE_MAX_PLANTS: 1,
  FREE_MAX_PEOPLE: 10,
  FREE_MAX_PERMITS: 5,
  FREE_MAX_REQUESTS: 10,
  FREE_MAX_EQUIPMENT: 5,
  FREE_MAX_PARTS: 25,
  FREE_MAX_POS: 2,

  /* REVIEW LINK: shown in the small "Enjoying it? Leave a review" prompt after Pro unlock.
     To switch to a Google review link later, change only this one value. */
  REVIEW_URL: 'mailto:muckandcollc@gmail.com?subject=Review%3A%20BayDesk%20Pro&body=What%20did%20you%20like%20about%20BayDesk%20Pro%3F%0A%0AWhat%20could%20be%20better%3F%0A%0AStar%20rating%20%281-5%29%3A%20'
};
