# Cooked Index

A public poll: people rate how cooked each job is by AI, on a six-level scale from raw to burnt (saved as a score out of 100).
Every rating is stored with its date, so the chart shows the score moving over time against AI model releases.

## How it fits together

- `public/` is the site: `app.html`, `styles.css`, `app.js`. No build step. It is named `app.html` (not `index.html`) so the home page can also be routed to the link-preview function for crawlers.
- `api/og.js` draws the link-preview image for every job and every personal rating.
- `api/share.js` is what link-preview crawlers (X, LinkedIn, Facebook, WhatsApp, Slack) see.
- `vercel.json` sends crawlers to `api/share.js` and everyone else to the site.
- Data lives in Supabase, in a private `cooked` schema. The site can only call four functions:
  `cooked_home`, `cooked_job`, `cooked_vote`, `cooked_suggest`.

## Common jobs

- Add an AI release to the chart: insert a row into `cooked.releases` (released_on, name, lab, major).
- Add a job: insert a row into `cooked.jobs` (slug, title, category).
- See job suggestions from visitors: `select * from cooked.suggestions order by created_at desc`.

Hosted on Vercel. Every push to `main` deploys.
