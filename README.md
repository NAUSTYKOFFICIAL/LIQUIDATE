# Liquidate

Snap photos of used stuff, get honest listings written by AI, and sell it on whichever site moves it fastest.
This is an installable web app (PWA) for Android Chrome and iPhone Safari, with real accounts, households
with owner approval, offline use, and photo backup. It runs entirely on free tiers.

**Setup:** see [SETUP.md](SETUP.md) (about 20 minutes, three free accounts, no credit card).

## What's inside
| Path | What it is |
|---|---|
| `public/` | The app, a static site served by GitHub Pages. `app.js` is the selling app, `platform.js` handles sign-in, households, the offline sync queue, photo backup and AI calls. `config.js` holds the Supabase URL and public key. |
| `supabase/schema.sql` | Tables, row-level security, household join and approve functions, and the photo bucket. Paste it into the SQL Editor. |
| `supabase/functions/ai/index.ts` | AI proxy (Gemini free tier by default, Claude optional). Verifies the user, enforces a daily cap, and keeps the key server-side. |
| `tests/` | Unit tests for the AI proxy, SQL tests for the access rules on a real Postgres, and Playwright phone tests against a fake backend that follows the same rules. |

## Features
Quick Shot with photos kept on the phone through closes and reloads • AI sorting of photos into items • AI listings with per-platform versions, ranking, prices, fees, shipping and "what you keep" • eBay auction pick • notes, label/barcode scan and re-pricing from pasted sold comps • delivery, pickup needs and AI size/shipping estimates • Pirate Ship label file • quick replies and a scam/lowball checker • pickup scheduler with calendar link • pay QR (Venmo, Cash App, PayPal) and printable tags • weekly report • free pile with donation suggestions • bundles • price-drop nudges • tabs per person, households with owner approval of people and of items • photo brighten • inventory spreadsheet download.

## Run the tests
```
npm ci
npm test          # AI proxy unit tests + SQL access-rule tests + Playwright phone tests
npm start         # local copy at http://localhost:4173 using the fake backend
```
