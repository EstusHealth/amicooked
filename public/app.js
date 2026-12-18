(() => {
  'use strict';

  // The draft preview swaps in sample data through these two hooks. The live site never sets them.
  const MOCK = window.COOKED_MOCK || null;
  const LAUNCH = window.COOKED_LAUNCH || Date.UTC(2026, 11, 18);
  const ORIGIN = MOCK ? 'https://cooked-index.example' : location.origin;
  // Public (publishable) key. It can only call the four cooked_* functions.
  const SB = 'https://fswsyotowiuttpxhokhs.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_j7_LQp2DJHaw6mqHTAVMzg_krI50AOO';
  const DAY = 864e5;
  const STOPS = [[0, [255, 221, 225]], [20, [255, 169, 166]], [40, [245, 111, 91]], [60, [196, 61, 37]], [80, [122, 38, 22]], [100, [36, 21, 18]]];
  // Six levels. A tap saves the level's score; the crowd average lands somewhere on the same scale.
  const LEVELS = [
    { label: 'Raw', score: 5, lo: 0, hi: 10 },
    { label: 'Rare', score: 20, lo: 10, hi: 30 },
    { label: 'Medium', score: 40, lo: 30, hi: 50 },
    { label: 'Well done', short: 'Well', score: 60, lo: 50, hi: 70 },
    { label: 'Cooked', score: 80, lo: 70, hi: 90 },
    { label: 'Burnt', score: 95, lo: 90, hi: 100 },
  ];

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const levelOf = (s) => { const i = LEVELS.findIndex((l) => s < l.hi); return i < 0 ? 5 : i; };
  const band = (s) => LEVELS[levelOf(s)].label;
  const where = (s) => { const i = levelOf(s), l = LEVELS[i]; return ((i + (Math.min(s, 100) - l.lo) / (l.hi - l.lo)) / 6) * 100; };
  const inkOn = (s) => (s >= 52 ? '#ffffff' : '#171311');
  const pd = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const fmt = (t, year) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' });
  const one = (v) => String(Math.round(v * 10) / 10);
  const plural = (n, w) => `${Number(n).toLocaleString()} ${w}${Number(n) === 1 ? '' : 's'}`;
  const today = () => new Date().toISOString().slice(0, 10);
  const href = (path) => (MOCK ? '#' : path);

  function ramp(score) {
    const s = Math.max(0, Math.min(100, score));
    let i = 0;
    while (i < STOPS.length - 2 && s > STOPS[i + 1][0]) i++;
    const a = STOPS[i], b = STOPS[i + 1], t = (s - a[0]) / (b[0] - a[0]);
    return 'rgb(' + a[1].map((v, k) => Math.round(v + (b[1][k] - v) * t)).join(',') + ')';
  }

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  const S = {
    home: null, by: {}, details: {}, mine: store.get('cooked.mine', {}), challenge: null,
    cat: '', q: '', limit: 20, sort: 'avg', dir: -1, rcat: '',
    tl: { slug: '', range: 'all', rel: null },
    redraw: null,
  };
  let voter = store.get('cooked.voter', null);
  if (!voter) {
    voter = window.crypto && crypto.randomUUID ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
    store.set('cooked.voter', voter);
  }
  const myVote = (slug) => (S.mine[slug] && S.mine[slug].d === today() ? S.mine[slug].s : null);

  async function rpc(fn, args) {
    if (MOCK) return MOCK(fn, args);
    let r, j = null;
    try {
      r = await fetch(SB + fn, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args || {}) });
      j = await r.json().catch(() => null);
    } catch (e) {
      throw new Error('Could not reach the database. Check your connection and try again.');
    }
    if (!r.ok) throw new Error(j && j.message ? j.message : 'Something went wrong saving that. Try again.');
    return j;
  }

  function setHome(h) {
    S.home = h;
    S.by = {};
    h.jobs.forEach((j) => { j.avg = j.avg == null ? null : +j.avg; S.by[j.slug] = j; });
  }
  const cats = () => [...new Set(S.home.jobs.map((j) => j.category))].sort();

  // ---------- Routing ----------
  const view = $('#view');
  const loc = { path: MOCK ? '/' : location.pathname, search: MOCK ? '' : location.search };
  function go(path, keepScroll) {
    const cut = path.split('?');
    if (loc.path + loc.search !== path) {
      loc.path = cut[0];
      loc.search = cut[1] ? '?' + cut[1] : '';
      if (!MOCK) history.pushState(null, '', path);
    }
    route();
    if (!keepScroll) window.scrollTo(0, 0);
  }
  function route() {
    const p = loc.path.replace(/\/$/, '') || '/';
    const m = p.match(/^\/j\/([a-z0-9-]+)$/);
    S.redraw = null;
    $$('.bar nav a').forEach((a) => {
      const on = a.dataset.nav === p || (a.dataset.nav === '/' && !!m);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (m && S.by[m[1]]) return viewJob(m[1]);
    if (p === '/rankings') return viewRankings();
    if (p === '/timeline') return viewTimeline();
    return viewBoard();
  }

  // ---------- Shared pieces ----------
  function scaleHTML(slug, big) {
    const mine = myVote(slug), on = mine == null ? -1 : levelOf(mine);
    return `<div class="scale${big ? ' big' : ''}${on >= 0 ? ' voted' : ''}" role="group" aria-label="How cooked is ${esc(S.by[slug].title)}?" data-slug="${slug}">`
      + LEVELS.map((l, i) => `<button type="button" class="lv${i === on ? ' on' : ''}" data-lv="${i}" aria-pressed="${i === on}" title="${l.label}" style="--c:${ramp(l.score)};--t:${inkOn(l.score)}">${l.short || l.label}</button>`).join('')
      + '</div>';
  }
  function shareData(slug) {
    const j = S.by[slug], me = myVote(slug);
    const url = `${ORIGIN}/j/${slug}${me == null ? '' : '?me=' + me}`;
    const text = me == null ? `How cooked is ${j.title} by AI? The crowd says ${Math.round(j.avg)}%.`
      : j.n > 1 ? `I rated ${j.title} ${me}% cooked by AI. The crowd says ${Math.round(j.avg)}%. How cooked is your job?`
      : `I rated ${j.title} ${me}% cooked by AI. How cooked is your job?`;
    return { url, text };
  }
  const flash = (btn, msg) => { const was = btn.textContent; btn.textContent = msg; setTimeout(() => { btn.textContent = was; }, 1600); };
  async function copyLink(btn, url) {
    try { await navigator.clipboard.writeText(url); flash(btn, 'Link copied'); }
    catch (e) { flash(btn, 'Copy failed'); }
  }

  async function vote(scale, lv) {
    const slug = scale.dataset.slug, score = LEVELS[lv].score, row = scale.closest('.row');
    scale.classList.add('busy');
    try {
      const d = await rpc('cooked_vote', { p_job: slug, p_score: score, p_voter: voter });
      S.mine[slug] = { s: score, d: today() };
      store.set('cooked.mine', S.mine);
      S.details[slug] = d;
      S.by[slug].n = d.n;
      S.by[slug].avg = +d.avg;
      if (row) { row.outerHTML = rowHTML(S.by[slug]); countLine(); } else { S.challenge = null; viewJob(slug, true); }
      refreshSoon();
    } catch (e) {
      scale.classList.remove('busy');
      const host = row ? $('.votecell', row) : $('#jres');
      let m = $('.msg', host);
      if (!m) { m = document.createElement('p'); m.className = 'msg'; m.setAttribute('role', 'alert'); host.appendChild(m); }
      m.textContent = e.message;
    }
  }
  let refreshTimer;
  function refreshSoon() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      try { setHome(await rpc('cooked_home')); const t = $('#tiles'); if (t) t.innerHTML = tilesHTML(); } catch (e) { /* keep what we have */ }
    }, 1500);
  }

  // ---------- Vote page ----------
  function tilesHTML() {
    const h = S.home, rated = h.jobs.filter((j) => j.n > 0).sort((a, b) => b.avg - a.avg);
    const top = rated[0], low = rated[rated.length - 1], rel = h.releases[h.releases.length - 1];
    const tile = (path, label, value, extra, attr) => `<a class="tile" href="${href(path)}" data-nav="${path}"${attr || ''}><span>${label}</span><strong>${value}</strong><span>${extra}</span></a>`;
    return tile('/timeline', 'Cooked Index today', h.votes > 0 ? Math.round(h.index) + '%' : 'No votes yet', h.votes > 0 ? `${band(+h.index)}, ${plural(h.votes, 'vote')}` : 'Be the first')
      + (top ? tile('/j/' + top.slug, 'Most cooked', esc(top.title), Math.round(top.avg) + '%') : tile('/rankings', 'Most cooked', 'Waiting for votes', 'See rankings'))
      + (low && low !== top ? tile('/j/' + low.slug, 'Least cooked', esc(low.title), Math.round(low.avg) + '%') : tile('/rankings', 'Least cooked', 'Waiting for votes', 'See rankings'))
      + (rel ? tile('/timeline', 'Latest AI release', esc(rel.name), `${fmt(pd(rel.d))}, ${esc(rel.lab)}`, ' data-rel="last"') : '');
  }
  function rowHTML(j) {
    const mine = myVote(j.slug);
    let res = '';
    if (mine != null && j.n > 0) {
      res = `<div class="where" aria-hidden="true"><i style="left:${where(j.avg).toFixed(1)}%"></i></div>
        <p class="resline"><strong>Crowd: ${Math.round(j.avg)}%</strong> ${band(j.avg)}, ${plural(j.n, 'vote')}
        <button type="button" class="btn small" data-share="${j.slug}">Share</button>
        <a class="btn small" href="${href('/j/' + j.slug)}" data-nav="/j/${j.slug}">Details</a></p>`;
    }
    return `<li class="row" id="r-${j.slug}">
      <a class="jt" href="${href('/j/' + j.slug)}" data-nav="/j/${j.slug}">${esc(j.title)}<small>${esc(j.category)}</small></a>
      <div class="votecell">${scaleHTML(j.slug)}${res}</div></li>`;
  }
  function boardRows() {
    const q = S.q.trim().toLowerCase();
    return S.home.jobs.filter((j) => (!S.cat || j.category === S.cat) && (!q || j.title.toLowerCase().includes(q)));
  }
  function countLine() {
    const t = today(), done = S.home.jobs.filter((j) => S.mine[j.slug] && S.mine[j.slug].d === t).length;
    const el = $('#count');
    if (el) el.textContent = `You have voted on ${done} of ${S.home.jobs.length} jobs today.`;
  }
  function paintRows() {
    const all = boardRows(), cut = S.q ? all : all.slice(0, S.limit);
    $('#rows').innerHTML = cut.map(rowHTML).join('') || '<li class="nil">No job matches that. Suggest it below.</li>';
    const more = $('#more');
    more.hidden = cut.length >= all.length;
    more.textContent = `Show ${Math.min(20, all.length - cut.length)} more jobs`;
    countLine();
  }
  function chipsHTML(current, counts) {
    return `<button type="button" class="chip" data-cat="" aria-pressed="${!current}">All</button>`
      + cats().map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === current}">${esc(c)}${counts ? `<small>${counts[c]}</small>` : ''}</button>`).join('');
  }
  function viewBoard() {
    document.title = 'How cooked is your job by AI? | Cooked Index';
    const counts = {};
    S.home.jobs.forEach((j) => { counts[j.category] = (counts[j.category] || 0) + 1; });
    view.innerHTML = `
      <h1>How cooked is your job by AI?</h1>
      <p class="sub">Tap a level on any job to vote. Then see what everyone else said.</p>
      <div class="tiles" id="tiles">${tilesHTML()}</div>
      <div class="filters">
        <label class="vh" for="q">Find a job</label>
        <input id="q" type="search" placeholder="Find a job" autocomplete="off" value="${esc(S.q)}">
        <button type="button" class="btn" id="rand">Random job</button>
      </div>
      <div class="chips" role="group" aria-label="Category" id="cats">${chipsHTML(S.cat, counts)}</div>
      <p class="count" id="count"></p>
      <ul class="rows" id="rows"></ul>
      <button type="button" class="btn wide" id="more" hidden></button>
      <form class="suggest" id="sugForm">
        <label for="sug">Job missing? Suggest it.</label>
        <input id="sug" type="text" maxlength="60" placeholder="Job title" autocomplete="off" required>
        <button type="submit" class="btn solid">Send suggestion</button>
        <p id="sugMsg" role="status"></p>
      </form>`;
    paintRows();
    $('#q').addEventListener('input', (e) => { S.q = e.target.value; paintRows(); });
    $('#cats').addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      S.cat = c.dataset.cat; S.limit = 20;
      $$('.chip', $('#cats')).forEach((o) => o.setAttribute('aria-pressed', String(o === c)));
      paintRows();
    });
    $('#more').addEventListener('click', () => { S.limit += 20; paintRows(); });
    $('#rand').addEventListener('click', () => go('/j/' + randomJob()));
    $('#sugForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const out = $('#sugMsg');
      out.textContent = 'Sending.';
      rpc('cooked_suggest', { p_title: $('#sug').value, p_voter: voter })
        .then(() => { out.textContent = 'Sent. Thanks, it will be reviewed.'; $('#sug').value = ''; })
        .catch((err) => { out.textContent = err.message; });
    });
  }
  function randomJob(not) {
    let pool = S.home.jobs.filter((j) => j.slug !== not && myVote(j.slug) == null);
    if (!pool.length) pool = S.home.jobs.filter((j) => j.slug !== not);
    return pool[Math.floor(Math.random() * pool.length)].slug;
  }

  // ---------- Job page ----------
  function viewJob(slug, keep) {
    const j = S.by[slug], mine = myVote(slug);
    if (!keep) {
      const me = new URLSearchParams(loc.search).get('me');
      S.challenge = /^\d{1,3}$/.test(me || '') ? Math.min(100, +me) : null;
    }
    document.title = `How cooked is ${j.title} by AI? | Cooked Index`;
    const prev = S.mine[slug];
    let note = '';
    if (mine == null && S.challenge != null) note = `Someone called this ${S.challenge}% cooked (${band(S.challenge)}). What do you say?`;
    else if (mine == null && prev) note = `You said ${band(prev.s)} on ${fmt(pd(prev.d))}. Still think so?`;
    view.innerHTML = `
      <a class="back" href="${href('/')}" data-nav="/">All jobs</a>
      ${note ? `<p class="note">${esc(note)}</p>` : ''}
      <div class="jhead"><h1>${esc(j.title)}</h1><button type="button" class="chip" data-jcat="${esc(j.category)}">${esc(j.category)}</button></div>
      <p class="ask">${mine == null ? 'How cooked is this job by AI? Tap a level.' : 'Your vote is in. Tap another level to change it.'}</p>
      ${scaleHTML(slug, true)}
      <div id="jres">${mine == null ? '' : '<p class="sub">Loading what everyone else said.</p>'}</div>
      <div class="actions">
        <button type="button" class="btn solid" id="next">Next job</button>
        <a class="btn" href="${href('/rankings')}" data-nav="/rankings">See rankings</a>
      </div>
      <h2>${esc(j.title)} over time</h2>
      <p class="sub">Average vote for this job, smoothed over 7 days. The grey line is all jobs. Dashed lines are AI releases.</p>
      <div class="legend"><span style="--k:var(--red)">${esc(j.title)}</span><span style="--k:var(--ctx)">All jobs</span></div>
      <div class="chart" id="jchart" tabindex="0" aria-label="Chart of this job's score over time. Use the left and right arrow keys to step through dates."></div>`;
    $('#next').addEventListener('click', () => go('/j/' + randomJob(slug)));
    $('[data-jcat]').addEventListener('click', () => { S.cat = j.category; S.q = ''; S.limit = 20; go('/'); });
    const draw = () => chart($('#jchart'), { slug, detail: S.details[slug], range: 'all' });
    S.redraw = draw;
    const paint = () => { if (myVote(slug) != null && S.details[slug]) resultHTML(slug); draw(); };
    if (S.details[slug] && keep) paint();
    else {
      draw();
      rpc('cooked_job', { p_job: slug }).then((d) => { S.details[slug] = d; if (loc.path === '/j/' + slug) paint(); }).catch(() => {});
    }
  }
  function resultHTML(slug) {
    const j = S.by[slug], d = S.details[slug], me = myVote(slug), box = $('#jres');
    if (!box || !d || !d.n) return;
    const avg = +d.avg, diff = Math.round(me - avg);
    const verdict = d.n <= 1 ? 'You are the first to vote on this job. Share it to get a second opinion.'
      : diff === 0 ? `You said ${band(me)}. You and the crowd agree.`
      : `You said ${band(me)}. That is ${Math.abs(diff)} point${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'hotter' : 'cooler'} than the crowd.`;
    const h = d.hist, split = [h[0], h[1] + h[2], h[3] + h[4], h[5] + h[6], h[7] + h[8], h[9]];
    const total = Math.max(1, split.reduce((a, b) => a + b, 0)), max = Math.max(1, ...split);
    const { url, text } = shareData(slug);
    const U = encodeURIComponent(url), T = encodeURIComponent(text), TU = encodeURIComponent(text + ' ' + url);
    const out = (link, label) => `<a class="btn" target="_blank" rel="noopener" href="${link}">${label}</a>`;
    box.innerHTML = `
      <div class="where" aria-hidden="true"><i style="left:${where(avg).toFixed(1)}%"></i></div>
      <p class="crowd"><strong>${Math.round(avg)}%</strong>cooked, says the crowd. ${band(avg)}, from ${plural(d.n, 'vote')}.</p>
      <p class="verdict" role="status">${verdict}</p>
      <div class="dist" role="img" aria-label="How the votes split across the six levels">
        ${split.map((c, i) => `<div title="${LEVELS[i].label}: ${plural(c, 'vote')}">${Math.round((c / total) * 100)}%<i style="height:${Math.round((c / max) * 70)}px;--c:${ramp(LEVELS[i].score)}"></i></div>`).join('')}
      </div>
      <div class="distx" aria-hidden="true">${LEVELS.map((l) => `<span>${l.short || l.label}</span>`).join('')}</div>
      <div class="share">
        <button type="button" class="btn solid" id="shNative">Share my vote</button>
        <button type="button" class="btn" id="shCopy">Copy link</button>
        <button type="button" class="btn" id="shImg">Save image</button>
        ${out(`https://x.com/intent/post?text=${T}&url=${U}`, 'X')}
        ${out(`https://www.linkedin.com/sharing/share-offsite/?url=${U}`, 'LinkedIn')}
        ${out(`https://www.facebook.com/sharer/sharer.php?u=${U}`, 'Facebook')}
        ${out(`https://wa.me/?text=${TU}`, 'WhatsApp')}
        ${out(`https://www.threads.net/intent/post?text=${TU}`, 'Threads')}
        ${out(`https://www.reddit.com/submit?url=${U}&title=${T}`, 'Reddit')}
      </div>`;
    // Build the image up front so the share sheet opens straight from the tap.
    let blob = null;
    makeCard(j, me, avg, d.n).then((b) => { blob = b; }).catch(() => {});
    $('#shCopy').addEventListener('click', (e) => copyLink(e.currentTarget, url));
    $('#shNative').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (MOCK) return flash(btn, 'Opens the share sheet on the live site');
      if (!navigator.share) return copyLink(btn, url);
      try {
        const file = blob && new File([blob], `cooked-${slug}.png`, { type: 'image/png' });
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: text + ' ' + url });
        else await navigator.share({ title: 'Cooked Index', text, url });
      } catch (err) { /* share sheet closed */ }
    });
    $('#shImg').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        const b = blob || await makeCard(j, me, avg, d.n);
        if (MOCK) {
          const img = $('#cardPreview') || box.appendChild(Object.assign(document.createElement('img'), { id: 'cardPreview', alt: 'The image people can save and post', className: 'cardprev' }));
          img.src = URL.createObjectURL(b);
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `cooked-${slug}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        flash(btn, 'Image saved');
      } catch (err) { flash(btn, 'Could not make the image'); }
    });
  }

  // 1080 x 1350 card for Instagram, TikTok and stories.
  async function makeCard(j, me, avg, n) {
    if (document.fonts && document.fonts.load) await document.fonts.load('700 100px "Instrument Sans"').catch(() => {});
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d'), L = 76, W = 928, F = '"Instrument Sans", system-ui, sans-serif';
    x.fillStyle = ramp(me);
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = inkOn(me);
    x.font = `700 40px ${F}`;
    x.fillText('Cooked Index', L, 128);
    x.font = `600 80px ${F}`;
    let y = 400, line = '';
    j.title.split(' ').forEach((w) => {
      const tryLine = line ? line + ' ' + w : w;
      if (x.measureText(tryLine).width > W && line) { x.fillText(line, L, y); y += 92; line = w; } else line = tryLine;
    });
    x.fillText(line, L, y);
    x.font = `700 330px ${F}`;
    y += 320;
    x.fillText(me + '%', L - 12, y);
    x.font = `600 58px ${F}`;
    x.fillText('cooked by AI', L, y + 96);
    x.fillText(`My call: ${band(me)}.`, L, y + 210);
    if (n > 1) x.fillText(`The crowd says ${Math.round(avg)}%.`, L, y + 286);
    x.font = `600 44px ${F}`;
    x.fillText('How cooked is your job?', L, 1216);
    x.globalAlpha = 0.75;
    x.fillText(ORIGIN.replace('https://', ''), L, 1278);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
  }

  // ---------- Rankings ----------
  function viewRankings() {
    document.title = 'Rankings | Cooked Index';
    const cols = [['title', 'Job'], ['avg', 'Score'], ['n', 'Votes'], ['chg', '7-day change'], ['sd', 'Split']];
    view.innerHTML = `
      <h1>Rankings</h1>
      <p class="sub">Every job by its average vote. Tap a column to sort. Tap a job to vote on it.</p>
      <div class="chips" role="group" aria-label="Category" id="rcats">${chipsHTML(S.rcat)}</div>
      <div class="tablewrap"><table class="rank">
        <thead><tr><th class="num">#</th>${cols.map(([k, label]) => `<th class="${k === 'title' ? '' : 'num'}"><button type="button" data-sort="${k}" title="${k === 'sd' ? 'How much people disagree' : 'Sort by ' + label.toLowerCase()}">${label}</button></th>`).join('')}</tr></thead>
        <tbody id="rbody"></tbody>
      </table></div>`;
    const paint = () => {
      const chg = (j) => (j.avg7 != null && j.prev7 != null ? j.avg7 - j.prev7 : null);
      const val = (j) => (S.sort === 'chg' ? chg(j) : j[S.sort]);
      const rows = S.home.jobs.filter((j) => !S.rcat || j.category === S.rcat);
      const rated = rows.filter((j) => j.n > 0).sort((a, b) => {
        const x = val(a), y = val(b);
        if (S.sort === 'title') return S.dir * x.localeCompare(y);
        if (x == null || y == null) return (x == null) - (y == null);
        return S.dir * (x - y) || b.n - a.n;
      });
      $$('[data-sort]').forEach((b) => {
        const on = b.dataset.sort === S.sort;
        b.setAttribute('aria-pressed', String(on));
        b.textContent = cols.find((c) => c[0] === b.dataset.sort)[1] + (on ? (S.dir < 0 ? ' ↓' : ' ↑') : '');
      });
      const link = (j) => `<a class="jt" href="${href('/j/' + j.slug)}" data-nav="/j/${j.slug}">${esc(j.title)}<small>${esc(j.category)}</small></a>`;
      $('#rbody').innerHTML = rated.map((j, i) => {
        const c = chg(j);
        return `<tr><td class="num mut">${i + 1}</td><td>${link(j)}</td>
          <td class="num"><span class="heat" style="--c:${ramp(j.avg)};--t:${inkOn(j.avg)}" title="${band(j.avg)}">${Math.round(j.avg)}%</span></td>
          <td class="num">${j.n.toLocaleString()}</td>
          <td class="num">${c == null ? '<span class="mut">n/a</span>' : Math.abs(c) < 0.05 ? 'Flat' : (c > 0 ? 'Up ' : 'Down ') + one(Math.abs(c))}</td>
          <td class="num">${j.sd == null ? '' : one(j.sd)}</td></tr>`;
      }).join('') + rows.filter((j) => !j.n).map((j) => `<tr><td></td><td>${link(j)}</td><td class="num mut" colspan="4">No votes yet. Be the first.</td></tr>`).join('');
    };
    paint();
    $('#rcats').addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      S.rcat = c.dataset.cat;
      $$('.chip', $('#rcats')).forEach((o) => o.setAttribute('aria-pressed', String(o === c)));
      paint();
    });
    $$('[data-sort]').forEach((b) => b.addEventListener('click', () => {
      if (S.sort === b.dataset.sort) S.dir = -S.dir; else { S.sort = b.dataset.sort; S.dir = S.sort === 'title' ? 1 : -1; }
      paint();
    }));
  }

  // ---------- Timeline ----------
  function rolling(days) {
    const p = (days || []).map((d) => ({ t: pd(d.d), n: +d.n, avg: +d.avg }));
    p.forEach((q, i) => {
      let sn = 0, st = 0;
      for (let k = i; k >= 0 && q.t - p[k].t < 7 * DAY; k--) { sn += p[k].n; st += p[k].avg * p[k].n; }
      q.roll = st / sn;
    });
    return p;
  }
  function viewTimeline() {
    document.title = 'Timeline | Cooked Index';
    const T = S.tl, rels = S.home.releases;
    if (T.rel === 'last') T.rel = rels.length - 1;
    view.innerHTML = `
      <h1>Timeline</h1>
      <p class="sub">The average vote over time, out of 100, smoothed over 7 days. Dashed lines are AI releases. Tap one to see what changed.</p>
      <div class="filters">
        <label class="vh" for="tjob">Job</label>
        <select id="tjob"><option value="">All jobs</option>${S.home.jobs.map((j) => `<option value="${j.slug}"${j.slug === T.slug ? ' selected' : ''}>${esc(j.title)}</option>`).join('')}</select>
        <div class="seg" role="group" aria-label="Time range">${[['30', '30 days'], ['90', '90 days'], ['all', 'All']].map(([v, l]) => `<button type="button" data-r="${v}" aria-pressed="${T.range === v}">${l}</button>`).join('')}</div>
      </div>
      <div class="legend" id="tlegend" hidden></div>
      <div class="chart" id="tchart" tabindex="0" aria-label="Chart of the cooked score over time. Use the left and right arrow keys to step through dates."></div>
      <h2>AI releases</h2>
      <div class="chips wrap" id="rels">${rels.map((r, i) => `<button type="button" class="chip" data-rel="${i}" aria-pressed="${T.rel === i}">${esc(r.name)}<small>${fmt(pd(r.d))}</small></button>`).reverse().join('')}</div>
      <div class="impact" id="impact"></div>
      <details><summary>Show the numbers as a table</summary><div class="tablewrap" id="ttable"></div></details>`;
    const series = () => (T.slug ? rolling(S.details[T.slug] ? S.details[T.slug].days : []) : rolling(S.home.days));
    const draw = () => {
      const lg = $('#tlegend');
      lg.hidden = !T.slug;
      if (T.slug) lg.innerHTML = `<span style="--k:var(--red)">${esc(S.by[T.slug].title)}</span><span style="--k:var(--ctx)">All jobs</span>`;
      chart($('#tchart'), { slug: T.slug || null, detail: S.details[T.slug], range: T.range, sel: T.rel == null ? null : pd(rels[T.rel].d), onPick: (name) => pick(rels.findIndex((r) => r.name === name)) });
      const pts = series(), box = $('#impact');
      if (T.rel == null) box.innerHTML = '<p>Tap a release to compare the week before with the week after.</p>';
      else {
        const r = rels[T.rel], t = pd(r.d);
        const agg = (a, b) => { let n = 0, s = 0; pts.forEach((p) => { if (p.t >= a && p.t <= b) { n += p.n; s += p.avg * p.n; } }); return n ? s / n : null; };
        const before = agg(t - 7 * DAY, t - DAY), after = agg(t, t + 6 * DAY);
        const head = `<p><strong>${esc(r.name)}</strong>, ${esc(r.lab)}, ${fmt(t, true)}${T.slug ? '. Showing ' + esc(S.by[T.slug].title) : ''}.</p>`;
        const cell = (label, v) => `<div><span>${label}</span><strong>${v}</strong></div>`;
        box.innerHTML = head + (before == null && after == null
          ? `<p>${t < LAUNCH ? 'Voting had not opened yet, so there is nothing to compare.' : 'No votes around this date yet.'}</p>`
          : cell('Week before', before == null ? 'No votes' : one(before) + '%') + cell('Week after', after == null ? 'No votes' : one(after) + '%')
            + cell('Change', before == null || after == null ? 'n/a' : Math.abs(after - before) < 0.05 ? 'Flat' : (after > before ? 'Up ' : 'Down ') + one(Math.abs(after - before))));
      }
      const recent = pts.slice(-60).reverse();
      $('#ttable').innerHTML = recent.length
        ? `<table><thead><tr><th>Date</th><th class="num">7-day average</th><th class="num">That day</th><th class="num">Votes</th></tr></thead><tbody>${recent.map((p) => `<tr><td>${fmt(p.t, true)}</td><td class="num">${one(p.roll)}%</td><td class="num">${one(p.avg)}%</td><td class="num">${p.n.toLocaleString()}</td></tr>`).join('')}</tbody></table>`
        : '<p class="nil">No votes yet.</p>';
    };
    const pick = (i) => {
      if (i < 0) return;
      T.rel = T.rel === i ? null : i;
      $$('#rels .chip').forEach((c) => c.setAttribute('aria-pressed', String(+c.dataset.rel === T.rel)));
      draw();
    };
    S.redraw = draw;
    draw();
    $('#rels').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) pick(+c.dataset.rel); });
    $$('[data-r]').forEach((b) => b.addEventListener('click', () => {
      T.range = b.dataset.r;
      $$('[data-r]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      draw();
    }));
    const load = () => {
      if (!T.slug || S.details[T.slug]) return draw();
      rpc('cooked_job', { p_job: T.slug }).then((d) => { S.details[T.slug] = d; draw(); }).catch(draw);
    };
    $('#tjob').addEventListener('change', (e) => { T.slug = e.target.value; load(); });
    if (T.slug && !S.details[T.slug]) load();
  }

  // One chart for both the Timeline page and each job page.
  function chart(box, o) {
    if (!box || !box.clientWidth) return;
    const W = Math.max(300, box.clientWidth), H = W < 600 ? 320 : 400;
    const m = { t: 78, r: 46, b: 34, l: 38 };
    const now = pd(S.home.today);
    const all = rolling(S.home.days);
    const fj = o.slug ? S.by[o.slug] : null;
    const main = fj ? rolling(o.detail ? o.detail.days : []) : all, ctx = fj ? all : null, mainName = fj ? fj.title : 'All jobs';
    const first = Math.min(all.length ? all[0].t : LAUNCH, LAUNCH);
    const span = o.range === 'all' ? Math.max(now - first + 60 * DAY, 30 * DAY) : +o.range * DAY;
    const x0 = now - span, x1 = now + Math.max(2 * DAY, span * 0.06);
    const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => m.t + ((100 - v) / 100) * (H - m.t - m.b);
    const inX = (p) => p.t >= x0 && p.t <= x1;

    let g = '';
    [0, 25, 50, 75, 100].forEach((v) => {
      g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tick" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    });
    let ticks = [];
    if (x1 - x0 > 50 * DAY) {
      let d = new Date(x0), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      while (t < x1) {
        d = new Date(t);
        ticks.push([t, d.toLocaleDateString(undefined, { month: 'short', year: d.getUTCMonth() === 0 ? 'numeric' : undefined, timeZone: 'UTC' })]);
        t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
      }
    } else {
      for (let t = now; t >= x0; t -= 7 * DAY) ticks.unshift([t, fmt(t)]);
    }
    const step = Math.ceil(ticks.length / Math.max(2, Math.floor((W - m.l - m.r) / 70)));
    ticks.filter((_, i) => i % step === 0).forEach(([t, label]) => {
      g += `<line class="grid" x1="${X(t)}" x2="${X(t)}" y1="${H - m.b}" y2="${H - m.b + 5}"/><text class="tick" x="${X(t)}" y="${H - m.b + 20}" text-anchor="middle">${esc(label)}</text>`;
    });

    // release markers, labelled where there is room (the picked one first, then big releases)
    const marks = S.home.releases.map((r) => ({ t: pd(r.d), name: r.name, lab: r.lab, major: r.major, sel: o.sel === pd(r.d) }))
      .concat([{ t: LAUNCH, name: 'Voting opened', lab: '', major: true, open: true }])
      .filter(inX).sort((a, b) => a.t - b.t);
    const rank = (k) => (k.sel ? 3 : k.open ? 2 : +k.major);
    const rowsUsed = [[], [], []];
    let labels = '';
    marks.slice().sort((a, b) => rank(b) - rank(a) || a.t - b.t).forEach((k) => {
      const x = X(k.t), w = k.name.length * 6.7 + 8, flip = x + w > W - m.r;
      const a = flip ? x - w : x, b = a + w;
      k.row = rowsUsed.findIndex((r) => r.every(([a2, b2]) => b + 6 <= a2 || a >= b2 + 6));
      if (k.row >= 0) { rowsUsed[k.row].push([a, b]); k.flip = flip; }
    });
    marks.forEach((k) => {
      const x = X(k.t).toFixed(1), top = k.row >= 0 ? m.t - 10 - k.row * 17 : m.t - 4, cls = k.open ? ' open' : k.sel ? ' sel' : '';
      g += `<line class="rel${cls}" x1="${x}" x2="${x}" y1="${top}" y2="${H - m.b}"/>`;
      if (k.row >= 0) labels += `<text class="rlab${cls}" x="${+x + (k.flip ? -5 : 5)}" y="${top + 9}" text-anchor="${k.flip ? 'end' : 'start'}">${esc(k.name)}</text>`;
    });
    g += labels;

    const path = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.roll).toFixed(1)).join('');
    const drawSeries = (pts, cls) => {
      const vis = pts.filter(inX);
      if (!vis.length) return;
      if (pts.length > 1) g += `<path class="ln ${cls}" clip-path="url(#cp-${box.id})" d="${path(pts)}"/>`;
      (vis.length <= 14 ? vis : vis.slice(-1)).forEach((p) => { g += `<circle class="dot ${cls}" cx="${X(p.t).toFixed(1)}" cy="${Y(p.roll).toFixed(1)}" r="4"/>`; });
    };
    if (ctx) drawSeries(ctx, 'ctx');
    drawSeries(main, '');
    const vis = main.filter(inX);
    if (vis.length) {
      const e = vis[vis.length - 1];
      g += `<text class="end" x="${X(e.t) + 9}" y="${Y(e.roll) + (e.roll > 92 ? 16 : -8)}">${Math.round(e.roll)}%</text>`;
    } else {
      g += `<text class="empty" x="${(m.l + W - m.r) / 2}" y="${Y(50) + 5}" text-anchor="middle">${fj ? 'No votes for this job yet.' : 'No votes yet. The line starts with the first one.'}</text>`;
    }

    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(mainName)}: cooked score over time">
      <defs><clipPath id="cp-${box.id}"><rect x="${m.l}" y="${m.t - 8}" width="${W - m.l - m.r}" height="${H - m.t - m.b + 16}"/></clipPath></defs>
      ${g}<line class="cross" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/></svg><div class="tip" hidden></div>`;

    // hover, tap and keyboard: snap to the nearest date that has a vote or a release
    const map = new Map();
    const add = (t, key, v) => {
      if (t < x0 || t > x1) return;
      const s = map.get(t) || { t, marks: [] };
      if (key === 'mark') s.marks.push(v); else s[key] = v;
      map.set(t, s);
    };
    main.forEach((p) => add(p.t, 'main', p));
    if (ctx) ctx.forEach((p) => add(p.t, 'ctx', p));
    marks.forEach((k) => add(k.t, 'mark', k));
    const stops = [...map.values()].sort((a, b) => a.t - b.t);
    const svg = $('svg', box), tip = $('.tip', box), cross = $('.cross', box);
    let cur = -1;
    const line = (tag, txt) => { const n = document.createElement(tag); n.textContent = txt; tip.appendChild(n); };
    const hide = () => { cur = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    const show = (i) => {
      const s = stops[i];
      if (!s) return hide();
      cur = i;
      const x = X(s.t);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
      tip.textContent = '';
      line('b', fmt(s.t, true));
      if (s.main) {
        line('strong', one(s.main.roll) + '%');
        line('span', `${mainName}, 7-day average`);
        line('span', `That day: ${one(s.main.avg)}% from ${plural(s.main.n, 'vote')}`);
      }
      if (s.ctx) line('span', `All jobs: ${one(s.ctx.roll)}%`);
      s.marks.forEach((k) => line('span', k.lab ? `${k.name}, by ${k.lab}` : k.name));
      tip.hidden = false;
      const scale = box.clientWidth / W, tw = tip.offsetWidth;
      let left = x * scale + 12;
      if (left + tw > box.clientWidth) left = Math.max(0, x * scale - 12 - tw);
      tip.style.left = left + 'px';
      tip.style.top = (m.t + 6) * scale + 'px';
    };
    const near = (e) => {
      if (!stops.length) return -1;
      const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
      let best = 0;
      stops.forEach((s, i) => { if (Math.abs(X(s.t) - px) < Math.abs(X(stops[best].t) - px)) best = i; });
      show(best);
      return best;
    };
    svg.addEventListener('pointermove', near);
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('click', (e) => {
      const i = near(e), s = stops[i];
      const rel = s && s.marks.find((k) => !k.open);
      if (rel && o.onPick) o.onPick(rel.name);
    });
    box.onkeydown = (e) => {
      if (!stops.length) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        show(cur < 0 ? stops.length - 1 : Math.max(0, Math.min(stops.length - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))));
      } else if (e.key === 'Enter' && cur >= 0 && o.onPick) {
        const rel = stops[cur].marks.find((k) => !k.open);
        if (rel) o.onPick(rel.name);
      } else if (e.key === 'Escape') hide();
    };
  }

  // ---------- Start ----------
  async function init() {
    try {
      setHome(await rpc('cooked_home'));
    } catch (e) {
      view.innerHTML = `<h1>How cooked is your job by AI?</h1><p class="sub">${esc(e.message)}</p><div class="actions"><button class="btn solid" type="button" id="reload">Reload</button></div>`;
      $('#reload').addEventListener('click', () => location.reload());
      return;
    }
    route();
    window.addEventListener('popstate', () => { loc.path = location.pathname; loc.search = location.search; route(); });
    document.addEventListener('click', (e) => {
      const lv = e.target.closest('.lv');
      if (lv) return vote(lv.closest('.scale'), +lv.dataset.lv);
      const sh = e.target.closest('[data-share]');
      if (sh) {
        const { url, text } = shareData(sh.dataset.share);
        if (!MOCK && navigator.share) navigator.share({ title: 'Cooked Index', text, url }).catch(() => {});
        else copyLink(sh, url);
        return;
      }
      const a = e.target.closest('[data-nav]');
      if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        if (a.dataset.rel === 'last') S.tl.rel = 'last';
        go(a.dataset.nav);
      }
    });
    if (window.ResizeObserver) {
      let w = view.clientWidth, timer;
      new ResizeObserver(() => {
        if (view.clientWidth === w) return;
        w = view.clientWidth;
        clearTimeout(timer);
        timer = setTimeout(() => S.redraw && S.redraw(), 120);
      }).observe(view);
    }
  }

  init();
})();
