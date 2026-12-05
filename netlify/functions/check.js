import { getAppStore, readGifts, findDuplicates, jsonResponse } from './store.js';

export default async (req) => {
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }
  const url = new URL(req.url);
  const recipient = url.searchParams.get('recipient');
  const gift = url.searchParams.get('gift');
  if (!recipient || !recipient.trim() || !gift || !gift.trim()) {
    return jsonResponse({ error: 'Query params recipient and gift are required.' }, 400);
  }
  const store = getAppStore('dejagift');
  const gifts = await readGifts(store);
  const matches = findDuplicates(gifts, recipient, gift);
  return jsonResponse({ duplicate: matches.length > 0, matches });
};

export const config = { path: '/api/check' };
