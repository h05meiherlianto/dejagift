import { getAppStore, readGifts, jsonResponse } from './store.js';

function topCounts(items, key, limit = 5) {
  // Group case-insensitively ("Maya" and "maya" are the same person);
  // display name keeps the first-seen casing.
  const counts = new Map();
  for (const item of items) {
    const raw = String(item[key]).trim();
    const k = raw.toLowerCase();
    const cur = counts.get(k) || { name: raw, count: 0 };
    cur.count++;
    counts.set(k, cur);
  }
  return [...counts.values()]
    .map(({ name, count }) => ({ [key]: name, count }))
    .sort((a, b) => b.count - a.count || String(a[key]).localeCompare(String(b[key])))
    .slice(0, limit);
}

export default async (req) => {
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }
  const store = getAppStore('dejagift');
  const gifts = await readGifts(store);
  const thisYear = new Date().getFullYear();
  return jsonResponse({
    total: gifts.length,
    thisYear: gifts.filter((g) => g.year === thisYear).length,
    topRecipients: topCounts(gifts, 'recipient'),
    topGivers: topCounts(gifts, 'giver'),
  });
};

export const config = { path: '/api/stats' };
