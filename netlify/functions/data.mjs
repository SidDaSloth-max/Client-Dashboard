// GET returns the saved numbers. POST pulls fresh ones ("Update now").
import { allowed, denied, load, refresh } from '../lib/server.mjs';

export default async req => {
  if (!allowed(req)) return denied();
  const snapshot = req.method === 'POST' ? await refresh() : await load() || await refresh();
  return Response.json(snapshot, { headers: { 'Cache-Control': 'no-store' } });
};

export const config = { path: '/api/data' };
