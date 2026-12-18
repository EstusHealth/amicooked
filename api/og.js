// Link-preview image (1200x630). /api/og, /api/og?job=accountant, /api/og?job=accountant&me=82
import { ImageResponse } from '@vercel/og';
import { ramp, inkOn, band, readParams, getJob } from './_shared.js';

const el = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

const UA = 'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1';
const cache = {};
// Old-browser user agent makes Google Fonts hand back a plain TTF, which the image renderer needs.
function loadFont(query) {
  cache[query] ??= (async () => {
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=' + query, { headers: { 'User-Agent': UA } })).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    return await (await fetch(url)).arrayBuffer();
  })().catch(() => null);
  return cache[query];
}

export default {
  async fetch(req) {
    const { slug, me, host } = readParams(req);
    const [job, font, text] = await Promise.all([getJob(slug), loadFont('Climate+Crisis'), loadFont('Instrument+Sans:wght@600')]);
    const display = font ? 'Climate Crisis' : 'Instrument Sans';
    const fonts = [];
    if (text) fonts.push({ name: 'Instrument Sans', data: text, weight: 600, style: 'normal' });
    if (font) fonts.push({ name: 'Climate Crisis', data: font, weight: 400, style: 'normal' });
    const rated = job && job.n > 0;
    const score = job ? (me ?? (rated ? Number(job.avg) : null)) : null;
    const bg = score === null ? '#FFDDE1' : ramp(score);
    const ink = score === null ? '#241512' : inkOn(score);

    let body;
    if (!job) {
      body = [
        el({ fontFamily: display, fontSize: 100, lineHeight: 1.04, flexDirection: 'column' }, [
          el({}, 'How cooked'), el({}, 'is your job?'),
        ]),
        el({ fontSize: 40, marginTop: 36, maxWidth: 960, lineHeight: 1.3 },
          'Rate any job from raw to charcoal. Watch the score move with every AI release.'),
      ];
    } else {
      const line = me !== null
        ? (rated ? `My call: ${band(me)}. The crowd says ${Math.round(job.avg)}%.` : `My call: ${band(me)}. What is yours?`)
        : (rated ? `${band(score)}, from ${job.n} rating${job.n === 1 ? '' : 's'}.` : 'No ratings yet. Be the first.');
      body = [
        el({ fontSize: 64, lineHeight: 1.1, maxWidth: 1040 }, job.title),
        el({ alignItems: 'flex-end', marginTop: 12 }, [
          el({ fontFamily: display, fontSize: score === null ? 150 : 210, lineHeight: 1, flexShrink: 0 }, score === null ? '?' : `${Math.round(score)}%`),
          el({ fontSize: 46, marginLeft: 32, marginBottom: 26, flexShrink: 0 }, 'cooked by AI'),
        ]),
        el({ fontSize: 42, marginTop: 18 }, line),
      ];
    }

    const tree = el({
      width: '100%', height: '100%', flexDirection: 'column', justifyContent: 'space-between',
      background: bg, color: ink, padding: '56px 72px', fontFamily: 'Instrument Sans',
    }, [
      el({ fontFamily: display, fontSize: 30 }, 'Cooked Index'),
      el({ flexDirection: 'column' }, body),
      el({ justifyContent: 'space-between', alignItems: 'center', fontSize: 30 }, [
        el({ flexShrink: 0 }, job ? 'How cooked is your job?' : 'Takes ten seconds. No sign-up.'),
        el({ opacity: 0.75, flexShrink: 0 }, host),
      ]),
    ]);

    return new ImageResponse(tree, {
      width: 1200,
      height: 630,
      fonts: fonts.length ? fonts : undefined,
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400' },
    });
  },
};
