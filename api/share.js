// What link-preview crawlers (X, LinkedIn, Facebook, WhatsApp, Slack...) see for / and /j/:slug.
// People never hit this: vercel.json sends only crawler user agents here.
import { band, readParams, getJob } from './_shared.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default {
  async fetch(req) {
    const { slug, me, origin } = readParams(req);
    const job = await getJob(slug);
    const rated = job && job.n > 0;
    let title = 'How cooked is your job by AI? | Cooked Index';
    let desc = 'Tap to vote on how cooked each job is by AI. See the rankings and watch the score move with every AI release.';
    let url = origin + '/';
    let img = origin + '/api/og';
    if (job) {
      url = `${origin}/j/${job.slug}`;
      img = `${origin}/api/og?job=${job.slug}`;
      if (me !== null) {
        url += `?me=${me}`;
        img += `&me=${me}`;
        title = `I rated ${job.title} ${me}% cooked by AI (${band(me)})`;
        desc = rated
          ? `The crowd says ${Math.round(job.avg)}%. How cooked is your job? Rate it in ten seconds.`
          : 'How cooked is your job? Rate it in ten seconds.';
      } else if (rated) {
        title = `${job.title}: ${Math.round(job.avg)}% cooked by AI`;
        desc = `${band(Number(job.avg))}, from ${job.n} rating${job.n === 1 ? '' : 's'}. Rate it yourself and watch it move with every AI release.`;
      } else {
        title = `How cooked is ${job.title} by AI?`;
        desc = 'No ratings yet. Be the first to call it.';
      }
    }
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cooked Index">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
</head><body><h1>${esc(title)}</h1><p>${esc(desc)}</p><p><a href="${esc(url)}">Open Cooked Index</a></p></body></html>`;
    return new Response(html, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300' },
    });
  },
};
