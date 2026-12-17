// Google Analytics + Search Console, read-only, signed in as a Google "service account".
// Uses only fetch and Web Crypto, so it runs on Netlify and can be tested in a browser.

const SCOPES = 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly';
const DATA = 'https://analyticsdata.googleapis.com/v1beta';
const ADMIN = 'https://analyticsadmin.googleapis.com/v1beta';
const GSC = 'https://www.googleapis.com/webmasters/v3';

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encode = obj => b64url(new TextEncoder().encode(JSON.stringify(obj)));

export async function getJSON(fetch, url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${new URL(url).hostname} said ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

export async function googleToken(fetch, email, privateKey) {
  // Netlify keeps the key as one line with literal "\n" in it; accept either form, quoted or not.
  const pem = privateKey.replace(/\\n/g, '\n').replace(/-----[^-]+-----|["\s]/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await getJSON(fetch, 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(signature)}` }).toString(),
  });
  return res.access_token;
}

// Search Console refuses to add new service accounts, so search data can instead be read as the
// owner's own Google account (read-only), using a refresh token made once in the OAuth Playground.
export async function oauthToken(fetch, clientId, clientSecret, refreshToken) {
  const res = await getJSON(fetch, 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }).toString(),
  });
  return res.access_token;
}

// Finds the Analytics property behind each "G-..." ID, so nobody has to copy property numbers.
export async function findProperties(fetch, token) {
  const headers = { Authorization: `Bearer ${token}` };
  const accounts = await getJSON(fetch, `${ADMIN}/accountSummaries?pageSize=200`, { headers });
  const names = (accounts.accountSummaries || []).flatMap(a => a.propertySummaries || []).map(p => p.property);
  const map = {};
  await Promise.all(names.map(async name => {
    const streams = await getJSON(fetch, `${ADMIN}/${name}/dataStreams`, { headers });
    for (const s of streams.dataStreams || []) {
      const id = s.webStreamData?.measurementId;
      if (id) map[id] = name;
    }
  }));
  return map;
}

const num = v => Number(v?.value || 0);
const metrics = (...names) => names.map(name => ({ name }));

export async function analytics(fetch, token, property) {
  const now = { startDate: '28daysAgo', endDate: 'yesterday', name: 'now' };
  const before = { startDate: '56daysAgo', endDate: '29daysAgo', name: 'before' };
  const { reports } = await getJSON(fetch, `${DATA}/${property}:batchRunReports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [
      { dateRanges: [now, before], metrics: metrics('screenPageViews', 'activeUsers', 'userEngagementDuration') },
      { dateRanges: [now, before], dimensions: [{ name: 'eventName' }], metrics: metrics('eventCount'),
        dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: ['call_click', 'text_click', 'email_click'] } } } },
      { dateRanges: [now], dimensions: [{ name: 'pagePath' }], metrics: metrics('screenPageViews', 'userEngagementDuration', 'activeUsers'), limit: 8,
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }] },
      { dateRanges: [now], dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: metrics('sessions'), limit: 6,
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }] },
    ] }),
  });
  const [totals, events, pages, channels] = reports;
  // With two date ranges Google adds the range name as the last dimension of each row.
  const range = row => row.dimensionValues?.at(-1)?.value;
  const total = which => {
    const m = (totals.rows || []).find(r => range(r) === which)?.metricValues || [];
    const visitors = num(m[1]);
    return { views: num(m[0]), visitors, seconds: visitors ? Math.round(num(m[2]) / visitors) : 0 };
  };
  const event = (name, which) => num((events.rows || []).find(r => r.dimensionValues[0].value === name && range(r) === which)?.metricValues[0]);
  const a = total('now'), b = total('before');
  const pair = k => ({ now: a[k], before: b[k] });
  const tap = name => ({ now: event(name, 'now'), before: event(name, 'before') });
  return {
    views: pair('views'), visitors: pair('visitors'), seconds: pair('seconds'),
    callTaps: tap('call_click'), textTaps: tap('text_click'), emailTaps: tap('email_click'),
    pages: (pages.rows || []).map(r => ({
      path: r.dimensionValues[0].value, views: num(r.metricValues[0]),
      seconds: num(r.metricValues[2]) ? Math.round(num(r.metricValues[1]) / num(r.metricValues[2])) : 0,
    })),
    channels: (channels.rows || []).map(r => ({ name: r.dimensionValues[0].value, sessions: num(r.metricValues[0]) })),
  };
}

export async function searchSites(fetch, token) {
  const res = await getJSON(fetch, `${GSC}/sites`, { headers: { Authorization: `Bearer ${token}` } });
  return (res.siteEntry || []).filter(s => s.permissionLevel !== 'siteUnverifiedUser').map(s => s.siteUrl);
}

export const matchSearchSite = (entries, domain) =>
  [`sc-domain:${domain}`, `https://${domain}/`, `https://www.${domain}/`].find(u => entries.includes(u));

export async function search(fetch, token, siteUrl, today = new Date()) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const site = `${GSC}/sites/${encodeURIComponent(siteUrl)}`;
  const day = back => new Date(today.getTime() - back * 86400000).toISOString().slice(0, 10);
  const query = (from, to, extra = {}) => getJSON(fetch, `${site}/searchAnalytics/query`, {
    method: 'POST', headers, body: JSON.stringify({ startDate: day(from), endDate: day(to), ...extra }),
  });
  // Search Console runs about three days behind.
  const [now, before, queries, maps] = await Promise.all([
    query(30, 3), query(58, 31), query(30, 3, { dimensions: ['query'], rowLimit: 12 }),
    getJSON(fetch, `${site}/sitemaps`, { headers }),
  ]);
  const pair = k => ({ now: now.rows?.[0]?.[k] || 0, before: before.rows?.[0]?.[k] || 0 });
  return {
    clicks: pair('clicks'), impressions: pair('impressions'),
    queries: (queries.rows || []).map(r => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 })),
    sitemapErrors: (maps.sitemap || []).reduce((n, s) => n + Number(s.errors || 0), 0),
  };
}
