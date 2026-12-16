# Liquidate

Snap photos of used stuff, get honest listings written by AI, and sell it on whichever site moves it fastest.
This is an installable web app (PWA) for Android Chrome and iPhone Safari, with real accounts, households
with owner approval, offline use, and photo backup. It runs entirely on free tiers.

## Principles
LiquiDate is built in the spirit of tools like VLC: made for the people who use it, not to profit from them.

- **Free, no ads, no tracking.** No analytics, no third-party trackers, no fonts or scripts from other companies. The only outside calls are the ones you set up: your own Supabase project and the AI provider you choose.
- **Your data is yours.** Items and photos live on your phone and in a Supabase project you own. Save a full backup or a spreadsheet any time, erase the phone's copy, or delete your account and its cloud data, all from Setup.
- **Sell in good faith.** The AI is told to describe items honestly: real condition, flaws up front, "untested" when it is, no hype or fake urgency, and no claims the photos or your notes don't support. It won't hide a known flaw even if asked.
- **Sell safely.** Scam and lowball checks, safe meeting spots, and your address shared only after a pickup is set.
- **Open.** The code is here to read, check and improve. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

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

## Auto-fill on a computer
`extension/` is **LiquiDate Autofill**, a small Chrome add-on. Open LiquiDate in Chrome on a computer, open an item and tap a site:
the eBay, Facebook Marketplace, Craigslist or Reverb listing form fills itself with that site's version of the listing, photos included.
It never presses Post. Install it from Setup (Download, Extract All, `chrome://extensions`, Developer mode, Load unpacked).

The add-on finds each box by its label, not by a fixed position, using `public/autofill-rules.json`. The app sends those rules along with
every listing, so when a site renames a box you add the new wording there, bump `version`, and every installed add-on uses it on the next
post with no reinstall. The rules are data only; the add-on never runs code from them. `scripts/build-extension.mjs` copies them into the
add-on as its fallback (CI checks they match) and packs `public/liquidate-autofill.zip` on deploy.

Setup also lists **Sign in to your selling sites**: one Sign in button per site opens that site's own sign-in page. With the add-on,
each site reports back whether you're signed in (using each site's `account` block in the rules: signed-out markers win over signed-in
ones) and turns green, and that site's setup step is ticked. Only yes/no and a time are kept. LiquiDate never sees or stores passwords.

## Reverb from the phone
Phones can't fill other sites' forms, but Reverb has a public API. Paste your own Reverb personal token in Setup (Reverb: My Profile,
API & Integrations, Generate New Token with `read_listings` and `write_listings`). Items for Reverb then get **Send to Reverb**, which
creates the listing as a draft with title, description, price, condition, brand, model and photos. Reverb fetches the photos from
3-day signed links to your own photo backup. The token stays on that phone only and "Erase this phone's copy" removes it.
On a phone, Post to all also gives one-box-at-a-time copy buttons (title, price, description) and a photo share button.

## Run the tests
```
npm ci
npm test          # AI proxy unit tests + SQL access-rule tests + Playwright phone tests
npm start         # local copy at http://localhost:4173 using the fake backend
```

## Support
LiquiDate is free and always will be: no paid tier, no locked features. If it helped you clear out your stuff and you'd like to chip in toward the work, there's an optional link at the bottom of the Setup screen. Running your own copy? Set `donateUrl` in `public/config.js` to show your own link, or leave it empty to hide it.

## Contributing and running your own copy
LiquiDate is community supported. Anyone can run their own copy with their own free Supabase project and their own AI key: see [SETUP.md](SETUP.md). To help build it, read [CONTRIBUTING.md](CONTRIBUTING.md), the [code of conduct](CODE_OF_CONDUCT.md) and the [roadmap](ROADMAP.md). Every pull request runs the full test suite.

## License
Copyright (C) 2026 LiquiDate contributors.

LiquiDate is free software under the [GNU Affero General Public License v3.0 or later](LICENSE). You can use, study, change and share it. If you share a changed version, or run one as a website for others, you must offer its source code under the same license. It comes with no warranty.

The bundled fonts (Archivo, Exo 2) are under the SIL Open Font License 1.1, and `public/vendor/` keeps each library's own license.
