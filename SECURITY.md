# Security

LiquiDate handles people's photos, home pickup addresses, household members, and AI keys, so we take security reports seriously.

## Reporting a problem
Please report security problems privately, not in a public issue:
- Use GitHub's **Report a vulnerability** button on the repository's Security tab (private vulnerability reporting).

Include what you found, how to reproduce it, and what someone could do with it. We'll confirm we got it within a week, keep you updated, and credit you in the fix if you'd like.

Please don't access other people's data, run denial-of-service tests, or test against someone else's deployment. Use your own Supabase project.

## What's in scope
- Row-level security and the household functions in `supabase/schema.sql` (one household seeing or changing another's items, a member doing owner-only actions).
- The AI proxy in `supabase/functions/ai/index.ts` (auth bypass, key leakage, getting around the daily cap).
- The web app in `public/` (XSS, leaking the pickup address or AI keys, CSP gaps).

## How the app protects data
- Every table uses row-level security; access rules are tested against a real Postgres in `tests/sql/`.
- AI keys stay server-side. A user's own key is stored per user and only read by the AI function.
- The pickup address is kept on the phone only and shared with a buyer only after a pickup time is confirmed.
- A strict Content Security Policy allows scripts only from the app itself. No analytics, trackers or outside fonts.
- Each person runs their own Supabase project, so there is no central database of everyone's items.
