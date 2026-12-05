# Zasp website

Astro builds the site and blog into `dist/`. Cloudflare Pages serves those files, and Pages Functions write early-access, demo and voice audit requests to D1 through `WAITLIST_DB`.

## Run it locally

```sh
nvm use
npm ci
npm run dev
```

Use `npm run cf:dev` to try the forms. Wrangler builds the site, applies the SQL in `migrations/` to a local D1 database, and starts Pages at `http://localhost:8788`.

To check a build locally, run `npm test` and `npm run build`. For the Chromium tests, install the browser with `npx playwright install chromium`, then run `npm run test:browser`.

## Publish a post

Add a Markdown file under `src/data/blog/` or `src/data/news/`. The filename becomes the URL slug, so `voice-agent-tool-access.md` in the blog becomes `/blog/voice-agent-tool-access/`.

```yaml
---
title: What can your voice agent reach?
description: A quick way to review the tools and permissions behind a voice agent.
date: '2026-12-04'
topic: AI agents
draft: true
---
```

Use `topic` for blog posts. When you set `draft: false`, the next build puts the post on the site and in the sitemap.

## Connect Cloudflare Pages once

Create a Pages project with `main` as its production branch and a D1 database in the same Cloudflare account. You can do both from the dashboard or run these commands with Wrangler. [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

```sh
npx wrangler login
npx wrangler pages project create zasp-sec-web --production-branch main
npx wrangler d1 create zasp-waitlist --update-config=false
```

In GitHub, create a `production` environment under **Settings → Environments**. Add the following values there. Scope the API token to the Cloudflare account that holds the Pages project and D1 database. [GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |
| Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API token with **Cloudflare Pages: Edit** and **D1: Edit** |
| Variable | `CLOUDFLARE_D1_DATABASE_ID` | UUID of the production D1 database |
| Optional variable | `CLOUDFLARE_PAGES_PROJECT` | Set this if your Pages project uses a name other than `zasp-sec-web` |

The workflow runs the tests and builds the site on Node 22.22.2. On `main`, the deployment job downloads that build, configures `WAITLIST_DB` with the production UUID, applies any pending migrations and uploads `dist/` with the Pages Functions. You can also run it from the GitHub Actions tab. If the Pages project already uses Cloudflare's Git integration, disable its automatic builds so the GitHub workflow handles releases. [Cloudflare Pages configuration](https://developers.cloudflare.com/pages/functions/wrangler-configuration/)

## Point both domains at Pages

After the first upload, open the Pages project in Cloudflare and add `www.zasp.dev` and `zasp.dev` under **Custom domains**. Keep both DNS records proxied. [Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)

In the `zasp.dev` zone, create a **Single Redirect** matching `(http.host eq "zasp.dev")`. Use the dynamic target `concat("https://www.zasp.dev", http.request.uri.path)`, status `308`, and enable **Preserve query string**. The exact hostname match leaves `app.zasp.dev` on its own route. [Cloudflare Single Redirects](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/)

```sh
curl -I 'https://zasp.dev/blog/?source=redirect-check'
curl -I 'https://www.zasp.dev/blog/?source=redirect-check'
```

The first response should redirect to `https://www.zasp.dev/blog/?source=redirect-check`. The second should return the blog page.

## Analytics

PostHog is off by default. To enable it, set `PUBLIC_POSTHOG_KEY` as a GitHub repository variable. Use `PUBLIC_POSTHOG_HOST` if your project uses an endpoint other than `https://us.i.posthog.com`. PostHog only runs on `www.zasp.dev`, in cookieless mode with autocapture and session replay disabled.
