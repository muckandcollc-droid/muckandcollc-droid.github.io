/* ============================================================
   FacilityDesk configuration — the only file Brad needs to edit.
   ============================================================ */
window.FACILITYDESK_CONFIG = {
  APP_NAME: 'FacilityDesk',
  APP_URL: 'https://muckandcollc.com/facility-maintenance/',
  PRICE_DISPLAY: '$29',

  /* STRIPE PAYMENT LINK — live
     1. In Stripe (acct_1UrPHbE6JIn4P5CE): create a $29 one-time product + Payment Link.
     2. Paste the live buy.stripe.com link below, replacing the placeholder.
     3. After payment, redirect to:
        https://muckandcollc.com/facility-maintenance/?unlock=FACILITY-… (exact code is in local README.md)
     While the placeholder is here, the Pro modal shows an unlock-code field only. */
  STRIPE_PAYMENT_LINK: 'https://buy.stripe.com/5kQ4gzbUMcP6e6ieyvcfK06',

  /* Unlock codes are SHA-256 hashes so plain codes are not in page source.
     To add a code: node -e "console.log(require('crypto').createHash('sha256').update('YOUR-CODE'.toLowerCase()).digest('hex'))"
     Codes are checked case-insensitively. */
  PRO_UNLOCK_CODE_HASHES: [
    'e3d138fb3f3c579b6f1418b96ee8ddb8652509f4e426cddf07cf7fa6105f948a',
    '34e9a6460c6d5756019e6c77d92b61ea628092a245c18e81ce1581d108b61e8f'
  ],

  FREE_MAX_BUILDINGS: 1,
  FREE_MAX_ASSETS: 15,
  FREE_MAX_WORK_ORDERS: 25,

  /* REVIEW LINK: shown in the small "Enjoying it? Leave a review" prompt after Pro unlock.
     To switch to a Google review link later, change only this one value. */
  REVIEW_URL: 'mailto:support@muckandcollc.com?subject=Review%3A%20FacilityDesk%20Pro&body=What%20did%20you%20like%20about%20FacilityDesk%20Pro%3F%0A%0AWhat%20could%20be%20better%3F%0A%0AStar%20rating%20%281-5%29%3A%20'
};
