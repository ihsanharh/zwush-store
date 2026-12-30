import { describe, it, expect } from "bun:test";
import {
  findCatalogItemByQuery,
  findPromoBannerIndex,
  parseStorefrontDeepLink,
} from "../src/app/deeplink.js";
import { getApiCachePolicy, isAllowedProxyRoute } from "../lib/proxy";

describe("zwush-web URL query deep-link helpers (src/app/deeplink.js)", () => {
  it("parses item, featured, banner/promo, voucher, category, search, sort, and checkout flags", () => {
    const itemLink = parseStorefrontDeepLink("?item=Hive%2B+Rank&voucher=zwush10!&checkout=1");
    expect(itemLink.item).toBe("Hive+ Rank");
    expect(itemLink.voucher).toBe("ZWUSH10");
    expect(itemLink.openCheckout).toBe(true);
    expect(itemLink.hasAnyDeepLink).toBe(true);
    expect(itemLink.hasOrderParam).toBe(false);

    const bareFeatured = parseStorefrontDeepLink("?featured");
    expect(bareFeatured.featured).toBe("1");
    expect(bareFeatured.hasAnyDeepLink).toBe(true);

    const disabledFeatured = parseStorefrontDeepLink("?featured=0&promo=false");
    expect(disabledFeatured.featured).toBeNull();
    expect(disabledFeatured.banner).toBeNull();
    expect(disabledFeatured.hasAnyDeepLink).toBe(false);

    const promoAndFilter = parseStorefrontDeepLink("?promo=2&cat=rank&q=ultimate&sort=price-asc&buy=true");
    expect(promoAndFilter.banner).toBe("2");
    expect(promoAndFilter.category).toBe("rank");
    expect(promoAndFilter.search).toBe("ultimate");
    expect(promoAndFilter.sort).toBe("price-asc");
    expect(promoAndFilter.openCheckout).toBe(true);

    const orderLink = parseStorefrontDeepLink("?order=ORD-12345&item=Hive");
    expect(orderLink.hasOrderParam).toBe(true);

    const eventSaleLink = parseStorefrontDeepLink("?event=sale&voucher=hemat10");
    expect(eventSaleLink.eventSale).toBe(true);
    expect(eventSaleLink.voucher).toBe("HEMAT10");
    expect(eventSaleLink.hasAnyDeepLink).toBe(true);

    const saleFlagLink = parseStorefrontDeepLink("?sale=1");
    expect(saleFlagLink.eventSale).toBe(true);

    const disabledSaleLink = parseStorefrontDeepLink("?sale=0");
    expect(disabledSaleLink.eventSale).toBe(false);
    expect(disabledSaleLink.hasAnyDeepLink).toBe(false);
  });

  it("matches catalog items by ID, exact name, catalog number, slug (+/plus), and shortest substring", () => {
    const sampleCatalog = [
      { id: "it-1", num: "#01", name: "Hive+ Rank" },
      { id: "it-2", num: "#02", name: "Hive Ultimate Rank" },
      { id: "it-3", num: "#10", name: "Endolotl Pet" },
      { id: "it-4", num: "#11", name: "Endolotl Plush Mount" },
    ];

    expect(findCatalogItemByQuery(sampleCatalog, "it-2")?.id).toBe("it-2");
    expect(findCatalogItemByQuery(sampleCatalog, "hive+ rank")?.id).toBe("it-1");
    expect(findCatalogItemByQuery(sampleCatalog, "#01")?.id).toBe("it-1");
    expect(findCatalogItemByQuery(sampleCatalog, "10")?.id).toBe("it-3");
    // Unencoded '+' in ?item=Hive+Rank decodes to "Hive Rank"
    expect(findCatalogItemByQuery(sampleCatalog, "Hive Rank")?.id).toBe("it-1");
    expect(findCatalogItemByQuery(sampleCatalog, "hive-plus-rank")?.id).toBe("it-1");
    // Substring picks shortest match first
    expect(findCatalogItemByQuery(sampleCatalog, "endolotl")?.id).toBe("it-3");
    expect(findCatalogItemByQuery(sampleCatalog, "x")?.id).toBeUndefined();
    expect(findCatalogItemByQuery(sampleCatalog, "nonexistent")).toBeNull();
  });

  it("resolves promo banner slide indexes by numeric index, ID, title, item name, or badge", () => {
    const banners = [
      { id: "ban-1", title: "Weekend Sale", badge: "PROMO", item: { name: "Hive+ Rank" } },
      { id: "ban-2", title: "New Mount Bundle", badge: "HOT", item: { name: "Endolotl Plush Mount" } },
    ];

    expect(findPromoBannerIndex([], "1")).toBe(-1);
    expect(findPromoBannerIndex(banners, "1")).toBe(0);
    expect(findPromoBannerIndex(banners, "2")).toBe(1);
    expect(findPromoBannerIndex(banners, "ban-2")).toBe(1);
    expect(findPromoBannerIndex(banners, "mount")).toBe(1);
    expect(findPromoBannerIndex(banners, "promo")).toBe(0);
    expect(findPromoBannerIndex(banners, "unknown")).toBe(0);
  });
});

describe("zwush-web BFF proxy endpoints (lib/proxy.ts)", () => {
  it("blocks removed /api/featured routes and allows /api/banners and /api/catalog with edge cache policies", () => {
    expect(isAllowedProxyRoute("GET", "/api/featured")).toBe(false);
    expect(isAllowedProxyRoute("GET", "/api/featured/image")).toBe(false);
    expect(isAllowedProxyRoute("PUT", "/api/featured")).toBe(false);
    expect(isAllowedProxyRoute("PATCH", "/api/featured/toggle")).toBe(false);

    expect(isAllowedProxyRoute("GET", "/api/banners")).toBe(true);
    expect(isAllowedProxyRoute("GET", "/api/banners/b_123/image")).toBe(true);
    const bannersPolicy = getApiCachePolicy("GET", "/api/banners");
    expect(bannersPolicy.edgeCacheable).toBe(true);
    expect(bannersPolicy.clientHeader).toBe("no-cache");

    const imagePolicy = getApiCachePolicy("GET", "/api/banners/b_123/image");
    expect(imagePolicy.edgeCacheable).toBe(true);
    expect(imagePolicy.edgeHeader).toContain("s-maxage=600");

    const plainCatalogPolicy = getApiCachePolicy("GET", "/api/catalog", new URLSearchParams("currency=IDR"));
    expect(plainCatalogPolicy.edgeCacheable).toBe(true);
    expect(plainCatalogPolicy.clientHeader).toBe("no-cache");

    const voucherCatalogPolicy = getApiCachePolicy(
      "GET",
      "/api/catalog",
      new URLSearchParams("currency=IDR&voucher=HEMAT10")
    );
    expect(voucherCatalogPolicy.edgeCacheable).toBe(false);
    expect(voucherCatalogPolicy.clientHeader).toBe("no-store");
  });

  it("allows GET /api/theme/config, /api/catalog/minecoins, and custom catalog item image routes", () => {
    expect(isAllowedProxyRoute("GET", "/api/theme/config")).toBe(true);
    expect(isAllowedProxyRoute("POST", "/api/theme/config")).toBe(false);
    expect(isAllowedProxyRoute("GET", "/api/catalog/minecoins")).toBe(true);
    expect(isAllowedProxyRoute("GET", "/api/catalog/items/item_123/image")).toBe(true);
    expect(isAllowedProxyRoute("GET", "/api/catalog/minecoins/mc_456/image")).toBe(true);
    expect(isAllowedProxyRoute("GET", "/api/catalog/minecoins/../secret/image")).toBe(false);

    expect(getApiCachePolicy("GET", "/api/theme/config").edgeCacheable).toBe(true);
    expect(getApiCachePolicy("GET", "/api/catalog/minecoins").edgeCacheable).toBe(true);
    expect(getApiCachePolicy("GET", "/api/catalog/items/item_123/image").edgeHeader).toContain("s-maxage=600");
    expect(getApiCachePolicy("GET", "/api/catalog/minecoins/mc_456/image").edgeHeader).toContain("s-maxage=600");

    const versionedItemImg = getApiCachePolicy(
      "GET",
      "/api/catalog/items/item_123/image",
      new URLSearchParams("v=1735300000000")
    );
    expect(versionedItemImg.clientHeader).toContain("max-age=2592000");
    expect(versionedItemImg.clientHeader).toContain("immutable");
    expect(versionedItemImg.edgeHeader).toContain("s-maxage=2592000");

    const versionedBannerImg = getApiCachePolicy(
      "GET",
      "/api/banners/banner_1/image",
      new URLSearchParams("v=2026-12-28T00:00:00.000Z")
    );
    expect(versionedBannerImg.clientHeader).toContain("max-age=2592000");
    expect(versionedBannerImg.clientHeader).toContain("immutable");
    expect(versionedBannerImg.edgeHeader).toContain("s-maxage=2592000");

    expect(isAllowedProxyRoute("POST", "/api/presence/ping")).toBe(true);
    expect(isAllowedProxyRoute("GET", "/api/presence/ping")).toBe(false);
    expect(getApiCachePolicy("POST", "/api/presence/ping").clientHeader).toBe("no-store");
  });
});
