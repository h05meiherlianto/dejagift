import {
  getAppStore,
  readGifts,
  writeGifts,
  findDuplicates,
  jsonResponse,
} from './store.js';

const OCCASIONS = ['Birthday', 'Christmas', 'Anniversary', 'Graduation', 'Wedding', 'Other'];
const MAX_ENTRIES = 200;

function isStringLen(v, min, max) {
  return typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
}

export function validateGift(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return ['Request body must be a JSON object.'];
  if (!isStringLen(body.giver, 2, 40)) errors.push('giver must be 2-40 characters.');
  if (!isStringLen(body.recipient, 2, 40)) errors.push('recipient must be 2-40 characters.');
  if (!isStringLen(body.gift, 2, 80)) errors.push('gift must be 2-80 characters.');
  if (!Number.isInteger(body.year) || body.year < 2020 || body.year > 2027) {
    errors.push('year must be an integer between 2020 and 2027.');
  }
  if (!OCCASIONS.includes(body.occasion)) {
    errors.push('occasion must be one of: ' + OCCASIONS.join(', ') + '.');
  }
  return errors;
}

export default async (req) => {
  const store = getAppStore('dejagift');

  if (req.method === 'GET') {
    const url = new URL(req.url);
    const recipient = url.searchParams.get('recipient');
    let gifts = await readGifts(store);
    gifts = gifts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (recipient) {
      const r = recipient.trim().toLowerCase();
      gifts = gifts.filter((g) => String(g.recipient).trim().toLowerCase() === r);
    }
    return jsonResponse({ gifts });
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
    }
    const errors = validateGift(body);
    if (errors.length > 0) {
      return jsonResponse({ error: errors.join(' ') }, 400);
    }
    const gifts = await readGifts(store);
    if (gifts.length >= MAX_ENTRIES) {
      return jsonResponse({ error: 'Gift ledger is full (max 200 entries).' }, 400);
    }
    const entry = {
      id: crypto.randomUUID(),
      giver: body.giver.trim(),
      recipient: body.recipient.trim(),
      gift: body.gift.trim(),
      year: body.year,
      occasion: body.occasion,
      createdAt: new Date().toISOString(),
    };
    const matches = findDuplicates(gifts, entry.recipient, entry.gift);
    gifts.push(entry);
    await writeGifts(store, gifts);
    return jsonResponse({ gift: entry, duplicateWarning: matches.length > 0, matches });
  }

  return jsonResponse({ error: 'Method not allowed.' }, 405);
};

export const config = { path: '/api/gifts' };
