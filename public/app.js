(() => {
  'use strict';

  // Public (publishable) key. It can only call the four cooked_* functions.
  const SB = 'https://fswsyotowiuttpxhokhs.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_j7_LQp2DJHaw6mqHTAVMzg_krI50AOO';
  // The draft preview swaps in sample data through these two hooks. The live site never sets them.
  const MOCK = window.COOKED_MOCK || null;
  const LAUNCH = window.COOKED_LAUNCH || Date.UTC(2026, 11, 18);
  const ORIGIN = MOCK ? 'https://cooked-index.example' : location.origin;
  const DAY = 864e5;
  const STOPS = [[0, [255, 221, 225]], [20, [255, 169, 166]], [40, [245, 111, 91]], [60, [196, 61, 37]], [80, [122, 38, 22]], [100, [36, 21, 18]]];
  const BANDS = [[10, 'Raw'], [30, 'Rare'], [50, 'Medium'], [70, 'Well done'], [90, 'Cooked'], [101, 'Charcoal']];

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const band = (s) => BANDS.find((b) => s < b[0])[1];
  const inkOn = (s) => (s >= 52 ? '#FFDDE1' : '#241512');
  const pd = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const fmt = (t, year) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' });
  const one = (v) => String(Math.round(v * 10) / 10);
  const plural = (n, w) => `${Number(n).toLocaleString()} ${w}${Number(n) === 1 ? '' : 's'}`;
  const today = () => new Date().toISOString().slice(0, 10);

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

  const S = { home: null, by: {}, focus: null, range: 'all', showAll: false, challenge: null, mine: store.get('cooked.mine', {}) };
  let voter = store.get('cooked.voter', null);
  if (!voter) {
    voter = window.crypto && crypto.randomUUID ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
    store.set('cooked.voter', voter);
  }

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

  const stage = $('#stage'), body = $('#stageBody');

  function heat(score) {
    const bg = score == null ? '#FFDDE1' : ramp(score);
    stage.style.setProperty('--bg', bg);
    stage.style.setProperty('--ink', score == null ? '#241512' : inkOn(score));
    stage.style.setProperty('--year', score == null ? 1979 : year(score));
    stage.style.setProperty('--year-word', score == null ? 1979 : Math.round(1979 + score * 0.3));
    const tc = $('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', bg);
  }
  const year = (score) => Math.round(1979 + score * 0.6);

  function setHome(h) {
    S.home = h;
    S.by = {};
    h.jobs.forEach((j) => { j.avg = j.avg == null ? null : +j.avg; S.by[j.slug] = j; });
  }

  function randomJob(not) {
    const t = today();
    let pool = S.home.jobs.filter((j) => j.slug !== not && !(S.mine[j.slug] && S.mine[j.slug].d === t));
    if (!pool.length) pool = S.home.jobs.filter((j) => j.slug !== not);
    return pool[Math.floor(Math.random() * pool.length)].slug;
  }

  const loc = { path: MOCK ? '/' : location.pathname, search: MOCK ? '' : location.search };
  function setLoc(path, replace) {
    const cut = path.split('?');
    loc.path = cut[0];
    loc.search = cut[1] ? '?' + cut[1] : '';
    if (!MOCK) history[replace ? 'replaceState' : 'pushState'](null, '', path);
  }
  function go(slug) {
    const path = slug ? '/j/' + slug : '/';
    if (loc.path + loc.search !== path) setLoc(path);
    route();
    window.scrollTo(0, 0);
  }

  function route() {
    const m = loc.path.match(/^\/j\/([a-z0-9-]+)\/?$/);
    const slug = m && S.by[m[1]] ? m[1] : null;
    const me = new URLSearchParams(loc.search).get('me');
    S.challenge = slug && /^\d{1,3}$/.test(me || '') ? Math.min(100, +me) : null;
    if (!slug) return showPick();
    const mine = S.mine[slug];
    if (mine && mine.d === today()) {
      heat(mine.s);
      body.innerHTML = `<h1 class="job">${esc(S.by[slug].title)}</h1><p class="sub">Loading what everyone else said.</p>`;
      rpc('cooked_job', { p_job: slug })
        .then((d) => { if (loc.path === '/j/' + slug) (d && d.n ? renderResult(slug, mine.s, d) : showRate(slug)); })
        .catch(() => showRate(slug));
    } else {
      showRate(slug);
    }
  }

  // ---------- Stage: pick a job ----------
  function showPick() {
    S.focus = null;
    heat(null);
    document.title = 'How cooked is your job? | Cooked Index';
    const h = S.home, rated = h.jobs.filter((j) => j.n > 0).length;
    const stat = h.votes > 0
      ? `${plural(h.votes, 'rating')} across ${plural(rated, 'job')} so far. The index sits at ${Math.round(h.index)}%, which is ${band(+h.index).toLowerCase()}.`
      : 'No ratings yet. Yours can be the first.';
    body.innerHTML = `
      <h1 class="hero">How cooked is your job?</h1>
      <p class="sub">Pick a job. Drag from raw to charcoal. See what everyone else thinks.</p>
      <div class="picker">
        <div class="field">
          <label class="vh" for="q">Find a job</label>
          <input id="q" type="search" placeholder="Type a job, like accountant" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="qList" aria-autocomplete="list">
          <ul id="qList" role="listbox" hidden></ul>
        </div>
        <button class="btn ghost" id="rand" type="button">Give me a random job</button>
      </div>
      <p class="stat">${stat}</p>`;
    const q = $('#q'), list = $('#qList');
    let act = -1, hits = [];
    const close = () => { list.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); act = -1; };
    const paint = () => {
      const v = q.value.trim().toLowerCase();
      if (!v) return close();
      hits = S.home.jobs.filter((j) => j.title.toLowerCase().includes(v))
        .sort((a, b) => a.title.toLowerCase().indexOf(v) - b.title.toLowerCase().indexOf(v)).slice(0, 7);
      list.innerHTML = hits.length
        ? hits.map((j, i) => `<li role="option" id="qo${i}" data-slug="${j.slug}" aria-selected="${i === act}">${esc(j.title)}<small>${esc(j.category)}</small></li>`).join('')
        : `<li class="none">Not on the list yet. <button type="button" class="link" id="sugNow">Suggest it</button></li>`;
      list.hidden = false;
      q.setAttribute('aria-expanded', 'true');
      if (act >= 0) q.setAttribute('aria-activedescendant', 'qo' + act); else q.removeAttribute('aria-activedescendant');
    };
    q.addEventListener('input', () => { act = -1; paint(); });
    q.addEventListener('keydown', (e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length && !list.hidden) {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        act = act < 0 ? (dir > 0 ? 0 : hits.length - 1) : (act + dir + hits.length) % hits.length;
        paint();
      } else if (e.key === 'Enter') {
        const j = hits[act >= 0 ? act : 0];
        if (j && !list.hidden) go(j.slug);
      } else if (e.key === 'Escape') {
        close();
      }
    });
    list.addEventListener('click', (e) => {
      const li = e.target.closest('[data-slug]');
      if (li) return go(li.dataset.slug);
      if (e.target.id === 'sugNow') suggest(q.value, e.target.parentNode);
    });
    $('#rand').addEventListener('click', () => go(randomJob()));
    drawChart();
  }

  function suggest(title, out) {
    out.textContent = 'Sending.';
    rpc('cooked_suggest', { p_title: title, p_voter: voter })
      .then(() => { out.textContent = 'Sent. Thanks, it will be reviewed.'; })
      .catch((e) => { out.textContent = e.message; });
  }

  // ---------- Stage: rate a job ----------
  function showRate(slug, start) {
    const j = S.by[slug], prev = S.mine[slug];
    const init = start != null ? start : prev ? prev.s : 50;
    document.title = `How cooked is ${j.title}? | Cooked Index`;
    let note = '';
    if (S.challenge != null) note = `Someone called this ${S.challenge}% cooked. What do you say?`;
    else if (prev && prev.d !== today()) note = `You said ${prev.s}% on ${fmt(pd(prev.d))}. Still think so?`;
    body.innerHTML = `
      <p class="crumb"><button type="button" class="link" id="back">All jobs</button></p>
      ${note ? `<p class="note">${esc(note)}</p>` : ''}
      <h1 class="job">${esc(j.title)}</h1>
      <p class="sub">How cooked is this job by AI?</p>
      <div class="dial"><output class="num" id="num" for="slider"></output><span class="word" id="word"></span></div>
      <input type="range" id="slider" min="0" max="100" step="1" value="${init}" aria-label="How cooked, from 0 for raw to 100 for charcoal">
      <div class="scale" aria-hidden="true"><span>Raw</span><span>Charcoal</span></div>
      <div class="actions">
        <button class="btn" id="lock" type="button"></button>
        <button class="btn ghost" id="skip" type="button">Skip this job</button>
      </div>
      <p class="err" id="err" role="alert"></p>`;
    const sl = $('#slider'), lock = $('#lock');
    const upd = () => {
      const v = +sl.value;
      heat(v);
      $('#num').textContent = v + '%';
      $('#word').textContent = band(v);
      lock.textContent = `Lock in ${v}%`;
      sl.setAttribute('aria-valuetext', `${v} percent, ${band(v)}`);
    };
    sl.addEventListener('input', upd);
    upd();
    $('#back').addEventListener('click', () => go(null));
    $('#skip').addEventListener('click', () => go(randomJob(slug)));
    lock.addEventListener('click', async () => {
      const v = +sl.value;
      lock.disabled = true;
      lock.textContent = 'Saving';
      try {
        const d = await rpc('cooked_vote', { p_job: slug, p_score: v, p_voter: voter });
        S.mine[slug] = { s: v, d: today() };
        store.set('cooked.mine', S.mine);
        S.challenge = null;
        setLoc('/j/' + slug, true);
        renderResult(slug, v, d);
        refresh();
      } catch (e) {
        $('#err').textContent = e.message;
        lock.disabled = false;
        upd();
      }
    });
    S.focus = { slug, detail: null };
    drawChart();
    rpc('cooked_job', { p_job: slug })
      .then((d) => { if (S.focus && S.focus.slug === slug && !S.focus.detail) { S.focus.detail = d; drawChart(); } })
      .catch(() => {});
  }

  // ---------- Stage: result and sharing ----------
  function renderResult(slug, me, d) {
    const j = S.by[slug], avg = +d.avg, diff = Math.round(me - avg);
    heat(me);
    S.focus = { slug, detail: d };
    document.title = `${j.title}: ${Math.round(avg)}% cooked | Cooked Index`;
    const verdict = d.n <= 1 ? 'You are the first to rate this job. Share it to get a second opinion.'
      : diff === 0 ? 'You and the crowd agree.'
      : `You are ${Math.abs(diff)} point${Math.abs(diff) === 1 ? '' : 's'} ${diff > 0 ? 'hotter' : 'cooler'} than the crowd.`;
    const max = Math.max(1, ...d.hist), mb = Math.min(9, Math.floor(me / 10));
    const url = `${ORIGIN}/j/${slug}?me=${me}`;
    const text = d.n > 1
      ? `I rated ${j.title} ${me}% cooked by AI. The crowd says ${Math.round(avg)}%. How cooked is your job?`
      : `I rated ${j.title} ${me}% cooked by AI. How cooked is your job?`;
    const U = encodeURIComponent(url), T = encodeURIComponent(text), TU = encodeURIComponent(text + ' ' + url);
    const out = (href, label) => `<a class="btn ghost" target="_blank" rel="noopener" href="${href}">${label}</a>`;
    body.innerHTML = `
      <p class="crumb"><button type="button" class="link" id="back">All jobs</button></p>
      <h1 class="job">${esc(j.title)}</h1>
      <div class="versus">
        <div><span>You said</span><span class="num sm">${me}%</span><span>${band(me)}</span></div>
        <div><span>Everyone says</span><span class="num sm" style="--year:${year(avg)}">${Math.round(avg)}%</span><span>${band(avg)}, from ${plural(d.n, 'rating')}</span></div>
      </div>
      <p class="verdict" role="status">${verdict}</p>
      <div class="hist" role="img" aria-label="How the ratings are spread, in bands of ten, from raw to charcoal">
        ${d.hist.map((c, i) => `<i class="${i === mb ? 'me' : ''}" style="height:${Math.max(4, (c / max) * 100)}%" title="${i * 10} to ${i === 9 ? 100 : i * 10 + 9}: ${plural(c, 'rating')}"></i>`).join('')}
      </div>
      <div class="histx" aria-hidden="true"><span>Raw</span><span>Charcoal</span></div>
      <div class="share">
        <button class="btn" id="shNative" type="button">Share my rating</button>
        <button class="btn ghost" id="shCopy" type="button">Copy link</button>
        <button class="btn ghost" id="shImg" type="button">Save image</button>
        ${out(`https://x.com/intent/post?text=${T}&url=${U}`, 'X')}
        ${out(`https://www.linkedin.com/sharing/share-offsite/?url=${U}`, 'LinkedIn')}
        ${out(`https://www.facebook.com/sharer/sharer.php?u=${U}`, 'Facebook')}
        ${out(`https://wa.me/?text=${TU}`, 'WhatsApp')}
        ${out(`https://www.threads.net/intent/post?text=${TU}`, 'Threads')}
        ${out(`https://www.reddit.com/submit?url=${U}&title=${T}`, 'Reddit')}
      </div>
      <div class="actions">
        <button class="btn" id="next" type="button">Rate another job</button>
        <button class="btn ghost" id="again" type="button">Change my rating</button>
      </div>`;
    $('#back').addEventListener('click', () => go(null));
    $('#next').addEventListener('click', () => go(randomJob(slug)));
    $('#again').addEventListener('click', () => showRate(slug, me));

    // Build the image up front so the share sheet opens straight from the tap.
    let blob = null;
    makeCard(j, me, avg, d.n).then((b) => { blob = b; }).catch(() => {});
    const flash = (btn, msg) => { const was = btn.textContent; btn.textContent = msg; setTimeout(() => { btn.textContent = was; }, 1800); };
    const copy = async (btn) => {
      try { await navigator.clipboard.writeText(url); flash(btn, 'Link copied'); }
      catch (e) { window.prompt('Copy this link', url); }
    };
    $('#shCopy').addEventListener('click', (e) => copy(e.currentTarget));
    $('#shNative').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (MOCK) return flash(btn, 'Opens the share sheet on the live site');
      if (!navigator.share) return copy(btn);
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
          const img = $('#cardPreview') || body.appendChild(Object.assign(document.createElement('img'), { id: 'cardPreview', alt: 'The image people can save and post', className: 'cardprev' }));
          img.src = URL.createObjectURL(b);
          img.scrollIntoView({ block: 'nearest' });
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
    drawChart();
  }

  // 1080 x 1350 card for Instagram, TikTok and stories.
  async function makeCard(j, me, avg, n) {
    if (document.fonts && document.fonts.load) {
      await Promise.all([document.fonts.load('400 100px "Climate Crisis"'), document.fonts.load('600 40px "Instrument Sans"')]).catch(() => {});
    }
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d'), L = 76, W = 928;
    x.fillStyle = ramp(me);
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = inkOn(me);
    x.font = '400 38px "Climate Crisis", sans-serif';
    x.fillText('Cooked Index', L, 128);
    x.font = '600 80px "Instrument Sans", sans-serif';
    let y = 400;
    const words = j.title.split(' ');
    let line = '';
    words.forEach((w) => {
      const tryLine = line ? line + ' ' + w : w;
      if (x.measureText(tryLine).width > W && line) { x.fillText(line, L, y); y += 92; line = w; } else line = tryLine;
    });
    x.fillText(line, L, y);
    let size = 310;
    do { x.font = `400 ${size}px "Climate Crisis", sans-serif`; size -= 10; } while (x.measureText(me + '%').width > W && size > 120);
    y += 320;
    x.fillText(me + '%', L - 8, y);
    x.font = '600 58px "Instrument Sans", sans-serif';
    x.fillText('cooked by AI', L, y + 96);
    x.fillText(`My call: ${band(me)}.`, L, y + 210);
    if (n > 1) x.fillText(`The crowd says ${Math.round(avg)}%.`, L, y + 286);
    x.font = '600 44px "Instrument Sans", sans-serif';
    x.fillText('How cooked is your job?', L, 1216);
    x.globalAlpha = 0.75;
    x.fillText(ORIGIN.replace('https://', ''), L, 1278);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
  }

  // ---------- Timeline chart ----------
  function rolling(days) {
    const p = days.map((d) => ({ t: pd(d.d), n: +d.n, avg: +d.avg }));
    p.forEach((q, i) => {
      let sn = 0, st = 0;
      for (let k = i; k >= 0 && q.t - p[k].t < 7 * DAY; k--) { sn += p[k].n; st += p[k].avg * p[k].n; }
      q.roll = st / sn;
    });
    return p;
  }

  let chartKeys = null;
  function drawChart() {
    const box = $('#chart');
    if (!S.home || !box.clientWidth) return;
    const W = Math.max(300, box.clientWidth), H = W < 600 ? 330 : 410;
    const m = { t: 78, r: 46, b: 34, l: 38 };
    const now = pd(S.home.today);
    const all = rolling(S.home.days);
    const fj = S.focus ? S.by[S.focus.slug] : null;
    const foc = fj ? rolling(S.focus.detail ? S.focus.detail.days : []) : null;
    const main = foc || all, ctx = foc ? all : null, mainName = fj ? fj.title : 'All jobs';
    const first = Math.min(all.length ? all[0].t : LAUNCH, LAUNCH);
    const span = S.range === 'all' ? Math.max(now - first + 60 * DAY, 30 * DAY) : +S.range * DAY;
    const x0 = now - span, x1 = now + Math.max(2 * DAY, span * 0.06);
    const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => m.t + ((100 - v) / 100) * (H - m.t - m.b);
    const inX = (p) => p.t >= x0 && p.t <= x1;

    $('#tlTitle').textContent = fj ? `${fj.title} over time` : 'The index over time';
    $('#tlLede').textContent = (fj
      ? `Average rating for this job, out of 100, smoothed over 7 days. The grey line is all jobs.`
      : `Average rating across all jobs, out of 100, smoothed over 7 days. Higher means more cooked.`) + ' Dashed lines mark AI model releases.';
    const lg = $('#legend');
    lg.hidden = !fj;
    if (fj) {
      lg.innerHTML = '<span style="--k:var(--red)"></span><span style="--k:var(--ctx)">All jobs</span>';
      lg.firstChild.appendChild(document.createTextNode(fj.title));
    }

    let g = '';
    [0, 25, 50, 75, 100].forEach((v) => {
      g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tick" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    });

    // x ticks: months for long ranges, weeks for short ones
    let ticks = [];
    if (x1 - x0 > 50 * DAY) {
      let d = new Date(x0);
      let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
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

    // release markers, labelled where there is room (big releases first)
    const marks = S.home.releases.map((r) => ({ t: pd(r.d), name: r.name, lab: r.lab, major: r.major }))
      .concat([{ t: LAUNCH, name: 'Voting opened', lab: '', major: true, open: true }])
      .filter(inX).sort((a, b) => a.t - b.t);
    const rows = [[], [], []];
    let labels = '';
    marks.slice().sort((a, b) => (b.open ? 2 : +b.major) - (a.open ? 2 : +a.major) || a.t - b.t).forEach((k) => {
      const x = X(k.t), w = k.name.length * 6.7 + 8;
      const flip = x + w > W - m.r;
      const a = flip ? x - w : x, b = a + w;
      k.row = rows.findIndex((r) => r.every(([a2, b2]) => b + 6 <= a2 || a >= b2 + 6));
      if (k.row >= 0) { rows[k.row].push([a, b]); k.flip = flip; }
    });
    marks.forEach((k) => {
      const x = X(k.t).toFixed(1), top = k.row >= 0 ? m.t - 10 - k.row * 17 : m.t - 4;
      g += `<line class="rel${k.open ? ' open' : ''}" x1="${x}" x2="${x}" y1="${top}" y2="${H - m.b}"/>`;
      if (k.row >= 0) labels += `<text class="rlab${k.open ? ' open' : ''}" x="${+x + (k.flip ? -5 : 5)}" y="${top + 9}" text-anchor="${k.flip ? 'end' : 'start'}">${esc(k.name)}</text>`;
    });

    g += labels;
    const path = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.roll).toFixed(1)).join('');
    const drawSeries = (pts, cls) => {
      const vis = pts.filter(inX);
      if (!vis.length) return;
      if (pts.length > 1) g += `<path class="ln ${cls}" clip-path="url(#cp)" d="${path(pts)}"/>`;
      (vis.length <= 14 ? vis : vis.slice(-1)).forEach((p) => { g += `<circle class="dot ${cls}" cx="${X(p.t).toFixed(1)}" cy="${Y(p.roll).toFixed(1)}" r="4"/>`; });
    };
    if (ctx) drawSeries(ctx, 'ctx');
    drawSeries(main, '');
    const vis = main.filter(inX);
    if (vis.length) {
      const e = vis[vis.length - 1];
      g += `<text class="end" x="${X(e.t) + 9}" y="${Y(e.roll) + (e.roll > 92 ? 16 : -8)}">${Math.round(e.roll)}%</text>`;
    } else {
      g += `<text class="empty" x="${(m.l + W - m.r) / 2}" y="${Y(50) + 5}" text-anchor="middle">${fj ? 'No ratings for this job yet.' : 'No ratings yet. The line starts with the first one.'}</text>`;
    }

    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(mainName)}: cooked score over time">
      <defs><clipPath id="cp"><rect x="${m.l}" y="${m.t - 8}" width="${W - m.l - m.r}" height="${H - m.t - m.b + 16}"/></clipPath></defs>
      ${g}<line class="cross" id="cross" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/></svg><div class="tip" id="tip" hidden></div>`;

    // hover and keyboard: snap to the nearest date that has a rating or a release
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
    const svg = $('svg', box), tip = $('#tip'), cross = $('#cross');
    let cur = -1;
    const row = (tag, txt) => { const n = document.createElement(tag); n.textContent = txt; tip.appendChild(n); };
    const show = (i) => {
      cur = i;
      const s = stops[i];
      if (!s) return hide();
      const x = X(s.t);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
      tip.textContent = '';
      row('b', fmt(s.t, true));
      if (s.main) {
        row('strong', one(s.main.roll) + '%');
        row('span', `${mainName}, 7-day average`);
        row('span', `That day: ${one(s.main.avg)}% from ${plural(s.main.n, 'rating')}`);
      }
      if (s.ctx) row('span', `All jobs: ${one(s.ctx.roll)}%`);
      s.marks.forEach((k) => row('span', k.lab ? `${k.name}, by ${k.lab}` : k.name));
      tip.hidden = false;
      const scale = box.clientWidth / W, tw = tip.offsetWidth;
      let left = x * scale + 12;
      if (left + tw > box.clientWidth) left = Math.max(0, x * scale - 12 - tw);
      tip.style.left = left + 'px';
      tip.style.top = (m.t + 6) * scale + 'px';
    };
    const hide = () => { cur = -1; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    const near = (e) => {
      if (!stops.length) return;
      const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
      let best = 0;
      stops.forEach((s, i) => { if (Math.abs(X(s.t) - px) < Math.abs(X(stops[best].t) - px)) best = i; });
      show(best);
    };
    svg.addEventListener('pointermove', near);
    svg.addEventListener('pointerdown', near);
    svg.addEventListener('pointerleave', hide);
    chartKeys = (e) => {
      if (!stops.length) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        show(cur < 0 ? stops.length - 1 : Math.max(0, Math.min(stops.length - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))));
      } else if (e.key === 'Escape') hide();
    };

    // table view of the same numbers
    const recent = main.slice(-60).reverse();
    const tbl = $('#chartTable');
    tbl.innerHTML = (recent.length
      ? `<table><thead><tr><th>Date</th><th>7-day average</th><th>That day</th><th>Ratings</th></tr></thead><tbody>${recent.map((p) => `<tr><td>${fmt(p.t, true)}</td><td>${one(p.roll)}%</td><td>${one(p.avg)}%</td><td>${p.n.toLocaleString()}</td></tr>`).join('')}</tbody></table>`
      : '<p>No ratings yet.</p>')
      + `<table><thead><tr><th>AI release</th><th>Lab</th><th>Date</th></tr></thead><tbody>${S.home.releases.slice().reverse().map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.lab)}</td><td>${fmt(pd(r.d), true)}</td></tr>`).join('')}</tbody></table>`;
  }

  // ---------- Rankings ----------
  function drawBoard() {
    const q = $('#bq').value.trim().toLowerCase(), cat = $('#bcat').value, sort = $('#bsort').value;
    const rows = S.home.jobs.filter((j) => (!cat || j.category === cat) && (!q || j.title.toLowerCase().includes(q)));
    const dl = (j) => (j.avg7 != null && j.prev7 != null ? j.avg7 - j.prev7 : null);
    const cmp = {
      cooked: (a, b) => b.avg - a.avg || b.n - a.n,
      raw: (a, b) => a.avg - b.avg || b.n - a.n,
      votes: (a, b) => b.n - a.n || b.avg - a.avg,
      split: (a, b) => (b.sd || 0) - (a.sd || 0),
      movers: (a, b) => Math.abs(dl(b) || 0) - Math.abs(dl(a) || 0),
    }[sort];
    const rated = rows.filter((j) => j.n > 0).sort(cmp), un = rows.filter((j) => !j.n);
    const all = rated.concat(un), cut = S.showAll || q ? all : all.slice(0, 25);
    $('#bcount').textContent = `${rated.length} of ${plural(rows.length, 'job')} rated so far. Tap a job to rate it.`;
    $('#board').innerHTML = cut.map((j, i) => {
      const head = `<li><a href="${MOCK ? '#rankings' : '/j/' + j.slug}" data-go="${j.slug}"><span class="rk">${j.n > 0 ? i + 1 : ''}</span><span class="t">${esc(j.title)}<small>${esc(j.category)}</small></span>`;
      if (!j.n) return head + '<span class="un">No ratings yet. Be the first.</span></a></li>';
      const c = dl(j);
      const chg = c == null ? '' : Math.abs(c) < 0.05 ? 'Flat' : (c > 0 ? 'Up ' : 'Down ') + one(Math.abs(c));
      return head + `<span class="bar" title="${one(j.avg)}% from ${plural(j.n, 'rating')}"><i style="width:${j.avg}%"></i></span><span class="v">${Math.round(j.avg)}%</span><span class="chg">${chg}</span><span class="cnt">${plural(j.n, 'rating')}</span></a></li>`;
    }).join('') || '<li class="nil">No jobs match that filter.</li>';
    const more = $('#bmore');
    more.hidden = cut.length === all.length;
    more.textContent = `Show all ${all.length} jobs`;
  }

  async function refresh() {
    try {
      setHome(await rpc('cooked_home'));
      drawBoard();
      drawChart();
    } catch (e) { /* keep showing what we have */ }
  }

  // ---------- Start ----------
  async function init() {
    try {
      setHome(await rpc('cooked_home'));
    } catch (e) {
      body.innerHTML = `<h1 class="hero">How cooked is your job?</h1><p class="sub">${esc(e.message)}</p><div class="actions"><button class="btn" type="button" id="reload">Reload</button></div>`;
      $('#reload').addEventListener('click', () => location.reload());
      return;
    }
    const cats = [...new Set(S.home.jobs.map((j) => j.category))].sort();
    $('#bcat').insertAdjacentHTML('beforeend', cats.map((c) => `<option>${esc(c)}</option>`).join(''));
    route();
    drawBoard();

    window.addEventListener('popstate', () => { loc.path = location.pathname; loc.search = location.search; route(); });
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-go]');
      if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(a.dataset.go || null); }
      const l = $('#qList');
      if (l && !e.target.closest('.field')) l.hidden = true;
    });
    ['#bsort', '#bcat'].forEach((s) => $(s).addEventListener('change', drawBoard));
    $('#bq').addEventListener('input', drawBoard);
    $('#bmore').addEventListener('click', () => { S.showAll = true; drawBoard(); });
    document.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
      S.range = b.dataset.r;
      document.querySelectorAll('[data-r]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      drawChart();
    }));
    $('#chart').addEventListener('keydown', (e) => chartKeys && chartKeys(e));
    $('#sugForm').addEventListener('submit', (e) => { e.preventDefault(); suggest($('#sug').value, $('#sugMsg')); $('#sug').value = ''; });
    if (window.ResizeObserver) {
      let w = $('#chart').clientWidth, timer;
      new ResizeObserver(() => {
        const n = $('#chart').clientWidth;
        if (n === w) return;
        w = n;
        clearTimeout(timer);
        timer = setTimeout(drawChart, 120);
      }).observe($('#chart'));
    }
  }

  init();
})();
