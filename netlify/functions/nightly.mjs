// Runs every day at 13:00 UTC (5 or 6 a.m. Pacific), whether or not anyone has the site open.
import { refresh } from '../lib/server.mjs';

export default async () => { await refresh(); };

export const config = { schedule: '0 13 * * *' };
