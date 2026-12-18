// Shared by the link-preview functions. Files starting with "_" are not routes.
export const SB = 'https://fswsyotowiuttpxhokhs.supabase.co/rest/v1/rpc/';
export const KEY = 'sb_publishable_j7_LQp2DJHaw6mqHTAVMzg_krI50AOO';

const STOPS = [
  [0, [255, 221, 225]], [20, [255, 169, 166]], [40, [245, 111, 91]],
  [60, [196, 61, 37]], [80, [122, 38, 22]], [100, [36, 21, 18]],
];

export function ramp(score) {
  const s = Math.max(0, Math.min(100, score));
  let i = 0;
  while (i < STOPS.length - 2 && s > STOPS[i + 1][0]) i++;
  const [a, ca] = STOPS[i];
  const [b, cb] = STOPS[i + 1];
  const t = (s - a) / (b - a);
  return 'rgb(' + ca.map((v, k) => Math.round(v + (cb[k] - v) * t)).join(',') + ')';
}

export const inkOn = (score) => (score >= 52 ? '#FFDDE1' : '#241512');

export function band(score) {
  if (score < 10) return 'Raw';
  if (score < 30) return 'Rare';
  if (score < 50) return 'Medium';
  if (score < 70) return 'Well done';
  if (score < 90) return 'Cooked';
  return 'Charcoal';
}

export function readParams(req) {
  const u = new URL(req.url, 'https://x');
  const slug = (u.searchParams.get('job') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  const raw = u.searchParams.get('me');
  const me = raw !== null && /^\d{1,3}$/.test(raw) ? Math.min(100, Number(raw)) : null;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || u.host;
  return { slug, me, host, origin: 'https://' + host };
}

export async function getJob(slug) {
  if (!slug) return null;
  try {
    const r = await fetch(SB + 'cooked_job', {
      method: 'POST',
      headers: { apikey: KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_job: slug }),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}
