# DejaGift

Never give the same gift twice.

DejaGift is a shared family gift ledger. Anyone with the link can log a gift and check before buying, so no one unwraps the same present twice.

## Structure

```
dejagift/
  netlify.toml                 Build config: publish "public", functions "netlify/functions",
                               redirect /api/* to /.netlify/functions/:splat
  package.json                 ESM package, dependency @netlify/blobs
  public/
    index.html                 Single page UI
    styles.css                 Festive, clean styling
    app.js                     Frontend logic (fetch calls to /api/*)
  netlify/functions/
    store.js                   Store helper (getAppStore, duplicate matching, read/write)
    gifts.js                   GET /api/gifts (list, optional ?recipient=), POST /api/gifts (add)
    check.js                   GET /api/check?recipient=&gift= (duplicate check)
    stats.js                   GET /api/stats (totals and top lists)
  test-local.mjs               Local test suite (mock store, no network)
```

## How it works

- State lives in one Netlify Blobs store named `dejagift`, key `gifts`, holding a JSON array of gift entries.
- `POST /api/gifts` validates every field on the server: giver and recipient 2-40 chars, gift 2-80 chars, year an integer 2020-2027, occasion one of Birthday, Christmas, Anniversary, Graduation, Wedding, Other. All fields are required. The ledger holds at most 200 entries.
- Duplicate detection runs on the server and is shared by `POST /api/gifts` and `GET /api/check`: same recipient (case-insensitive) and gift names that match by normalized exact equality (lowercase, punctuation stripped) or token-set Jaccard overlap of 0.6 or more. Matches come back sorted by year, newest first.
- `GET /api/gifts` returns newest first and accepts an optional `?recipient=` filter. `GET /api/stats` returns total gifts, gifts this year, top recipients, and top givers.
- Handlers are defensive: a missing Blobs key or corrupted JSON is treated as an empty ledger, never a crash.

## Run locally

```bash
npm install
npx netlify dev
```

Then open http://localhost:8888. `netlify dev` serves the static site and the functions together, with Blobs working locally.

Without the Netlify CLI, serve the frontend only:

```bash
python3 -m http.server 8000 --directory public
```

Note: the API calls will fail in that mode, because there are no functions running. Use `netlify dev` for the full app.

## Tests

```bash
node test-local.mjs
```

The suite injects an in-memory mock store, calls each handler with real Request objects, and checks: valid POST (200 plus entry), invalid POST (400), duplicate POST (duplicateWarning true), near-duplicate GET check (duplicate true), GET gifts, and GET stats. It exits non-zero on any failure.
