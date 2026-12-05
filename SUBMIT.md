# DejaGift

**One-line description:** A shared family gift ledger that tells you if a gift was already given before you buy it.

**Theme:** Gifting

**Primitive:** Netlify Server

## How the app uses Netlify

DejaGift is a static single page app with a small server API built entirely on Netlify Functions. Three functions power the app: gifts.js lists the ledger and accepts new entries with strict server-side validation, check.js answers whether a gift (or a very similar one) was already given to the same person, and stats.js returns this year totals plus the top recipients and top givers. All shared state lives in Netlify Blobs, in a store named dejagift under the key gifts, so every visitor with the link sees the same ledger and every new entry is visible to the whole family right away. The netlify.toml redirect maps /api/* to the functions, so the frontend calls plain /api/gifts, /api/check, and /api/stats.
