# Font Library backend

This folder contains an isolated Cloudflare Worker backend for the typography tool. It does not modify the portfolio gallery, images.json, or the GitHub Pages build.

## Storage backend: GitHub Releases (no R2)
Font binaries are uploaded as assets attached to individual prereleases in the repository configured by GITHUB_REPO. They are not committed into the website branch and do not enter the Pages gallery. Each font gets its own release tag. The database stores release and asset IDs.

When the configured logical capacity is reached, the worker selects the least-used font first; last-used time and creation time break ties. It uploads the new asset before deleting selected old assets, so a failed upload does not destroy existing fonts. Deleting a Release Asset removes the stored binary; the corresponding release is then deleted too.

## Features
- Telegram webhook restricted to one configured admin Telegram user ID.
- TTF, OTF, WOFF and WOFF2 file-signature validation; max 20 MB per file.
- Duplicate detection by SHA-256.
- D1 catalogue with usage counts.
- GitHub Releases asset storage; no R2 bucket or R2 billing setup.
- API: GET /health, GET /api/fonts?q=..., GET /api/usage, GET /api/font/:id.

## Required Cloudflare Worker secrets
- GITHUB_TOKEN: fine-grained GitHub token with Contents read/write permission on the configured repository (used for release and asset API operations).
- TELEGRAM_BOT_TOKEN: token from @BotFather.
- TELEGRAM_WEBHOOK_SECRET: random secret string.
- ADMIN_TELEGRAM_ID: your numeric Telegram user ID.

Set GITHUB_REPO in wrangler.toml to the repository that will hold release assets. By default this is the existing portfolio repository; font binaries are stored only as Release Assets and do not change the website branch or gallery files.

## Deploy
1. Keep the existing D1 database and schema.
2. Install Wrangler locally and authenticate with Cloudflare.
3. Set secrets with `npx wrangler secret put GITHUB_TOKEN`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and `ADMIN_TELEGRAM_ID`.
4. Run `npx wrangler deploy`.
5. Set Telegram webhook to `https://<WORKER_SUBDOMAIN>.workers.dev/telegram/webhook` with the configured secret token.
6. Set `window.FONT_LIBRARY_API` in config.js to the deployed Worker URL.

## Important limits and safety
- GitHub repository Releases are used for binary storage; no R2 is bound or accessed.
- GitHub API rate limits and repository storage/abuse limits still apply. This is not unlimited storage and the logical 9.5 GB cap is only an application cap, not a GitHub free-tier guarantee.
- The current bot is admin-only. Public uploads are not enabled.
- The worker verifies common font signatures but does not parse embedded family metadata or scan for malware.
- Automatic eviction permanently deletes the selected release asset.
- Do not put GitHub or Telegram tokens in browser JavaScript or the public site.
