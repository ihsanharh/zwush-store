/**
 * Pure URL query deep-link parsing and matching helpers for Zwush Store.
 */

function parseFlagOrValue(params, keys) {
  for (const key of keys) {
    if (!params.has(key)) continue;
    const raw = (params.get(key) || "").trim();
    const lower = raw.toLowerCase();
    if (lower === "0" || lower === "false") continue;
    return raw || "1";
  }
  return null;
}

/**
 * Parses shareable URL query parameters for item spotlight, featured/banner redirect,
 * voucher autofill, category/search/sort filters, and optional instant checkout.
 */
export function parseStorefrontDeepLink(searchString) {
  const params = new URLSearchParams(searchString || "");
  const item = (params.get("item") || params.get("product") || "").trim();
  const featured = parseFlagOrValue(params, ["featured"]);
  const banner = parseFlagOrValue(params, ["banner", "promo"]);
  const rawEvent = (params.get("event") || "").trim().toLowerCase();
  const eventSale = Boolean(
    parseFlagOrValue(params, ["sale", "event_sale", "diskon"]) ||
      rawEvent === "sale" ||
      rawEvent === "diskon" ||
      rawEvent === "discount" ||
      rawEvent === "1" ||
      rawEvent === "true"
  );
  const voucher = (params.get("voucher") || params.get("code") || params.get("promo_code") || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
  const category = (params.get("category") || params.get("cat") || "").trim();
  const search = (params.get("q") || params.get("search") || "").trim();
  const sort = (params.get("sort") || "").trim();
  const openCheckout = Boolean(parseFlagOrValue(params, ["checkout", "buy"]));
  const hasOrderParam = Boolean((params.get("order") || "").trim());

  return {
    item,
    featured,
    banner,
    eventSale,
    voucher,
    category,
    search,
    sort,
    openCheckout,
    hasOrderParam,
    hasAnyDeepLink: Boolean(item || featured || banner || eventSale || voucher || category || search || sort),
  };
}

function compactAlphaNum(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function compactPlusExpanded(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Finds the best matching catalog item from a URL query by ID, exact name, catalog number (#01),
 * slug (handling + / plus / spaces / punctuation), or shortest substring match.
 */
export function findCatalogItemByQuery(items, rawQuery) {
  if (!Array.isArray(items) || items.length === 0 || !rawQuery) return null;
  const q = String(rawQuery).trim();
  if (!q) return null;
  const qLower = q.toLowerCase();

  const exactId = items.find((it) => String(it?.id || "").toLowerCase() === qLower);
  if (exactId) return exactId;

  const exactName = items.find((it) => String(it?.name || "").toLowerCase() === qLower);
  if (exactName) return exactName;

  const numMatch = /^#?0*(\d+)$/.exec(q);
  if (numMatch) {
    const targetNum = Number(numMatch[1]);
    if (targetNum > 0) {
      const byNum = items.find((it) => {
        const m = /^#?0*(\d+)$/.exec(String(it?.num || "").trim());
        return m ? Number(m[1]) === targetNum : false;
      });
      if (byNum) return byNum;
    }
  }

  const qCompact = compactAlphaNum(q);
  const qPlus = compactPlusExpanded(q);

  if (qCompact || qPlus) {
    const slugMatch = items.find((it) => {
      const nCompact = compactAlphaNum(it?.name);
      const nPlus = compactPlusExpanded(it?.name);
      return (qCompact && nCompact === qCompact) || (qPlus && nPlus === qPlus);
    });
    if (slugMatch) return slugMatch;
  }

  if (qCompact.length >= 2 || qPlus.length >= 2) {
    const matches = items.filter((it) => {
      const nameLower = String(it?.name || "").toLowerCase();
      const nCompact = compactAlphaNum(it?.name);
      const nPlus = compactPlusExpanded(it?.name);
      return (
        nameLower.includes(qLower) ||
        (qCompact.length >= 2 && nCompact.includes(qCompact)) ||
        (qPlus.length >= 2 && nPlus.includes(qPlus))
      );
    });
    if (matches.length > 0) {
      matches.sort((a, b) => String(a?.name || "").length - String(b?.name || "").length);
      return matches[0];
    }
  }

  return null;
}

/**
 * Resolves the target slide index inside promoBanners from a banner/promo query value.
 */
export function findPromoBannerIndex(banners, rawTarget) {
  if (!Array.isArray(banners) || banners.length === 0) return -1;
  const target = String(rawTarget ?? "").trim();
  const lower = target.toLowerCase();

  if (!target || lower === "1" || lower === "true" || lower === "banner") {
    return 0;
  }

  if (/^\d+$/.test(target)) {
    const num = Number(target);
    if (num >= 1 && num <= banners.length) {
      return num - 1;
    }
  }

  const exactIdIdx = banners.findIndex((b) => String(b?.id || "").toLowerCase() === lower);
  if (exactIdIdx >= 0) return exactIdIdx;

  const textIdx = banners.findIndex((b) => {
    const haystack = [b?.title, b?.item?.name, b?.badge]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(lower);
  });
  return textIdx >= 0 ? textIdx : 0;
}
