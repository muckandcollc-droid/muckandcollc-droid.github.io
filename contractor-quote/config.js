/* ============================================================
   FieldQuote configuration — the only file Brad needs to edit.
   ============================================================ */
window.FIELDQUOTE_CONFIG = {
  APP_NAME: 'FieldQuote',
  APP_URL: 'https://muckandcollc-droid.github.io/contractor-quote/',
  PRICE_DISPLAY: '$19',

  /* STRIPE PAYMENT LINK
     1. In Stripe: Payment Links > create a $19 one-time link for FieldQuote Pro.
     2. Paste the link between the quotes below, replacing the placeholder.
     3. In the link's "After payment" settings choose "Don't show confirmation page,
        redirect customers to your website" and enter:
        https://muckandcollc-droid.github.io/contractor-quote/?unlock=...   (exact URL is in README.md)
        Buyers who land back on the app with that link are unlocked automatically.
     While the placeholder is still here, the Pro modal shows
     "Checkout coming online — enter your unlock code below" instead of a buy button. */
  STRIPE_PAYMENT_LINK: 'https://buy.stripe.com/aFafZh5wo3ew1jw4XVcfK00',

  /* Unlock codes are stored as SHA-256 hashes so the plain codes are not in the page source.
     To add a code: run  node -e "console.log(require('crypto').createHash('sha256').update('YOUR-CODE').digest('hex'))"
     and paste the hash here. Codes are checked case-insensitively. */
  PRO_UNLOCK_CODE_HASHES: [
    '7af0426c80d3e31ca3f2785c345d2dd46e9dd15ed1ae4c5ff0ca0e77ac4cf0ce',
    '08cbd297d998df89ad160a318ed35bbb5b62e770fadf5625eccc215a4c26c84f'
  ],

  FREE_SAVED_JOBS: 3,
  WATERMARK_TEXT: 'Made with FieldQuote • muckandcollc-droid.github.io/contractor-quote',
  /* REVIEW LINK: shown in the small "Enjoying it? Leave a review" prompt after Pro unlock.
     To switch to a Google review link later, change only this one value. */
  REVIEW_URL: 'mailto:muckandcollc@gmail.com?subject=Review%3A%20FieldQuote%20Pro&body=What%20did%20you%20like%20about%20FieldQuote%20Pro%3F%0A%0AWhat%20could%20be%20better%3F%0A%0AStar%20rating%20%281-5%29%3A%20'
};
