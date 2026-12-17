# zwush-store

Official web storefront (`https://zwush.store`) for **Zwush Store** — automated The Hive Minecraft Bedrock in-game gifting with QRIS checkout.

## Project Structure

```text
├── worker.ts                    # Cloudflare Workers entrypoint (routes /api/* + serves public/)
├── functions/api/[[path]].ts    # Edge API handler (/api/geo + cached core proxy)
├── lib/proxy.ts                 # Shared API allowlist, security headers, sanitization & edge cache logic
├── server.ts                    # Local Bun preview & BFF proxy server
├── src/
│   ├── input.css                # Tailwind CSS entrypoint
│   ├── i18n/index.js            # i18n runtime (inlines id, lazy-loads en/zh/ja/ko JSON)
│   └── app/                     # Modular frontend source (main, deeplink, utils, modal-a11y, actions, theme, nav)
├── public/                      # Built static assets served by Cloudflare Workers / Bun
│   ├── index.html
│   ├── app.js                   # Minified bundle built from src/app/main.js
│   ├── i18n.js                  # Minified runtime built from src/i18n/index.js
│   ├── i18n/*.json              # Per-language translation dictionaries (id, en, zh, ja, ko)
│   ├── styles.css               # Custom styles & dark/light CSS design tokens
│   ├── tailwind.min.css         # Minified Tailwind CSS bundle
│   ├── _headers                 # Cloudflare security & cache headers (CSP, HSTS, Permissions-Policy)
│   └── assets/                  # Optimized icons, SVG logo & OG preview
└── wrangler.jsonc               # Cloudflare Workers + Static Assets configuration
```

## Development & Build

Requires [Bun](https://bun.sh/).

```bash
# Start local dev server at http://localhost:4321
bun run dev

# Optional: point to a local zwush-core instance
CORE_API_URL=http://localhost:3000 bun run dev

# Rebuild minified JS, i18n, and Tailwind CSS bundles into public/
bun run build
```

Individual build scripts:
- `bun run build:i18n` — bundles & minifies `src/i18n/index.js` → `public/i18n.js`
- `bun run build:js` — bundles & minifies `src/app/main.js` → `public/app.js`
- `bun run build:css` — compiles & minifies `src/input.css` → `public/tailwind.min.css`

> **Note:** After editing files under `src/` or `public/i18n/*.json`, run `bun run build` and bump the `?v=` query parameter in `public/index.html` before deploying.

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `CORE_API_URL` | `https://zwush.ihsanharh.com` | Upstream `zwush-core` API origin proxied by `/api/*`. |
| `PORT` | `4321` | Local Bun server port (`server.ts`). |
| `TRUST_PROXY` | `false` | Local `server.ts` only — set to `true` only behind a trusted reverse proxy to honor `CF-Connecting-IP` / `X-Forwarded-For`. |

## API Proxy, Caching & Security

Both the Cloudflare Worker (`functions/api/[[path]].ts`) and local Bun server (`server.ts`) share `lib/proxy.ts`:

- **Strict route allowlist** with path-traversal and encoded-delimiter rejection (`..`, `%2f`, `%5c`).
- **Response header sanitization** (allowlists safe headers; strips upstream `Server`, `X-Powered-By`, and `Set-Cookie`).
- **Security headers**: `Content-Security-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Strict-Transport-Security`.
- **Edge caching** (Cloudflare `caches.default` on HTTP `200` GETs, with browser `no-cache` on JSON endpoints to prevent Cloudflare Browser Cache TTL inflation):
  - `/api/catalog`, `/api/banners`, `/api/featured`, `/api/pricing/*`: edge `s-maxage=60, stale-while-revalidate=300` (client `no-cache`)
  - `/api/banners/:id/image`, `/api/featured/image`: edge `s-maxage=600` (client `public, max-age=300, stale-while-revalidate=600`)
  - `/api/stats/public`: edge `s-maxage=15, stale-while-revalidate=60` (client `no-cache`)
  - `/api/orders/:id/qr.png`: `private, max-age=900`
  - Orders, vouchers, and `/api/geo`: `no-store`

## Deploy to Cloudflare Workers

Configured via `wrangler.jsonc` (`main: ./worker.ts`, static assets directory `./public`, `run_worker_first: ["/api/*"]`):

1. Run `bun run build` so `public/` contains the latest minified bundles.
2. Deploy via Wrangler or Cloudflare Git integration:
   ```bash
   bunx wrangler deploy
   ```
3. Ensure `CORE_API_URL` is configured in `wrangler.jsonc` or Cloudflare Worker environment variables (`https://zwush.ihsanharh.com`).
4. Attach `zwush.store` and `www.zwush.store` as custom domains on the Worker.

## URL Query Deep-Links

Shareable storefront URLs support optional query parameters evaluated once catalog/banners hydrate:

- `?item=Hive%2B%20Rank` (or `?product=`, `?item=01`, `?item=hive-plus-rank`) — switches to the item's catalog page, smoothly scrolls to it, and applies a ~4s glowing spotlight ring.
- `?featured=1` (or `?featured`) — redirects to the active Featured item from `/api/featured` (falling back to promo banner / top popular item) and highlights it.
- `?banner=1` (or `?promo=2`) — scrolls to and highlights the promo banner carousel at the matching slide.
- `?voucher=CODE` (or `?code=`) — shows a floating voucher notice bar and auto-fills & validates `CODE` whenever checkout opens.
- `?category=rank&q=ultimate&sort=price-asc` — filters/sorts the catalog and scrolls directly to `#katalog`.
- `&checkout=1` (or `&buy=1`) — combines with `?item=` or `?featured=1` to open the checkout modal immediately after spotlighting.
