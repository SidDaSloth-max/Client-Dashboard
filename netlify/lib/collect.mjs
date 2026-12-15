// Gathers everything into one "snapshot". Each source fails on its own, so one broken
// key never blanks the whole dashboard.
import { SITES, TESTS } from './sites.mjs';
import { getJSON, googleToken, oauthToken, findProperties, analytics, searchSites, matchSearchSite, search } from './google.mjs';

const DAY = 86400000;
const NETLIFY = 'https://api.netlify.com/api/v1';

export async function netlifySites(fetch, token) {
  return getJSON(fetch, `${NETLIFY}/sites?per_page=100&filter=all`, { headers: { Authorization: `Bearer ${token}` } });
}

const digits = v => String(v ?? '').replace(/\D/g, '');
const last10 = v => digits(v).slice(-10);

// True when a form entry is one of the owner's own tests.
export function isTestLead(s) {
  const d = s.data || {};
  const email = String(d.email || s.email || '').trim().toLowerCase();
  const phone = last10(d.phone);
  const name = String(d.name || s.name || '').trim();
  const message = String(d.message || d.details || '');
  return TESTS.emails.includes(email) || email.endsWith('@example.com')
    || (phone && (TESTS.phones.some(p => last10(p) === phone) || /^55555501\d\d$/.test(phone)))
    || TESTS.names.test(name) || TESTS.messages.test(message);
}

export async function forms(fetch, token, siteId, now = Date.now()) {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await getJSON(fetch, `${NETLIFY}/sites/${siteId}/submissions?per_page=100&page=${page}`, { headers: { Authorization: `Bearer ${token}` } });
    all.push(...batch);
    if (batch.length < 100 || Date.parse(batch.at(-1).created_at) < now - 56 * DAY) break;
  }
  const age = s => (now - Date.parse(s.created_at)) / DAY;
  const isFeedback = s => /feedback/i.test(s.form_name || '');
  const tests = all.filter(isTestLead);
  const real = all.filter(s => !isTestLead(s));
  const recent = real.filter(s => age(s) <= 28);
  const leads = recent.filter(s => !isFeedback(s));
  const clip = (v, n = 120) => String(v ?? '').slice(0, n);
  return {
    now: leads.length,
    before: real.filter(s => age(s) > 28 && age(s) <= 56 && !isFeedback(s)).length,
    feedback: recent.length - leads.length,
    testsIgnored: tests.filter(s => age(s) <= 28).length,
    leads: leads.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 15).map(s => {
      const d = s.data || {};
      return {
        date: s.created_at, form: clip(s.form_name, 40), name: clip(d.name || s.name), email: clip(d.email || s.email),
        phone: clip(d.phone, 30), message: clip(d.message || d.details, 300),
      };
    }),
  };
}

// Calls answered through the AI receptionist, read from its database (it counts by calendar month).
const sha = async v => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);

export async function calls(fetch, url, token, slug, today = new Date()) {
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).format(today).slice(0, 7);
  const testHashes = await Promise.all(TESTS.phones.map(sha));
  const res = await getJSON(fetch, `${url}/pipeline`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify([['SCARD', `calls:${slug}:${month}`], ['SCARD', `callers:${slug}:${month}`], ['HGET', `hits:${slug}:${month}`, 'messages'],
      ...testHashes.map(h => ['SISMEMBER', `callers:${slug}:${month}`, h])]),
  });
  const [total, callers, messages, ...testHits] = res.map(r => {
    if (r.error) throw new Error(r.error);
    return Number(r.result || 0);
  });
  // Calls are stored as ids with no caller, so the count we can clean is unique callers.
  const tests = testHits.reduce((a, b) => a + b, 0);
  return { month, calls: total, callers: callers - tests, testsIgnored: tests, messages };
}

export function alerts(sites, now = Date.now()) {
  const out = [];
  for (const s of sites) {
    const fresh = s.forms?.leads?.filter(l => now - Date.parse(l.date) <= 7 * DAY).length;
    if (fresh) out.push({ type: 'lead', site: s.name, text: `${fresh} new form lead${fresh > 1 ? 's' : ''} in the last 7 days` });
    const v = s.ga?.visitors;
    if (v && v.before >= 10 && v.now < v.before * 0.7) out.push({ type: 'drop', site: s.name, text: `Visitors down ${Math.round((1 - v.now / v.before) * 100)}% (${v.before} to ${v.now})` });
    if (s.search?.sitemapErrors) out.push({ type: 'error', site: s.name, text: `Google reports ${s.search.sitemapErrors} sitemap error(s)` });
  }
  return out;
}

const attempt = async work => {
  try { return await work(); } catch (e) { return { error: String(e.message || e) }; }
};

export async function collect(env, fetch = (...a) => globalThis.fetch(...a)) {
  const source = (ready, start) => ready ? attempt(start) : Promise.resolve(null);
  // Search data comes from the owner's own Google sign-in when it is set up (Search Console will not
  // accept the service account); otherwise it falls back to the service account.
  const ownSearch = env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET && env.GOOGLE_OAUTH_REFRESH_TOKEN;
  const [google, hosting, own] = await Promise.all([
    source(env.GOOGLE_CLIENT_EMAIL && env.GOOGLE_PRIVATE_KEY, async () => {
      const token = await googleToken(fetch, env.GOOGLE_CLIENT_EMAIL, env.GOOGLE_PRIVATE_KEY);
      // Separately, so a problem with one Google product leaves the other working.
      const [properties, entries] = await Promise.all([
        attempt(() => findProperties(fetch, token)),
        ownSearch ? Promise.resolve([]) : attempt(() => searchSites(fetch, token)),
      ]);
      return { token, properties, entries };
    }),
    source(env.NETLIFY_TOKEN, async () => ({ list: await netlifySites(fetch, env.NETLIFY_TOKEN) })),
    source(ownSearch, async () => {
      const token = await oauthToken(fetch, env.GOOGLE_OAUTH_CLIENT_ID, env.GOOGLE_OAUTH_CLIENT_SECRET, env.GOOGLE_OAUTH_REFRESH_TOKEN);
      return { token, entries: await searchSites(fetch, token) };
    }),
  ]);
  const callsReady = env.CALLS_REDIS_URL && env.CALLS_REDIS_TOKEN;

  const sites = await Promise.all(SITES.map(async site => {
    const result = { key: site.key, name: site.name, domain: site.domain, ga: null, search: null, forms: null, calls: null };
    const jobs = [];
    if (google && !google.error) {
      const { token, properties } = google;
      jobs.push(attempt(async () => {
        if (properties.error) throw new Error(properties.error);
        if (!properties[site.ga]) throw new Error(`Theo's Google account cannot see ${site.ga} yet`);
        return analytics(fetch, token, properties[site.ga]);
      }).then(r => { result.ga = r; }));
    }
    const searchAuth = ownSearch ? own : google;
    if (searchAuth) {
      jobs.push(attempt(async () => {
        if (searchAuth.error) throw new Error(searchAuth.error);
        if (searchAuth.entries.error) throw new Error(searchAuth.entries.error);
        const url = matchSearchSite(searchAuth.entries, site.domain);
        if (!url) throw new Error(ownSearch ? `Your Google account has no Search Console property for ${site.domain}` : `Theo has not been added to Search Console for ${site.domain}`);
        return search(fetch, searchAuth.token, url);
      }).then(r => { result.search = r; }));
    }
    if (hosting && !hosting.error) {
      jobs.push(attempt(async () => {
        const found = hosting.list.find(n => [n.custom_domain, ...(n.domain_aliases || [])].some(d => d === site.domain || d === `www.${site.domain}`));
        if (!found) throw new Error(`No Netlify site uses ${site.domain}`);
        return forms(fetch, env.NETLIFY_TOKEN, found.id);
      }).then(r => { result.forms = r; }));
    }
    if (callsReady && site.calls) {
      jobs.push(attempt(() => calls(fetch, env.CALLS_REDIS_URL, env.CALLS_REDIS_TOKEN, site.calls)).then(r => { result.calls = r; }));
    }
    await Promise.all(jobs);
    return result;
  }));

  const state = s => ({ connected: !!s && !s.error, error: s?.error || null });
  return {
    updatedAt: new Date().toISOString(),
    sources: { google: state(google), netlify: state(hosting), calls: { connected: !!callsReady, error: null } },
    sites,
    alerts: alerts(sites),
  };
}
