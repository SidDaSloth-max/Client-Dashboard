// Theo's page. Everything from outside (lead names, search terms) goes through esc() or textContent.
const $ = id => document.getElementById(id);
const history_ = [];
let key = sessionStorage.getItem('theoKey') || '';

const headers = () => ({ 'x-theo-key': encodeURIComponent(key) });
const n = v => Math.round(v).toLocaleString();
const time = s => s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`;

function change(pair) {
  if (!pair.before) return pair.now ? '<em class="flat">new</em>' : '';
  const pct = Math.round((pair.now / pair.before - 1) * 100);
  return `<em class="${pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'}">${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${Math.abs(pct)}%</em>`;
}
const metric = (label, value, extra = '') => `<div class="metric"><span>${label}</span><b>${value}</b>${extra}</div>`;
const pairMetric = (label, pair, format = n) => metric(label, format(pair.now), change(pair));
const table = (title, head, rows) => rows.length
  ? `<h4>${title}</h4><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : '';

// Conversion rate = leads / visitors, where a lead is a form submission or a tap on the phone number.
const leadsOf = (s, k) => (s.forms?.error || !s.forms || s.ga?.error || !s.ga) ? undefined : (s.forms[k === 'now' ? 'now' : 'before'] || 0) + (s.ga.callTaps?.[k] || 0);
const rate = (leads, visitors) => visitors ? leads / visitors * 100 : undefined;
const pct1 = v => v === undefined ? '–' : `${v.toFixed(1)}%`;
function conversion(s) {
  const now = rate(leadsOf(s, 'now'), s.ga?.visitors?.now), before = rate(leadsOf(s, 'before'), s.ga?.visitors?.before);
  if (now === undefined) return '';
  const diff = before === undefined ? 0 : now - before;
  const arrow = before === undefined ? '' : `<em class="${diff > 0.05 ? 'up' : diff < -0.05 ? 'down' : 'flat'}">${diff > 0.05 ? '▲' : diff < -0.05 ? '▼' : ''} ${Math.abs(diff).toFixed(1)} pts</em>`;
  return metric('Conversion rate', pct1(now), `${arrow}<small class="flat">${n(leadsOf(s, 'now'))} leads from ${n(s.ga.visitors.now)} visitors</small>`);
}

function card(s) {
  const metrics = [], notes = [], more = [];
  let keywords = '';
  const part = (data, name, build) => {
    if (!data) notes.push(`${name}: not connected yet`);
    else if (data.error) notes.push(`${name}: ${data.error}`);
    else build(data);
  };
  part(s.ga, 'Analytics', g => {
    metrics.push(pairMetric('Page views', g.views), pairMetric('Visitors', g.visitors), pairMetric('Time per visitor', g.seconds, time), pairMetric('Phone taps', g.callTaps));
    more.push(table('Top pages', ['Page', 'Views', 'Time'], g.pages.map(p => [p.path, n(p.views), time(p.seconds)])));
    more.push(table('Where visitors came from', ['Source', 'Visits'], g.channels.map(c => [c.name, n(c.sessions)])));
  });
  part(s.forms, 'Forms', f => {
    metrics.push(pairMetric('Form leads', { now: f.now, before: f.before }));
    if (f.testsIgnored) notes.push(`${f.testsIgnored} test submission${f.testsIgnored > 1 ? 's' : ''} ignored`);
    if (f.leads.length) more.push('<h4>Latest form leads</h4>' + f.leads.map(l =>
      `<div class="lead-row"><b>${esc(l.name || 'No name')}</b> · ${esc(new Date(l.date).toLocaleDateString())} · ${esc(l.form)}<br>${esc([l.phone, l.email].filter(Boolean).join(' · '))}${l.message ? `<br>${esc(l.message)}` : ''}</div>`).join(''));
  });
  part(s.search, 'Search', g => {
    metrics.push(pairMetric('Google clicks', g.clicks), pairMetric('Google impressions', g.impressions));
    // The best few keywords sit on the card itself; the rest are in Details.
    if (g.queries.length) keywords = '<div class="keywords"><h4>Searches bringing people in</h4>' + g.queries.slice(0, 5).map(q =>
      `<div class="kw"><span>${esc(q.query)}</span><b>${n(q.clicks)} ${q.clicks === 1 ? 'click' : 'clicks'}</b><small>seen ${n(q.impressions)}× · Google rank ${esc(q.position)}</small></div>`).join('') + '</div>';
    if (g.queries.length > 5) more.push(table('More searches', ['Search', 'Clicks', 'Seen', 'Position'], g.queries.slice(5).map(q => [q.query, n(q.clicks), n(q.impressions), q.position])));
  });
  if (s.calls?.error) notes.push(`Calls: ${s.calls.error}`);
  else if (s.calls) metrics.push(metric('Callers this month', n(s.calls.callers), `<em class="flat">${n(s.calls.messages)} messages${s.calls.testsIgnored ? ` · ${s.calls.testsIgnored} test ignored` : ''}</em>`));

  const conv = conversion(s);
  if (conv) metrics.splice(Math.min(metrics.length, 4), 0, conv);

  return `<article class="card"><div class="top"><h3>${esc(s.name)}</h3><a href="https://${esc(s.domain)}" target="_blank" rel="noopener">${esc(s.domain)}</a></div>
    ${metrics.length ? `<div class="metrics">${metrics.join('')}</div>` : ''}
    ${keywords}
    ${notes.map(t => `<p class="note">${esc(t)}</p>`).join('')}
    ${more.join('') ? `<details><summary>Details</summary>${more.join('')}</details>` : ''}</article>`;
}

function render(data) {
  $('updated').textContent = `Updated ${new Date(data.updatedAt).toLocaleString()}. Last 28 days, compared with the 28 before.`;
  $('sources').innerHTML = Object.entries({ google: 'Google', netlify: 'Netlify', calls: 'Calls' }).map(([k, label]) => {
    const s = data.sources[k];
    return `<span class="badge ${s.connected ? 'Active' : 'Lead'}" title="${esc(s.error || '')}">${label}: ${s.connected ? 'connected' : s.error ? 'error' : 'not connected'}</span> `;
  }).join('') + Object.values(data.sources).filter(s => s.error).map(s => `<p class="note">${esc(s.error)}</p>`).join('');
  $('alerts').innerHTML = data.alerts.map(a => `<div class="alert ${esc(a.type)}"><b>${esc(a.site)}</b>: ${esc(a.text)}</div>`).join('');

  // A total only counts sites that reported; if none did, show a dash rather than zero.
  const total = (label, pick) => {
    const values = data.sites.map(pick).filter(v => v !== undefined);
    return `<div class="stat"><b>${values.length ? n(values.reduce((a, b) => a + b, 0)) : '–'}</b><span>${label} (${values.length} of ${data.sites.length} sites)</span></div>`;
  };
  // Overall rate only counts sites where both visitors and leads are known.
  const both = data.sites.filter(s => leadsOf(s, 'now') !== undefined && s.ga.visitors.now);
  const allLeads = both.reduce((a, s) => a + leadsOf(s, 'now'), 0), allVisitors = both.reduce((a, s) => a + s.ga.visitors.now, 0);
  const conversionStat = `<div class="stat"><b>${both.length ? pct1(rate(allLeads, allVisitors)) : '–'}</b><span>Conversion rate: ${n(allLeads)} leads from ${n(allVisitors)} visitors (${both.length} of ${data.sites.length} sites)</span></div>`;
  $('totals').innerHTML = total('Page views', s => s.ga?.views?.now) + total('Visitors', s => s.ga?.visitors?.now)
    + total('Form leads', s => s.forms?.now) + conversionStat + total('Google clicks', s => s.search?.clicks?.now);
  $('sites').innerHTML = data.sites.map(card).join('');
}

function showLogin(message) {
  $('updated').textContent = message;
  $('login').hidden = false;
  $('app').hidden = true;
}

async function open(method = 'GET') {
  const res = await fetch('/api/data', { method, headers: headers() });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) return showLogin(body.error || 'Enter your password.');
  if (!res.ok || !body.sites) throw new Error(`Theo's server answered ${res.status}. Is this running on Netlify?`);
  sessionStorage.setItem('theoKey', key);
  $('login').hidden = true;
  $('app').hidden = false;
  render(body);
}
const fail = e => { $('updated').textContent = e.message; };

$('login').onsubmit = e => { e.preventDefault(); key = $('password').value; open().catch(fail); };
$('refresh').onclick = async () => {
  $('refresh').disabled = true;
  $('refresh').textContent = 'Updating…';
  await open('POST').catch(fail);
  $('refresh').disabled = false;
  $('refresh').textContent = 'Update now';
};

function bubble(text, mine) {
  const p = document.createElement('p');
  if (mine) p.className = 'me';
  p.textContent = text;
  $('log').append(p);
  return p;
}
$('ask').onsubmit = async e => {
  e.preventDefault();
  const question = $('question').value.trim();
  const button = e.target.querySelector('button');
  if (!question || button.disabled) return;
  button.disabled = true;
  $('question').value = '';
  bubble(question, true);
  const answer = bubble('…');
  try {
    const res = await fetch('/api/chat', { method: 'POST', headers: headers(), body: JSON.stringify({ messages: [...history_, { role: 'user', content: question }] }) });
    if (!res.ok) throw new Error(await res.text());
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      answer.textContent = text += decoder.decode(value, { stream: true });
    }
    history_.push({ role: 'user', content: question }, { role: 'assistant', content: text });
  } catch (error) {
    answer.textContent = error.message || 'Theo could not answer.';
  } finally {
    button.disabled = false;
  }
};

if (key) open().catch(fail);
else showLogin('Enter your password.');
