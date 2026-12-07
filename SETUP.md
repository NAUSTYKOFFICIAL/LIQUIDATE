# Liquidate setup (free, about 20 minutes, once)

You make three free accounts. None of them asks for a credit card. Claude can do steps 2 to 5 for you in the Claude desktop app's browser once you're signed in to Supabase. Just ask.

## 1. Supabase: logins, sync and photo backup (free)
1. Go to https://supabase.com and click **Start your project**. Signing in with GitHub is easiest.
2. Click **New project**. Name it `liquidate`, pick region **East US (Ohio)**, and let it generate a database password. Save the password in your password manager. Leave the plan on **Free**.
3. Wait about 2 minutes for it to finish setting up.

## 2. Create the database
1. In the left menu, open **SQL Editor** and click **New query**.
2. Open `supabase/schema.sql` from the repo, copy all of it, paste it in, and click **Run**. It should say "Success. No rows returned".

## 3. Turn on sign-in
1. Go to **Authentication → Sign In / Providers → Email**. Turn **Confirm email** off and click Save. People can then sign in right away, and you avoid the free plan's limit of a few emails per hour.
2. Go to **Authentication → URL Configuration**. Set **Site URL** to `https://naustykofficial.github.io/LIQUIDATE/` and add the same address under **Redirect URLs**.

## 4. Free AI key (Google Gemini)
1. Go to https://aistudio.google.com/apikey and sign in with your Google account.
2. Click **Create API key** and copy it. Keep it private.

## 5. AI proxy (keeps the key off the phones)
1. In Supabase, open **Edge Functions → Deploy a new function → Via Editor**.
2. Name it `ai`. Replace the sample code with all of `supabase/functions/ai/index.ts`, then click **Deploy**.
3. Open **Edge Functions → Secrets** (Manage secrets). Add `GEMINI_API_KEY` and paste the key from step 4.
4. In the same place add `ALLOWED_EMAILS` with your own sign-in email (for example `you@example.com`). Only those accounts use your key. Everyone else, friends included, connects their own free key in Setup → Your AI. If `ALLOWED_EMAILS` is missing, nobody uses your key.

## 6. Connect the app
1. In Supabase, open **Project Settings → API** (or **Data API**). Copy the **Project URL** and the **anon public** key (or the **publishable** key). Both are safe to share. The database rules protect your data, not these keys.
2. Put them in `public/config.js` in the repo, or send them to Claude to do it.
3. In GitHub, open the repo's **Settings → Pages** and set **Source** to **GitHub Actions**. Each push tests the app and publishes it at `https://naustykofficial.github.io/LIQUIDATE/`.

## 7. Start using it
- **Android (Chrome):** open the link, create your account, then tap **Start household**. Use Chrome ⋮ → **Install app**, or the Install button in Setup.
- **iPhone (Safari):** open the link, then Share → **Add to Home Screen**. Open the new icon and sign in there. iPhone keeps the home-screen app separate from Safari, so you sign in once more inside it.
- **Family:** in Setup → Family, they scan your QR code (or you send the invite link). They create their own account and tap **Ask to join**. You tap **Approve**. Their listings land in **Needs your OK**.

## Who can sign up
Sign-up is invite-only once `schema.sql` has been run. A new account needs either a one-time invite link (Setup → Account → **Invite someone to LiquiDate**, owners only, good for 14 days) or a household join link. Accounts that already exist are not affected. To open sign-up to anyone, run `insert into app_settings values ('signup', 'open') on conflict (k) do update set v = 'open';` in the SQL Editor. Run `select email, created_at from auth.users order by created_at;` to see every account.

## Optional hardening once everyone's in
- **Edge Functions → Secrets:** add family emails to `ALLOWED_EMAILS` (comma list, for example `you@example.com,partner@example.com`) if they should use your key. Don't use `@gmail.com`-style domain entries, because anyone can sign up with such an address. Set `AI_DAILY_LIMIT` (default 300 requests per person per day).

## Keeping friends' copies up to date
Everyone opens the same web address, so a push to `main` reaches every phone. The app checks for a new version when it opens, when it comes back to the front, and hourly. A **New version ready** banner appears; one tap reloads. Home-screen icons refresh on their own on Android within a day or so. On iPhone an icon change needs the icon deleted and added to the Home Screen again (data is kept on the account).

## What's free and what isn't
| Piece | Cost | Limits worth knowing |
|---|---|---|
| GitHub Pages hosting | Free | The repo must be public. The code holds no secrets. |
| Supabase Free | Free | 500 MB database, 1 GB photo storage (about 3,000 photos), 50,000 sign-ins a month. **The project pauses after 7 days with no use.** Click Restore in the dashboard to wake it. |
| Gemini API free tier | Free | Daily request caps vary by model. The app falls back to other free models when one is busy. **Google may use free-tier photos and text to improve its products.** |
| Claude Haiku (optional instead of Gemini) | About $0.002 per listing, $5 minimum prepay | Set `AI_PROVIDER=claude` and `ANTHROPIC_API_KEY` in the function secrets. Your data isn't used for training. |

## Not carried over from the Claude artifact version
- The twice-daily live price check and Gmail buyer alerts. Those ran as Claude scheduled tasks. Prices now come from the AI estimate plus the sold-price links on each item.
- Saving to Google Sheets through the Claude connector. It's now **Download inventory spreadsheet**, a CSV you open in Google Sheets or Excel.
