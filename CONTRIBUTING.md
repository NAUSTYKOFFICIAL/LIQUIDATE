# Contributing to LiquiDate

Thanks for helping. LiquiDate helps people sell their used things quickly, safely and honestly. Changes should keep it that way.

## Ground rules
- **People over metrics.** No ads, analytics, trackers, dark patterns, or third-party scripts and fonts. If a feature needs an outside service, it has to be one the user sets up and controls.
- **Honest listings.** Don't weaken the good-faith rules in the AI prompt (`RULESF` in `public/app.js`): real condition, flaws disclosed, "untested" when unknown, no invented claims, no fake urgency.
- **User-owned data.** Anything the app stores must be included in backup and cleared by "Erase this phone's copy". Never send personal data anywhere the user didn't choose.
- **Phone first.** One thumb, plain words, works offline. Test on a narrow phone screen.
- **Safety.** Keep buyer and seller safety features (scam checker, safe meeting spots, address privacy) working.

## How to contribute
1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Fork, make a branch, and keep the change focused.
3. Run the tests:
   ```
   npm ci
   npm test
   ```
   Add or update tests for what you changed (`tests/ai.test.mjs`, `tests/sql/`, `tests/e2e/`).
4. Open a pull request that says what changed, why, and how you tested it. Include a phone screenshot for anything visible.

## Reporting security problems
Please don't open a public issue. See [SECURITY.md](SECURITY.md).

## Code of conduct
Be kind, assume good faith, and keep discussion about the work. Harassment or personal attacks aren't welcome, and maintainers may remove comments or contributors that cross that line.
