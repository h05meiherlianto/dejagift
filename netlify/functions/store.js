// Shared store helper. Tests inject an in-memory mock by setting
// globalThis.__MOCK_STORE__; in production this falls through to
// the real Netlify Blobs store.
import { getStore } from '@netlify/blobs';

export function getAppStore(name) {
  if (globalThis.__MOCK_STORE__) {
    return globalThis.__MOCK_STORE__;
  }
  return getStore(name);
}

// Normalize a gift name for comparison: lowercase, strip punctuation,
// collapse whitespace.
export function normalizeGiftName(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(name) {
  const norm = normalizeGiftName(name);
  return new Set(norm ? norm.split(' ') : []);
}

// Two gift names are duplicates when they match exactly after
// normalization, or when their token-set Jaccard overlap is >= 0.6.
export function giftsMatch(a, b) {
  const na = normalizeGiftName(a);
  const nb = normalizeGiftName(b);
  if (na === nb) return true;
  const sa = tokenSet(a);
  const sb = tokenSet(b);
  if (sa.size === 0 || sb.size === 0) return false;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  const union = sa.size + sb.size - inter;
  return inter / union >= 0.6;
}

// Find entries in `gifts` for the same recipient (case-insensitive)
// whose gift name matches `gift`. Sorted by year desc.
export function findDuplicates(gifts, recipient, gift) {
  const r = String(recipient).trim().toLowerCase();
  return gifts
    .filter((g) => String(g.recipient).trim().toLowerCase() === r && giftsMatch(g.gift, gift))
    .sort((a, b) => b.year - a.year);
}

// Read the gift list from the store. Missing key or corrupted JSON
// means an empty array, never a crash.
export async function readGifts(store) {
  try {
    const data = await store.get('gifts', { type: 'json' });
    if (!Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function writeGifts(store, gifts) {
  await store.setJSON('gifts', gifts);
}

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
