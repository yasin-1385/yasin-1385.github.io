# Font Library backend

This folder contains an isolated Cloudflare Worker backend for the typography tool. It does not modify the portfolio gallery, images.json, or the GitHub Pages build.

## Features
- Telegram webhook: only the configured admin Telegram user can add fonts.
- TTF, OTF, WOFF and WOFF2 extension plus file-signature validation.
- Duplicate detection by SHA-256.
- D1 catalogue with usage counts.
- Multiple optional R2 bucket bindings behind one API.
- Capacity manager: when the configured logical capacity is reached, it removes the font with the lowest use count first; last-use time is the tie-breaker.
- API: GET /health, GET /api/fonts?q=..., GET /api/usage, GET /api/font/:id.

## Important storage pricing note
Cloudflare R2's free allowance is 10 GB-month per Cloudflare account, not 10 GB per bucket. Creating more buckets in the same account does not multiply the free allowance. Multiple bindings here are for organization and future expansion. The default logical cap is 9.5 GB to leave a safety margin. Storage above the free allowance can be billed.

## Deploy
1. Create a Cloudflare account and enable R2.
2. Create an R2 bucket named font-library-a. Optional: create font-library-b and font-library-c and uncomment their bindings in wrangler.toml.
3. Create a D1 database named font-library-db.
4. Replace REPLACE_WITH_D1_DATABASE_ID in wrangler.toml with the database ID from Cloudflare.
5. Install Wrangler locally, then run:
   - npx wrangler d1 execute font-library-db --remote --file=./schema.sql
   - npx wrangler secret put TELEGRAM_BOT_TOKEN
   - npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   - npx wrangler secret put ADMIN_TELEGRAM_ID
   - npx wrangler deploy
6. Create a Telegram bot with @BotFather; store its token as TELEGRAM_BOT_TOKEN.
7. Set ADMIN_TELEGRAM_ID to your numeric Telegram user ID.
8. Generate a random webhook secret (32+ characters; letters, digits, underscore and hyphen) and store it as TELEGRAM_WEBHOOK_SECRET.
9. Set Telegram webhook:
   https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://<WORKER_SUBDOMAIN>.workers.dev/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>
10. Test /health, then send /start and a font file to your bot.

## Site connection
The site already loads config.js, client.js and site-integration.js safely. After deployment, edit font-library/config.js and set window.FONT_LIBRARY_API to your Worker URL. Until that value is set, the integration remains inactive. Once configured, the typography selector fetches metadata as the user searches and downloads a font file only when selected.

Do not put Telegram tokens, Cloudflare API tokens, or R2 credentials in index.html or browser JavaScript.

## Safety and limitations
- The bot is admin-only by Telegram numeric user ID.
- Each uploaded file is capped at 20 MB.
- The worker verifies common font signatures but does not parse embedded family metadata or run malware scanning. Telegram caption is used as display family; otherwise file name is used.
- Do not remove the existing fonts/ files in the GitHub repository; this service is separate.
- Automatic eviction permanently deletes the selected font from the active R2 library. Add an archive bucket only if its storage is budgeted separately.
- CORS is restricted to https://yasin-1385.github.io. If the site domain changes, update Access-Control-Allow-Origin in worker.js.
- R2 free storage is account-wide; multiple buckets do not grant extra free storage.
