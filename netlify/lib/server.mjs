// Shared by the Netlify functions: password check and saving the snapshot.
import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { collect } from './collect.mjs';

// Locked unless THEO_PASSWORD is set AND the caller sends it.
export function allowed(req) {
  const expected = process.env.THEO_PASSWORD;
  if (!expected) return false;
  const hash = v => createHash('sha256').update(v).digest();
  let given = '';
  try { given = decodeURIComponent(req.headers.get('x-theo-key') || ''); } catch { return false; }
  return timingSafeEqual(hash(given), hash(expected));
}

export const denied = () => Response.json(
  { error: process.env.THEO_PASSWORD ? 'Wrong password' : 'THEO_PASSWORD is not set in Netlify yet' },
  { status: 401 });

const store = () => getStore({ name: 'theo', consistency: 'strong' });
export const load = () => store().get('snapshot', { type: 'json' });
export async function refresh() {
  const snapshot = await collect(process.env);
  await store().setJSON('snapshot', snapshot);
  return snapshot;
}
