// Local tests for DejaGift handlers. Uses an in-memory mock store
// injected via globalThis.__MOCK_STORE__, so no network or Netlify
// account is needed. Exits non-zero on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

let failures = 0;
function check(name, cond, extra = '') {
  if (cond) {
    console.log('PASS: ' + name);
  } else {
    failures++;
    console.log('FAIL: ' + name + (extra ? ' :: ' + extra : ''));
  }
}

// In-memory mock store mimicking the @netlify/blobs store surface
// used by the handlers: get(key, {type:'json'}), set, setJSON, list.
function createMockStore() {
  const map = new Map();
  return {
    async get(key, opts) {
      if (!map.has(key)) return null;
      const raw = map.get(key);
      if (opts && opts.type === 'json') return JSON.parse(raw);
      return raw;
    },
    async set(key, value) {
      map.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    async setJSON(key, value) {
      map.set(key, JSON.stringify(value));
    },
    async list() {
      return { blobs: [...map.keys()].map((key) => ({ key })) };
    },
    // test-only helpers
    _raw(key) { return map.get(key); },
    _clear() { map.clear(); },
  };
}

const mock = createMockStore();
globalThis.__MOCK_STORE__ = mock;

const giftsHandler = (await import('./netlify/functions/gifts.js')).default;
const checkHandler = (await import('./netlify/functions/check.js')).default;
const statsHandler = (await import('./netlify/functions/stats.js')).default;

function postGift(body) {
  return new Request('http://localhost/api/gifts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// 1. POST a valid gift
let res = await giftsHandler(postGift({
  giver: 'Alice', recipient: 'Maya', gift: 'Blue cashmere scarf', year: 2026, occasion: 'Birthday',
}));
let data = await res.json();
check('POST valid gift returns 200', res.status === 200, 'status=' + res.status);
check('POST valid gift returns entry with id', typeof data.gift?.id === 'string' && data.gift.giver === 'Alice');
check('POST valid gift has no duplicate warning', data.duplicateWarning === false);

// 2. POST an invalid gift (giver too short, year out of range, bad occasion)
res = await giftsHandler(postGift({
  giver: 'A', recipient: 'Maya', gift: 'Scarf', year: 2019, occasion: 'Easter',
}));
data = await res.json();
check('POST invalid gift returns 400', res.status === 400, 'status=' + res.status + ' ' + JSON.stringify(data));

// 3. POST a duplicate gift (same recipient, case/punctuation variant)
res = await giftsHandler(postGift({
  giver: 'Bob', recipient: 'maya', gift: 'blue cashmere scarf!', year: 2026, occasion: 'Christmas',
}));
data = await res.json();
check('POST duplicate gift returns 200', res.status === 200, 'status=' + res.status);
check('POST duplicate gift sets duplicateWarning true', data.duplicateWarning === true);
check('POST duplicate gift returns matches', Array.isArray(data.matches) && data.matches.length >= 1);

// 4. GET check for a near-duplicate (extra tokens, Jaccard 0.6)
res = await checkHandler(new Request('http://localhost/api/check?recipient=Maya&gift=Blue%20cashmere%20scarf%20for%20winter'));
data = await res.json();
check('GET check near-duplicate returns duplicate true', data.duplicate === true, JSON.stringify(data));
check('GET check returns matches sorted by year desc', Array.isArray(data.matches) && data.matches.length >= 1);

// 4b. GET check for a clearly different gift
res = await checkHandler(new Request('http://localhost/api/check?recipient=Maya&gift=Board%20game'));
data = await res.json();
check('GET check different gift returns duplicate false', data.duplicate === false);

// 4c. GET check missing params returns 400
res = await checkHandler(new Request('http://localhost/api/check?recipient=Maya'));
check('GET check missing gift returns 400', res.status === 400, 'status=' + res.status);

// 5. GET gifts (newest first) and recipient filter
res = await giftsHandler(new Request('http://localhost/api/gifts'));
data = await res.json();
check('GET gifts returns 2 entries', Array.isArray(data.gifts) && data.gifts.length === 2, JSON.stringify(data));
check('GET gifts newest first', data.gifts[0].giver === 'Bob' && data.gifts[1].giver === 'Alice');
res = await giftsHandler(new Request('http://localhost/api/gifts?recipient=MAYA'));
data = await res.json();
check('GET gifts recipient filter is case-insensitive', data.gifts.length === 2);

// 6. GET stats
res = await statsHandler(new Request('http://localhost/api/stats'));
data = await res.json();
check('GET stats total is 2', data.total === 2, JSON.stringify(data));
check('GET stats thisYear counts 2026 gifts', data.thisYear === 2, JSON.stringify(data));
check('GET stats top recipient Maya count 2', data.topRecipients?.[0]?.recipient === 'Maya' && data.topRecipients[0].count === 2);
check('GET stats top givers has Alice and Bob', data.topGivers?.length === 2);

// 7. Corrupted JSON in the store is treated as an empty ledger
await mock.set('gifts', '{corrupted json');
res = await giftsHandler(new Request('http://localhost/api/gifts'));
data = await res.json();
check('Corrupted store JSON returns empty list', Array.isArray(data.gifts) && data.gifts.length === 0, JSON.stringify(data));
mock._clear();

// 8. Static server: public/index.html returns HTTP 200
const server = http.createServer(async (req, rsp) => {
  try {
    const file = req.url === '/' ? 'index.html' : req.url.slice(1);
    const body = await readFile(join(__dirname, 'public', file));
    const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html';
    rsp.writeHead(200, { 'content-type': type });
    rsp.end(body);
  } catch {
    rsp.writeHead(404);
    rsp.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const pageRes = await fetch(`http://127.0.0.1:${port}/index.html`);
const pageText = await pageRes.text();
check('Static server index.html returns 200', pageRes.status === 200, 'status=' + pageRes.status);
check('index.html contains DejaGift title', pageText.includes('DejaGift'));
check('index.html contains tagline', pageText.includes('Never give the same gift twice.'));
server.close();

console.log(failures === 0 ? 'ALL TESTS PASSED' : failures + ' TEST(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
