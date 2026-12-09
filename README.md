# zwush-web

Official web storefront (`zwush.store`) for **Zwush Store** — automated The Hive Bedrock gifting with QRIS checkout.

## Local Preview

```bash
bun run dev
# Opens http://localhost:4321 (defaults to https://zwush.ihsanharh.com)
# Optional: CORE_API_URL=http://localhost:3000 bun run dev
```

When `zwush-core` is reachable at `CORE_API_URL`, the storefront fetches live catalog, public sales stats, voucher validation, and creates real QRIS orders. When `zwush-core` is offline, it automatically serves preview data and a simulated QRIS flow so UI changes can be tested standalone.

## Deploy to Cloudflare Pages

1. Connect the `zwush-web` folder in Cloudflare Pages:
   - **Build command:** *(none — static)*
   - **Build output directory:** `public`
   - **Root directory:** `zwush-web` (if deploying from monorepo)
2. Set environment variable in **Pages → Settings → Environment variables**:
   - `CORE_API_URL`: `https://zwush.ihsanharh.com` (the allowlisted Nginx origin on `ocsgam`)
3. Remove the temporary `302` redirect rule to `wa.me` on `zwush.store` (optionally move it to `zwush.store/wa`) and attach `zwush.store` + `www.zwush.store` as custom domains on the Pages project.
4. *(Recommended)* Set `TURNSTILE_SECRET_KEY` in `zwush-core/.env` and enable Cloudflare Turnstile on the checkout form.

