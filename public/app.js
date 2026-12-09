(function () {
  "use strict";

  let storefrontConfig = null;
  let storefrontConfigState = "loading"; // "loading" | "ready" | "error"
  let regionMap = {};
  let regionsList = [];
  let categoriesList = [];
  let legalContentMap = null;
  let whatsappSupportNumber = "";

  const SAVED_GAMERTAG_STORAGE_KEY = "zwush_saved_gamertag";
  const GAMERTAG_SKIPPED_SESSION_KEY = "zwush_gamertag_skipped";
  const ACTIVE_ORDER_STORAGE_KEY = "zwush_active_order";
  const LOCAL_HISTORY_STORAGE_KEY = "zwush_order_history";
  const REGION_PREF_STORAGE_KEY = "zwush_region_override";
  const THEME_PREF_STORAGE_KEY = "zwush_theme_pref";

  let catalogItems = [];
  let catalogLoadState = "loading"; // "loading" | "ready" | "error"
  let liveFeedItems = [];
  let liveFeedIndex = 0;
  let liveTotalCompleted = null;
  let liveTotalTokensSent = null;
  let liveAvgDeliverySeconds = null;
  let statsLoadState = "loading"; // "loading" | "ready" | "error"

  let savedPlayerGamertag = "";
  let activeRegion = null;
  let themePreference = "dark";
  let selectedCompareItemId = "";
  let activeCatalogCategory = "all";
  let catalogSearchQuery = "";
  let catalogSortBy = "popular";
  const CATALOG_PAGE_SIZE = 12;
  let currentCatalogPage = 1;

  let currentModalItem = null;
  let appliedVoucher = null;
  let voucherValidateSeq = 0;
  let currentOrderData = null;
  let pollIntervalId = null;
  let countdownIntervalId = null;
  let pollTickCount = 0;
  let activeQrBlobUrl = null;
  let liveMaintenance = null;
  let maintenancePollTimer = null;
  let lastRenderedHistoryMap = new Map();
  let historyViewMode = "local"; // "local" | "search"
  let alreadyOwnedActiveTab = "exchange";
  let exchangeOptionsList = [];
  let selectedExchangeItem = null;
  let exchangeSubMode = "bundle";
  let selectedBundleItemNames = [];
  let exchangeBundleSummary = null;
  let exchangeCreditIdr = 0;
  let exchangeOptionsOrderId = "";
  let exchangeOptionsLoading = false;
  let exchangeOptionsReqSeq = 0;
  let exchangeListLimit = 40;
  let exchangeSearchDebounceTimer = null;
  let exchangeBundleSyncTimer = null;
  let exchangeBundleSyncing = false;
  let refreshNavSpyOffsets = () => {};

  // =========================================================================
  // UTILITIES & XSS ESCAPING
  // =========================================================================
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let loadedCatalogCurrency = "";

  function formatIdrExact(idr) {
    return "Rp " + Math.round(Number(idr) || 0).toLocaleString("id-ID");
  }

  function isIdLang() {
    return activeRegion ? activeRegion.lang === "id" : true;
  }

  function findCurrencyMeta(currency) {
    const cur = (currency || activeRegion?.currency || "IDR").toUpperCase();
    return regionsList.find((r) => r.currency === cur) || activeRegion || { currency: cur, symbol: `${cur} `, decimals: 2 };
  }

  /**
   * Formats a server-computed amount cleanly without any client-side rate conversion or arithmetic.
   */
  function formatServerMoney(amount, currency, isEstimate = false) {
    const cur = (currency || activeRegion?.currency || "IDR").toUpperCase();
    const val = Number(amount) || 0;
    if (cur === "IDR") {
      return formatIdrExact(val);
    }
    const meta = findCurrencyMeta(cur);
    const decimals = Number.isFinite(Number(meta.decimals)) ? Number(meta.decimals) : 2;
    const prefix = (isEstimate ? "~" : "") + (meta.symbol || `${cur} `);
    if (decimals === 0) {
      return prefix + Math.round(val).toLocaleString("en-US");
    }
    return prefix + val.toFixed(decimals);
  }

  function normalizeWhatsappNumber(raw) {
    let digits = (raw || "").replace(/\D/g, "");
    if (digits.startsWith("0")) {
      digits = "62" + digits.slice(1);
    } else if (digits.startsWith("8")) {
      digits = "62" + digits;
    }
    return digits;
  }

  function formatRelativeTimeId(iso) {
    if (!iso) return "baru saja";
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return diffSec + " detik lalu";
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return mins + " menit lalu";
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + " jam lalu";
    return Math.floor(hrs / 24) + " hari lalu";
  }

  // =========================================================================
  // LOGO MOUNTING (REAL ZWUSH SVG + TRANSPARENT PNG FALLBACK)
  // =========================================================================
  function mountLogos() {
    document.querySelectorAll("[data-logo-slot]").forEach((slot) => {
      if (slot.hasAttribute("data-logo-frameless")) {
        slot.classList.add("zwush-logo-frameless");
      } else {
        slot.classList.add("zwush-logo-frame");
      }
      slot.innerHTML = `
        <img
          src="./assets/zwushstore.svg"
          alt="Zwush Store Logo"
          onerror="this.onerror=null;this.src='./assets/zwushstore.png';"
        />
      `;
    });
  }

  function replayAnimation(el, className) {
    if (!el || window.innerWidth < 768) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
  }

  // =========================================================================
  // LIVE ORDER FEED TICKER & BACKEND HYDRATION
  // =========================================================================
  function renderCurrentLiveFeed() {
    const feedWrap = document.getElementById("liveOrderFeedWrap");
    const feedEl = document.getElementById("liveOrderFeedText");
    if (!feedEl) return;
    const isId = activeRegion && isIdLang();

    if (liveFeedItems.length === 0) {
      if (statsLoadState === "loading") {
        if (feedWrap) feedWrap.classList.remove("hidden");
        feedEl.textContent = isId ? "Memuat transaksi terbaru..." : "Loading recent orders...";
      } else if (feedWrap) {
        feedWrap.classList.add("hidden");
      }
      return;
    }

    if (feedWrap) feedWrap.classList.remove("hidden");
    const entry = liveFeedItems[liveFeedIndex % liveFeedItems.length];
    feedEl.textContent = isId
      ? `${entry.user} baru saja membeli ${entry.item} (${entry.time})`
      : `${entry.user} just ordered ${entry.item}`;
    replayAnimation(feedEl, "zwush-ticker-enter");
  }

  function rotateLiveFeed() {
    if (document.hidden || liveFeedItems.length === 0) return;
    liveFeedIndex = (liveFeedIndex + 1) % liveFeedItems.length;
    renderCurrentLiveFeed();
  }

  function updateDynamicCatalogCounts() {
    const isId = isIdLang();
    const totalCount = catalogItems.length;

    const navCatLink = document.getElementById("navLinkCatalog");
    if (navCatLink) {
      navCatLink.textContent = totalCount > 0
        ? (isId ? `Katalog (${totalCount})` : `Catalog (${totalCount})`)
        : (isId ? "Katalog" : "Catalog");
    }

    const mobileCatLink = document.getElementById("mobileNavLinkCatalog");
    if (mobileCatLink) {
      mobileCatLink.textContent = totalCount > 0
        ? (isId ? `Katalog Lengkap (${totalCount} Item)` : `Full Catalog (${totalCount} Items)`)
        : (isId ? "Katalog Lengkap" : "Full Catalog");
    }
  }

  function renderHeroStats() {
    const isId = isIdLang();
    const locale = isId ? "id-ID" : "en-US";
    const countEl = document.getElementById("heroCompletedCount");
    const tokensEl = document.getElementById("heroTokensCount");
    const avgEl = document.getElementById("heroAvgDelivery");

    if (countEl) {
      if (typeof liveTotalCompleted === "number") {
        const formattedGifts = liveTotalCompleted.toLocaleString(locale);
        countEl.textContent = isId ? `${formattedGifts}+ Gift Terkirim` : `${formattedGifts}+ Gifts Sent`;
      } else {
        countEl.textContent = statsLoadState === "loading" ? (isId ? "Memuat..." : "Loading...") : "-";
      }
    }

    if (tokensEl) {
      if (typeof liveTotalTokensSent === "number") {
        const formattedTokens = liveTotalTokensSent.toLocaleString(locale);
        tokensEl.textContent = isId ? `${formattedTokens}+ Gift Token` : `${formattedTokens}+ Gift Tokens`;
      } else {
        tokensEl.textContent = statsLoadState === "loading" ? (isId ? "Memuat..." : "Loading...") : "-";
      }
    }

    if (avgEl) {
      if (typeof liveAvgDeliverySeconds === "number" && liveAvgDeliverySeconds > 0) {
        const secs = Math.round(liveAvgDeliverySeconds);
        avgEl.textContent = isId ? `~${secs} Detik Setelah Bayar` : `~${secs} Seconds After Payment`;
      } else {
        avgEl.textContent = statsLoadState === "loading"
          ? (isId ? "Memuat..." : "Loading...")
          : (isId ? "Otomatis Setelah Bayar" : "Instant After Payment");
      }
    }
  }

  let promoBanners = [];
  let activePromoIndex = 0;
  let promoAutoTimer = null;
  let promoControlsBound = false;

  function stopPromoAutoAdvance() {
    if (promoAutoTimer) {
      clearInterval(promoAutoTimer);
      promoAutoTimer = null;
    }
  }

  function startPromoAutoAdvance() {
    stopPromoAutoAdvance();
    if (promoBanners.length <= 1) return;
    promoAutoTimer = setInterval(() => {
      if (!document.hidden) {
        goToPromoSlide(activePromoIndex + 1);
      }
    }, 5500);
  }

  function bindPromoCarouselGestures() {
    if (promoControlsBound) return;
    const viewport = document.getElementById("promoCarouselViewport");
    const section = document.getElementById("promoBannerSection");
    if (!viewport || !section) return;
    promoControlsBound = true;

    let touchStartX = 0;
    viewport.addEventListener(
      "touchstart",
      (e) => {
        touchStartX = e.changedTouches?.[0]?.clientX || 0;
        stopPromoAutoAdvance();
      },
      { passive: true }
    );
    viewport.addEventListener(
      "touchend",
      (e) => {
        const dx = (e.changedTouches?.[0]?.clientX || 0) - touchStartX;
        if (Math.abs(dx) > 40) {
          stepPromoSlide(dx < 0 ? 1 : -1);
        } else {
          startPromoAutoAdvance();
        }
      },
      { passive: true }
    );

    section.addEventListener("mouseenter", stopPromoAutoAdvance);
    section.addEventListener("mouseleave", startPromoAutoAdvance);
  }

  async function fetchPromoBanners() {
    const reqCurrency = encodeURIComponent(activeRegion?.currency || storefrontConfig?.supportedCurrencies?.[0] || "IDR");
    let resolved = [];
    try {
      const bRes = await fetch(`/api/banners?currency=${reqCurrency}`, { signal: AbortSignal.timeout(8000) });
      if (bRes.ok) {
        const bJson = await bRes.json();
        if (bJson.success && Array.isArray(bJson.banners) && bJson.banners.length > 0) {
          resolved = bJson.banners;
        }
      }
    } catch {}

    promoBanners = resolved;
    if (activePromoIndex >= promoBanners.length) {
      activePromoIndex = 0;
    }
    renderPromoCarousel();
  }

  function applyPromoTrackTransform() {
    const track = document.getElementById("promoCarouselTrack");
    if (track) {
      track.style.transform = `translate3d(-${activePromoIndex * 100}%, 0, 0)`;
    }
    document.querySelectorAll("[data-promo-dot]").forEach((dot) => {
      const idx = Number(dot.getAttribute("data-promo-dot"));
      const isActive = idx === activePromoIndex;
      dot.className = isActive
        ? "h-2 w-6 rounded-full bg-[#2D8CFF] transition-all"
        : "h-2 w-2 rounded-full bg-slate-500/50 hover:bg-slate-400 transition-all";
    });
  }

  function goToPromoSlide(idx, restartAuto = false) {
    if (promoBanners.length === 0) return;
    activePromoIndex = ((idx % promoBanners.length) + promoBanners.length) % promoBanners.length;
    applyPromoTrackTransform();
    if (restartAuto) {
      startPromoAutoAdvance();
    }
  }

  function stepPromoSlide(delta) {
    goToPromoSlide(activePromoIndex + delta, true);
  }

  function triggerPromoBannerAction(idx) {
    const banner = promoBanners[idx];
    if (!banner) return;
    const isId = isIdLang();
    const actionType = String(banner.actionType || "NONE").toUpperCase();
    const actionValue = String(banner.actionValue || "").trim();

    if (actionType === "ITEM") {
      const targetName = banner.item?.name || actionValue;
      const found = catalogItems.find(
        (i) => i.name.toLowerCase() === targetName.toLowerCase()
      );
      if (found) {
        openCheckoutModal(found.id);
        return;
      }
      const catalogEl = document.getElementById("katalog");
      const searchEl = document.getElementById("catalogSearchInput");
      if (searchEl && targetName) {
        searchEl.value = targetName;
        catalogSearchQuery = targetName;
        activeCatalogCategory = "all";
        currentCatalogPage = 1;
        renderCatalog();
      }
      catalogEl?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (actionType === "CATEGORY") {
      const normalized = actionValue.toLowerCase();
      const matchedCat = categoriesList.find(
        (c) =>
          c.id === normalized ||
          c.labelEn.toLowerCase() === normalized ||
          c.labelId.toLowerCase() === normalized
      );
      setCatalogCategory(matchedCat?.id || banner.item?.categoryId || "all");
      document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (actionType === "VOUCHER") {
      const voucherInput = document.getElementById("modalVoucherInput");
      if (voucherInput && actionValue) {
        voucherInput.value = actionValue.toUpperCase();
      }
      if (navigator.clipboard && actionValue) {
        navigator.clipboard.writeText(actionValue.toUpperCase()).catch(() => {});
      }
      const msgText = isId
        ? `Kode promo ${actionValue.toUpperCase()} siap dipakai di checkout!`
        : `Promo code ${actionValue.toUpperCase()} is ready for checkout!`;
      document.querySelectorAll(".js-promo-voucher-toast").forEach((el) => {
        if (!actionValue) return;
        el.textContent = msgText;
        el.classList.remove("hidden");
        setTimeout(() => el.classList.add("hidden"), 3200);
      });
      document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (actionType === "URL" && /^https:\/\//i.test(actionValue)) {
      window.open(actionValue, "_blank", "noopener,noreferrer");
    }
  }

  function renderPromoCarousel() {
    const section = document.getElementById("promoBannerSection");
    const track = document.getElementById("promoCarouselTrack");
    const prevBtn = document.getElementById("promoPrevBtn");
    const nextBtn = document.getElementById("promoNextBtn");
    const dotsEl = document.getElementById("promoCarouselDots");
    if (!section || !track) return;

    if (promoBanners.length === 0) {
      section.classList.add("hidden");
      stopPromoAutoAdvance();
      return;
    }

    const isId = isIdLang();
    section.classList.remove("hidden");
    bindPromoCarouselGestures();

    track.innerHTML = promoBanners
      .map((b, idx) => {
        const linkedItem = b.item
          ? (catalogItems.find((ci) => ci.name.toLowerCase() === String(b.item.name || "").toLowerCase()) || {
              id: b.item.id,
              name: b.item.name,
              price: Number(b.item.rupiahPrice) || 0,
              pricing: b.item.pricing || null,
              coins: `${b.item.minecoins || 0} Minecoins`,
            })
          : null;

        let priceBlockHtml = "";
        const lp = linkedItem && linkedItem.pricing ? linkedItem.pricing : null;
        if (linkedItem && lp && lp.storePriceDisplay > 0) {
          const officialFormatted = formatServerMoney(lp.officialTotalDisplay, lp.currency);
          const storeFormatted = formatServerMoney(lp.storePriceDisplay, lp.currency);
          const savePct = Number(lp.storeDiscountPercent) || 0;
          priceBlockHtml = `
            <div class="pt-2 border-t border-[#15284D] space-y-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[10px] text-slate-500">Store</span>
                ${
                  savePct > 0
                    ? `<span class="font-mono text-xs text-slate-500 line-through">${officialFormatted}</span>
                       <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-extrabold text-emerald-300 leading-none">-${savePct}%</span>`
                    : ""
                }
                <span class="text-[11px] text-slate-400">• ${escapeHtml(linkedItem.coins)}</span>
              </div>
              <div class="font-mono text-lg sm:text-xl font-black text-emerald-400">${storeFormatted}</div>
            </div>
          `;
        } else if (linkedItem && linkedItem.price > 0) {
          priceBlockHtml = `
            <div class="pt-2 border-t border-[#15284D] space-y-1">
              <div class="text-[11px] text-slate-400">${escapeHtml(linkedItem.coins)}</div>
              <div class="font-mono text-lg sm:text-xl font-black text-emerald-400">${formatIdrExact(linkedItem.price)}</div>
            </div>
          `;
        }

        const hasAction = b.actionType && b.actionType !== "NONE";
        const defaultCta =
          b.actionType === "CATEGORY"
            ? (isId ? "Lihat Kategori →" : "Browse Category →")
            : b.actionType === "VOUCHER"
            ? (isId ? "Pakai Kode Promo →" : "Use Promo Code →")
            : b.actionType === "URL"
            ? (isId ? "Lihat Info →" : "Learn More →")
            : (isId ? "Beli Sekarang →" : "Buy Now →");
        const ctaText = b.ctaLabel || defaultCta;

        return `
          <div class="w-full shrink-0 grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div class="md:col-span-7 relative aspect-video md:aspect-auto md:min-h-[240px] bg-[#050D1E] overflow-hidden">
              <img
                src="${escapeHtml(b.imageUrl)}"
                alt="${escapeHtml(b.title)}"
                loading="lazy"
                decoding="async"
                width="640"
                height="360"
                class="w-full h-full object-cover"
              />
            </div>
            <div class="md:col-span-5 p-4 sm:p-6 flex flex-col justify-between gap-3 bg-[#0C1A35]">
              <div class="space-y-2">
                ${
                  b.badge
                    ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-[#2D8CFF]/15 border border-[#2D8CFF]/35 font-mono text-[10px] font-extrabold tracking-wider text-sky-300 uppercase">${escapeHtml(b.badge)}</span>`
                    : ""
                }
                <h3 class="font-black text-lg sm:text-xl text-white leading-snug">${escapeHtml(b.title)}</h3>
                ${
                  b.subtitle
                    ? `<p class="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">${escapeHtml(b.subtitle)}</p>`
                    : ""
                }
              </div>

              <div class="space-y-3">
                ${priceBlockHtml}
                <div class="js-promo-voucher-toast hidden text-[11px] font-bold text-emerald-400"></div>
                ${
                  hasAction
                    ? `<button
                        type="button"
                        onclick="triggerPromoBannerAction(${idx})"
                        class="w-full py-2.5 px-4 rounded-xl bg-[#16A34A] hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-colors"
                      >
                        ${escapeHtml(ctaText)}
                      </button>`
                    : ""
                }
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const multi = promoBanners.length > 1;
    if (prevBtn) prevBtn.classList.toggle("hidden", !multi);
    if (nextBtn) nextBtn.classList.toggle("hidden", !multi);
    if (dotsEl) {
      dotsEl.classList.toggle("hidden", !multi);
      dotsEl.innerHTML = multi
        ? promoBanners
            .map(
              (_b, idx) =>
                `<button type="button" data-promo-dot="${idx}" onclick="goToPromoSlide(${idx}, true)" aria-label="Slide ${idx + 1}"></button>`
            )
            .join("")
        : "";
    }

    applyPromoTrackTransform();
    startPromoAutoAdvance();
  }

  async function hydrateFromBackend() {
    if (storefrontConfigState !== "ready") {
      return;
    }
    if (catalogItems.length === 0) {
      catalogLoadState = "loading";
      renderCatalog();
    }

    const reqCurrency = (activeRegion?.currency || storefrontConfig?.supportedCurrencies?.[0] || "IDR").toUpperCase();
    const [catRes, statsRes] = await Promise.allSettled([
      fetch(`/api/catalog?currency=${encodeURIComponent(reqCurrency)}`, { signal: AbortSignal.timeout(8000) }),
      fetch("/api/stats/public", { signal: AbortSignal.timeout(8000) }),
    ]);

    let catalogLoadedOk = false;
    if (catRes.status === "fulfilled" && catRes.value.ok) {
      try {
        const data = await catRes.value.json();
        if (data.success && Array.isArray(data.items) && data.items.length > 0) {
          loadedCatalogCurrency = (data.currency || reqCurrency).toUpperCase();
          catalogItems = data.items.map((item, idx) => {
            const num = `#${String(idx + 1).padStart(2, "0")}`;
            const name = item.name;
            const soldCount = Math.max(0, Math.floor(Number(item.soldCount) || 0));
            const serverPricing = item.pricing || null;
            return {
              id: item.id || `item-${idx + 1}`,
              num,
              name,
              searchKey: `${name} ${num}`.toLowerCase(),
              category: String(item.categoryId || "extra").toLowerCase(),
              currency: (item.currency || loadedCatalogCurrency).toUpperCase(),
              price: Number(serverPricing?.storePriceIdr ?? item.rupiahPrice) || 0,
              displayPrice:
                typeof serverPricing?.storePriceDisplay === "number"
                  ? serverPricing.storePriceDisplay
                  : typeof item.displayPrice === "number"
                  ? item.displayPrice
                  : null,
              pricing: serverPricing,
              coins: `${item.minecoins || 0} Minecoins`,
              soldCount,
              imageUrl: item.imageUrl || null,
              popular: Boolean(item.popular),
            };
          });

          const preferredCompare =
            catalogItems.find((i) => /^hive\+ rank$/i.test(i.name)) ||
            catalogItems.find((i) => /ultimate rank/i.test(i.name)) ||
            catalogItems[0];
          if (preferredCompare) {
            selectedCompareItemId = preferredCompare.id;
          }

          if (currentModalItem) {
            const refreshedModalItem =
              catalogItems.find((i) => i.id === currentModalItem.id || i.name === currentModalItem.name) || null;
            if (refreshedModalItem) {
              currentModalItem = { ...refreshedModalItem };
              const mp = currentModalItem.pricing;
              const metaPrice = mp
                ? formatServerMoney(mp.storePriceDisplay, mp.currency)
                : formatIdrExact(currentModalItem.price);
              document.getElementById("modalSelectedItemMeta").textContent = `${currentModalItem.coins} • ${metaPrice}`;
              updateModalPriceSummary();
              if (appliedVoucher && appliedVoucher.code) {
                void applyVoucherCode({ silent: true });
              }
            }
          }

          catalogLoadedOk = true;
          catalogLoadState = "ready";
          updateDynamicCatalogCounts();
          renderComparisonTable();
          renderCatalog();
        }
      } catch {}
    }

    if (!catalogLoadedOk && catalogItems.length === 0) {
      catalogLoadState = "error";
      updateDynamicCatalogCounts();
      renderComparisonTable();
      renderCatalog();
    }

    void fetchPromoBanners();

    let statsLoadedOk = false;
    if (statsRes.status === "fulfilled" && statsRes.value.ok) {
      try {
        const data = await statsRes.value.json();
        if (data.success && data.stats) {
          statsLoadedOk = true;
          statsLoadState = "ready";
          if (typeof data.stats.totalCompleted === "number") {
            liveTotalCompleted = data.stats.totalCompleted;
          }
          if (typeof data.stats.totalTokensSent === "number") {
            liveTotalTokensSent = data.stats.totalTokensSent;
          }
          if (typeof data.stats.avgDeliverySeconds === "number") {
            liveAvgDeliverySeconds = data.stats.avgDeliverySeconds;
          }
          if (data.stats.maintenance && typeof data.stats.maintenance === "object") {
            liveMaintenance = data.stats.maintenance;
            renderMaintenanceBanner();
          }
          if (Array.isArray(data.stats.recentOrders)) {
            liveFeedItems = data.stats.recentOrders.map((o) => ({
              user: o.gamertag,
              item: o.itemName,
              time: formatRelativeTimeId(o.createdAt),
            }));
            liveFeedIndex = 0;
          }
          renderHeroStats();
          renderCurrentLiveFeed();
        }
      } catch {}
    }

    if (!statsLoadedOk) {
      statsLoadState = "error";
      renderHeroStats();
      renderCurrentLiveFeed();
    }
  }

  function renderMaintenanceBanner() {
    const bar = document.getElementById("maintenanceNoticeBar");
    const textEl = document.getElementById("maintenanceNoticeText");
    const createBtn = document.getElementById("createQrisOrderBtn");
    const isId = isIdLang();
    const isActive = Boolean(liveMaintenance && liveMaintenance.active);

    if (bar && textEl) {
      if (isActive) {
        const msg =
          liveMaintenance.reason ||
          (isId
            ? "Pembaruan katalog & harga otomatis sedang berlangsung (±1 menit). Pemesanan baru dijeda sebentar..."
            : "Automated catalog & price sync in progress (~1 min). New orders are briefly paused...");
        textEl.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"></span><span><strong>${isId ? "Update Harian" : "Daily Sync"}:</strong> ${escapeHtml(msg)}</span>`;
        bar.classList.remove("hidden");
      } else {
        bar.classList.add("hidden");
      }
    }

    if (createBtn) {
      createBtn.disabled = !activeRegion?.qrisSupported || isActive;
    }

    if (isActive && !maintenancePollTimer) {
      maintenancePollTimer = setInterval(async () => {
        try {
          const res = await fetch("/api/stats/public", { signal: AbortSignal.timeout(5000) });
          if (!res.ok) return;
          const data = await res.json();
          const m = data && data.stats && data.stats.maintenance;
          if (m) {
            liveMaintenance = m;
            if (!m.active) {
              clearInterval(maintenancePollTimer);
              maintenancePollTimer = null;
              renderMaintenanceBanner();
              hydrateFromBackend();
            }
          }
        } catch {}
      }, 10000);
    } else if (!isActive && maintenancePollTimer) {
      clearInterval(maintenancePollTimer);
      maintenancePollTimer = null;
    }
  }

  // =========================================================================
  // ANIMATED MODAL & SCROLL LOCK HELPERS
  // =========================================================================
  const modalCloseTimers = new Map();

  function syncBodyScrollLock() {
    const anyModalOpen = ["checkoutModal", "gamertagSetupModal", "gamertagConfirmModal", "historyModal", "legalModal"].some((id) => {
      const el = document.getElementById(id);
      return el && el.dataset.modalActive === "1";
    });
    document.documentElement.classList.toggle("modal-locked", anyModalOpen);
    document.body.classList.toggle("modal-locked", anyModalOpen);
  }

  function openAnimatedModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    const prevTimer = modalCloseTimers.get(id);
    if (prevTimer) {
      clearTimeout(prevTimer);
      modalCloseTimers.delete(id);
    }
    modal.dataset.modalActive = "1";
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    syncBodyScrollLock();
    if (id === "checkoutModal") renderActiveOrderBar();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (modal.dataset.modalActive === "1") {
          modal.classList.add("is-open");
        }
      });
    });
  }

  function closeAnimatedModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    delete modal.dataset.modalActive;
    modal.classList.remove("is-open");
    syncBodyScrollLock();
    if (id === "checkoutModal") renderActiveOrderBar();
    const prevTimer = modalCloseTimers.get(id);
    if (prevTimer) clearTimeout(prevTimer);
    const timer = setTimeout(() => {
      modalCloseTimers.delete(id);
      if (modal.dataset.modalActive !== "1") {
        modal.classList.add("hidden");
        modal.classList.remove("flex");
      }
    }, 250);
    modalCloseTimers.set(id, timer);
  }

  // =========================================================================
  // MANDATORY GAMERTAG LOGIN / SETUP & NO-PRECHECK WARNING
  // =========================================================================
  function loadSavedGamertag() {
    try {
      savedPlayerGamertag = (localStorage.getItem(SAVED_GAMERTAG_STORAGE_KEY) || "").trim();
    } catch {
      savedPlayerGamertag = "";
    }
    updateNavbarGamertagBadge();
  }

  function updateNavbarGamertagBadge() {
    const isId = isIdLang();
    const dotEl = document.getElementById("accountStatusDot");
    const svgEl = document.getElementById("accountAvatarSvg");
    const initEl = document.getElementById("accountAvatarInitial");
    const popGtEl = document.getElementById("accountPopoverGamertag");
    const popStatusEl = document.getElementById("accountPopoverStatus");
    const menuBtn = document.getElementById("accountMenuBtn");

    if (savedPlayerGamertag) {
      if (dotEl) {
        dotEl.className = "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#07142D]";
      }
      if (svgEl) svgEl.classList.add("hidden");
      if (initEl) {
        initEl.textContent = savedPlayerGamertag.charAt(0).toUpperCase();
        initEl.classList.remove("hidden");
      }
      if (popGtEl) popGtEl.textContent = savedPlayerGamertag;
      if (popStatusEl) {
        popStatusEl.textContent = isId ? "Aktif" : "Active";
        popStatusEl.className = "px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-300";
      }
      if (menuBtn) {
        menuBtn.title = `${savedPlayerGamertag} — ${isId ? "Akun & Riwayat Pesanan" : "Account & Order History"}`;
      }
    } else {
      if (dotEl) {
        dotEl.className = "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#07142D]";
      }
      if (svgEl) svgEl.classList.remove("hidden");
      if (initEl) initEl.classList.add("hidden");
      if (popGtEl) popGtEl.textContent = isId ? "Belum ada Gamertag" : "No Gamertag set";
      if (popStatusEl) {
        popStatusEl.textContent = isId ? "Belum Diisi" : "Not Set";
        popStatusEl.className = "px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 font-mono text-[10px] font-bold text-amber-300";
      }
      if (menuBtn) {
        menuBtn.title = isId ? "Set Gamertag & Cek Riwayat" : "Set Gamertag & Order History";
      }
    }
  }

  function setMobileDrawerOpen(open) {
    const mobileDrawer = document.getElementById("mobileNavDrawer");
    const toggleBtn = document.getElementById("mobileMenuToggleBtn");
    if (mobileDrawer) mobileDrawer.classList.toggle("is-open", Boolean(open));
    if (toggleBtn) {
      toggleBtn.classList.toggle("is-open", Boolean(open));
      toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  function toggleAccountPopover() {
    const pop = document.getElementById("accountPopover");
    if (!pop) return;
    setMobileDrawerOpen(false);
    pop.classList.toggle("is-open");
  }

  function closeAccountPopover() {
    const pop = document.getElementById("accountPopover");
    if (pop) pop.classList.remove("is-open");
  }

  function renderAccountRegionGrid() {
    const grid = document.getElementById("accountRegionGrid");
    if (!grid) return;

    if (storefrontConfigState !== "ready" || regionsList.length === 0) {
      if (storefrontConfigState === "error") {
        grid.innerHTML = `<button type="button" onclick="bootstrapStorefront()" class="col-span-4 py-1.5 px-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 font-bold text-[11px]">${isIdLang() ? "Gagal memuat wilayah — Coba lagi" : "Failed to load regions — Retry"}</button>`;
      } else {
        grid.innerHTML = `<div class="col-span-4 py-1.5 text-center text-[11px] text-slate-400">${isIdLang() ? "Memuat wilayah..." : "Loading regions..."}</div>`;
      }
      return;
    }

    const remainder = regionsList.length % 4;
    grid.innerHTML = regionsList
      .map((reg, idx) => {
        const isLast = idx === regionsList.length - 1;
        const spanCls = isLast && remainder === 3 ? "col-span-2 " : isLast && remainder === 2 ? "col-span-3 " : isLast && remainder === 1 ? "col-span-4 " : "";
        return `<button type="button" data-region-opt="${escapeHtml(reg.code)}" data-span-cls="${spanCls}" onclick="selectRegionManual('${escapeHtml(reg.code)}')" class="${spanCls}py-1.5 px-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-mono font-bold text-slate-200 flex items-center justify-center gap-1 transition-colors"><span>${escapeHtml(reg.flag)}</span><span>${escapeHtml(reg.currency)}</span></button>`;
      })
      .join("");
    syncAccountRegionButtons();
  }

  function syncAccountRegionButtons() {
    document.querySelectorAll("[data-region-opt]").forEach((btn) => {
      const code = btn.getAttribute("data-region-opt");
      const spanCls = btn.getAttribute("data-span-cls") || "";
      const active = Boolean(activeRegion && code === activeRegion.code);
      btn.className = active
        ? `${spanCls}py-1.5 px-1.5 rounded-lg border border-[#2D8CFF] bg-[#14274E] font-mono font-bold text-white flex items-center justify-center gap-1 transition-colors`
        : `${spanCls}py-1.5 px-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-mono font-bold text-slate-200 flex items-center justify-center gap-1 transition-colors`;
    });
  }

  function openGamertagSetupModal(_allowClose) {
    const modal = document.getElementById("gamertagSetupModal");
    const closeBtn = document.getElementById("closeGtModalBtn");
    const input = document.getElementById("gtSetupInput");
    const errEl = document.getElementById("gtSetupError");
    if (!modal || !input) return;

    if (closeBtn) {
      closeBtn.classList.remove("hidden");
    }
    if (errEl) errEl.classList.add("hidden");
    input.value = savedPlayerGamertag || "";

    openAnimatedModal("gamertagSetupModal");
    setTimeout(() => input.focus(), 80);
  }

  function closeGamertagSetupModal() {
    if (!savedPlayerGamertag) {
      try {
        sessionStorage.setItem(GAMERTAG_SKIPPED_SESSION_KEY, "1");
      } catch {}
    }
    closeAnimatedModal("gamertagSetupModal");
  }

  function skipInitialGamertag() {
    try {
      sessionStorage.setItem(GAMERTAG_SKIPPED_SESSION_KEY, "1");
    } catch {}
    closeAnimatedModal("gamertagSetupModal");
  }

  function saveInitialGamertag() {
    const input = document.getElementById("gtSetupInput");
    const errEl = document.getElementById("gtSetupError");
    const isId = isIdLang();
    const val = (input ? input.value : "").trim();

    if (!val || val.length < 3 || val.length > 16) {
      if (errEl) {
        errEl.textContent = isId
          ? "Masukkan Gamertag Minecraft Bedrock (3–16 karakter)."
          : "Please enter a valid Bedrock Gamertag (3–16 characters).";
        errEl.classList.remove("hidden");
      }
      if (input) input.focus();
      return;
    }

    savedPlayerGamertag = val;
    try {
      localStorage.setItem(SAVED_GAMERTAG_STORAGE_KEY, val);
      sessionStorage.removeItem(GAMERTAG_SKIPPED_SESSION_KEY);
    } catch {}

    updateNavbarGamertagBadge();
    const checkoutGt = document.getElementById("modalGamertag");
    if (checkoutGt) {
      checkoutGt.value = val;
    }
    closeGamertagSetupModal();
  }

  // =========================================================================
  // THEME SYSTEM (Follows System by Default + Manual Override)
  // =========================================================================
  function resolveEffectiveTheme(pref) {
    if (pref === "light" || pref === "dark") return pref;
    const prefersLight =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    return prefersLight ? "light" : "dark";
  }

  function syncThemeOptionButtons() {
    document.querySelectorAll("[data-theme-opt]").forEach((btn) => {
      const opt = btn.getAttribute("data-theme-opt");
      const active = opt === themePreference;
      btn.className = active
        ? "py-1.5 px-2 rounded-lg border border-[#2D8CFF] bg-[#14274E] font-semibold text-white flex items-center justify-center gap-1 transition-colors"
        : "py-1.5 px-2 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-semibold text-slate-200 flex items-center justify-center gap-1 transition-colors";
    });
  }

  function syncQuickThemeButton(resolved) {
    const sunIcon = document.getElementById("themeIconSun");
    const moonIcon = document.getElementById("themeIconMoon");
    if (sunIcon) sunIcon.classList.toggle("hidden", resolved === "light");
    if (moonIcon) moonIcon.classList.toggle("hidden", resolved !== "light");

    const toggleBtn = document.getElementById("navThemeToggleBtn");
    if (toggleBtn) {
      const isId = isIdLang();
      const nextLabel = resolved === "light"
        ? (isId ? "Ubah ke Mode Gelap" : "Switch to Dark Mode")
        : (isId ? "Ubah ke Mode Terang" : "Switch to Light Mode");
      toggleBtn.title = nextLabel;
      toggleBtn.setAttribute("aria-label", nextLabel);
    }
  }

  function applyTheme(pref, animate) {
    const normalized = pref === "light" || pref === "dark" || pref === "system" ? pref : "dark";
    themePreference = normalized;
    const resolved = resolveEffectiveTheme(normalized);

    if (animate) {
      document.documentElement.classList.add("theme-transitioning");
      setTimeout(() => document.documentElement.classList.remove("theme-transitioning"), 240);
    }

    document.documentElement.dataset.themePref = normalized;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;

    const chromeColor = resolved === "light" ? "#F4F7FC" : "#050D1E";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", chromeColor);
    }
    const navMeta = document.querySelector('meta[name="msapplication-navbutton-color"]');
    if (navMeta) {
      navMeta.setAttribute("content", chromeColor);
    }
    const iosMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (iosMeta) {
      iosMeta.setAttribute("content", resolved === "light" ? "default" : "black-translucent");
    }

    syncQuickThemeButton(resolved);
    syncThemeOptionButtons();
  }

  function setThemePreference(pref) {
    const normalized = pref === "light" || pref === "dark" || pref === "system" ? pref : "dark";
    try {
      localStorage.setItem(THEME_PREF_STORAGE_KEY, normalized);
    } catch {}
    applyTheme(normalized, true);
  }

  function toggleQuickTheme() {
    const current = resolveEffectiveTheme(themePreference);
    setThemePreference(current === "light" ? "dark" : "light");
  }

  function initThemeSystem() {
    let saved = "dark";
    try {
      saved = localStorage.getItem(THEME_PREF_STORAGE_KEY) || "dark";
    } catch {}
    applyTheme(saved, false);

    if (typeof window.matchMedia === "function") {
      const mql = window.matchMedia("(prefers-color-scheme: light)");
      const onSystemThemeChange = () => {
        if (themePreference === "system") {
          applyTheme("system", true);
        }
      };
      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", onSystemThemeChange);
      } else if (typeof mql.addListener === "function") {
        mql.addListener(onSystemThemeChange);
      }
    }
  }

  // =========================================================================
  // REGION SWITCHER & LOCALIZATION
  // =========================================================================
  function selectRegionManual(code) {
    closeAccountPopover();
    setRegionCode(code, true);
  }

  function applyRegionLocalization() {
    if (!activeRegion) return;
    const isId = isIdLang();
    syncAccountRegionButtons();

    const taxNoteEl = document.getElementById("catalogTaxNote");
    if (taxNoteEl) {
      if (activeRegion.taxLabel) {
        taxNoteEl.classList.remove("hidden");
        if (activeRegion.taxMode === "inclusive") {
          taxNoteEl.innerHTML = isId
            ? `ⓘ Harga coret Store resmi sudah termasuk pajak digital (${escapeHtml(activeRegion.taxLabel)}). Harga di Zwush Store sudah harga bersih (<span class="text-emerald-400 font-semibold">Tanpa Pajak Tambahan</span>).`
            : `ⓘ Crossed-out official store prices already include local digital tax (${escapeHtml(activeRegion.taxLabel)}). Zwush Store prices are net (<span class="text-emerald-400 font-semibold">No Extra Tax</span>).`;
        } else {
          taxNoteEl.innerHTML = isId
            ? `ⓘ Harga coret adalah estimasi harga Store resmi (termasuk ${escapeHtml(activeRegion.taxLabel)}). Harga di Zwush Store sudah harga bersih (<span class="text-emerald-400 font-semibold">Tanpa Pajak Tambahan</span>).`
            : `ⓘ Crossed-out price reflects the official store estimate (incl. ${escapeHtml(activeRegion.taxLabel)}). Zwush Store prices are net (<span class="text-emerald-400 font-semibold">No Extra Tax</span>).`;
        }
      } else {
        taxNoteEl.classList.add("hidden");
        taxNoteEl.textContent = "";
      }
    }

    const noticeBar = document.getElementById("regionNoticeBar");
    const noticeText = document.getElementById("regionNoticeText");
    if (noticeBar && noticeText) {
      const baseFloatingNotice = "pointer-events-auto max-w-6xl mx-auto mt-2 rounded-xl overflow-hidden shadow-lg";
      if (activeRegion.code === (storefrontConfig?.defaultRegion || "ID")) {
        noticeBar.className = `hidden ${baseFloatingNotice}`;
      } else if (activeRegion.qrisSupported) {
        noticeBar.className = `${baseFloatingNotice} bg-[#08152E]/95 backdrop-blur-md border border-sky-500/30 text-sky-200`;
        noticeText.innerHTML = `<span>🌏 <strong>QRIS Cross-Border (${escapeHtml(activeRegion.name)})</strong>: Prices shown in <strong>${escapeHtml(activeRegion.currency)}</strong> are estimates. QRIS charges in <strong>IDR</strong> and your ${escapeHtml(activeRegion.qrNetwork.split(" (")[0])} app converts automatically.</span>`;
      } else {
        const qrisCountries = regionsList.filter((r) => r.qrisSupported).map((r) => r.name);
        const qrisListText = qrisCountries.length > 1
          ? `${qrisCountries.slice(0, -1).join(", ")} & ${qrisCountries[qrisCountries.length - 1]}`
          : (qrisCountries[0] || "selected regions");
        noticeBar.className = `${baseFloatingNotice} bg-amber-950/90 backdrop-blur-md border border-amber-500/40 text-amber-200`;
        noticeText.innerHTML = `<span>⚠ <strong>Region Notice (${escapeHtml(activeRegion.name)})</strong>: Automated QRIS checkout is currently only available in ${escapeHtml(qrisListText)}.</span>`;
      }
    }

    const mapText = (id, idVal, enVal) => {
      const el = document.getElementById(id);
      if (el) el.textContent = isId ? idVal : enVal;
    };
    const mapHtml = (id, idVal, enVal) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = isId ? idVal : enVal;
    };
    const mapPlaceholder = (id, idVal, enVal) => {
      const el = document.getElementById(id);
      if (el) el.placeholder = isId ? idVal : enVal;
    };

    mapText("navLinkSteps", "Cara Pesan", "How It Works");
    mapText("navLinkCompare", "Perbandingan Harga", "Price Comparison");
    mapText("mobileNavLinkSteps", "Cara Pesan (4 Langkah)", "How It Works (4 Steps)");
    mapText("mobileNavLinkCompare", "Perbandingan Harga", "Price Comparison");
    updateDynamicCatalogCounts();
    mapText("accountPopoverCaption", "Akun Gamertag Bedrock", "Bedrock Gamertag Account");
    mapText("accountChangeGtText", "Ubah Gamertag", "Change Gamertag");
    mapText("accountCheckHistoryText", "Cek Semua Riwayat Pesanan", "View All Order History");
    document.querySelectorAll(".js-theme-heading").forEach((el) => {
      el.textContent = isId ? "Tampilan" : "Appearance";
    });
    document.querySelectorAll(".js-theme-system").forEach((el) => {
      el.textContent = "Auto";
    });
    document.querySelectorAll(".js-theme-light").forEach((el) => {
      el.textContent = isId ? "Terang" : "Light";
    });
    document.querySelectorAll(".js-theme-dark").forEach((el) => {
      el.textContent = isId ? "Gelap" : "Dark";
    });
    syncQuickThemeButton(resolveEffectiveTheme(themePreference));
    mapText("accountRegionHeading", "Wilayah & Mata Uang", "Region & Currency");

    mapHtml(
      "heroTitle",
      'Beli Rank &amp; Kosmetik The Hive <span class="text-[#2D8CFF]">Jauh Lebih Hemat &amp; Murah</span>',
      'Buy Official The Hive Ranks &amp; Cosmetics <span class="text-[#2D8CFF]">Way Cheaper &amp; Faster</span>'
    );
    mapText(
      "heroSubtitle",
      "Nggak perlu repot beli Minecoins sendiri atau bayar lebih mahal di store dalam game. Cukup masukkan Gamertag Minecraft Bedrock kamu, bayar lewat QRIS, dan item resmi The Hive langsung dikirim otomatis ke akunmu dalam hitungan menit.",
      "Skip buying Minecoins manually or paying extra in-game store taxes. Enter your Minecraft Bedrock Gamertag, pay via QRIS, and receive official The Hive items automatically via in-game Gift within minutes."
    );
    mapText("heroPrimaryBtn", "Pilih Item di Katalog →", "Browse Catalog →");
    mapText("heroSecondaryBtn", "Lihat Selisih Harga", "Compare Prices");

    mapText("stepsSectionTitle", "Cara Pesan dalam 4 Langkah Mudah", "How to Order in 4 Simple Steps");
    mapText("compareSectionTitle", "Perbandingan Harga: Store Resmi vs. Zwush Store", "Price Comparison: Official Store vs. Zwush Store");
    mapText(
      "compareSectionDesc",
      activeRegion.taxLabel
        ? `Pilih item di bawah untuk melihat perbandingan langsung antara pembelian Minecoins di Store Resmi (termasuk ${activeRegion.taxLabel}) dengan harga bersih di Zwush Store.`
        : "Pilih item di bawah untuk melihat perbandingan langsung antara pembelian Minecoins di Store Resmi dengan harga di Zwush Store.",
      activeRegion.taxLabel
        ? `Select an item below to compare the official in-game Minecoins store price (incl. ${activeRegion.taxLabel}) against Zwush Store direct gifting price.`
        : "Select an item below to compare the official in-game Minecoins store price against Zwush Store direct gifting price."
    );

    mapText("cmpTaxLabel", "Pajak Digital", "Digital Tax");
    const taxRow = document.getElementById("cmpTaxRow");
    if (taxRow) {
      taxRow.classList.toggle("hidden", !activeRegion.taxLabel);
    }

    mapText("catalogSectionTitle", "Katalog Lengkap The Hive", "Complete The Hive Catalog");
    renderCatalogSortDropdown();

    mapText("footerTermsBtn", "Syarat & Ketentuan", "Terms of Service");
    mapText("footerPrivacyBtn", "Kebijakan Privasi", "Privacy Policy");
    mapText("footerRefundBtn", "Kebijakan Refund", "Refund Policy");

    mapText("historyModalTitle", "Cek Status & Riwayat Pesanan", "Check Order Status & History");
    mapHtml(
      "historyModalDesc",
      'Masukkan <strong class="text-white">Gamertag Minecraft</strong>, <strong class="text-white">Order ID</strong>, atau <strong class="text-white">Nomor WhatsApp</strong> untuk mengecek status pembayaran QRIS maupun menyalin ulang struk transaksi.',
      'Enter your <strong class="text-white">Minecraft Gamertag</strong>, <strong class="text-white">Order ID</strong>, or <strong class="text-white">WhatsApp Number</strong> to check QRIS status or copy your text receipt.'
    );
    mapText("historyInputLabel", "Gamertag, Order ID, atau No. WhatsApp", "Gamertag, Order ID, or WhatsApp Number");
    mapText("searchHistoryBtn", "Cari", "Search");
    mapText("historyTabLocalBtn", "Di Perangkat Ini", "This Device");
    mapText("historyTabSearchBtn", "Hasil Pencarian", "Search Results");
    mapText("historyFooterHint", "Butuh bantuan pesanan?", "Need help with an order?");
    mapText("activeOrderBarOpenBtn", "Buka Pesanan →", "Open Order →");
    renderActiveOrderBar();

    mapText("gtModalTitle", "Masuk dengan Gamertag Bedrock", "Sign In with Bedrock Gamertag");
    mapHtml(
      "gtModalDesc",
      'Masukkan <strong class="text-white">Gamertag Minecraft Bedrock</strong> kamu supaya otomatis terisi saat checkout &amp; memudahkan pelacakan pesanan. <span class="text-sky-300">Tenang, Gamertag masih bisa diisi atau diubah kapan saja saat checkout.</span>',
      'Enter your <strong class="text-white">Minecraft Bedrock Gamertag</strong> to auto-fill checkout &amp; track your orders easily. <span class="text-sky-300">No worries — you can still enter or change your Gamertag anytime at checkout.</span>'
    );
    mapHtml(
      "gtSetupInputLabel",
      'Username / Gamertag Minecraft Bedrock <span class="text-red-400">*</span>',
      'Minecraft Bedrock Username / Gamertag <span class="text-red-400">*</span>'
    );
    mapText("saveGamertagBtn", "Simpan Gamertag & Masuk ke Toko", "Save Gamertag & Enter Store");
    mapText("skipGamertagBtn", "Lihat-lihat Katalog Dulu →", "Just Browse Catalog First →");
    mapText("createQrisOrderBtn", "Lanjut Bayar →", "Proceed to Payment →");
    mapText("gtConfirmTitle", "Konfirmasi Gamertag Sebelum Bayar", "Confirm Gamertag Before Payment");
    mapText("gtConfirmTargetLabel", "Target Gamertag Bedrock", "Target Bedrock Gamertag");
    mapHtml(
      "gtConfirmWarningHeading",
      "<span>⚠</span><span>PERINGATAN PENTING: GAMERTAG TIDAK BOLEH SALAH</span>",
      "<span>⚠</span><span>IMPORTANT WARNING: GAMERTAG MUST BE EXACT</span>"
    );
    mapHtml(
      "gtConfirmWarningBody",
      'Sistem <strong>tidak melakukan pengecekan validitas Gamertag</strong> sebelum gift dikirim. Hasil pengiriman baru diketahui di akhir proses in-game gifting The Hive (<span class="font-mono text-emerald-300">success</span>, <span class="font-mono text-red-300">player not found</span>, atau <span class="font-mono text-amber-300">already owned</span>). Pesanan yang sudah terkirim ke Gamertag yang salah <strong>tidak dapat dibatalkan atau di-refund</strong>. Pastikan huruf besar/kecil dan spasi 100% sesuai.',
      'Our system <strong>does NOT pre-validate your Gamertag</strong> before sending. Delivery outcome is only known at the end of The Hive in-game gifting (<span class="font-mono text-emerald-300">success</span>, <span class="font-mono text-red-300">player not found</span>, or <span class="font-mono text-amber-300">already owned</span>). Orders delivered to an incorrect Gamertag <strong>cannot be cancelled or refunded</strong>. Double-check capitalization and spaces.'
    );
    mapText("confirmCreateQrisBtn", "Sudah Benar, Buat QRIS →", "Confirm & Generate QRIS →");
    mapText("cancelGtConfirmBtn", "← Cek / Ubah Gamertag", "← Check / Edit Gamertag");
    updateNavbarGamertagBadge();

    mapText("modalRegionPill", `${activeRegion.code} • ${activeRegion.currency}`, `${activeRegion.code} • ${activeRegion.currency}`);
    mapText("modalPickerFieldLabel", "Item Pilihan (Klik untuk ganti)", "Selected Item (Click to change)");
    mapText("modalPickerChangeText", "Ganti", "Change");
    mapPlaceholder("modalPickerSearch", "Cari item katalog...", "Search catalog item...");
    mapHtml(
      "modalGamertagLabel",
      'Username / Gamertag Bedrock <span class="text-red-400">*</span>',
      'Minecraft Bedrock Username / Gamertag <span class="text-red-400">*</span>'
    );
    mapHtml(
      "modalWaFieldLabel",
      'No. WhatsApp <span class="text-slate-400 font-normal">(Opsional — untuk struk WA)</span>',
      'WhatsApp Number <span class="text-slate-400 font-normal">(Optional — for WA receipt)</span>'
    );
    mapHtml(
      "modalVoucherFieldLabel",
      'Kode Voucher / Promo <span class="text-slate-400 font-normal">(Opsional)</span>',
      'Voucher / Promo Code <span class="text-slate-400 font-normal">(Optional)</span>'
    );
    mapPlaceholder("modalVoucherInput", "Masukkan kode promo...", "Enter promo code...");
    mapText("applyVoucherBtn", "Pakai", "Apply");
    mapText("removeVoucherPillBtn", "Hapus", "Remove");
    mapText("summaryOfficialLabel", "Harga Asli The Hive", "Official Hive Price");
    mapText("summaryStoreDiscountLabel", "Diskon Zwush Store", "Zwush Store Discount");
    mapText("summaryRemoveVoucherLink", "(Hapus)", "(Remove)");
    mapText(
      "summaryTotalLabel",
      activeRegion.code === "ID" ? "Total Bayar QRIS" : "Estimated Total",
      activeRegion.code === "ID" ? "Total Bayar QRIS" : "Estimated Total"
    );
    mapText("qrisExpiryLabel", "BATAS BAYAR", "EXPIRES IN");
    mapText("qrisTotalCaption", "Total Bayar QRIS", "QRIS Billed Amount (IDR)");
    mapText("downloadQrisBtn", "Simpan QRIS", "Save QRIS");
    mapText("manualCheckBtn", "Cek Status", "Check Status");
    mapText("qrisHowToPayTitle", "Cara Bayar QRIS", "How to Pay with QRIS");
    mapHtml(
      "qrisHowToPaySteps",
      `<li>Buka aplikasi <strong>e-wallet</strong> (GoPay, DANA, OVO, ShopeePay) atau <strong>Mobile Banking</strong> (BCA, Mandiri, BRI, BNI, dll).</li>
       <li>Pilih menu <strong>Scan QR / QRIS</strong>, lalu scan kode di atas. Jika pakai 1 HP, klik <strong>Simpan QRIS</strong> lalu pilih gambar dari galeri.</li>
       <li>Pastikan nominal bayar <strong>tepat sampai 3 digit terakhir</strong> (kode unik) lalu selesaikan pembayaran sebelum timer habis.</li>
       <li>Tunggu <strong>10–30 detik</strong> hingga terverifikasi otomatis (tanpa kirim bukti transfer), atau klik <strong>Cek Status</strong> bila belum berubah.</li>`,
      `<li>Open your supported payment app (<strong>${escapeHtml(activeRegion.qrNetwork)}</strong>).</li>
       <li>Tap <strong>Scan QR</strong> and scan the code above. If paying on the same phone, tap <strong>Save QRIS</strong> and upload the image from your gallery.</li>
       <li>Verify the exact billed amount (including the last 3 unique digits) and complete payment before the timer expires.</li>
       <li>Wait <strong>10–30 seconds</strong> for automatic verification (no receipt upload needed), or tap <strong>Check Status</strong> to refresh.</li>`
    );
    mapText("cancelOrderLinkBtn", "Batalkan / Ganti Pesanan Ini", "Cancel / Change This Order");
    mapText("qrisSupportHintText", "Mengalami kendala pembayaran?", "Having trouble with payment?");
    mapText("qrisSupportWaLink", "Chat WhatsApp Support →", "Chat WhatsApp Support →");
    syncQrisSupportLink();
    mapText("qrisPaidTitle", "Pembayaran Diterima!", "Payment Received!");
    mapText("paidStep1Label", "Dibayar", "Paid");
    mapText("paidStep2Label", "Dikirim", "Delivering");
    mapText("paidStep3Label", "Selesai", "Done");
    mapText("failedStep1Label", "Dibayar", "Paid");
    mapText("failedStep2Label", "Gagal", "Failed");
    mapText("failedStep3Label", "Selesai", "Done");
    mapText("doneStep1Label", "Dibayar", "Paid");
    mapText("doneStep2Label", "Dikirim", "Delivered");
    mapText("doneStep3Label", "Selesai", "Done");
    mapText("qrisPaidTotalLabel", "Total QRIS", "QRIS Total");
    mapText("qrisFailedTotalLabel", "Total QRIS", "QRIS Total");
    mapText("qrisPaidStatusPill", "LUNAS ✓", "PAID ✓");
    mapText("qrisFailedPaidPill", "LUNAS ✓", "PAID ✓");
    mapText("qrisUpgradeCreditLabel", "Kredit Pesanan Sebelumnya", "Previous Order Credit");
    mapText("receiptCreditLabel", "Kredit Pesanan Sebelumnya", "Previous Order Credit");
    mapText("tabRetryGtBtn", "Ganti Gamertag", "Change Gamertag");
    mapText("tabExchangeItemBtn", "Ganti Item", "Switch Item");
    mapText("tabRefundWaBtn", "Refund", "Refund");
    mapText("retryGamertagLabel", "Masukkan Gamertag yang Benar", "Enter Correct Gamertag");
    mapText("retryGamertagSubmitBtn", "Kirim Ulang ke Gamertag Ini →", "Resend to This Gamertag →");
    mapText("retrySecondaryWaLink", "Ingin refund saja? Chat Admin WhatsApp →", "Prefer a refund? Chat WhatsApp Admin →");
    mapText("exchangePanelTitle", "Pilih Item Pengganti", "Choose Replacement Item");
    mapText("exchangeModeBundleBtn", "Tukar ≤ Kredit (Multi-Item)", "Swap ≤ Credit (Multi-Item)");
    mapText("exchangeModeUpgradeBtn", "Upgrade (+ Selisih QRIS)", "Upgrade (+ Pay Diff)");
    mapText("exchangeBundleTotalLabel", "Total Pilihan", "Selected Total");
    mapText("exchangeBundleRemainingLabel", "Sisa Kredit", "Remaining Credit");
    mapPlaceholder(
      "exchangeItemSearch",
      exchangeSubMode === "upgrade"
        ? "Cari item upgrade (+ selisih QRIS)..."
        : "Cari item pengganti...",
      exchangeSubMode === "upgrade"
        ? "Search upgrade item (+ pay difference)..."
        : "Search replacement items..."
    );
    mapText("qrisFailedWaBtnText", "Hubungi Admin via WhatsApp →", "Contact Admin via WhatsApp →");
    mapText("qrisExpiredTitle", "Pesanan Kadaluarsa / Dibatalkan", "Order Expired / Cancelled");
    mapText("qrisExpiredBackBtnText", "Buat Pesanan Baru", "Create New Order");
    mapText("qrisCancelledByLabel", "Dibatalkan oleh", "Cancelled by");
    mapText("qrisCancelledReasonLabel", "Alasan", "Reason");
    mapText("qrisCancelledAtLabel", "Waktu Batal", "Cancelled at");
    mapText("qrisRefundedAtLabel", "Waktu Refund", "Refunded at");
    mapText("qrisRefundNoteLabel", "Catatan Refund", "Refund Note");
    mapText("receiptBadgeText", "PEMBAYARAN TERKONFIRMASI", "PAYMENT CONFIRMED");
    mapText("receiptTitleText", "In-Game Gift Terkirim!", "In-Game Gift Delivered!");
    mapHtml(
      "receiptDescText",
      "Item resmi The Hive telah dikirim otomatis lewat fitur <strong>in-game Gift</strong> ke username kamu. Silakan cek di lobby The Hive.",
      "Your official The Hive item has been sent automatically via <strong>in-game Gift</strong> to your username. Check your lobby in The Hive."
    );
    mapText("receiptTextBoxLabel", "Lihat Pratinjau Struk Teks", "Preview Plain-Text Receipt");
    mapText("receiptDateLabel", "Tanggal", "Date");
    mapText("receiptUniqueCodeLabel", "Kode Unik QRIS", "QRIS Unique Code");
    mapText("receiptTotalLabel", "Total Bayar QRIS", "Total Paid via QRIS");
    mapText("copyFullReceiptBtn", "Salin Struk", "Copy Receipt");
    mapText("copyOrderIdBtn", "Salin Order ID", "Copy Order ID");
    mapText("receiptDoneBtn", "Selesai & Kembali ke Katalog", "Done & Back to Catalog");

    renderHeroStats();
    renderCurrentLiveFeed();
    renderComparisonTable();
    renderCatalog();
    renderPromoCarousel();
    if (currentModalItem) {
      updateModalPriceSummary();
    }
    const step3 = document.getElementById("checkoutStep3");
    if (currentOrderData && step3 && !step3.classList.contains("hidden")) {
      showSuccessReceipt(currentOrderData);
    }
  }

  function syncStaticWaSupportLinks() {
    if (!whatsappSupportNumber) return;
    const baseHref = `https://wa.me/${whatsappSupportNumber}`;
    document.querySelectorAll('[data-wa-support-link="1"]').forEach((el) => {
      el.setAttribute("href", baseHref);
    });
  }

  async function loadStorefrontConfigFromCore() {
    storefrontConfigState = "loading";
    renderAccountRegionGrid();

    try {
      const res = await fetch("/api/pricing/config", { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.success || !data?.config || !Array.isArray(data.config.regions) || data.config.regions.length === 0) {
        throw new Error("Invalid storefront config payload");
      }

      const cfg = data.config;
      storefrontConfig = cfg;
      whatsappSupportNumber = String(cfg.whatsappSupportNumber || "").replace(/\D/g, "");
      regionsList = cfg.regions;
      regionMap = {};
      for (const r of regionsList) {
        if (r && r.code) regionMap[String(r.code).toUpperCase()] = r;
      }
      categoriesList = Array.isArray(cfg.categories) ? cfg.categories : [];
      legalContentMap = cfg.legal || null;
      storefrontConfigState = "ready";

      syncStaticWaSupportLinks();
      renderAccountRegionGrid();
      return true;
    } catch {
      storefrontConfigState = "error";
      renderAccountRegionGrid();
      renderCatalog();
      return false;
    }
  }

  function setRegionCode(code, persist) {
    if (storefrontConfigState !== "ready") return;
    const defaultCode = storefrontConfig?.defaultRegion || "ID";
    const fallbackCode = storefrontConfig?.fallbackRegion || "US";
    const normalized = (code || defaultCode).toUpperCase();
    activeRegion = regionMap[normalized] || regionMap[fallbackCode] || regionsList[0] || null;
    if (!activeRegion) return;
    if (persist) {
      try {
        localStorage.setItem(REGION_PREF_STORAGE_KEY, activeRegion.code);
      } catch {}
    }
    applyRegionLocalization();
    if (loadedCatalogCurrency && loadedCatalogCurrency !== activeRegion.currency) {
      void hydrateFromBackend();
      void fetchPromoBanners();
    }
  }

  async function detectBuyerCountryOnLoad() {
    if (storefrontConfigState !== "ready") return;
    const fallbackCode = storefrontConfig?.fallbackRegion || "US";

    try {
      const savedPref = localStorage.getItem(REGION_PREF_STORAGE_KEY);
      if (savedPref && regionMap[savedPref.toUpperCase()]) {
        setRegionCode(savedPref.toUpperCase(), false);
        return;
      }
    } catch {}

    try {
      const res = await fetch("/api/geo", { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        if (data && data.country_code) {
          setRegionCode(data.country_code, false);
          return;
        }
      }
    } catch {}

    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const matched = regionsList.find(
        (r) => Array.isArray(r.timezones) && r.timezones.some((zone) => tz.includes(zone))
      );
      setRegionCode(matched ? matched.code : fallbackCode, false);
    } catch {
      setRegionCode(fallbackCode, false);
    }
  }

  // =========================================================================
  // PRICE COMPARISON TABLE & CUSTOM DROPDOWN
  // =========================================================================
  function getCategoryIconBadge(cat, itemName) {
    const name = itemName || "";
    if (cat === "pass" && /\bticket\b/i.test(name)) {
      return { label: "TICKET", cls: "bg-fuchsia-500/15 border-fuchsia-500/30 text-fuchsia-300" };
    }
    if (cat === "extra") {
      if (/\bboost\b/i.test(name)) {
        return { label: "BOOST", cls: "bg-cyan-500/15 border-cyan-500/30 text-cyan-300" };
      }
      return { label: "EXTRA", cls: "bg-orange-500/15 border-orange-500/30 text-orange-300" };
    }
    const map = {
      rank: { label: "RANK", cls: "bg-amber-500/15 border-amber-500/30 text-amber-300" },
      bundle: { label: "BUNDLE", cls: "bg-violet-500/15 border-violet-500/30 text-violet-300" },
      pass: { label: "PASS", cls: "bg-purple-500/15 border-purple-500/30 text-purple-300" },
      pet: { label: "PET", cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" },
      mount: { label: "MOUNT", cls: "bg-sky-500/15 border-sky-500/30 text-sky-300" },
      hat: { label: "HAT", cls: "bg-pink-500/15 border-pink-500/30 text-pink-300" },
      backbling: { label: "BACK", cls: "bg-indigo-500/15 border-indigo-500/30 text-indigo-300" },
      mm: { label: "MM", cls: "bg-red-500/15 border-red-500/30 text-red-300" },
      costume: { label: "COSTUME", cls: "bg-teal-500/15 border-teal-500/30 text-teal-300" },
    };
    return map[cat] || { label: "ITEM", cls: "bg-slate-500/15 border-slate-500/30 text-slate-300" };
  }

  function toggleCompareDropdown() {
    const menu = document.getElementById("compareDropdownMenu");
    if (menu) menu.classList.toggle("is-open");
  }

  function selectCompareItem(itemId) {
    selectedCompareItemId = itemId;
    const menu = document.getElementById("compareDropdownMenu");
    if (menu) menu.classList.remove("is-open");
    renderComparisonTable();
  }

  function renderComparisonTable() {
    const isId = isIdLang();
    const selectedLabel = document.getElementById("compareSelectedLabel");
    const optionsBox = document.getElementById("compareDropdownOptions");

    if (catalogItems.length === 0) {
      if (selectedLabel) {
        selectedLabel.textContent = catalogLoadState === "error"
          ? (isId ? "Gagal memuat katalog" : "Failed to load catalog")
          : (isId ? "Memuat katalog..." : "Loading catalog...");
      }
      if (optionsBox) optionsBox.innerHTML = "";
      return;
    }

    const item = catalogItems.find((i) => i.id === selectedCompareItemId) || catalogItems[0];
    if (!item) return;

    if (selectedLabel) {
      selectedLabel.textContent = `${item.name} (${item.coins})`;
    }

    const liveHighlightNames = [
      /^hive\+ rank$/i,
      /^ultimate rank$/i,
      /^hive\+ to ultimate upgrade$/i,
      /^bedwars collectors bundle$/i,
      /^skywars collectors bundle$/i,
      /^replay pass gift - lifetime$/i,
      /^skyblock horizons founder rank$/i,
    ];
    const liveNamed = liveHighlightNames
      .map((rx) => catalogItems.find((x) => rx.test(x.name)))
      .filter(Boolean);
    const extraSample = ["bundle", "pet", "mount", "backbling", "costume"]
      .map((c) => catalogItems.find((x) => x.category === c))
      .filter(Boolean);
    const mergedLive = Array.from(new Set([...liveNamed, ...extraSample])).slice(0, 10);
    const dropdownItems = mergedLive.length >= 4 ? mergedLive : catalogItems.slice(0, 10);

    if (optionsBox) {
      optionsBox.innerHTML = dropdownItems
        .map((it) => {
          const active = it.id === item.id;
          const ip = it.pricing;
          const priceLabel = ip
            ? formatServerMoney(ip.storePriceDisplay, ip.currency)
            : formatIdrExact(it.price);
          return `
            <button
              type="button"
              onclick="selectCompareItem('${escapeHtml(it.id)}')"
              class="w-full px-3 py-2 rounded-lg flex items-center justify-between text-left transition-colors ${active ? "bg-[#14274E] text-white font-bold" : "hover:bg-[#0C1A35] text-slate-300"}"
            >
              <span class="truncate">${escapeHtml(it.name)}</span>
              <span class="font-mono text-[11px] text-emerald-400 shrink-0 ml-2">${priceLabel}</span>
            </button>
          `;
        })
        .join("");
    }

    const cp = item.pricing;
    if (cp) {
      document.getElementById("cmpOfficialBase").textContent = formatServerMoney(cp.officialBaseDisplay, cp.currency);
      document.getElementById("cmpZwushBase").textContent = formatServerMoney(cp.storePriceDisplay, cp.currency);
      const cmpTaxEl = document.getElementById("cmpOfficialTax");
      const cmpZwushTaxEl = document.getElementById("cmpZwushTax");
      if (cmpTaxEl) {
        if (cp.taxLabel && cp.officialTaxDisplay > 0) {
          cmpTaxEl.textContent = cp.taxMode === "inclusive"
            ? `${formatServerMoney(cp.officialTaxDisplay, cp.currency)} (${cp.taxLabel} incl.)`
            : `+ ${formatServerMoney(cp.officialTaxDisplay, cp.currency)} (${cp.taxLabel})`;
        } else {
          cmpTaxEl.textContent = "-";
        }
      }
      if (cmpZwushTaxEl) {
        cmpZwushTaxEl.textContent = cp.taxLabel
          ? (isId ? "Rp 0 (Bebas Pajak)" : `${formatServerMoney(0, cp.currency)} (No Tax)`)
          : "-";
      }
      document.getElementById("cmpOfficialTotal").textContent = formatServerMoney(cp.officialTotalDisplay, cp.currency);
      document.getElementById("cmpZwushTotal").textContent = formatServerMoney(cp.storePriceDisplay, cp.currency);
      document.getElementById("cmpSavingsBadge").textContent = isId
        ? `Hemat ${formatServerMoney(cp.totalSavedDisplay, cp.currency)}`
        : `Save ${formatServerMoney(cp.totalSavedDisplay, cp.currency)}`;
    } else {
      document.getElementById("cmpOfficialBase").textContent = formatIdrExact(item.price);
      document.getElementById("cmpZwushBase").textContent = formatIdrExact(item.price);
      document.getElementById("cmpOfficialTotal").textContent = formatIdrExact(item.price);
      document.getElementById("cmpZwushTotal").textContent = formatIdrExact(item.price);
      document.getElementById("cmpSavingsBadge").textContent = isId ? "Hemat Rp 0" : "Save Rp 0";
    }
  }

  // =========================================================================
  // CATALOG RENDERING & FILTERING
  // =========================================================================
  function setCatalogCategory(catId) {
    activeCatalogCategory = catId;
    currentCatalogPage = 1;
    renderCatalog();
  }

  function clearCatalogSearch() {
    catalogSearchQuery = "";
    currentCatalogPage = 1;
    const input = document.getElementById("catalogSearchInput");
    if (input) input.value = "";
    const clearBtn = document.getElementById("clearCatalogSearchBtn");
    if (clearBtn) clearBtn.classList.add("hidden");
    renderCatalog();
  }

  function goToCatalogPage(pageNum, shouldScroll) {
    currentCatalogPage = Math.max(1, Number(pageNum) || 1);
    renderCatalog();
    if (shouldScroll !== false) {
      const section = document.getElementById("katalog");
      if (section) {
        const y = section.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - 84;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    }
  }

  function buildPaginationRange(currentPage, totalPages) {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (currentPage > 3) pages.push("...");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }

  function isBannerImageUrl(url) {
    if (!url || typeof url !== "string") return false;
    return /xforgeassets|playfab\.com/i.test(url) || (!/cdn\.playhive\.com\/(?:icons|avatars)\//i.test(url) && /^https?:\/\//i.test(url));
  }

  const CATALOG_SORT_OPTIONS = [
    { id: "popular", labelId: "Urutkan: Terlaris", labelEn: "Sort: Best Selling" },
    { id: "price-asc", labelId: "Harga Termurah", labelEn: "Lowest Price" },
    { id: "price-desc", labelId: "Harga Termahal", labelEn: "Highest Price" },
    { id: "discount-desc", labelId: "Diskon Terbesar", labelEn: "Biggest Discount" },
    { id: "name-asc", labelId: "Nama A–Z", labelEn: "Name A–Z" },
    { id: "name-desc", labelId: "Nama Z–A", labelEn: "Name Z–A" },
  ];

  function renderCatalogSortDropdown() {
    const isId = isIdLang();
    const btn = document.getElementById("catalogSortDropdownBtn");
    const labelEl = document.getElementById("catalogSortSelectedLabel");
    const optionsEl = document.getElementById("catalogSortDropdownOptions");
    const current = CATALOG_SORT_OPTIONS.find((o) => o.id === catalogSortBy) || CATALOG_SORT_OPTIONS[0];
    if (btn) {
      btn.setAttribute("aria-label", isId ? "Urutkan katalog" : "Sort catalog");
    }
    if (labelEl) {
      labelEl.textContent = isId ? current.labelId : current.labelEn;
    }
    if (optionsEl) {
      optionsEl.innerHTML = CATALOG_SORT_OPTIONS.map((opt) => {
        const active = opt.id === current.id;
        return `
          <button
            type="button"
            role="option"
            aria-selected="${active ? "true" : "false"}"
            onclick="selectCatalogSort('${opt.id}')"
            class="w-full px-3 py-2 rounded-lg flex items-center justify-between text-left transition-colors ${
              active
                ? "bg-[#254B8C]/40 border border-[#2D8CFF]/40 text-white font-bold"
                : "text-slate-300 hover:bg-[#14274E] hover:text-white font-medium"
            }"
          >
            <span class="truncate">${escapeHtml(isId ? opt.labelId : opt.labelEn)}</span>
            ${active ? '<span class="text-[#2D8CFF] font-mono text-[11px] shrink-0">✓</span>' : ""}
          </button>
        `;
      }).join("");
    }
  }

  function setCatalogSortMenuOpen(isOpen) {
    const menu = document.getElementById("catalogSortDropdownMenu");
    const btn = document.getElementById("catalogSortDropdownBtn");
    if (menu) menu.classList.toggle("is-open", isOpen);
    if (btn) btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  function toggleCatalogSortDropdown() {
    const menu = document.getElementById("catalogSortDropdownMenu");
    if (!menu) return;
    setCatalogSortMenuOpen(!menu.classList.contains("is-open"));
  }

  function selectCatalogSort(sortId) {
    const valid = CATALOG_SORT_OPTIONS.some((o) => o.id === sortId);
    catalogSortBy = valid ? sortId : "popular";
    currentCatalogPage = 1;
    setCatalogSortMenuOpen(false);
    renderCatalogSortDropdown();
    renderCatalog();
  }

  let lastCategoryTabsKey = "";

  function renderCatalog() {
    const isId = isIdLang();
    const tabsEl = document.getElementById("categoryTabsContainer");
    const nextTabsKey = `${categoriesList.length}:${catalogItems.length}:${activeCatalogCategory}:${isId ? 1 : 0}`;
    if (tabsEl && nextTabsKey !== lastCategoryTabsKey) {
      lastCategoryTabsKey = nextTabsKey;
      const catCounts = {};
      for (let idx = 0; idx < catalogItems.length; idx++) {
        const c = catalogItems[idx].category;
        catCounts[c] = (catCounts[c] || 0) + 1;
      }
      tabsEl.innerHTML = categoriesList.map((cat) => {
        const count = cat.id === "all" ? catalogItems.length : (catCounts[cat.id] || 0);
        if (cat.id !== "all" && count === 0) return "";
        const active = activeCatalogCategory === cat.id;
        return `
          <button
            type="button"
            onclick="setCatalogCategory('${cat.id}')"
            class="px-3 py-2 sm:px-3.5 rounded-xl font-bold text-[11px] sm:text-xs border transition-colors flex items-center gap-1.5 ${
              active
                ? "bg-[#2D8CFF] border-[#2D8CFF] text-[#061638]"
                : "bg-[#0C1A35] border-[#15284D] hover:border-[#254B8C] text-slate-300"
            }"
          >
            <span>${isId ? cat.labelId : cat.labelEn}</span>
            <span class="font-mono text-[10px] ${active ? "text-[#061638]/80" : "text-slate-400"}">(${count})</span>
          </button>
        `;
      }).join("");
    }

    const query = catalogSearchQuery.trim().toLowerCase();
    const getStorePriceSortVal = (item) => Number(item.pricing?.storePriceIdr ?? item.price) || 0;
    const getSavePctSortVal = (item) => Number(item.pricing?.storeDiscountPercent) || 0;

    const filtered = catalogItems.filter((item) => {
      const matchCat = activeCatalogCategory === "all" || item.category === activeCatalogCategory;
      const matchQuery = !query || (item.searchKey ? item.searchKey.includes(query) : item.name.toLowerCase().includes(query));
      return matchCat && matchQuery;
    });

    if (catalogSortBy === "popular") {
      filtered.sort((a, b) => ((b.soldCount || 0) - (a.soldCount || 0)) || ((b.popular ? 1 : 0) - (a.popular ? 1 : 0)));
    } else if (catalogSortBy === "price-asc") {
      filtered.sort((a, b) => (getStorePriceSortVal(a) - getStorePriceSortVal(b)) || a.name.localeCompare(b.name));
    } else if (catalogSortBy === "price-desc") {
      filtered.sort((a, b) => (getStorePriceSortVal(b) - getStorePriceSortVal(a)) || a.name.localeCompare(b.name));
    } else if (catalogSortBy === "discount-desc") {
      filtered.sort((a, b) => (getSavePctSortVal(b) - getSavePctSortVal(a)) || (getStorePriceSortVal(a) - getStorePriceSortVal(b)));
    } else if (catalogSortBy === "name-asc") {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (catalogSortBy === "name-desc") {
      filtered.sort((a, b) => b.name.localeCompare(a.name));
    }

    const gridEl = document.getElementById("catalogGrid");
    const paginationEl = document.getElementById("catalogPaginationWrap");
    if (!gridEl) return;

    if (catalogItems.length === 0) {
      if (paginationEl) paginationEl.classList.add("hidden");
      if (storefrontConfigState === "loading" || catalogLoadState === "loading") {
        gridEl.innerHTML = Array.from({ length: 8 })
          .map(
            () => `
            <div class="rounded-2xl bg-[#0C1A35]/70 border border-[#15284D] p-3 sm:p-3.5 space-y-3 animate-pulse">
              <div class="aspect-video rounded-xl bg-[#15284D]/70"></div>
              <div class="space-y-2">
                <div class="h-4 w-4/5 rounded bg-[#15284D]"></div>
                <div class="h-3 w-1/2 rounded bg-[#15284D]"></div>
              </div>
              <div class="pt-2 border-t border-[#15284D] space-y-2">
                <div class="h-5 w-24 rounded bg-[#15284D]"></div>
                <div class="h-10 w-full rounded-xl bg-[#15284D]"></div>
              </div>
            </div>
          `
          )
          .join("");
        return;
      }

      const isConfigErr = storefrontConfigState === "error";
      gridEl.innerHTML = `
        <div class="col-span-full p-8 rounded-2xl bg-[#0C1A35] border border-[#254B8C] text-center space-y-3">
          <div class="text-sm font-bold text-white">${isId ? "Gagal memuat konfigurasi & katalog live dari server." : "Failed to load live store configuration & catalog from server."}</div>
          <p class="text-xs text-slate-400">${isId ? "Periksa koneksi internet kamu lalu coba muat ulang." : "Please check your connection and try reloading."}</p>
          <button
            type="button"
            onclick="${isConfigErr ? "bootstrapStorefront()" : "hydrateFromBackend()"}"
            class="px-4 py-2.5 rounded-xl bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-xs transition-colors"
          >
            ${isId ? "Muat Ulang Katalog" : "Reload Catalog"}
          </button>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      if (paginationEl) paginationEl.classList.add("hidden");
      gridEl.innerHTML = `
        <div class="col-span-full p-8 rounded-2xl bg-[#0C1A35] border border-[#15284D] text-center space-y-3">
          <div class="text-sm font-bold text-white">${isId ? "Item tidak ditemukan di katalog." : "No matching items found."}</div>
          <p class="text-xs text-slate-400">${isId ? "Coba kata kunci lain atau hapus pencarian." : "Try a different keyword or clear search."}</p>
          ${
            query
              ? `<button type="button" onclick="clearCatalogSearch()" class="px-4 py-2 rounded-xl bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-xs transition-colors">${isId ? "Reset Pencarian" : "Clear Search"}</button>`
              : ""
          }
        </div>
      `;
      return;
    }

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / CATALOG_PAGE_SIZE));
    currentCatalogPage = Math.min(Math.max(1, currentCatalogPage), totalPages);
    const startIdx = (currentCatalogPage - 1) * CATALOG_PAGE_SIZE;
    const visibleItems = filtered.slice(startIdx, startIdx + CATALOG_PAGE_SIZE);

    gridEl.innerHTML = visibleItems
      .map((item) => {
        const badge = getCategoryIconBadge(item.category, item.name);
        const ip = item.pricing;
        const savePct = ip ? Number(ip.storeDiscountPercent) || 0 : 0;
        const officialFormatted = ip
          ? formatServerMoney(ip.officialTotalDisplay, ip.currency)
          : formatIdrExact(item.price);
        const storeFormatted = ip
          ? formatServerMoney(ip.storePriceDisplay, ip.currency)
          : formatIdrExact(item.price);
        const isBanner = isBannerImageUrl(item.imageUrl);
        const fallbackIconHtml = `<div class="${item.imageUrl ? "hidden " : ""}w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#0C1A35] border border-[#254B8C]/60 flex items-center justify-center font-mono text-xs sm:text-sm font-black text-sky-300">${escapeHtml(badge.label)}</div>`;
        const artworkHtml = item.imageUrl
          ? isBanner
            ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" width="400" height="225" class="zwush-banner-img w-full h-full object-cover" onerror="this.classList.add('hidden');this.parentElement.classList.remove('zwush-stage-banner');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}<div class="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent"></div>`
            : `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" width="96" height="96" class="zwush-item-img w-20 h-20 sm:w-24 sm:h-24 object-contain" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}`
          : fallbackIconHtml;

        return `
          <div
            onclick="openCheckoutModal('${escapeHtml(item.id)}')"
            class="zwush-card group cursor-pointer rounded-2xl bg-[#0C1A35]/95 hover:bg-[#102246] border border-[#15284D] hover:border-[#2D8CFF] p-3 sm:p-3.5 flex flex-col justify-between gap-3 shadow-sm min-w-0"
          >
            <div class="relative aspect-video rounded-xl zwush-item-stage ${isBanner ? "zwush-stage-banner" : "p-3"} border border-[#15284D] flex items-center justify-center overflow-hidden">
              <span class="zwush-stage-pill absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded border font-mono text-[9px] sm:text-[10px] font-bold ${badge.cls}">${badge.label}</span>
              ${
                item.popular
                  ? `<span class="zwush-stage-pill absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/35 font-mono text-[9px] font-bold text-emerald-300">POPULAR</span>`
                  : `<span class="zwush-stage-num absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded font-mono text-[10px] text-slate-300">${escapeHtml(item.num)}</span>`
              }
              ${artworkHtml}
            </div>

            <div class="min-w-0 space-y-1">
              <h3 class="line-clamp-2 min-h-[2.4rem] sm:min-h-[2.6rem] font-extrabold text-[13px] sm:text-sm text-white group-hover:text-sky-300 transition-colors leading-snug">${escapeHtml(item.name)}</h3>
              <div class="text-[11px] text-slate-400 truncate">${escapeHtml(item.coins)}${
                item.soldCount > 0
                  ? ` • <span class="text-slate-300 font-semibold">${item.soldCount.toLocaleString(isId ? "id-ID" : "en-US")} ${isId ? "terjual" : "sold"}</span>`
                  : ""
              }</div>
            </div>

            <div class="pt-2.5 border-t border-[#15284D] space-y-2.5">
              <div class="min-w-0">
                ${
                  savePct > 0
                    ? `<div class="flex items-center gap-1.5 min-w-0">
                        <span class="text-[10px] text-slate-500 shrink-0">Store</span>
                        <span class="font-mono text-[11px] text-slate-500 line-through truncate">${officialFormatted}</span>
                        <span class="px-1 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[9px] font-extrabold text-emerald-300 leading-none shrink-0">-${savePct}%</span>
                      </div>`
                    : ""
                }
                <div class="font-mono text-sm sm:text-base font-black text-emerald-400 truncate">${storeFormatted}</div>
              </div>
              <button
                type="button"
                onclick="event.stopPropagation(); openCheckoutModal('${escapeHtml(item.id)}')"
                class="w-full py-2.5 sm:py-3 px-3 rounded-xl bg-[#16A34A] group-hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm text-center shadow-sm transition-colors"
              >
                ${isId ? "Beli Sekarang" : "Buy Now"}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    if (paginationEl) {
      const endIdx = Math.min(startIdx + visibleItems.length, totalFiltered);
      const rangeText = isId
        ? `Menampilkan <strong class="text-white">${startIdx + 1}–${endIdx}</strong> dari <strong class="text-white">${totalFiltered}</strong> item`
        : `Showing <strong class="text-white">${startIdx + 1}–${endIdx}</strong> of <strong class="text-white">${totalFiltered}</strong> items`;

      let controlsHtml = "";
      if (totalPages > 1) {
        const range = buildPaginationRange(currentCatalogPage, totalPages);
        const pageButtons = range
          .map((p) => {
            if (p === "...") {
              return `<span class="px-1.5 py-2 text-xs text-slate-500 font-mono select-none">…</span>`;
            }
            const isCurrent = p === currentCatalogPage;
            return `
              <button
                type="button"
                onclick="goToCatalogPage(${p})"
                aria-current="${isCurrent ? "page" : "false"}"
                class="min-w-[38px] min-h-[38px] px-2.5 rounded-xl font-mono text-xs font-bold border transition-colors ${
                  isCurrent
                    ? "bg-[#2D8CFF] border-[#2D8CFF] text-[#061638] shadow-sm"
                    : "bg-[#0C1A35] border-[#15284D] hover:border-[#2D8CFF] text-slate-300"
                }"
              >
                ${p}
              </button>
            `;
          })
          .join("");

        controlsHtml = `
          <div class="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onclick="goToCatalogPage(${currentCatalogPage - 1})"
              ${currentCatalogPage <= 1 ? "disabled" : ""}
              class="min-h-[38px] px-3 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] disabled:opacity-40 disabled:cursor-not-allowed border border-[#15284D] hover:border-[#2D8CFF] text-slate-200 font-bold text-xs transition-colors"
            >
              ← ${isId ? "Prev" : "Prev"}
            </button>
            ${pageButtons}
            <button
              type="button"
              onclick="goToCatalogPage(${currentCatalogPage + 1})"
              ${currentCatalogPage >= totalPages ? "disabled" : ""}
              class="min-h-[38px] px-3 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] disabled:opacity-40 disabled:cursor-not-allowed border border-[#15284D] hover:border-[#2D8CFF] text-slate-200 font-bold text-xs transition-colors"
            >
              ${isId ? "Next" : "Next"} →
            </button>
          </div>
        `;
      }

      paginationEl.classList.remove("hidden");
      paginationEl.innerHTML = `
        <div class="rounded-2xl bg-[#0C1A35]/70 border border-[#15284D] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div class="text-xs text-slate-400 text-center sm:text-left">${rangeText}</div>
          ${controlsHtml}
        </div>
      `;
    }
    refreshNavSpyOffsets();
  }

  // =========================================================================
  // CHECKOUT MODAL, VOUCHER VALIDATION, QRIS GENERATION, POLLING & RECEIPT
  // =========================================================================
  function clearAppliedVoucherState(clearInput = true) {
    voucherValidateSeq++;
    appliedVoucher = null;
    const feedback = document.getElementById("voucherFeedbackText");
    if (feedback) feedback.classList.add("hidden");
    if (clearInput) {
      const input = document.getElementById("modalVoucherInput");
      if (input) input.value = "";
    }
  }

  function getActiveCheckoutPricing() {
    if (
      appliedVoucher &&
      currentModalItem &&
      appliedVoucher.itemName === currentModalItem.name &&
      appliedVoucher.pricing
    ) {
      return appliedVoucher.pricing;
    }
    return currentModalItem?.pricing || null;
  }

  async function applyVoucherCode(options = {}) {
    const silent = Boolean(options && options.silent);
    const input = document.getElementById("modalVoucherInput");
    const feedback = document.getElementById("voucherFeedbackText");
    const isId = isIdLang();
    const code = (input ? input.value : "").trim().toUpperCase();

    if (!code) {
      if (!silent && feedback) {
        feedback.textContent = isId ? "Masukkan kode voucher terlebih dahulu." : "Please enter a voucher code first.";
        feedback.className = "mt-1 text-[11px] text-amber-400";
        feedback.classList.remove("hidden");
      }
      return;
    }

    if (!currentModalItem) return;
    const seq = ++voucherValidateSeq;
    const targetItemName = currentModalItem.name;
    const targetCurrency = (activeRegion.currency || "IDR").toUpperCase();

    // Authoritative backend validation & price recalculation only
    try {
      const res = await fetch("/api/vouchers/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, itemName: targetItemName, currency: targetCurrency }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json().catch(() => ({}));
      if (seq !== voucherValidateSeq || !currentModalItem || currentModalItem.name !== targetItemName) {
        return;
      }
      if (!res.ok || !data.success) {
        appliedVoucher = null;
        if (feedback) {
          feedback.textContent = data.message || (isId ? "Kode voucher tidak valid." : "Invalid voucher code.");
          feedback.className = "mt-1 text-[11px] text-red-400";
          feedback.classList.remove("hidden");
        }
        updateModalPriceSummary();
        return;
      }
      appliedVoucher = {
        code,
        itemName: targetItemName,
        discountType: String(data.discountType || "").toUpperCase(),
        discountValue: Number(data.discountValue) || 0,
        discountNominal: Number(data.discountNominal) || 0,
        pricing: data.pricing || null,
      };
      if (feedback) feedback.classList.add("hidden");
      updateModalPriceSummary();
    } catch {
      if (seq !== voucherValidateSeq || !currentModalItem || currentModalItem.name !== targetItemName) {
        return;
      }
      appliedVoucher = null;
      if (!silent && feedback) {
        feedback.textContent = isId
          ? "Gagal memvalidasi voucher ke server. Coba lagi sebentar."
          : "Unable to validate voucher with server. Please try again.";
        feedback.className = "mt-1 text-[11px] text-red-400";
        feedback.classList.remove("hidden");
      }
      updateModalPriceSummary();
    }
  }

  function removeVoucherCode() {
    clearAppliedVoucherState(true);
    updateModalPriceSummary();
  }

  function updateModalPriceSummary() {
    if (!currentModalItem) return;
    const isId = isIdLang();
    const p = getActiveCheckoutPricing();
    const cur = p?.currency || currentModalItem.currency || activeRegion.currency || "IDR";
    const storeDiscount = Number(p?.storeDiscountDisplay) || 0;
    const storeDiscountPct = Number(p?.storeDiscountPercent) || 0;
    const voucherDiscountIdr = Number(p?.voucherDiscountIdr ?? appliedVoucher?.discountNominal) || 0;
    const voucherDiscountDisplay = Number(p?.voucherDiscountDisplay) || 0;
    const officialTotalDisplay = Number(p?.officialTotalDisplay ?? p?.storePriceDisplay ?? currentModalItem.price) || 0;
    const storePriceDisplay = Number(p?.storePriceDisplay ?? currentModalItem.price) || 0;
    const finalTotalDisplay = Number(p?.finalPriceDisplay ?? storePriceDisplay) || 0;
    const finalTotalIdr = Number(p?.finalPriceIdr ?? currentModalItem.price) || 0;
    const totalSavedDisplay = Number(p?.totalSavedDisplay) || 0;
    const totalSavedPct = Number(p?.totalSavedPercent) || 0;

    const clearBtn = document.getElementById("clearVoucherInputBtn");
    const activeBanner = document.getElementById("activeVoucherBanner");
    const officialLabel = document.getElementById("summaryOfficialLabel");
    const officialValue = document.getElementById("summaryOfficialValue");
    const storeDiscountRow = document.getElementById("summaryStoreDiscountRow");
    const storeDiscountLabel = document.getElementById("summaryStoreDiscountLabel");
    const storeDiscountValue = document.getElementById("summaryStoreDiscountValue");
    const discountRow = document.getElementById("summaryDiscountRow");
    const savingsNote = document.getElementById("summaryTotalSavingsNote");

    if (officialLabel) {
      officialLabel.textContent =
        storeDiscount > 0
          ? isId
            ? "Harga Asli The Hive"
            : "Official Hive Price"
          : isId
          ? "Harga Item"
          : "Item Price";
    }
    if (officialValue) {
      officialValue.textContent = formatServerMoney(
        storeDiscount > 0 ? officialTotalDisplay : storePriceDisplay,
        cur
      );
      officialValue.className =
        storeDiscount > 0
          ? "font-mono text-slate-400 line-through"
          : "font-mono text-slate-200";
    }

    if (storeDiscountRow && storeDiscountLabel && storeDiscountValue) {
      if (storeDiscount > 0) {
        storeDiscountRow.classList.remove("hidden");
        storeDiscountRow.classList.add("flex");
        storeDiscountLabel.textContent = isId
          ? `Diskon Zwush Store (-${storeDiscountPct}%)`
          : `Zwush Store Discount (-${storeDiscountPct}%)`;
        storeDiscountValue.textContent = `- ${formatServerMoney(storeDiscount, cur)}`;
      } else {
        storeDiscountRow.classList.add("hidden");
        storeDiscountRow.classList.remove("flex");
      }
    }

    if (appliedVoucher && voucherDiscountIdr > 0) {
      if (clearBtn) clearBtn.classList.remove("hidden");
      if (activeBanner) {
        activeBanner.classList.remove("hidden");
        document.getElementById("activeVoucherLabel").textContent = `${appliedVoucher.code} (-${formatIdrExact(voucherDiscountIdr)})`;
      }
      if (discountRow) {
        discountRow.classList.remove("hidden");
        discountRow.classList.add("flex");
        document.getElementById("summaryDiscountLabel").textContent = `Voucher (${appliedVoucher.code})`;
        document.getElementById("summaryDiscountValue").textContent = `- ${formatServerMoney(
          cur === "IDR" ? voucherDiscountIdr : voucherDiscountDisplay,
          cur
        )}`;
      }
    } else {
      if (clearBtn) clearBtn.classList.add("hidden");
      if (activeBanner) activeBanner.classList.add("hidden");
      if (discountRow) {
        discountRow.classList.add("hidden");
        discountRow.classList.remove("flex");
      }
    }

    document.getElementById("summaryTotalValue").textContent = formatServerMoney(finalTotalDisplay, cur);

    if (savingsNote) {
      if (totalSavedDisplay > 0) {
        savingsNote.classList.remove("hidden");
        savingsNote.textContent = isId
          ? `Total hemat ${formatServerMoney(totalSavedDisplay, cur)} (${totalSavedPct}%)`
          : `You save ${formatServerMoney(totalSavedDisplay, cur)} (${totalSavedPct}%)`;
      } else {
        savingsNote.classList.add("hidden");
      }
    }

    const idrSubNote = document.getElementById("summaryIdrSubNote");
    if (cur !== "IDR" && idrSubNote && finalTotalIdr > 0) {
      idrSubNote.classList.remove("hidden");
      idrSubNote.textContent = `Billed ${formatIdrExact(finalTotalIdr)} via QRIS`;
    } else if (idrSubNote) {
      idrSubNote.classList.add("hidden");
    }

    const nonQrisNotice = document.getElementById("modalNonQrisNotice");
    const createBtn = document.getElementById("createQrisOrderBtn");
    const maintenanceActive = Boolean(liveMaintenance && liveMaintenance.active);
    if (nonQrisNotice && createBtn) {
      nonQrisNotice.classList.toggle("hidden", activeRegion.qrisSupported);
      createBtn.disabled = !activeRegion.qrisSupported || maintenanceActive;
    }
  }

  function toggleModalItemPicker() {
    const menu = document.getElementById("modalItemPickerMenu");
    if (!menu) return;
    const willOpen = !menu.classList.contains("is-open");
    menu.classList.toggle("is-open", willOpen);
    if (willOpen) {
      renderModalPickerList("");
      const s = document.getElementById("modalPickerSearch");
      if (s) {
        s.value = "";
        s.focus();
      }
    }
  }

  function renderModalPickerList(searchTerm) {
    const listEl = document.getElementById("modalPickerList");
    if (!listEl) return;
    const q = (searchTerm || "").trim().toLowerCase();

    const pool = q
      ? catalogItems.filter((it) => (it.searchKey || it.name.toLowerCase()).includes(q))
      : catalogItems;

    listEl.innerHTML = pool
      .slice(0, 40)
      .map((it) => {
        const selected = currentModalItem && currentModalItem.id === it.id;
        const ip = it.pricing;
        const pickerPriceLabel = ip
          ? formatServerMoney(ip.storePriceDisplay, ip.currency)
          : formatIdrExact(it.price);
        return `
          <button
            type="button"
            onclick="selectModalItem('${escapeHtml(it.id)}')"
            class="zwush-list-row w-full px-3 py-2 rounded-lg flex items-center justify-between text-left transition-colors ${selected ? "bg-[#14274E] text-white font-bold" : "hover:bg-[#0C1A35] text-slate-300"}"
          >
            <span class="truncate"><span class="font-mono text-[10px] text-slate-400 mr-1.5">${escapeHtml(it.num)}</span>${escapeHtml(it.name)}</span>
            <span class="font-mono text-[11px] text-emerald-400 shrink-0 ml-2">${pickerPriceLabel}</span>
          </button>
        `;
      })
      .join("");
  }

  function selectModalItem(itemId) {
    const menu = document.getElementById("modalItemPickerMenu");
    if (menu) menu.classList.remove("is-open");

    const found = catalogItems.find((i) => i.id === itemId);
    if (!found) return;
    currentModalItem = { ...found };
    const foundPricing = found.pricing;
    const foundMetaPrice = foundPricing
      ? formatServerMoney(foundPricing.storePriceDisplay, foundPricing.currency)
      : formatIdrExact(found.price);
    document.getElementById("modalNumBadge").textContent = found.num;
    document.getElementById("modalSelectedItemName").textContent = found.name;
    document.getElementById("modalSelectedItemMeta").textContent = `${found.coins} • ${foundMetaPrice}`;
    updateModalPriceSummary();
    if (appliedVoucher && appliedVoucher.itemName !== found.name) {
      applyVoucherCode({ silent: true });
    }
  }

  function openCheckoutModal(itemId) {
    if (catalogItems.length === 0) return;
    const found = catalogItems.find((i) => i.id === itemId) || catalogItems[0];
    if (!found) return;
    currentModalItem = { ...found };
    clearAppliedVoucherState(Boolean(appliedVoucher));

    const foundPricing = found.pricing;
    const foundMetaPrice = foundPricing
      ? formatServerMoney(foundPricing.storePriceDisplay, foundPricing.currency)
      : formatIdrExact(found.price);
    document.getElementById("modalNumBadge").textContent = found.num;
    document.getElementById("modalSelectedItemName").textContent = found.name;
    document.getElementById("modalSelectedItemMeta").textContent = `${found.coins} • ${foundMetaPrice}`;
    document.getElementById("modalFormError").classList.add("hidden");

    const gtInput = document.getElementById("modalGamertag");
    if (gtInput && savedPlayerGamertag) {
      gtInput.value = savedPlayerGamertag;
    }

    updateModalPriceSummary();
    showCheckoutStep(1);
    openAnimatedModal("checkoutModal");
  }

  function showCheckoutStep(step) {
    const s1 = document.getElementById("checkoutStep1");
    const s2 = document.getElementById("checkoutStep2");
    const s3 = document.getElementById("checkoutStep3");
    if (s1) s1.classList.toggle("hidden", step !== 1);
    if (s2) s2.classList.toggle("hidden", step !== 2);
    if (s3) s3.classList.toggle("hidden", step !== 3);
    const activeStep = step === 1 ? s1 : step === 2 ? s2 : s3;
    replayAnimation(activeStep, "zwush-step-enter");
  }

  function closeCheckoutModal() {
    if (pollIntervalId) clearInterval(pollIntervalId);
    if (countdownIntervalId) clearInterval(countdownIntervalId);
    clearAppliedVoucherState(true);
    closeAnimatedModal("checkoutModal");
  }

  async function cancelActiveOrderAndBack() {
    const isId = isIdLang();
    if (currentOrderData && currentOrderData.access_token) {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(currentOrderData.order_id)}/cancel`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Order-Token": currentOrderData.access_token,
          },
          body: JSON.stringify({ reason: "Cancelled by web buyer" }),
        });

        if (res.status === 400) {
          const errData = await res.json().catch(() => ({}));
          showQrisFeedback(
            errData.message ||
              (isId
                ? "Pesanan ini sudah dibayar/diproses dan tidak dapat dibatalkan."
                : "This order was already paid/processed and cannot be cancelled."),
            "red"
          );
          await checkPaymentOnce(false);
          return;
        }
      } catch {}
    }

    const cancelledOrder = currentOrderData ? { ...currentOrderData } : null;

    if (pollIntervalId) clearInterval(pollIntervalId);
    if (countdownIntervalId) clearInterval(countdownIntervalId);

    if (cancelledOrder && cancelledOrder.order_id) {
      saveOrderToLocalHistory({
        ...cancelledOrder,
        status: "CANCELLED",
      });
    }

    clearPersistedActiveOrder();
    syncOrderUrlParam(null);

    if (cancelledOrder?.parent_order_id) {
      let parentOrd = null;
      try {
        const localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
        parentOrd = localOrders.find((o) => o && o.order_id === cancelledOrder.parent_order_id) || null;
      } catch {}
      if (parentOrd && parentOrd.access_token) {
        syncOrderUrlParam(parentOrd.order_id);
        void resumeOrderIfAvailable();
        return;
      }
    }

    if (!currentModalItem) {
      const matched = cancelledOrder?.item_name
        ? catalogItems.find(
            (it) => it.name.toLowerCase() === String(cancelledOrder.item_name).toLowerCase()
          )
        : null;
      if (matched) {
        openCheckoutModal(matched.id);
        return;
      }
      closeCheckoutModal();
      return;
    }

    showCheckoutStep(1);
  }

  function finishAndResetModal() {
    syncOrderUrlParam(null);
    closeCheckoutModal();
  }

  // =========================================================================
  // PERSISTENCE & PLAIN-TEXT RECEIPT HELPERS
  // =========================================================================
  function persistActiveOrder(order) {
    try {
      localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(order));
    } catch {}
    renderActiveOrderBar();
  }

  function clearPersistedActiveOrder() {
    try {
      localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
    } catch {}
    renderActiveOrderBar();
  }

  function syncOrderUrlParam(orderId) {
    try {
      const url = new URL(window.location.href);
      if (orderId) {
        url.searchParams.set("order", orderId);
      } else {
        url.searchParams.delete("order");
      }
      window.history.replaceState({}, "", url.toString());
    } catch {}
  }

  function renderActiveOrderBar() {
    const bar = document.getElementById("activeOrderBar");
    const dot = document.getElementById("activeOrderBarDot");
    const textEl = document.getElementById("activeOrderBarText");
    const btnEl = document.getElementById("activeOrderBarOpenBtn");
    if (!bar) return;

    const checkoutModal = document.getElementById("checkoutModal");
    if (checkoutModal && checkoutModal.dataset.modalActive === "1") {
      bar.classList.add("hidden");
      return;
    }

    let activeOrd = null;
    try {
      const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (raw) activeOrd = JSON.parse(raw);
    } catch {}

    if (!activeOrd || !activeOrd.order_id) {
      bar.classList.add("hidden");
      return;
    }

    const st = String(activeOrd.status || "PENDING_PAYMENT").toUpperCase();
    const terminalResolved = ["SUCCESS", "DELIVERED", "PAID", "EXPIRED", "CANCELLED", "EXCHANGED"].includes(st);
    const pendingExpired =
      st === "PENDING_PAYMENT" &&
      activeOrd.expired_at &&
      new Date(activeOrd.expired_at).getTime() <= Date.now();
    if (terminalResolved || pendingExpired) {
      bar.classList.add("hidden");
      return;
    }

    const isId = isIdLang();
    const meta = getHistoryStatusMeta(st === "BUNDLE_PARTIAL_FAILED" ? "FAILED" : st, isId);
    if (dot) {
      dot.className =
        st === "FAILED" || st === "BUNDLE_PARTIAL_FAILED"
          ? "w-2 h-2 rounded-full bg-red-400 animate-pulse shrink-0"
          : st === "INSUFFICIENT_TOKENS"
          ? "w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"
          : "w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0";
    }
    if (textEl) {
      textEl.innerHTML = `<span class="font-mono font-bold text-white">${escapeHtml(activeOrd.order_id)}</span> <span class="text-slate-400">•</span> <span>${escapeHtml(activeOrd.item_name || "-")}</span> <span class="text-slate-400">•</span> <span class="font-mono text-[11px] font-bold text-sky-300">${escapeHtml(meta.label)}</span>`;
    }
    if (btnEl) {
      btnEl.textContent = isId ? "Buka Pesanan →" : "Open Order →";
    }
    bar.classList.remove("hidden");
  }

  function reopenActiveOrderModal() {
    let activeOrd = null;
    try {
      const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (raw) activeOrd = JSON.parse(raw);
    } catch {}
    if (activeOrd && activeOrd.order_id) {
      syncOrderUrlParam(activeOrd.order_id);
    }
    void resumeOrderIfAvailable();
  }

  function saveOrderToLocalHistory(order) {
    if (!order || !order.order_id) return;
    try {
      const existing = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
      const prev = existing.find((o) => o && o.order_id === order.order_id) || null;
      const mergedPrevGts = [];
      const pushGt = (gt) => {
        const clean = String(gt || "").trim();
        if (!clean) return;
        if (clean.toLowerCase() === String(order.gamertag || prev?.gamertag || "").trim().toLowerCase()) return;
        if (!mergedPrevGts.some((x) => x.toLowerCase() === clean.toLowerCase())) {
          mergedPrevGts.push(clean);
        }
      };
      if (Array.isArray(prev?.previous_gamertags)) prev.previous_gamertags.forEach(pushGt);
      if (Array.isArray(order.previous_gamertags)) order.previous_gamertags.forEach(pushGt);
      if (prev?.gamertag) pushGt(prev.gamertag);

      const merged = {
        ...(prev || {}),
        ...order,
        access_token: order.access_token || prev?.access_token || "",
        previous_gamertags: mergedPrevGts,
      };
      const filtered = existing.filter((o) => o && o.order_id !== order.order_id);
      filtered.unshift(merged);
      localStorage.setItem(LOCAL_HISTORY_STORAGE_KEY, JSON.stringify(filtered.slice(0, 30)));
    } catch {}
  }

  function buildPlainTextReceipt(order) {
    const isId = isIdLang();
    const dt = order.created_at ? new Date(order.created_at) : new Date();
    const dateStr = dt.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const p = order?.pricing || null;
    const totalPaid = Number(p?.totalPaidIdr ?? order?.amount) || 0;
    const basePrice = Number(p?.storePriceIdr ?? order?.base_price ?? totalPaid) || totalPaid;
    const storeDiscount = Number(p?.storeDiscountIdr) || 0;
    const storeDiscountPct = Number(p?.storeDiscountPercent) || 0;
    const officialTotal = Number(p?.officialTotalIdr) || basePrice;
    const voucherDiscount = Number(p?.voucherDiscountIdr ?? order?.voucher_discount) || 0;
    const creditApplied = Number(p?.creditAppliedIdr ?? order?.credit_applied) || 0;
    const uniqueCode = Number(p?.uniqueCodeIdr ?? order?.unique_code) || 0;
    const totalSaved = Number(p?.totalSavedIdr) || 0;
    const totalSavedPct = Number(p?.totalSavedPercent) || 0;
    const bundleLines =
      Array.isArray(order.bundle_orders) && order.bundle_orders.length > 0
        ? [
            "Item Bundle  :",
            ...order.bundle_orders.map((ch) => `  - ${ch.item_name} (#${ch.order_id})`),
          ]
        : [`Item         : ${order.item_name}`];
    return [
      "=== ZWUSH STORE — BUKTI TRANSAKSI ===",
      `Order ID     : ${order.order_id}`,
      `Tanggal      : ${dateStr} WIB`,
      "Status       : BERHASIL (GIFT TERKIRIM)",
      "--------------------------------------",
      ...bundleLines,
      `Gamertag     : ${order.gamertag}`,
      order.phone_number ? `WhatsApp     : ${order.phone_number}` : null,
      storeDiscount > 0
        ? `Harga Hive   : ${formatIdrExact(officialTotal)}`
        : basePrice > 0
        ? `Harga Item   : ${formatIdrExact(basePrice)}`
        : null,
      storeDiscount > 0
        ? `Diskon Toko  : - ${formatIdrExact(storeDiscount)} (-${storeDiscountPct}%)`
        : null,
      order.voucher_code
        ? `Voucher (${order.voucher_code}): ${voucherDiscount > 0 ? `- ${formatIdrExact(voucherDiscount)}` : "Terpasang"}`
        : null,
      creditApplied > 0
        ? `Kredit Order : - ${formatIdrExact(creditApplied)}`
        : null,
      uniqueCode > 0
        ? `Kode Unik    : + ${formatIdrExact(uniqueCode)}`
        : null,
      "--------------------------------------",
      `Total Bayar  : ${formatIdrExact(totalPaid)} (QRIS)`,
      totalSaved > 0
        ? `${isId ? "Total Hemat" : "Total Saved"}  : ${formatIdrExact(totalSaved)} (${totalSavedPct}%)`
        : null,
      "--------------------------------------",
      "Dikirim otomatis via in-game Gift The Hive.",
      "Simpan Order ID ini untuk cek riwayat.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function copyTextToClipboardSafe(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(ta);
  }

  function copyReceiptText(mode) {
    if (!currentOrderData) return;
    const text = mode === "id" ? currentOrderData.order_id : buildPlainTextReceipt(currentOrderData);
    copyTextToClipboardSafe(text);
    const toast = document.getElementById("copyReceiptToast");
    if (toast) {
      toast.classList.remove("hidden");
      setTimeout(() => toast.classList.add("hidden"), 2000);
    }
  }

  function copyHistoryOrderReceipt(orderId) {
    let found = lastRenderedHistoryMap.get(orderId) || null;
    if (!found) {
      try {
        const localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
        found = localOrders.find((o) => o.order_id === orderId) || null;
      } catch {}
    }
    if (!found) return;
    copyTextToClipboardSafe(buildPlainTextReceipt(found));
    const toast = document.getElementById("historyCopyToast");
    if (toast) {
      toast.classList.remove("hidden");
      setTimeout(() => toast.classList.add("hidden"), 2000);
    }
  }

  // =========================================================================
  // QRIS IMAGE LOADING, COUNTDOWN, LIVE POLLING & ORDER CREATION
  // =========================================================================
  function clearQrBlobUrl() {
    if (activeQrBlobUrl) {
      try {
        URL.revokeObjectURL(activeQrBlobUrl);
      } catch {}
      activeQrBlobUrl = null;
    }
  }

  async function loadLiveOrderQrImage(orderObj) {
    const imgTag = document.getElementById("qrisImgTag");
    const loadingEl = document.getElementById("qrisImgLoading");
    const isId = isIdLang();
    if (!imgTag) return;

    clearQrBlobUrl();

    if (orderObj.qris_url) {
      if (loadingEl) loadingEl.classList.add("hidden");
      imgTag.src = orderObj.qris_url;
      imgTag.classList.remove("hidden");
      return;
    }

    if (!orderObj.access_token || !orderObj.order_id) {
      if (loadingEl) {
        loadingEl.textContent = isId ? "QRIS tidak tersedia" : "QRIS unavailable";
        loadingEl.classList.remove("hidden");
      }
      imgTag.classList.add("hidden");
      return;
    }

    if (loadingEl) {
      loadingEl.textContent = isId ? "Memuat QRIS..." : "Loading QRIS...";
      loadingEl.classList.remove("hidden");
    }
    imgTag.classList.add("hidden");

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderObj.order_id)}/qr.png`, {
        headers: { "X-Order-Token": orderObj.access_token },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const blob = await res.blob();
        activeQrBlobUrl = URL.createObjectURL(blob);
        imgTag.src = activeQrBlobUrl;
        imgTag.classList.remove("hidden");
        if (loadingEl) loadingEl.classList.add("hidden");
        return;
      }
    } catch {}

    if (loadingEl) {
      loadingEl.textContent = isId ? "Gagal memuat QRIS" : "Failed to load QRIS";
      loadingEl.classList.remove("hidden");
    }
  }

  function downloadQrisImage() {
    const imgTag = document.getElementById("qrisImgTag");
    if (!imgTag || imgTag.classList.contains("hidden") || !imgTag.src) return;
    const link = document.createElement("a");
    link.download = `${(currentOrderData && currentOrderData.order_id) || "QRIS-Zwush"}.png`;
    link.href = imgTag.src;
    link.click();
  }

  function startCountdown(seconds) {
    if (countdownIntervalId) clearInterval(countdownIntervalId);
    let left = Math.max(0, seconds);
    const el = document.getElementById("qrisCountdown");

    const render = () => {
      const m = String(Math.floor(left / 60)).padStart(2, "0");
      const s = String(left % 60).padStart(2, "0");
      if (el) el.textContent = `${m}:${s}`;
      if (left <= 0) {
        clearInterval(countdownIntervalId);
        clearPersistedActiveOrder();
      }
      left -= 1;
    };

    render();
    countdownIntervalId = setInterval(render, 1000);
  }

  function showQrisFeedback(msg, tone) {
    const el = document.getElementById("qrisStatusFeedback");
    if (!el) return;
    if (!msg) {
      el.textContent = "";
      el.className = "hidden text-[11px] font-medium px-2 leading-relaxed";
      return;
    }
    const toneClass =
      tone === "red"
        ? "text-red-400"
        : tone === "emerald"
        ? "text-emerald-400"
        : tone === "amber"
        ? "text-amber-300"
        : "text-sky-300";
    el.className = `text-[11px] font-medium px-2 leading-relaxed ${toneClass}`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function applyLiveOrderStatus(rawStatus, payload) {
    if (!currentOrderData) return;
    const isId = isIdLang();
    const status = String(rawStatus || currentOrderData.status || "PENDING_PAYMENT").toUpperCase();

    if (payload && typeof payload === "object") {
      currentOrderData = {
        ...currentOrderData,
        status,
        item_name: payload.itemName || payload.item_name || currentOrderData.item_name,
        gamertag: payload.gamertag || currentOrderData.gamertag,
        amount: Number(payload.totalNominal || payload.amount || currentOrderData.amount),
        original_price:
          payload.originalPrice !== undefined
            ? Number(payload.originalPrice)
            : currentOrderData.original_price,
        base_price:
          payload.basePrice !== undefined
            ? Number(payload.basePrice)
            : currentOrderData.base_price,
        unique_code:
          payload.uniqueCode !== undefined
            ? Number(payload.uniqueCode)
            : currentOrderData.unique_code,
        voucher_code:
          payload.voucherCode !== undefined
            ? payload.voucherCode || ""
            : currentOrderData.voucher_code,
        voucher_discount:
          payload.voucherDiscountNominal !== undefined
            ? Number(payload.voucherDiscountNominal)
            : currentOrderData.voucher_discount,
        credit_applied:
          payload.creditAppliedNominal !== undefined
            ? Number(payload.creditAppliedNominal)
            : currentOrderData.credit_applied,
        parent_order_id:
          payload.parentOrderId !== undefined
            ? payload.parentOrderId
            : currentOrderData.parent_order_id,
        recovery_attempts:
          payload.recoveryAttempts !== undefined
            ? Number(payload.recoveryAttempts)
            : currentOrderData.recovery_attempts,
        recovery: payload.recovery || currentOrderData.recovery || null,
        pricing: payload.pricing || currentOrderData.pricing || null,
        paid: payload.paid !== undefined ? Boolean(payload.paid) : currentOrderData.paid,
        cancelled_by:
          payload.cancelledBy !== undefined
            ? payload.cancelledBy
            : payload.cancelled_by !== undefined
            ? payload.cancelled_by
            : currentOrderData.cancelled_by ?? null,
        cancel_reason:
          payload.cancelReason !== undefined
            ? payload.cancelReason
            : payload.cancel_reason !== undefined
            ? payload.cancel_reason
            : currentOrderData.cancel_reason ?? null,
        cancelled_at:
          payload.cancelledAt !== undefined
            ? payload.cancelledAt
            : payload.cancelled_at !== undefined
            ? payload.cancelled_at
            : currentOrderData.cancelled_at ?? null,
        refund_requested_at:
          payload.refundRequestedAt !== undefined
            ? payload.refundRequestedAt
            : payload.refund_requested_at !== undefined
            ? payload.refund_requested_at
            : currentOrderData.refund_requested_at ?? null,
        refund_requested_reason:
          payload.refundRequestedReason !== undefined
            ? payload.refundRequestedReason
            : payload.refund_requested_reason !== undefined
            ? payload.refund_requested_reason
            : currentOrderData.refund_requested_reason ?? null,
        refunded_at:
          payload.refundedAt !== undefined
            ? payload.refundedAt
            : payload.refunded_at !== undefined
            ? payload.refunded_at
            : currentOrderData.refunded_at ?? null,
        refund_note:
          payload.refundNote !== undefined
            ? payload.refundNote
            : payload.refund_note !== undefined
            ? payload.refund_note
            : currentOrderData.refund_note ?? null,
        failure_reason:
          payload.failureReason !== undefined
            ? payload.failureReason
            : payload.failure_reason !== undefined
            ? payload.failure_reason
            : currentOrderData.failure_reason,
      };
    } else {
      currentOrderData.status = status;
    }

    if (currentOrderData.order_id) {
      saveOrderToLocalHistory({
        ...currentOrderData,
        status: status === "SUCCESS" || status === "DELIVERED" ? "DELIVERED" : status,
      });
    }

    if (status !== "PENDING_PAYMENT") {
      showQrisFeedback("", "sky");
    }

    if (status === "SUCCESS" || status === "DELIVERED") {
      showSuccessReceipt({ ...currentOrderData, status: "DELIVERED" });
      hydrateFromBackend().catch(() => {});
      return;
    }

    const qrWrap = document.getElementById("qrisQrCardWrap");
    const upgradeCreditBanner = document.getElementById("qrisUpgradeCreditBanner");
    const upgradeCreditVal = document.getElementById("qrisUpgradeCreditValue");
    const paidCard = document.getElementById("qrisPaidProgressCard");
    const failedCard = document.getElementById("qrisFailedCard");
    const expiredCard = document.getElementById("qrisExpiredCard");
    const buyerCancelSection = document.getElementById("buyerPaidCancelSection");
    const openBuyerCancelBtn = document.getElementById("openBuyerCancelFormBtn");
    const buyerCancelForm = document.getElementById("buyerPaidCancelForm");
    const buyerCancelErr = document.getElementById("buyerCancelError");
    const amountBlock = document.getElementById("qrisAmountBlock");
    const statusBar = document.getElementById("paymentStatusBar");
    const actionRow = document.getElementById("qrisActionButtonsRow");
    const howToPayBox = document.getElementById("qrisHowToPayBox");
    const expiryWrap = document.getElementById("qrisExpiryWrap");
    const cancelBtn = document.getElementById("cancelOrderLinkBtn");
    const supportHintWrap = document.getElementById("qrisSupportHintWrap");
    const supportHintText = document.getElementById("qrisSupportHintText");
    const statusDot = document.getElementById("paymentStatusDot");
    const statusText = document.getElementById("paymentStatusText");

    const isCurrentOrderPaid = Boolean(
      currentOrderData.paid ||
        Number(currentOrderData.credit_applied) > 0 ||
        ["QUEUED", "PROCESSING", "GIFTING", "INSUFFICIENT_TOKENS", "SUCCESS", "DELIVERED", "EXCHANGED"].includes(status)
    );
    const canBuyerCancelPaid =
      (status === "INSUFFICIENT_TOKENS" || status === "FAILED") &&
      isCurrentOrderPaid &&
      Boolean(currentOrderData.access_token);
    if (buyerCancelSection) {
      buyerCancelSection.classList.toggle("hidden", !canBuyerCancelPaid);
    }
    if (canBuyerCancelPaid) {
      if (openBuyerCancelBtn) openBuyerCancelBtn.classList.remove("hidden");
    } else {
      if (buyerCancelForm) buyerCancelForm.classList.add("hidden");
      if (buyerCancelErr) buyerCancelErr.classList.add("hidden");
    }
    const activeCreditNominal = Number(currentOrderData.credit_applied || currentOrderData.pricing?.creditAppliedIdr) || 0;
    if (upgradeCreditBanner) {
      if (status === "PENDING_PAYMENT" && activeCreditNominal > 0) {
        upgradeCreditBanner.classList.remove("hidden");
        if (upgradeCreditVal) upgradeCreditVal.textContent = `- ${formatIdrExact(activeCreditNominal)}`;
      } else {
        upgradeCreditBanner.classList.add("hidden");
      }
    }

    if (
      status === "QUEUED" ||
      status === "PROCESSING" ||
      status === "GIFTING" ||
      status === "INSUFFICIENT_TOKENS" ||
      status === "BUNDLE_PARTIAL_FAILED"
    ) {
      const bundleOrders = Array.isArray(currentOrderData.bundle_orders) ? currentOrderData.bundle_orders : null;
      const isBundlePartialFailed = status === "BUNDLE_PARTIAL_FAILED";
      const isPriorityQueue = status === "INSUFFICIENT_TOKENS";
      const isQueued = status === "QUEUED";
      if (countdownIntervalId) clearInterval(countdownIntervalId);
      if (isBundlePartialFailed && pollIntervalId) {
        clearInterval(pollIntervalId);
      }
      persistActiveOrder(currentOrderData);

      if (qrWrap) qrWrap.classList.add("hidden");
      if (expiryWrap) expiryWrap.classList.add("hidden");
      if (amountBlock) amountBlock.classList.add("hidden");
      if (statusBar) statusBar.classList.add("hidden");
      if (actionRow) actionRow.classList.add("hidden");
      if (howToPayBox) howToPayBox.classList.add("hidden");
      if (cancelBtn) cancelBtn.classList.add("hidden");
      if (supportHintWrap) supportHintWrap.classList.remove("hidden");
      if (supportHintText) {
        supportHintText.textContent = isId ? "Butuh bantuan pesanan?" : "Need help with your order?";
      }
      if (failedCard) failedCard.classList.add("hidden");
      if (expiredCard) expiredCard.classList.add("hidden");
      if (paidCard) {
        const wasHidden = paidCard.classList.contains("hidden");
        paidCard.classList.remove("hidden");
        paidCard.className = isBundlePartialFailed
          ? "p-4 sm:p-5 rounded-2xl bg-[#16150B] border border-amber-500/40 space-y-4 text-center shadow-lg"
          : "p-4 sm:p-5 rounded-2xl bg-[#071631] border border-emerald-500/35 space-y-4 text-center shadow-lg";
        if (wasHidden) replayAnimation(paidCard, "zwush-step-enter");
      }

      const paidBadgeEl = document.getElementById("qrisPaidBadge");
      const paidTitleEl = document.getElementById("qrisPaidTitle");
      const paidSubEl = document.getElementById("qrisPaidSubtitle");
      const paidStep2CircleEl = document.getElementById("qrisPaidStep2Circle");
      const paidStep2LabelEl = document.getElementById("paidStep2Label");
      const paidProgressBarEl = document.getElementById("qrisPaidProgressBar");
      const paidItemEl = document.getElementById("qrisPaidItemName");
      const paidGtEl = document.getElementById("qrisPaidTargetGt");
      const paidAmountEl = document.getElementById("qrisPaidAmountValue");
      const paidFooterEl = document.getElementById("qrisPaidFooterHint");

      if (paidItemEl) paidItemEl.textContent = currentOrderData.item_name || "-";
      if (paidGtEl) paidGtEl.textContent = currentOrderData.gamertag || "-";
      const paidDisplayNominal =
        Number(currentOrderData.amount) > 0
          ? Number(currentOrderData.amount)
          : Number(currentOrderData.credit_applied || currentOrderData.pricing?.creditAppliedIdr || 0);
      if (paidAmountEl) paidAmountEl.textContent = formatIdrExact(paidDisplayNominal);

      if (paidBadgeEl) {
        paidBadgeEl.textContent = isBundlePartialFailed
          ? isId
            ? "SEBAGIAN ITEM GAGAL"
            : "ACTION NEEDED"
          : isPriorityQueue
          ? isId
            ? "PEMBAYARAN DITERIMA"
            : "PAYMENT RECEIVED"
          : isId
          ? "PEMBAYARAN TERKONFIRMASI"
          : "PAYMENT CONFIRMED";
        paidBadgeEl.className = isBundlePartialFailed
          ? "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 font-mono text-[10px] font-bold text-amber-300 tracking-wide"
          : "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 font-mono text-[10px] font-bold text-emerald-300 tracking-wide";
      }

      if (paidStep2CircleEl) {
        if (isBundlePartialFailed) {
          paidStep2CircleEl.className =
            "w-5 h-5 rounded-full bg-amber-500 text-[#051427] font-black text-[11px] flex items-center justify-center";
          paidStep2CircleEl.textContent = "!";
        } else {
          paidStep2CircleEl.className =
            "w-5 h-5 rounded-full bg-sky-500/20 border border-sky-400/60 flex items-center justify-center";
          paidStep2CircleEl.innerHTML =
            '<span class="w-2.5 h-2.5 border-2 border-sky-300 border-t-transparent rounded-full animate-spin block"></span>';
        }
      }
      if (paidStep2LabelEl) {
        paidStep2LabelEl.textContent = isBundlePartialFailed
          ? isId
            ? "Perlu Aksi"
            : "Attention"
          : isPriorityQueue
          ? isId
            ? "Diproses"
            : "Processing"
          : isId
          ? "Dikirim"
          : "Delivering";
      }
      if (paidProgressBarEl) {
        if (paidProgressBarEl.parentElement) {
          paidProgressBarEl.parentElement.classList.toggle("hidden", isBundlePartialFailed);
        }
        paidProgressBarEl.className =
          "zwush-progress-bar bg-gradient-to-r from-emerald-400 via-sky-400 to-emerald-400";
      }

      if (paidTitleEl) {
        paidTitleEl.textContent = isBundlePartialFailed
          ? isId
            ? "Sebagian Item Perlu Perhatian"
            : "Some Bundle Items Need Attention"
          : isPriorityQueue
          ? isId
            ? "Pesanan Dalam Antrean Prioritas"
            : "Order in Priority Queue"
          : bundleOrders
          ? isId
            ? `Mengirim ${bundleOrders.length} Item Pengganti...`
            : `Delivering ${bundleOrders.length} Replacement Items...`
          : isQueued
          ? isId
            ? "Pembayaran Diterima — Masuk Antrean"
            : "Payment Received — Queued for Delivery"
          : isId
          ? "Sedang Mengirim In-Game Gift..."
          : "Delivering In-Game Gift...";
      }

      const safeGt = escapeHtml(currentOrderData.gamertag || "-");
      if (paidSubEl) {
        if (isBundlePartialFailed) {
          paidSubEl.innerHTML = isId
            ? `Item yang bertanda <strong>Terkirim</strong> sudah masuk ke akun <strong class="font-mono text-white">${safeGt}</strong>. Klik <strong>Atur Item</strong> pada item yang gagal di bawah ini.`
            : `Items marked <strong>Delivered</strong> have been sent to <strong class="font-mono text-white">${safeGt}</strong>. Click <strong>Resolve Item</strong> on any failed item below.`;
        } else if (isPriorityQueue) {
          paidSubEl.innerHTML = isId
            ? `Pembayaran kamu <strong>100% aman</strong> &amp; sudah terkonfirmasi. Sistem pengiriman sedang padat — item untuk <strong class="font-mono text-white">${safeGt}</strong> akan dikirim otomatis <strong>maksimal 1×24 jam</strong> (biasanya jauh lebih cepat).`
            : `Your payment is <strong>100% safe</strong> &amp; confirmed. Our delivery queue is busy — your item for <strong class="font-mono text-white">${safeGt}</strong> will be delivered automatically within <strong>24 hours max</strong> (usually much sooner).`;
        } else if (bundleOrders) {
          paidSubEl.innerHTML = isId
            ? `Semua item pengganti untuk <strong class="font-mono text-white">${safeGt}</strong> sedang dikirim satu per satu secara otomatis.`
            : `All replacement items for <strong class="font-mono text-white">${safeGt}</strong> are being delivered automatically.`;
        } else if (isQueued) {
          paidSubEl.innerHTML = isId
            ? `Pesanan untuk <strong class="font-mono text-white">${safeGt}</strong> sedang disiapkan untuk pengiriman otomatis ke server The Hive.`
            : `Your order for <strong class="font-mono text-white">${safeGt}</strong> is queued for automatic delivery on The Hive.`;
        } else {
          paidSubEl.innerHTML = isId
            ? `Bot sedang mengirimkan item ke akun <strong class="font-mono text-white">${safeGt}</strong> di server The Hive. Estimasi proses ±30–45 detik.`
            : `Our bot is sending your item to <strong class="font-mono text-white">${safeGt}</strong> on The Hive. Usually takes ±30–45 seconds.`;
        }
      }

      renderQrisBundleItemsList(bundleOrders, isBundlePartialFailed);

      if (paidFooterEl) {
        paidFooterEl.textContent = isBundlePartialFailed
          ? isId
            ? "Item yang sudah berhasil terkirim tidak akan dikirim ulang."
            : "Items that succeeded will not be re-sent."
          : isPriorityQueue
          ? isId
            ? "Kamu boleh menutup halaman ini dan mengecek progresnya kapan saja di menu Riwayat Akun."
            : "You can close this page and check progress anytime in Account History."
          : isId
          ? "Kamu bisa menunggu di halaman ini atau cek nanti di menu Riwayat Akun."
          : "You can wait on this screen or check back anytime in Account History.";
      }
      return;
    }

    if (status === "FAILED") {
      if (pollIntervalId) clearInterval(pollIntervalId);
      if (countdownIntervalId) clearInterval(countdownIntervalId);
      persistActiveOrder(currentOrderData);

      if (qrWrap) qrWrap.classList.add("hidden");
      if (expiryWrap) expiryWrap.classList.add("hidden");
      if (amountBlock) amountBlock.classList.add("hidden");
      if (statusBar) statusBar.classList.add("hidden");
      if (actionRow) actionRow.classList.add("hidden");
      if (howToPayBox) howToPayBox.classList.add("hidden");
      if (cancelBtn) cancelBtn.classList.add("hidden");
      if (supportHintWrap) supportHintWrap.classList.add("hidden");
      if (paidCard) paidCard.classList.add("hidden");
      if (expiredCard) expiredCard.classList.add("hidden");
      if (failedCard) {
        const wasHidden = failedCard.classList.contains("hidden");
        failedCard.classList.remove("hidden");
        if (wasHidden) replayAnimation(failedCard, "zwush-step-enter");
      }

      const failedItemEl = document.getElementById("qrisFailedItemName");
      const failedGtEl = document.getElementById("qrisFailedGamertag");
      const failedAmtEl = document.getElementById("qrisFailedAmount");
      if (failedItemEl) failedItemEl.textContent = currentOrderData.item_name || "-";
      if (failedGtEl) failedGtEl.textContent = currentOrderData.gamertag || "-";
      const failedDisplayNominal =
        Number(currentOrderData.amount) > 0
          ? Number(currentOrderData.amount)
          : Number(currentOrderData.credit_applied || currentOrderData.pricing?.creditAppliedIdr || 0);
      if (failedAmtEl) failedAmtEl.textContent = formatIdrExact(failedDisplayNominal);

      const rawReason = currentOrderData.failure_reason || "";
      const reasonLower = String(rawReason).toLowerCase();
      const rec = currentOrderData.recovery || {};
      const failureKind =
        rec.failureKind ||
        (reasonLower.includes("can't find a player") ||
        reasonLower.includes("cant find a player") ||
        reasonLower.includes("cannot find a player") ||
        reasonLower.includes("player not found")
          ? "PLAYER_NOT_FOUND"
          : reasonLower.includes("already has") ||
            reasonLower.includes("already owns") ||
            reasonLower.includes("already owned")
          ? "ALREADY_OWNED"
          : "SYSTEM_ERROR");

      const maxRetries = Number(rec.maxGamertagRetries) || 3;
      const retriesRemaining =
        rec.gamertagRetriesRemaining !== undefined
          ? Math.max(0, Number(rec.gamertagRetriesRemaining) || 0)
          : Math.max(0, maxRetries - (Number(currentOrderData.recovery_attempts) || 0));

      const reasonEl = document.getElementById("qrisFailureReasonText");
      const friendlyDescEl = document.getElementById("qrisFailedFriendlyDesc");
      const failedTitleEl = document.getElementById("qrisFailedTitle");
      const failedStep2CircleEl = document.getElementById("failedStep2Circle");
      const failedStep2LabelEl = document.getElementById("failedStep2Label");
      const failedStepConnEl = document.getElementById("failedStepConnector");
      const ownedTabsEl = document.getElementById("alreadyOwnedActionTabs");
      const retryPanelEl = document.getElementById("retryGamertagPanel");
      const retryBadgeEl = document.getElementById("retryGamertagBadge");
      const retryErrEl = document.getElementById("retryGamertagError");
      const retrySecWaEl = document.getElementById("retrySecondaryWaLink");
      const exchangePanelEl = document.getElementById("exchangeItemPanel");
      const waBtn = document.getElementById("qrisFailedWaBtn");
      const waBtnText = document.getElementById("qrisFailedWaBtnText");

      if (retryErrEl) retryErrEl.classList.add("hidden");

      const buildRefundWaUrl = (reasonSummary) => {
        const msg = isId
          ? `Halo Admin Zwush Store, saya butuh bantuan / refund untuk pesanan yang sudah dibayar:\nOrder ID: ${currentOrderData.order_id}\nGamertag: ${currentOrderData.gamertag}\nItem: ${currentOrderData.item_name}\nNominal: ${formatIdrExact(currentOrderData.amount)}\nKendala: ${reasonSummary}`
          : `Hello Zwush Store Admin, I need help / refund for my paid order:\nOrder ID: ${currentOrderData.order_id}\nGamertag: ${currentOrderData.gamertag}\nItem: ${currentOrderData.item_name}\nAmount: ${formatIdrExact(currentOrderData.amount)}\nIssue: ${reasonSummary}`;
        return whatsappSupportNumber
          ? `https://wa.me/${whatsappSupportNumber}?text=${encodeURIComponent(msg)}`
          : "#";
      };

      const safeGt = escapeHtml(currentOrderData.gamertag || "-");
      const safeItem = escapeHtml(currentOrderData.item_name || "-");

      if (failureKind === "SYSTEM_ERROR") {
        if (failedCard) {
          failedCard.className = "p-4 sm:p-5 rounded-2xl bg-[#16150B] border border-amber-500/40 space-y-3.5 text-left shadow-lg";
        }
        if (failedStepConnEl) failedStepConnEl.className = "h-0.5 flex-1 bg-amber-400/60 rounded-full";
        if (failedStep2CircleEl) {
          failedStep2CircleEl.className = "w-5 h-5 rounded-full bg-amber-500 text-[#051427] font-black text-[11px] flex items-center justify-center";
          failedStep2CircleEl.textContent = "!";
        }
        if (failedStep2LabelEl) {
          failedStep2LabelEl.className = "font-bold text-amber-300";
          failedStep2LabelEl.textContent = isId ? "Tertunda" : "Delayed";
        }
        if (failedTitleEl) {
          failedTitleEl.className = "text-sm font-extrabold text-amber-300 flex items-center gap-1.5";
          failedTitleEl.innerHTML = isId
            ? "<span>⚠</span><span>Kendala Koneksi ke Server The Hive</span>"
            : "<span>⚠</span><span>The Hive Server Connection Issue</span>";
        }
        if (reasonEl) reasonEl.classList.add("hidden");
        if (friendlyDescEl) {
          friendlyDescEl.classList.remove("hidden");
          friendlyDescEl.innerHTML = isId
            ? "Pembayaran kamu <strong>100% aman</strong>. Terjadi gangguan sementara saat menghubungkan ke server The Hive. Tim kami sudah menerima laporan otomatis dan akan memproses ulang pesananmu (<strong>maksimal 1×24 jam</strong>), atau hubungi Admin via WhatsApp untuk bantuan cepat / refund."
            : "Your payment is <strong>100% safe</strong>. A temporary connection issue occurred with The Hive server. Our team will automatically reprocess your order within <strong>24 hours max</strong>, or contact WhatsApp Admin for immediate support / refund.";
        }
        if (ownedTabsEl) ownedTabsEl.classList.add("hidden");
        if (retryPanelEl) retryPanelEl.classList.add("hidden");
        if (exchangePanelEl) exchangePanelEl.classList.add("hidden");
        if (waBtn) {
          waBtn.classList.remove("hidden");
          waBtn.href = buildRefundWaUrl(
            isId ? "Kendala pengiriman ke server The Hive (butuh bantuan / refund)" : "The Hive delivery connection issue"
          );
        }
        if (waBtnText) {
          waBtnText.textContent = isId ? "Hubungi Admin via WhatsApp →" : "Contact Admin via WhatsApp →";
        }
        return;
      }

      // Error styling for PLAYER_NOT_FOUND & ALREADY_OWNED
      if (failedCard) {
        failedCard.className = "p-4 sm:p-5 rounded-2xl bg-[#1A0D16] border border-red-500/40 space-y-3.5 text-left shadow-lg";
      }
      if (failedStepConnEl) failedStepConnEl.className = "h-0.5 flex-1 bg-red-400/50 rounded-full";
      if (failedStep2CircleEl) {
        failedStep2CircleEl.className = "w-5 h-5 rounded-full bg-red-500 text-white font-black text-[10px] flex items-center justify-center";
        failedStep2CircleEl.textContent = "✕";
      }
      if (failedStep2LabelEl) {
        failedStep2LabelEl.className = "font-bold text-red-300";
        failedStep2LabelEl.textContent = isId ? "Gagal" : "Failed";
      }

      if (failureKind === "PLAYER_NOT_FOUND") {
        if (failedTitleEl) {
          failedTitleEl.className = "text-sm font-extrabold text-red-300 flex items-center gap-1.5";
          failedTitleEl.innerHTML = isId
            ? "<span>⚠</span><span>Pembayaran Diterima, Gamertag Tidak Ditemukan</span>"
            : "<span>⚠</span><span>Payment Received, Gamertag Not Found</span>";
        }
        if (reasonEl) {
          reasonEl.classList.remove("hidden");
          reasonEl.textContent = rawReason || `Player "${currentOrderData.gamertag}" not found`;
        }
        if (ownedTabsEl) ownedTabsEl.classList.add("hidden");
        if (exchangePanelEl) exchangePanelEl.classList.add("hidden");

        const refundUrl = buildRefundWaUrl(`Gamertag tidak ditemukan (${currentOrderData.gamertag})`);
        if (waBtn) waBtn.href = refundUrl;
        if (retrySecWaEl) retrySecWaEl.href = refundUrl;

        if (retriesRemaining > 0) {
          if (friendlyDescEl) {
            friendlyDescEl.classList.remove("hidden");
            friendlyDescEl.innerHTML = isId
              ? `Pembayaran kamu <strong>100% aman</strong>. Akun <strong class="font-mono text-white">${safeGt}</strong> tidak ditemukan di The Hive. Silakan perbaiki Gamertag di bawah untuk kirim ulang otomatis (maks. <strong>${maxRetries}×</strong>), atau ajukan refund via WhatsApp.`
              : `Your payment is <strong>100% safe</strong>. Account <strong class="font-mono text-white">${safeGt}</strong> was not found on The Hive. Correct your Gamertag below to resend automatically (up to <strong>${maxRetries}×</strong>), or request a refund via WhatsApp.`;
          }
          if (retryPanelEl) retryPanelEl.classList.remove("hidden");
          if (retryBadgeEl) {
            retryBadgeEl.textContent = isId ? `Sisa ${retriesRemaining}/${maxRetries}` : `${retriesRemaining}/${maxRetries} left`;
          }
          if (retrySecWaEl) retrySecWaEl.classList.toggle("hidden", canBuyerCancelPaid);
          if (waBtn) waBtn.classList.add("hidden");
        } else {
          if (friendlyDescEl) {
            friendlyDescEl.classList.remove("hidden");
            friendlyDescEl.innerHTML = isId
              ? `Batas ubah Gamertag (<strong>${maxRetries}×</strong>) sudah tercapai. Pembayaran kamu tetap aman — silakan ajukan refund di bawah.`
              : `Gamertag retry limit (<strong>${maxRetries}×</strong>) has been reached. Your payment is safe — please request a refund below.`;
          }
          if (retryPanelEl) retryPanelEl.classList.add("hidden");
          if (retrySecWaEl) retrySecWaEl.classList.add("hidden");
          if (canBuyerCancelPaid) {
            if (waBtn) waBtn.classList.add("hidden");
            if (openBuyerCancelBtn) openBuyerCancelBtn.classList.add("hidden");
            if (buyerCancelForm) buyerCancelForm.classList.remove("hidden");
          } else {
            if (waBtn) waBtn.classList.remove("hidden");
            if (waBtnText) {
              waBtnText.textContent = isId ? "Ajukan Refund via WhatsApp →" : "Request Refund via WhatsApp →";
            }
          }
        }
        return;
      }

      // ALREADY_OWNED -> 3 options: Ganti Gamertag | Ganti Item | Refund
      if (failedTitleEl) {
        failedTitleEl.className = "text-sm font-extrabold text-red-300 flex items-center gap-1.5";
        failedTitleEl.innerHTML = isId
          ? "<span>⚠</span><span>Pembayaran Diterima, Item Sudah Dimiliki</span>"
          : "<span>⚠</span><span>Payment Received, Item Already Owned</span>";
      }
      if (reasonEl) {
        reasonEl.classList.remove("hidden");
        reasonEl.textContent = rawReason || `${currentOrderData.gamertag} already owns ${currentOrderData.item_name}`;
      }
      if (friendlyDescEl) {
        friendlyDescEl.classList.remove("hidden");
        friendlyDescEl.innerHTML = isId
          ? `Akun <strong class="font-mono text-white">${safeGt}</strong> sudah memiliki <strong class="text-sky-300">${safeItem}</strong>. Pembayaran kamu <strong>100% aman</strong> — pilih solusi di bawah ini:`
          : `Account <strong class="font-mono text-white">${safeGt}</strong> already owns <strong class="text-sky-300">${safeItem}</strong>. Your payment is <strong>100% safe</strong> — choose an option below:`;
      }
      if (ownedTabsEl) ownedTabsEl.classList.remove("hidden");

      const tabRetryBtn = document.getElementById("tabRetryGtBtn");
      if (tabRetryBtn) {
        tabRetryBtn.classList.toggle("hidden", retriesRemaining <= 0);
      }
      const refundUrl = buildRefundWaUrl(`Item sudah dimiliki (${currentOrderData.item_name} @ ${currentOrderData.gamertag})`);
      if (waBtn) waBtn.href = refundUrl;
      if (retrySecWaEl) retrySecWaEl.href = refundUrl;
      if (retryBadgeEl) {
        retryBadgeEl.textContent = isId ? `Sisa ${retriesRemaining}/${maxRetries}` : `${retriesRemaining}/${maxRetries} left`;
      }

      if (retriesRemaining <= 0 && alreadyOwnedActiveTab === "gamertag") {
        alreadyOwnedActiveTab = "exchange";
      }
      setAlreadyOwnedTab(alreadyOwnedActiveTab);
      return;
    }

    if (status === "EXPIRED" || status === "CANCELLED" || status === "EXCHANGED" || status === "REFUNDED") {
      if (pollIntervalId) clearInterval(pollIntervalId);
      if (countdownIntervalId) clearInterval(countdownIntervalId);
      clearPersistedActiveOrder();

      if (qrWrap) qrWrap.classList.add("hidden");
      if (expiryWrap) expiryWrap.classList.add("hidden");
      if (amountBlock) amountBlock.classList.add("hidden");
      if (statusBar) statusBar.classList.add("hidden");
      if (actionRow) actionRow.classList.add("hidden");
      if (howToPayBox) howToPayBox.classList.add("hidden");
      if (cancelBtn) cancelBtn.classList.add("hidden");
      if (supportHintWrap) supportHintWrap.classList.remove("hidden");
      if (supportHintText) {
        supportHintText.textContent = isId ? "Mengalami kendala?" : "Need assistance?";
      }
      if (paidCard) paidCard.classList.add("hidden");
      if (failedCard) failedCard.classList.add("hidden");
      if (expiredCard) {
        const wasHidden = expiredCard.classList.contains("hidden");
        expiredCard.classList.remove("hidden");
        if (wasHidden) replayAnimation(expiredCard, "zwush-step-enter");
      }

      const expBadge = document.getElementById("qrisCancelledPaidBadge");
      const expTitle = document.getElementById("qrisExpiredTitle");
      const expDesc = document.getElementById("qrisExpiredDesc");
      const cancelDetailBox = document.getElementById("qrisCancelledDetailBox");
      const cancelRefundWaBtn = document.getElementById("qrisCancelledRefundWaBtn");
      const refundLoggedNoticeEl = document.getElementById("qrisRefundLoggedNotice");
      const paidPillEl = document.getElementById("qrisCancelledPaidPill");
      const refundedAtRow = document.getElementById("qrisRefundedAtRow");
      const refundedAtVal = document.getElementById("qrisRefundedAtValue");
      const refundNoteRow = document.getElementById("qrisRefundNoteRow");
      const refundNoteVal = document.getElementById("qrisRefundNoteValue");

      const isRefunded = status === "REFUNDED";
      const showPaidCancelDetails =
        isRefunded ||
        (status === "CANCELLED" && (isCurrentOrderPaid || Boolean(currentOrderData.cancelled_by)));

      if (supportHintWrap) {
        supportHintWrap.classList.toggle("hidden", showPaidCancelDetails && !isRefunded);
      }
      if (expBadge) {
        expBadge.classList.toggle("hidden", !showPaidCancelDetails);
        if (isRefunded) {
          expBadge.className =
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 font-mono text-[10px] font-bold text-emerald-300 tracking-wide";
          expBadge.textContent = isId ? "SUDAH DI-REFUND ✓" : "REFUNDED ✓";
        } else {
          expBadge.className =
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/15 border border-red-500/35 font-mono text-[10px] font-bold text-red-300 tracking-wide";
          expBadge.textContent = currentOrderData.refund_requested_at
            ? isId
              ? "DIBATALKAN • MENUNGGU REFUND"
              : "CANCELLED • REFUND REQUESTED"
            : isId
            ? "DIBATALKAN • SUDAH DIBAYAR"
            : "CANCELLED • PAID";
        }
      }
      if (expTitle) {
        expTitle.textContent = isRefunded
          ? isId
            ? "Dana Berhasil Di-refund"
            : "Order Refunded"
          : status === "EXCHANGED"
          ? isId
            ? "Pesanan Telah Ditukar"
            : "Order Exchanged"
          : status === "CANCELLED"
          ? isId
            ? "Pesanan Dibatalkan"
            : "Order Cancelled"
          : isId
          ? "Pesanan Kadaluarsa"
          : "Order Expired";
      }
      if (expDesc) {
        expDesc.textContent = isRefunded
          ? isId
            ? "Dana untuk pesanan ini telah dikembalikan oleh Admin Zwush Store."
            : "Your payment for this order has been refunded by Zwush Store Admin."
          : showPaidCancelDetails
          ? isId
            ? "Pembayaran kamu aman & tercatat. Silakan hubungi Admin WhatsApp di bawah untuk proses refund dana."
            : "Your payment is recorded safely. Contact WhatsApp Admin below to process your refund."
          : currentOrderData.failure_reason ||
            (status === "EXCHANGED"
              ? isId
                ? "Kredit pesanan ini telah dialihkan ke pesanan pengganti."
                : "This order credit has been transferred to your replacement order."
              : status === "CANCELLED"
              ? isId
                ? "Pesanan ini telah dibatalkan atau tidak lagi aktif."
                : "This order has been cancelled or is no longer active."
              : isId
              ? "Batas waktu pembayaran QRIS telah habis."
              : "QRIS payment window has expired.");
      }

      if (cancelDetailBox && cancelRefundWaBtn) {
        if (showPaidCancelDetails) {
          cancelDetailBox.classList.remove("hidden");
          cancelRefundWaBtn.classList.toggle("hidden", isRefunded);

          const byRaw = String(currentOrderData.cancelled_by || "").toUpperCase();
          const byLabel =
            byRaw === "ADMIN"
              ? isId
                ? "Admin Zwush Store"
                : "Zwush Store Admin"
              : byRaw === "BUYER"
              ? isId
                ? "Pembeli"
                : "Buyer"
              : isId
              ? "Sistem / Admin"
              : "System / Admin";
          const reasonLabel = currentOrderData.cancel_reason || currentOrderData.failure_reason || "-";
          const dateFmtOpts = {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          };
          const cancelledDateStr = currentOrderData.cancelled_at
            ? new Date(currentOrderData.cancelled_at).toLocaleString(isId ? "id-ID" : "en-US", dateFmtOpts)
            : "-";
          const refundedDateStr = currentOrderData.refunded_at
            ? new Date(currentOrderData.refunded_at).toLocaleString(isId ? "id-ID" : "en-US", dateFmtOpts)
            : "-";
          const displayPaidNominal =
            Number(currentOrderData.amount) > 0
              ? Number(currentOrderData.amount)
              : Number(currentOrderData.credit_applied || currentOrderData.pricing?.creditAppliedIdr || 0);

          const cItemEl = document.getElementById("qrisCancelledItemName");
          const cGtEl = document.getElementById("qrisCancelledGamertag");
          const cAmtEl = document.getElementById("qrisCancelledAmount");
          const cByEl = document.getElementById("qrisCancelledByValue");
          const cReasonEl = document.getElementById("qrisCancelledReasonValue");
          const cAtEl = document.getElementById("qrisCancelledAtValue");
          const cWaTextEl = document.getElementById("qrisCancelledRefundWaText");
          if (cItemEl) cItemEl.textContent = currentOrderData.item_name || "-";
          if (cGtEl) cGtEl.textContent = currentOrderData.gamertag || "-";
          if (cAmtEl) cAmtEl.textContent = formatIdrExact(displayPaidNominal);
          if (paidPillEl) paidPillEl.textContent = isRefunded ? "REFUNDED ✓" : "LUNAS ✓";
          if (cByEl) cByEl.textContent = byLabel;
          if (cReasonEl) cReasonEl.textContent = reasonLabel;
          if (cAtEl) cAtEl.textContent = cancelledDateStr;
          if (refundedAtRow) refundedAtRow.classList.toggle("hidden", !isRefunded);
          if (refundedAtVal) refundedAtVal.textContent = refundedDateStr;
          const hasRefundNote = isRefunded && Boolean(currentOrderData.refund_note);
          if (refundNoteRow) refundNoteRow.classList.toggle("hidden", !hasRefundNote);
          if (refundNoteVal) refundNoteVal.textContent = currentOrderData.refund_note || "-";

          if (refundLoggedNoticeEl) {
            const showLogged = !isRefunded && Boolean(currentOrderData.refund_requested_at);
            refundLoggedNoticeEl.classList.toggle("hidden", !showLogged);
            if (showLogged) {
              refundLoggedNoticeEl.textContent = isId
                ? "✓ Permintaan refund sudah tercatat di Admin. Klik tombol di bawah jika belum chat WhatsApp."
                : "✓ Refund request logged with Admin. Tap below if you haven't messaged WhatsApp yet.";
            }
          }

          if (!isRefunded) {
            if (cWaTextEl) {
              cWaTextEl.textContent = isId ? "Ajukan Refund via WhatsApp →" : "Request Refund via WhatsApp →";
            }
            const waRefundMsg = isId
              ? `Halo Admin Zwush Store, saya ingin mengajukan *REFUND* untuk pesanan yang dibatalkan:\nOrder ID: ${currentOrderData.order_id}\nItem: ${currentOrderData.item_name || "-"}\nGamertag: ${currentOrderData.gamertag || "-"}\nTotal QRIS: ${formatIdrExact(displayPaidNominal)}\nDibatalkan oleh: ${byLabel}\nAlasan: ${reasonLabel}`
              : `Hello Zwush Store Admin, I want to request a *REFUND* for my cancelled order:\nOrder ID: ${currentOrderData.order_id}\nItem: ${currentOrderData.item_name || "-"}\nGamertag: ${currentOrderData.gamertag || "-"}\nPaid Amount: ${formatIdrExact(displayPaidNominal)}\nCancelled by: ${byLabel}\nReason: ${reasonLabel}`;
            cancelRefundWaBtn.href = whatsappSupportNumber
              ? `https://wa.me/${whatsappSupportNumber}?text=${encodeURIComponent(waRefundMsg)}`
              : "#";
          }
        } else {
          cancelDetailBox.classList.add("hidden");
          cancelRefundWaBtn.classList.add("hidden");
          if (refundLoggedNoticeEl) refundLoggedNoticeEl.classList.add("hidden");
          if (refundedAtRow) refundedAtRow.classList.add("hidden");
          if (refundNoteRow) refundNoteRow.classList.add("hidden");
        }
      }

      if (statusDot) statusDot.className = "w-2 h-2 rounded-full bg-slate-400 shrink-0";
      if (statusText) {
        statusText.textContent = isId ? `Status pesanan: ${status}` : `Order status: ${status}`;
      }
      return;
    }

    // Default: PENDING_PAYMENT
    if (qrWrap) qrWrap.classList.remove("hidden");
    if (expiryWrap) expiryWrap.classList.remove("hidden");
    if (amountBlock) amountBlock.classList.remove("hidden");
    if (statusBar) statusBar.classList.remove("hidden");
    if (actionRow) actionRow.classList.remove("hidden");
    if (howToPayBox) howToPayBox.classList.remove("hidden");
    if (cancelBtn) cancelBtn.classList.remove("hidden");
    if (supportHintWrap) supportHintWrap.classList.remove("hidden");
    if (supportHintText) {
      supportHintText.textContent = isId ? "Mengalami kendala pembayaran?" : "Having trouble with payment?";
    }
    if (paidCard) paidCard.classList.add("hidden");
    if (failedCard) failedCard.classList.add("hidden");
    if (expiredCard) expiredCard.classList.add("hidden");
    if (statusDot) statusDot.className = "w-2 h-2 rounded-full bg-sky-400 animate-ping shrink-0";
    if (statusText) {
      statusText.textContent = isId
        ? "Menunggu Pembayaran QRIS... (Terdeteksi otomatis)"
        : `Waiting for ${activeRegion.qrNetwork.split(" (")[0]} Payment... (Auto-detected)`;
    }
  }

  function computeCompositeBundleStatus(bundleOrders) {
    if (!Array.isArray(bundleOrders) || bundleOrders.length === 0) return "GIFTING";
    const statuses = bundleOrders.map((c) => String(c.status || "QUEUED").toUpperCase());
    if (statuses.every((s) => s === "SUCCESS" || s === "DELIVERED")) return "SUCCESS";
    if (statuses.some((s) => s === "QUEUED" || s === "PROCESSING" || s === "GIFTING" || s === "INSUFFICIENT_TOKENS")) {
      return "GIFTING";
    }
    if (statuses.some((s) => s === "FAILED")) return "BUNDLE_PARTIAL_FAILED";
    return statuses[0] || "GIFTING";
  }

  function renderQrisBundleItemsList(bundleOrders, allowActions) {
    const listEl = document.getElementById("qrisBundleItemsList");
    if (!listEl) return;
    if (!Array.isArray(bundleOrders) || bundleOrders.length === 0) {
      listEl.classList.add("hidden");
      listEl.innerHTML = "";
      return;
    }
    const isId = isIdLang();
    listEl.classList.remove("hidden");
    listEl.innerHTML = bundleOrders
      .map((child) => {
        const st = String(child.status || "QUEUED").toUpperCase();
        const isDone = st === "SUCCESS" || st === "DELIVERED";
        const isFailed = st === "FAILED";
        const badgeText = isDone
          ? isId
            ? "Terkirim ✓"
            : "Delivered ✓"
          : isFailed
          ? isId
            ? "Gagal ✕"
            : "Failed ✕"
          : isId
          ? "Mengirim..."
          : "Sending...";
        const badgeCls = isDone
          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
          : isFailed
          ? "bg-red-500/15 border-red-500/35 text-red-300"
          : "bg-sky-500/15 border-sky-400/35 text-sky-300";
        return `
          <div class="rounded-xl bg-[#050D1E]/90 border ${isFailed ? "border-red-500/40" : "border-[#15284D]"} px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <div class="font-bold text-white truncate">${escapeHtml(child.item_name || "-")}</div>
              <div class="font-mono text-[10px] text-slate-400">#${escapeHtml(child.order_id)}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="px-2 py-0.5 rounded-lg border font-mono text-[10px] font-bold ${badgeCls}">${badgeText}</span>
              ${
                isFailed && allowActions
                  ? `<button type="button" onclick="openBundleChildRecovery('${escapeHtml(child.order_id)}')" class="px-2 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px] transition-colors">${isId ? "Atur Item →" : "Resolve →"}</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");
  }

  function openBundleChildRecovery(childOrderId) {
    const bundleOrders = Array.isArray(currentOrderData?.bundle_orders) ? currentOrderData.bundle_orders : [];
    const target = bundleOrders.find((c) => c.order_id === childOrderId);
    if (!target) return;
    persistActiveOrder(target);
    syncOrderUrlParam(target.order_id);
    renderQrisStep(target);
  }

  async function pollBundleOrdersOnce() {
    const bundleOrders = Array.isArray(currentOrderData?.bundle_orders) ? currentOrderData.bundle_orders : null;
    if (!bundleOrders || bundleOrders.length === 0) return;

    const updatedChildren = await Promise.all(
      bundleOrders.map(async (child) => {
        const curSt = String(child.status || "QUEUED").toUpperCase();
        if (["SUCCESS", "DELIVERED", "FAILED", "EXPIRED", "CANCELLED", "EXCHANGED"].includes(curSt)) {
          return child;
        }
        if (!child.order_id || !child.access_token) return child;
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(child.order_id)}/status`, {
            headers: { "X-Order-Token": child.access_token },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return child;
          const snap = await res.json().catch(() => ({}));
          if (!snap.status) return child;
          const nextChild = {
            ...child,
            status: String(snap.status).toUpperCase(),
            item_name: snap.itemName || child.item_name,
            gamertag: snap.gamertag || child.gamertag,
            amount: Number(snap.totalNominal ?? child.amount) || 0,
            original_price: snap.originalPrice ?? child.original_price,
            base_price: snap.basePrice ?? child.base_price,
            unique_code: snap.uniqueCode ?? child.unique_code,
            credit_applied: snap.creditAppliedNominal ?? child.credit_applied,
            recovery_attempts: snap.recoveryAttempts ?? child.recovery_attempts,
            recovery: snap.recovery || child.recovery || null,
            pricing: snap.pricing || child.pricing || null,
            failure_reason: snap.failureReason !== undefined ? snap.failureReason : child.failure_reason,
          };
          saveOrderToLocalHistory({
            ...nextChild,
            status: nextChild.status === "SUCCESS" ? "DELIVERED" : nextChild.status,
          });
          return nextChild;
        } catch {
          return child;
        }
      })
    );

    currentOrderData = {
      ...currentOrderData,
      bundle_orders: updatedChildren,
    };
    const nextComposite = computeCompositeBundleStatus(updatedChildren);
    applyLiveOrderStatus(nextComposite, null);
  }

  async function checkPaymentOnce(triggerManualVerify) {
    if (!currentOrderData) return;
    if (Array.isArray(currentOrderData.bundle_orders) && currentOrderData.bundle_orders.length > 0) {
      await pollBundleOrdersOnce();
      return;
    }
    if (!currentOrderData.access_token) return;
    const isId = isIdLang();
    const headers = { "X-Order-Token": currentOrderData.access_token || "" };
    const manualBtn = document.getElementById("manualCheckBtn");

    if (!triggerManualVerify) {
      pollTickCount += 1;
    } else {
      showQrisFeedback("", "sky");
      if (manualBtn) {
        manualBtn.disabled = true;
        manualBtn.textContent = isId ? "Mengecek..." : "Checking...";
      }
    }

    try {
      const shouldVerifyInPoll =
        !triggerManualVerify &&
        (currentOrderData.status || "PENDING_PAYMENT").toUpperCase() === "PENDING_PAYMENT" &&
        pollTickCount % 10 === 0;

      const endpoint = triggerManualVerify
        ? `/api/orders/${encodeURIComponent(currentOrderData.order_id)}/check-payment`
        : `/api/orders/${encodeURIComponent(currentOrderData.order_id)}/status${shouldVerifyInPoll ? "?verify=true" : ""}`;

      const res = await fetch(endpoint, {
        method: triggerManualVerify ? "POST" : "GET",
        headers,
      });

      if (res.status === 404) {
        const expiresAtMs = currentOrderData?.expires_at ? new Date(currentOrderData.expires_at).getTime() : 0;
        const wasExpired = Number.isFinite(expiresAtMs) && expiresAtMs > 0 && Date.now() >= expiresAtMs;
        applyLiveOrderStatus(wasExpired ? "EXPIRED" : "CANCELLED", {
          failureReason: wasExpired
            ? (isId ? "Waktu pembayaran QRIS telah habis." : "QRIS payment window has expired.")
            : (isId ? "Pesanan tidak ditemukan atau sudah dibatalkan." : "Order not found or already cancelled."),
        });
        return;
      }

      if (res.status === 429) {
        const errData = await res.json().catch(() => ({}));
        const sec = errData.remainingSeconds || 15;
        if (triggerManualVerify) {
          showQrisFeedback(
            isId
              ? `Mohon tunggu ${sec} detik sebelum mengecek status pembayaran lagi.`
              : `Please wait ${sec}s before checking payment status again.`,
            "amber"
          );
        }
        // Always still sync passive status in case webhook already updated DB
        const passiveRes = await fetch(`/api/orders/${encodeURIComponent(currentOrderData.order_id)}/status`, { headers });
        if (passiveRes.ok) {
          const passiveData = await passiveRes.json().catch(() => ({}));
          if (passiveData.status) {
            applyLiveOrderStatus(passiveData.status, passiveData);
          }
        }
        return;
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.order && data.order.status) {
          applyLiveOrderStatus(data.order.status, data.order);
        } else if (triggerManualVerify) {
          const rawMsg = typeof data.message === "string" ? data.message : "";
          const leaksInternal =
            data.code === "GOBIZ_ERROR" ||
            /(gobiz|mutasi|macrodroid|gopay|merchant|timeout|fetch)/i.test(rawMsg);
          const safeMsg = leaksInternal
            ? isId
              ? "Sistem verifikasi pembayaran sedang sibuk. Pembayaran kamu tetap dipantau otomatis, coba klik Cek Status lagi sebentar lagi."
              : "Payment verification is temporarily busy. Your payment is still monitored automatically — please tap Check Status again shortly."
            : rawMsg || (isId ? "Gagal mengecek status pembayaran." : "Failed to check payment status.");
          showQrisFeedback(safeMsg, "red");
        }
        return;
      }

      const derivedStatus = (
        data.status ||
        (data.order && data.order.status) ||
        (data.verified ? "QUEUED" : currentOrderData.status || "PENDING_PAYMENT")
      ).toUpperCase();

      const mergedPayload = data.order && typeof data.order === "object" ? { ...data, ...data.order } : data;
      applyLiveOrderStatus(derivedStatus, mergedPayload);

      if (triggerManualVerify && derivedStatus === "PENDING_PAYMENT" && data.verified === false) {
        showQrisFeedback(
          isId
            ? "Pembayaran belum terdeteksi. Jika baru saja transfer, tunggu 15–30 detik lalu klik Cek Status lagi dan pastikan nominal transfer pas sampai 3 digit terakhir."
            : "Payment not detected yet. If you just paid, please wait 15–30 seconds and tap Check Status again — make sure the amount matches down to the last 3 digits.",
          "amber"
        );
      }
    } catch {
      if (triggerManualVerify) {
        showQrisFeedback(
          isId ? "Koneksi bermasalah saat mengecek status pesanan." : "Network error while checking order status.",
          "red"
        );
      }
    } finally {
      if (triggerManualVerify && manualBtn) {
        manualBtn.disabled = false;
        manualBtn.textContent = isId ? "Cek Status" : "Check Status";
      }
    }
  }

  function startPaymentPolling() {
    if (pollIntervalId) clearInterval(pollIntervalId);
    if (Array.isArray(currentOrderData?.bundle_orders) && currentOrderData.bundle_orders.length > 0) {
      const composite = computeCompositeBundleStatus(currentOrderData.bundle_orders);
      if (["SUCCESS", "DELIVERED", "BUNDLE_PARTIAL_FAILED"].includes(composite)) return;
      pollTickCount = 0;
      pollIntervalId = setInterval(() => {
        checkPaymentOnce(false);
      }, 3000);
      return;
    }
    if (!currentOrderData || !currentOrderData.access_token) return;
    const st = (currentOrderData.status || "PENDING_PAYMENT").toUpperCase();
    if (["SUCCESS", "DELIVERED", "FAILED", "EXPIRED", "CANCELLED", "EXCHANGED"].includes(st)) return;
    pollTickCount = 0;
    pollIntervalId = setInterval(() => {
      checkPaymentOnce(false);
    }, 3000);
  }

  function showSuccessReceipt(order) {
    if (pollIntervalId) clearInterval(pollIntervalId);
    if (countdownIntervalId) clearInterval(countdownIntervalId);
    clearPersistedActiveOrder();

    const completedOrder = {
      ...order,
      status: "DELIVERED",
      created_at: order.created_at || new Date().toISOString(),
    };
    currentOrderData = completedOrder;
    saveOrderToLocalHistory(completedOrder);

    const isId = isIdLang();
    const dt = new Date(completedOrder.created_at);
    const dateStr = dt.toLocaleString(isId ? "id-ID" : "en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    document.getElementById("receiptOrderId").textContent = completedOrder.order_id;
    const dateValEl = document.getElementById("receiptDateValue");
    if (dateValEl) dateValEl.textContent = isId ? `${dateStr} WIB` : dateStr;
    document.getElementById("receiptItemName").textContent = completedOrder.item_name;
    document.getElementById("receiptGamertag").textContent = completedOrder.gamertag;

    const receiptWaRow = document.getElementById("receiptWaRow");
    if (completedOrder.phone_number) {
      receiptWaRow.classList.remove("hidden");
      document.getElementById("receiptWaNumber").textContent = completedOrder.phone_number;
    } else {
      receiptWaRow.classList.add("hidden");
    }

    const receiptBundleWrap = document.getElementById("receiptBundleItemsWrap");
    if (receiptBundleWrap) {
      if (Array.isArray(completedOrder.bundle_orders) && completedOrder.bundle_orders.length > 0) {
        receiptBundleWrap.classList.remove("hidden");
        receiptBundleWrap.innerHTML = completedOrder.bundle_orders
          .map(
            (ch) => `
            <div class="flex items-center justify-between gap-2 text-[11px]">
              <span class="text-slate-200 font-semibold truncate">• ${escapeHtml(ch.item_name || "-")}</span>
              <span class="font-mono text-slate-400 shrink-0">#${escapeHtml(ch.order_id)}</span>
            </div>
          `
          )
          .join("");
      } else {
        receiptBundleWrap.classList.add("hidden");
        receiptBundleWrap.innerHTML = "";
      }
    }

    const p = completedOrder?.pricing || null;
    const totalPaid = Number(p?.totalPaidIdr ?? completedOrder?.amount) || 0;
    const basePrice = Number(p?.storePriceIdr ?? completedOrder?.base_price ?? totalPaid) || totalPaid;
    const storeDiscount = Number(p?.storeDiscountIdr) || 0;
    const storeDiscountPct = Number(p?.storeDiscountPercent) || 0;
    const officialTotal = Number(p?.officialTotalIdr) || basePrice;
    const voucherDiscount = Number(p?.voucherDiscountIdr ?? completedOrder?.voucher_discount) || 0;
    const creditApplied = Number(p?.creditAppliedIdr ?? completedOrder?.credit_applied) || 0;
    const uniqueCode = Number(p?.uniqueCodeIdr ?? completedOrder?.unique_code) || 0;
    const totalSaved = Number(p?.totalSavedIdr) || 0;
    const totalSavedPct = Number(p?.totalSavedPercent) || 0;

    const officialLabelEl = document.getElementById("receiptOfficialLabel");
    const officialValueEl = document.getElementById("receiptOfficialValue");
    const storeDiscRow = document.getElementById("receiptStoreDiscountRow");
    const storeDiscLabelEl = document.getElementById("receiptStoreDiscountLabel");
    const storeDiscValueEl = document.getElementById("receiptStoreDiscountValue");
    const receiptVoucherRow = document.getElementById("receiptVoucherRow");
    const receiptVoucherLabel = document.getElementById("receiptVoucherLabel");
    const receiptVoucherCode = document.getElementById("receiptVoucherCode");
    const receiptCreditRow = document.getElementById("receiptCreditRow");
    const receiptCreditValue = document.getElementById("receiptCreditValue");
    const uniqueCodeRow = document.getElementById("receiptUniqueCodeRow");
    const uniqueCodeValue = document.getElementById("receiptUniqueCodeValue");
    const receiptSavingsNote = document.getElementById("receiptSavingsNote");

    if (officialLabelEl) {
      officialLabelEl.textContent =
        storeDiscount > 0
          ? isId
            ? "Harga Asli The Hive"
            : "Official Hive Price"
          : isId
          ? "Harga Item"
          : "Item Price";
    }
    if (officialValueEl) {
      officialValueEl.textContent = formatIdrExact(
        storeDiscount > 0 ? officialTotal : basePrice
      );
      officialValueEl.className =
        storeDiscount > 0
          ? "font-mono text-slate-400 line-through"
          : "font-mono text-slate-200";
    }

    if (storeDiscRow && storeDiscLabelEl && storeDiscValueEl) {
      if (storeDiscount > 0) {
        storeDiscRow.classList.remove("hidden");
        storeDiscRow.classList.add("flex");
        storeDiscLabelEl.textContent = isId
          ? `Diskon Zwush Store (-${storeDiscountPct}%)`
          : `Zwush Store Discount (-${storeDiscountPct}%)`;
        storeDiscValueEl.textContent = `- ${formatIdrExact(storeDiscount)}`;
      } else {
        storeDiscRow.classList.add("hidden");
        storeDiscRow.classList.remove("flex");
      }
    }

    if (receiptVoucherRow && receiptVoucherLabel && receiptVoucherCode) {
      if (completedOrder.voucher_code) {
        receiptVoucherRow.classList.remove("hidden");
        receiptVoucherRow.classList.add("flex");
        receiptVoucherLabel.textContent = `Voucher (${completedOrder.voucher_code})`;
        receiptVoucherCode.textContent =
          voucherDiscount > 0
            ? `- ${formatIdrExact(voucherDiscount)}`
            : isId
            ? "Terpasang"
            : "Applied";
      } else {
        receiptVoucherRow.classList.add("hidden");
        receiptVoucherRow.classList.remove("flex");
      }
    }

    if (receiptCreditRow && receiptCreditValue) {
      if (creditApplied > 0) {
        receiptCreditRow.classList.remove("hidden");
        receiptCreditRow.classList.add("flex");
        receiptCreditValue.textContent = `- ${formatIdrExact(creditApplied)}`;
      } else {
        receiptCreditRow.classList.add("hidden");
        receiptCreditRow.classList.remove("flex");
      }
    }

    if (uniqueCodeRow && uniqueCodeValue) {
      if (uniqueCode > 0) {
        uniqueCodeRow.classList.remove("hidden");
        uniqueCodeRow.classList.add("flex");
        uniqueCodeValue.textContent = `+ ${formatIdrExact(uniqueCode)}`;
      } else {
        uniqueCodeRow.classList.add("hidden");
        uniqueCodeRow.classList.remove("flex");
      }
    }

    document.getElementById("receiptAmount").textContent = formatIdrExact(totalPaid);
    if (receiptSavingsNote) {
      if (totalSaved > 0) {
        receiptSavingsNote.classList.remove("hidden");
        receiptSavingsNote.textContent = isId
          ? `Total hemat ${formatIdrExact(totalSaved)} (${totalSavedPct}%)`
          : `You save ${formatIdrExact(totalSaved)} (${totalSavedPct}%)`;
      } else {
        receiptSavingsNote.classList.add("hidden");
      }
    }

    const preEl = document.getElementById("receiptTextPre");
    if (preEl) {
      preEl.textContent = buildPlainTextReceipt(completedOrder);
    }
    const receiptDetails = document.getElementById("receiptTextDetails");
    if (receiptDetails) {
      receiptDetails.open = false;
    }

    showCheckoutStep(3);
    syncBodyScrollLock();
  }

  function syncQrisSupportLink(orderObj = currentOrderData) {
    const linkEl = document.getElementById("qrisSupportWaLink");
    if (!linkEl) return;
    if (!whatsappSupportNumber) {
      linkEl.href = "#";
      return;
    }
    if (!orderObj || !orderObj.order_id) {
      linkEl.href = `https://wa.me/${whatsappSupportNumber}`;
      return;
    }
    const isId = isIdLang();
    const msg = isId
      ? `Halo Admin Zwush Store, saya mengalami kendala pembayaran untuk pesanan:\nOrder ID: ${orderObj.order_id}\nItem: ${orderObj.item_name || "-"}\nGamertag: ${orderObj.gamertag || "-"}\nNominal: ${formatIdrExact(orderObj.amount)}`
      : `Hello Zwush Store Admin, I need help with payment for my order:\nOrder ID: ${orderObj.order_id}\nItem: ${orderObj.item_name || "-"}\nGamertag: ${orderObj.gamertag || "-"}\nAmount: ${formatIdrExact(orderObj.amount)}`;
    linkEl.href = `https://wa.me/${whatsappSupportNumber}?text=${encodeURIComponent(msg)}`;
  }

  function renderQrisStep(orderObj) {
    currentOrderData = orderObj;
    exchangeOptionsList = [];
    selectedExchangeItem = null;
    exchangeSubMode = "bundle";
    selectedBundleItemNames = [];
    exchangeBundleSummary = null;
    exchangeCreditIdr = 0;
    exchangeOptionsOrderId = "";
    exchangeOptionsReqSeq += 1;
    exchangeListLimit = 40;
    if (exchangeSearchDebounceTimer) clearTimeout(exchangeSearchDebounceTimer);
    if (exchangeBundleSyncTimer) clearTimeout(exchangeBundleSyncTimer);
    exchangeBundleSyncing = false;
    alreadyOwnedActiveTab = "exchange";
    const retryInput = document.getElementById("retryGamertagInput");
    if (retryInput) retryInput.value = "";
    const exSearch = document.getElementById("exchangeItemSearch");
    if (exSearch) exSearch.value = "";
    const buyerCancelFormEl = document.getElementById("buyerPaidCancelForm");
    if (buyerCancelFormEl) buyerCancelFormEl.classList.add("hidden");
    const buyerCancelSectionEl = document.getElementById("buyerPaidCancelSection");
    if (buyerCancelSectionEl) buyerCancelSectionEl.classList.add("hidden");
    const buyerCancelInputEl = document.getElementById("buyerCancelReasonInput");
    if (buyerCancelInputEl) buyerCancelInputEl.value = "";
    const buyerCancelErrEl = document.getElementById("buyerCancelError");
    if (buyerCancelErrEl) buyerCancelErrEl.classList.add("hidden");
    const forfeitCb = document.getElementById("exchangeForfeitCheckbox");
    if (forfeitCb) forfeitCb.checked = false;
    const bundleChips = document.getElementById("exchangeBundleChips");
    if (bundleChips) {
      bundleChips.classList.add("hidden");
      bundleChips.innerHTML = "";
    }
    const bundleListEl = document.getElementById("qrisBundleItemsList");
    if (bundleListEl) {
      bundleListEl.classList.add("hidden");
      bundleListEl.innerHTML = "";
    }
    const exConfirm = document.getElementById("exchangeConfirmBar");
    if (exConfirm) exConfirm.classList.add("hidden");
    showQrisFeedback("", "sky");
    const howToPayBox = document.getElementById("qrisHowToPayBox");
    if (howToPayBox) howToPayBox.open = false;
    syncQrisSupportLink(orderObj);
    document.getElementById("modalNumBadge").textContent = orderObj.num_badge || "QRIS";
    document.getElementById("qrisOrderId").textContent = orderObj.order_id;
    document.getElementById("qrisGamertagLabel").textContent = orderObj.gamertag || "-";
    document.getElementById("qrisAmountDisplay").textContent = formatIdrExact(orderObj.amount);

    const localEstEl = document.getElementById("qrisLocalEstDisplay");
    const op = orderObj.pricing;
    if (op && op.billingCurrency && op.billingCurrency !== "IDR" && op.totalPaidDisplay > 0 && localEstEl) {
      localEstEl.classList.remove("hidden");
      localEstEl.textContent = `Est. ${formatServerMoney(op.totalPaidDisplay, op.billingCurrency, true)} (${op.billingCurrency})`;
    } else if (localEstEl) {
      localEstEl.classList.add("hidden");
    }

    loadLiveOrderQrImage(orderObj);

    const remainingSec = orderObj.expired_at
      ? Math.max(0, Math.floor((new Date(orderObj.expired_at).getTime() - Date.now()) / 1000))
      : 900;

    showCheckoutStep(2);
    openAnimatedModal("checkoutModal");

    const st = (orderObj.status || "PENDING_PAYMENT").toUpperCase();
    applyLiveOrderStatus(st, orderObj);

    if (st === "PENDING_PAYMENT") {
      startCountdown(remainingSec);
    }
    startPaymentPolling();
  }

  function validateCheckoutStep1Form() {
    const isId = isIdLang();
    const errorBox = document.getElementById("modalFormError");
    if (errorBox) errorBox.classList.add("hidden");

    if (!activeRegion.qrisSupported) {
      if (errorBox) {
        errorBox.textContent = isId
          ? "Wilayah saat ini belum mendukung pembayaran QRIS otomatis."
          : "Your selected region does not currently support automated QRIS payments.";
        errorBox.classList.remove("hidden");
      }
      return null;
    }

    if (liveMaintenance && liveMaintenance.active) {
      if (errorBox) {
        errorBox.textContent = isId
          ? "Toko sedang melakukan pembaruan katalog & harga otomatis. Silakan coba lagi sebentar."
          : "Store is running scheduled catalog sync. Please try again in a moment.";
        errorBox.classList.remove("hidden");
      }
      return null;
    }

    if (!currentModalItem) return null;

    const gtInput = document.getElementById("modalGamertag");
    const gamertag = (gtInput ? gtInput.value : "").trim();
    const waInput = document.getElementById("modalWhatsappInput");
    const rawWa = (waInput ? waInput.value : "").trim();
    const normalizedWa = rawWa ? normalizeWhatsappNumber(rawWa) : "";

    if (!gamertag || gamertag.length < 3 || gamertag.length > 16) {
      if (errorBox) {
        errorBox.textContent = isId
          ? "Mohon masukkan Username / Gamertag Minecraft Bedrock (3–16 karakter)."
          : "Please enter a valid Minecraft Bedrock Username / Gamertag (3–16 characters).";
        errorBox.classList.remove("hidden");
      }
      if (gtInput) gtInput.focus();
      return null;
    }

    return { gamertag, normalizedWa, errorBox };
  }

  function openGamertagConfirmModal() {
    const valid = validateCheckoutStep1Form();
    if (!valid || !currentModalItem) return;

    const isId = isIdLang();
    const p = getActiveCheckoutPricing();
    const cur = p?.currency || currentModalItem.currency || activeRegion.currency || "IDR";
    const finalTotalDisplay = Number(p?.finalPriceDisplay ?? currentModalItem.price) || 0;

    const gtEl = document.getElementById("gtConfirmGamertagValue");
    const itemEl = document.getElementById("gtConfirmItemName");
    const totalEl = document.getElementById("gtConfirmTotalValue");
    const confirmBtn = document.getElementById("confirmCreateQrisBtn");

    if (gtEl) gtEl.textContent = valid.gamertag;
    if (itemEl) itemEl.textContent = currentModalItem.name;
    if (totalEl) totalEl.textContent = formatServerMoney(finalTotalDisplay, cur);
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = isId ? "Sudah Benar, Buat QRIS →" : "Confirm & Generate QRIS →";
    }

    openAnimatedModal("gamertagConfirmModal");
  }

  function closeGamertagConfirmModal(focusInput) {
    closeAnimatedModal("gamertagConfirmModal");
    if (focusInput) {
      setTimeout(() => {
        const gtInput = document.getElementById("modalGamertag");
        if (gtInput) gtInput.focus();
      }, 80);
    }
  }

  async function confirmAndCreateQrisOrder() {
    const isId = isIdLang();
    const confirmBtn = document.getElementById("confirmCreateQrisBtn");
    const origText = isId ? "Sudah Benar, Buat QRIS →" : "Confirm & Generate QRIS →";
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = isId ? "Membuat Tagihan QRIS..." : "Creating QRIS Invoice...";
    }
    try {
      await createQrisOrder();
    } finally {
      closeAnimatedModal("gamertagConfirmModal");
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = origText;
      }
    }
  }

  async function createQrisOrder() {
    const isId = isIdLang();
    const valid = validateCheckoutStep1Form();
    if (!valid || !currentModalItem) return;

    const { gamertag, normalizedWa, errorBox } = valid;
    const effectiveItemName = currentModalItem.name;

    savedPlayerGamertag = gamertag;
    try {
      localStorage.setItem(SAVED_GAMERTAG_STORAGE_KEY, gamertag);
      sessionStorage.removeItem(GAMERTAG_SKIPPED_SESSION_KEY);
    } catch {}
    updateNavbarGamertagBadge();

    const btn = document.getElementById("createQrisOrderBtn");
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = isId ? "Membuat Tagihan QRIS..." : "Creating QRIS Invoice...";

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gamertag,
          itemName: effectiveItemName,
          currency: activeRegion.currency || "IDR",
          contact: normalizedWa || undefined,
          voucherCode: appliedVoucher ? appliedVoucher.code : undefined,
        }),
        signal: AbortSignal.timeout(15000),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 503 && data.code === "MAINTENANCE_SYNC") {
        liveMaintenance = data.maintenance || { active: true, reason: data.message };
        renderMaintenanceBanner();
        throw new Error(
          data.message ||
            (isId
              ? "Toko sedang melakukan pembaruan katalog & harga otomatis. Silakan coba lagi sebentar."
              : "Store is running scheduled catalog sync. Please try again in a moment.")
        );
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || (isId ? "Gagal membuat tagihan QRIS." : "Failed to create QRIS order."));
      }

      const ord = data.order || data;
      const orderPayload = {
        order_id: ord.id || ord.orderId,
        access_token: ord.accessToken || "",
        item_id: currentModalItem.id,
        item_name: ord.itemName || effectiveItemName,
        num_badge: currentModalItem.num,
        gamertag: ord.gamertag || gamertag,
        phone_number: normalizedWa,
        voucher_code: ord.voucherCode || "",
        voucher_discount: Number(ord.voucherDiscountNominal) || 0,
        original_price: Number(ord.originalPrice) || 0,
        base_price: Number(ord.basePrice) || 0,
        unique_code: Number(ord.uniqueCode) || 0,
        credit_applied: Number(ord.creditAppliedNominal) || 0,
        parent_order_id: ord.parentOrderId || null,
        recovery_attempts: Number(ord.recoveryAttempts) || 0,
        recovery: ord.recovery || null,
        amount: ord.totalNominal,
        pricing: ord.pricing || null,
        qris_url: ord.qrDataUrl || "",
        qris_string: ord.qrisString || "",
        status: ord.status || "PENDING_PAYMENT",
        created_at: ord.createdAt || new Date().toISOString(),
        expired_at: ord.expiresAt,
      };

      btn.disabled = false;
      btn.textContent = originalText;

      saveOrderToLocalHistory(orderPayload);
      persistActiveOrder(orderPayload);
      syncOrderUrlParam(orderPayload.order_id);
      renderQrisStep(orderPayload);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = originalText;
      errorBox.textContent =
        (err && err.name === "AbortError"
          ? (isId ? "Koneksi ke server timeout. Silakan coba lagi." : "Server request timed out. Please try again.")
          : err && err.message) ||
        (isId ? "Tidak dapat terhubung ke server pembayaran." : "Unable to reach payment server.");
      errorBox.classList.remove("hidden");
    }
  }

  function purgeLegacyDemoOrders() {
    const isLegacyFake = (o) => !o || o.is_demo || /^ZW-/i.test(o.order_id || "") || !o.access_token;
    try {
      const activeRaw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (activeRaw) {
        const activeObj = JSON.parse(activeRaw);
        if (isLegacyFake(activeObj)) {
          localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
        }
      }
      const histRaw = localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY);
      if (histRaw) {
        const list = JSON.parse(histRaw);
        if (Array.isArray(list)) {
          const cleaned = list.filter((o) => o && !o.is_demo && !/^ZW-/i.test(o.order_id || ""));
          localStorage.setItem(LOCAL_HISTORY_STORAGE_KEY, JSON.stringify(cleaned));
        }
      }
    } catch {}
  }

  async function resumeOrderIfAvailable() {
    let targetOrder = null;
    try {
      const urlOrderId = new URLSearchParams(window.location.search).get("order");
      const savedRaw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      const savedObj = savedRaw ? JSON.parse(savedRaw) : null;

      if (urlOrderId) {
        if (savedObj && savedObj.order_id === urlOrderId) {
          targetOrder = savedObj;
        } else {
          const historyRaw = localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY);
          const historyList = historyRaw ? JSON.parse(historyRaw) : [];
          targetOrder = historyList.find((o) => o.order_id === urlOrderId) || { order_id: urlOrderId };
        }
      } else if (savedObj && savedObj.order_id) {
        const stSaved = String(savedObj.status || "PENDING_PAYMENT").toUpperCase();
        const notExpired =
          stSaved !== "PENDING_PAYMENT" ||
          !savedObj.expired_at ||
          new Date(savedObj.expired_at).getTime() > Date.now();
        if (notExpired) {
          targetOrder = savedObj;
        } else {
          clearPersistedActiveOrder();
        }
      }
    } catch {}

    if (!targetOrder || !targetOrder.order_id) return;

    if (Array.isArray(targetOrder.bundle_orders) && targetOrder.bundle_orders.length > 0) {
      const refreshedChildren = await Promise.all(
        targetOrder.bundle_orders.map(async (ch) => {
          if (!ch.order_id || !ch.access_token) return ch;
          try {
            const res = await fetch(`/api/orders/${encodeURIComponent(ch.order_id)}/status`, {
              headers: { "X-Order-Token": ch.access_token },
              signal: AbortSignal.timeout(5000),
            });
            if (res.ok) {
              const snap = await res.json();
              return {
                ...ch,
                status: snap.status || ch.status,
                failure_reason: snap.failureReason ?? ch.failure_reason,
                recovery: snap.recovery || ch.recovery || null,
                pricing: snap.pricing || ch.pricing || null,
                item_name: snap.itemName || ch.item_name,
                gamertag: snap.gamertag || ch.gamertag,
              };
            }
          } catch {}
          return ch;
        })
      );
      targetOrder = {
        ...targetOrder,
        bundle_orders: refreshedChildren,
        status: computeCompositeBundleStatus(refreshedChildren),
      };
      const stBundle = String(targetOrder.status || "").toUpperCase();
      if (stBundle === "SUCCESS" || stBundle === "DELIVERED") {
        showSuccessReceipt(targetOrder);
      } else {
        renderQrisStep(targetOrder);
      }
      return;
    }

    if (targetOrder.access_token) {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(targetOrder.order_id)}/status`, {
          headers: { "X-Order-Token": targetOrder.access_token },
          signal: AbortSignal.timeout(5000),
        });
        if (res.status === 404) {
          saveOrderToLocalHistory({ ...targetOrder, status: "CANCELLED" });
          clearPersistedActiveOrder();
          syncOrderUrlParam(null);
          return;
        }
        if (res.ok) {
          const fresh = await res.json();
          targetOrder = {
            ...targetOrder,
            status: fresh.status || targetOrder.status,
            failure_reason: fresh.failureReason ?? targetOrder.failure_reason,
            amount: fresh.totalNominal ?? targetOrder.amount,
            original_price: fresh.originalPrice ?? targetOrder.original_price,
            base_price: fresh.basePrice ?? targetOrder.base_price,
            unique_code: fresh.uniqueCode ?? targetOrder.unique_code,
            voucher_discount: fresh.voucherDiscountNominal ?? targetOrder.voucher_discount,
            credit_applied: fresh.creditAppliedNominal ?? targetOrder.credit_applied,
            parent_order_id: fresh.parentOrderId ?? targetOrder.parent_order_id,
            recovery_attempts: fresh.recoveryAttempts ?? targetOrder.recovery_attempts,
            recovery: fresh.recovery || targetOrder.recovery || null,
            pricing: fresh.pricing || targetOrder.pricing || null,
            paid: fresh.paid !== undefined ? Boolean(fresh.paid) : targetOrder.paid,
            cancelled_by: fresh.cancelledBy ?? targetOrder.cancelled_by ?? null,
            cancel_reason: fresh.cancelReason ?? targetOrder.cancel_reason ?? null,
            cancelled_at: fresh.cancelledAt ?? targetOrder.cancelled_at ?? null,
            refund_requested_at: fresh.refundRequestedAt ?? targetOrder.refund_requested_at ?? null,
            refund_requested_reason: fresh.refundRequestedReason ?? targetOrder.refund_requested_reason ?? null,
            refunded_at: fresh.refundedAt ?? targetOrder.refunded_at ?? null,
            refund_note: fresh.refundNote ?? targetOrder.refund_note ?? null,
            item_name: fresh.itemName || targetOrder.item_name,
            gamertag: fresh.gamertag || targetOrder.gamertag,
            expired_at: fresh.expiresAt || targetOrder.expired_at,
            created_at: fresh.createdAt || targetOrder.created_at,
          };
          saveOrderToLocalHistory(targetOrder);
        }
      } catch {}
    }

    const st = (targetOrder.status || "PENDING_PAYMENT").toUpperCase();
    if (st === "DELIVERED" || st === "PAID" || st === "SUCCESS") {
      if (targetOrder.item_name) {
        showSuccessReceipt(targetOrder);
      }
    } else if (targetOrder.item_name && st !== "CANCELLED" && st !== "EXPIRED" && st !== "REFUNDED") {
      renderQrisStep(targetOrder);
    } else {
      clearPersistedActiveOrder();
      syncOrderUrlParam(null);
    }
  }

  // =========================================================================
  // ORDER HISTORY & TRACKING MODAL
  // =========================================================================
  function getHistoryStatusMeta(status, isId) {
    switch (status) {
      case "SUCCESS":
      case "DELIVERED":
      case "PAID":
        return {
          label: isId ? "BERHASIL" : "DELIVERED",
          cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
        };
      case "QUEUED":
      case "PROCESSING":
      case "GIFTING":
        return {
          label: isId ? "SEDANG DIKIRIM" : "DELIVERING",
          cls: "bg-sky-500/15 border-sky-500/30 text-sky-300",
        };
      case "INSUFFICIENT_TOKENS":
        return {
          label: isId ? "ANTREAN PRIORITAS" : "PRIORITY QUEUE",
          cls: "bg-amber-500/15 border-amber-500/30 text-amber-300",
        };
      case "FAILED":
        return {
          label: isId ? "GAGAL" : "FAILED",
          cls: "bg-red-500/15 border-red-500/30 text-red-400",
        };
      case "EXCHANGED":
        return {
          label: isId ? "DITUKAR" : "EXCHANGED",
          cls: "bg-violet-500/15 border-violet-500/30 text-violet-300",
        };
      case "EXPIRED":
        return {
          label: isId ? "KADALUARSA" : "EXPIRED",
          cls: "bg-slate-500/15 border-slate-500/30 text-slate-400",
        };
      case "REFUNDED":
        return {
          label: isId ? "DI-REFUND" : "REFUNDED",
          cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
        };
      case "CANCELLED":
        return {
          label: isId ? "DIBATALKAN" : "CANCELLED",
          cls: "bg-slate-500/15 border-slate-500/30 text-slate-400",
        };
      default:
        return {
          label: isId ? "MENUNGGU BAYAR" : "PENDING PAY",
          cls: "bg-amber-500/15 border-amber-500/30 text-amber-300",
        };
    }
  }

  function getPlatformChipLabel(platform) {
    const p = (platform || "web").toLowerCase();
    if (p === "whatsapp") return "WA";
    if (p === "manual_excel") return "Arsip";
    return "Web";
  }

  function renderOrderHistoryCards(orders, queryLabel, infoNote) {
    const container = document.getElementById("historyResultContainer");
    const isId = isIdLang();
    if (!container) return;

    lastRenderedHistoryMap = new Map();
    (orders || []).forEach((o) => {
      if (o && o.order_id) lastRenderedHistoryMap.set(o.order_id, o);
    });

    if (!orders || orders.length === 0) {
      container.innerHTML = `
        <div class="p-4 rounded-xl bg-[#050D1E] border border-[#15284D] text-center text-xs text-slate-400 space-y-1">
          <div>${isId ? "Belum ditemukan pesanan untuk" : "No orders found for"} <strong class="text-slate-200">${escapeHtml(queryLabel)}</strong>.</div>
          ${infoNote ? `<div class="text-[11px] text-amber-300">${escapeHtml(infoNote)}</div>` : ""}
        </div>
      `;
      return;
    }

    container.innerHTML =
      `
      <div class="space-y-1 px-1">
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>${isId ? `Ditemukan ${orders.length} pesanan untuk` : `${orders.length} order(s) for`} <strong class="text-slate-200">${escapeHtml(queryLabel)}</strong></span>
          <span id="historyCopyToast" class="hidden font-bold text-emerald-400">${isId ? "Struk disalin!" : "Receipt copied!"}</span>
        </div>
        ${infoNote ? `<div class="text-[11px] text-amber-300">${escapeHtml(infoNote)}</div>` : ""}
      </div>
    ` +
      orders
        .map((ord) => {
          const status = (ord.status || "PENDING_PAYMENT").toUpperCase();
          const meta = getHistoryStatusMeta(status, isId);
          const platformChip = getPlatformChipLabel(ord.platform);
          const dateLabel = ord.created_at
            ? new Date(ord.created_at).toLocaleString(isId ? "id-ID" : "en-US", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })
            : "";

          let actionHtml = "";
          const hasToken = Boolean(ord.access_token);
          if (status === "SUCCESS" || status === "DELIVERED" || status === "PAID") {
            actionHtml = `
              <div class="flex flex-col sm:flex-row gap-1.5 shrink-0">
                <button
                  type="button"
                  onclick="openHistoryOrderDetail('${escapeHtml(ord.order_id)}')"
                  class="px-2.5 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-white font-bold text-[11px]"
                >
                  ${isId ? "Lihat Struk" : "Receipt"}
                </button>
                <button
                  type="button"
                  onclick="copyHistoryOrderReceipt('${escapeHtml(ord.order_id)}')"
                  class="px-2.5 py-1.5 rounded-lg bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-[11px]"
                >
                  ${isId ? "Salin Struk" : "Copy"}
                </button>
              </div>
            `;
          } else if (status === "QUEUED" || status === "PROCESSING" || status === "GIFTING" || status === "INSUFFICIENT_TOKENS") {
            actionHtml = hasToken
              ? `
                <button
                  type="button"
                  onclick="resumeFromHistory('${escapeHtml(ord.order_id)}')"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-bold text-[11px]"
                >
                  ${isId ? "Pantau Status" : "Track Live"}
                </button>
              `
              : `<span class="shrink-0 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-300 font-semibold text-[10px]">${isId ? "Diproses Bot" : "Processing"}</span>`;
          } else if (status === "FAILED") {
            const failMsg = ord.failure_reason || "-";
            const waText = encodeURIComponent(
              `Halo Admin Zwush Store, pesanan saya berstatus FAILED:\nOrder ID: ${ord.order_id}\nGamertag: ${ord.gamertag}\nItem: ${ord.item_name}\nAlasan: ${failMsg}`
            );
            actionHtml = hasToken
              ? `
                <button
                  type="button"
                  onclick="resumeFromHistory('${escapeHtml(ord.order_id)}')"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[11px]"
                >
                  ${isId ? "Pulihkan" : "Resolve"}
                </button>
              `
              : `
                <a
                  href="${whatsappSupportNumber ? `https://wa.me/${whatsappSupportNumber}?text=${waText}` : "#"}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-bold text-[11px]"
                >
                  ${isId ? "Hubungi Admin" : "Contact Admin"}
                </a>
              `;
          } else if (status === "PENDING_PAYMENT" && hasToken) {
            actionHtml = `
              <button
                type="button"
                onclick="resumeFromHistory('${escapeHtml(ord.order_id)}')"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-500 text-white font-bold text-[11px]"
              >
                ${isId ? "Lanjut Bayar" : "Resume Pay"}
              </button>
            `;
          } else if (status === "REFUNDED") {
            actionHtml = `
              <button
                type="button"
                onclick="openHistoryOrderDetail('${escapeHtml(ord.order_id)}')"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
              >
                ${isId ? "Lihat Detail" : "Details"}
              </button>
            `;
          } else if (status === "CANCELLED" && (ord.paid || ord.cancelled_by)) {
            const byRaw = String(ord.cancelled_by || "").toUpperCase();
            const byLabel = byRaw === "ADMIN" ? (isId ? "Admin Zwush Store" : "Admin") : byRaw === "BUYER" ? (isId ? "Pembeli" : "Buyer") : (isId ? "Admin/Pembeli" : "Admin/Buyer");
            const cReason = ord.cancel_reason || "-";
            const waText = encodeURIComponent(
              `Halo Admin Zwush Store, saya ingin mengajukan *REFUND* untuk pesanan yang dibatalkan:\nOrder ID: ${ord.order_id}\nGamertag: ${ord.gamertag || "-"}\nItem: ${ord.item_name || "-"}\nDibatalkan oleh: ${byLabel}\nAlasan: ${cReason}`
            );
            actionHtml = `
              <div class="flex flex-col sm:flex-row gap-1.5 shrink-0">
                <button
                  type="button"
                  onclick="openHistoryOrderDetail('${escapeHtml(ord.order_id)}')"
                  class="px-2.5 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
                >
                  ${isId ? "Lihat Detail" : "Details"}
                </button>
                <a
                  href="${whatsappSupportNumber ? `https://wa.me/${whatsappSupportNumber}?text=${waText}` : "#"}"
                  target="_blank"
                  rel="noopener noreferrer"
                  onclick="onHistoryRefundWaClick('${escapeHtml(ord.order_id)}')"
                  class="px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-500 text-white font-bold text-[11px] text-center"
                >
                  ${isId ? "Refund WA" : "Refund WA"}
                </a>
              </div>
            `;
          } else if (hasToken) {
            actionHtml = `
              <button
                type="button"
                onclick="openHistoryOrderDetail('${escapeHtml(ord.order_id)}')"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
              >
                ${isId ? "Lihat Detail" : "Details"}
              </button>
            `;
          }

          const displayAmountNum =
            Number(ord.amount) > 0
              ? Number(ord.amount)
              : Number(ord.credit_applied || ord.pricing?.creditAppliedIdr || 0);
          const isCreditOnly = Number(ord.amount) === 0 && displayAmountNum > 0;
          const prevGts = Array.isArray(ord.previous_gamertags) ? ord.previous_gamertags : [];

          return `
            <div class="p-3.5 rounded-xl bg-[#050D1E] border border-[#15284D] flex items-center justify-between gap-3 text-xs">
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-mono font-bold text-white">${escapeHtml(ord.order_id)}</span>
                  <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${meta.cls}">${escapeHtml(meta.label)}</span>
                  <span class="px-1.5 py-0.5 rounded bg-[#0C1A35] border border-[#15284D] font-mono text-[10px] text-slate-300">${escapeHtml(platformChip)}</span>
                </div>
                <div class="font-bold text-slate-200 truncate pt-0.5">${escapeHtml(ord.item_name)}</div>
                <div class="text-[11px] text-slate-400">
                  <span class="font-mono text-sky-300">${escapeHtml(ord.gamertag || "-")}</span>${
                    prevGts.length > 0
                      ? ` <span class="font-mono text-[10px] text-slate-500">(dari ${escapeHtml(prevGts.join(", "))})</span>`
                      : ""
                  } • <span class="font-mono text-emerald-400">${formatIdrExact(displayAmountNum)}${
                    isCreditOnly ? ` (${isId ? "Kredit" : "Credit"})` : ""
                  }</span>
                </div>
                ${dateLabel ? `<div class="text-[10px] text-slate-500 font-mono">${escapeHtml(dateLabel)}</div>` : ""}
                ${status === "FAILED" && ord.failure_reason ? `<div class="text-[10px] text-red-400 font-mono truncate">${escapeHtml(ord.failure_reason)}</div>` : ""}
                ${
                  status === "REFUNDED"
                    ? `<div class="text-[10px] text-emerald-300 truncate">${isId ? "Sudah di-refund" : "Refunded"}${
                        ord.refunded_at
                          ? ` • ${escapeHtml(
                              new Date(ord.refunded_at).toLocaleString(isId ? "id-ID" : "en-US", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            )}`
                          : ""
                      }${ord.refund_note ? ` • ${escapeHtml(ord.refund_note)}` : ""}</div>`
                    : ""
                }
                ${
                  status === "CANCELLED" && (ord.cancelled_by || ord.cancel_reason || ord.refund_requested_at)
                    ? `<div class="text-[10px] text-slate-300 truncate">${isId ? "Dibatalkan oleh" : "Cancelled by"} <strong>${escapeHtml(
                        String(ord.cancelled_by || "").toUpperCase() === "ADMIN"
                          ? "Admin"
                          : String(ord.cancelled_by || "").toUpperCase() === "BUYER"
                          ? isId
                            ? "Pembeli"
                            : "Buyer"
                          : "-"
                      )}</strong>${ord.cancel_reason ? ` • ${escapeHtml(ord.cancel_reason)}` : ""}${
                        ord.refund_requested_at
                          ? ` <span class="text-emerald-300">• ${isId ? "Refund tercatat" : "Refund logged"}</span>`
                          : ""
                      }</div>`
                    : ""
                }
              </div>
              ${actionHtml}
            </div>
          `;
        })
        .join("");
  }

  function updateHistoryModeTabButtons() {
    const localBtn = document.getElementById("historyTabLocalBtn");
    const searchBtn = document.getElementById("historyTabSearchBtn");
    const activeCls =
      "py-1.5 px-2 rounded-lg border border-[#2D8CFF] bg-[#2D8CFF]/20 text-white text-[11px] font-extrabold transition-colors text-center";
    const idleCls =
      "py-1.5 px-2 rounded-lg border border-[#15284D] bg-[#050D1E] text-slate-300 hover:text-white text-[11px] font-bold transition-colors text-center";
    if (localBtn) localBtn.className = historyViewMode === "local" ? activeCls : idleCls;
    if (searchBtn) searchBtn.className = historyViewMode === "search" ? activeCls : idleCls;
  }

  function setHistoryViewMode(mode) {
    historyViewMode = mode === "search" ? "search" : "local";
    updateHistoryModeTabButtons();
    if (historyViewMode === "local") {
      void loadLocalDeviceHistory();
    } else {
      const queryInput = document.getElementById("historyQueryInput");
      if (queryInput && queryInput.value.trim()) {
        void lookupOrderHistory();
      } else {
        const container = document.getElementById("historyResultContainer");
        const isId = isIdLang();
        if (container) {
          container.innerHTML = `<div class="text-xs text-slate-400 text-center p-3">${isId ? "Ketik Gamertag, Order ID, atau No. WhatsApp lalu tekan Cari." : "Enter a Gamertag, Order ID, or WhatsApp number and tap Search."}</div>`;
        }
      }
    }
  }

  async function refreshLocalOrdersLiveStatus(orders) {
    return Promise.all(
      orders.map(async (ord, idx) => {
        if (!ord || !ord.access_token) return ord;
        const st = String(ord.status || "PENDING_PAYMENT").toUpperCase();
        const shouldRefresh =
          idx < 10 &&
          (["PENDING_PAYMENT", "QUEUED", "PROCESSING", "GIFTING", "INSUFFICIENT_TOKENS", "FAILED"].includes(st) ||
            (st === "CANCELLED" && (ord.paid || ord.cancelled_by)));
        if (!shouldRefresh) return ord;
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(ord.order_id)}/status`, {
            headers: { "X-Order-Token": ord.access_token },
            signal: AbortSignal.timeout(3500),
          });
          if (res.status === 404) {
            const updated = { ...ord, status: "CANCELLED" };
            saveOrderToLocalHistory(updated);
            return updated;
          }
          if (res.ok) {
            const snap = await res.json();
            if (snap.success && snap.status) {
              const updated = {
                ...ord,
                status: snap.status,
                failure_reason: snap.failureReason ?? ord.failure_reason,
                amount: snap.totalNominal ?? ord.amount,
                original_price: snap.originalPrice ?? ord.original_price,
                base_price: snap.basePrice ?? ord.base_price,
                unique_code: snap.uniqueCode ?? ord.unique_code,
                voucher_discount: snap.voucherDiscountNominal ?? ord.voucher_discount,
                credit_applied: snap.creditAppliedNominal ?? ord.credit_applied,
                parent_order_id: snap.parentOrderId ?? ord.parent_order_id,
                recovery_attempts: snap.recoveryAttempts ?? ord.recovery_attempts,
                recovery: snap.recovery || ord.recovery || null,
                pricing: snap.pricing || ord.pricing || null,
                paid: snap.paid !== undefined ? Boolean(snap.paid) : ord.paid,
                cancelled_by: snap.cancelledBy ?? ord.cancelled_by ?? null,
                cancel_reason: snap.cancelReason ?? ord.cancel_reason ?? null,
                cancelled_at: snap.cancelledAt ?? ord.cancelled_at ?? null,
                refund_requested_at: snap.refundRequestedAt ?? ord.refund_requested_at ?? null,
                refund_requested_reason: snap.refundRequestedReason ?? ord.refund_requested_reason ?? null,
                refunded_at: snap.refundedAt ?? ord.refunded_at ?? null,
                refund_note: snap.refundNote ?? ord.refund_note ?? null,
                item_name: snap.itemName || ord.item_name,
                gamertag: snap.gamertag || ord.gamertag,
              };
              saveOrderToLocalHistory(updated);
              return updated;
            }
          }
        } catch {}
        return ord;
      })
    );
  }

  async function loadLocalDeviceHistory() {
    const container = document.getElementById("historyResultContainer");
    const isId = isIdLang();
    let localOrders = [];
    try {
      localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
    } catch {}
    if (!Array.isArray(localOrders) || localOrders.length === 0) {
      renderOrderHistoryCards([], isId ? "Perangkat Ini" : "This Device");
      return;
    }
    if (container) {
      renderOrderHistoryCards(localOrders, isId ? "Perangkat Ini" : "This Device");
    }
    const refreshed = await refreshLocalOrdersLiveStatus(localOrders);
    if (historyViewMode === "local") {
      renderOrderHistoryCards(refreshed, isId ? "Perangkat Ini" : "This Device");
    }
  }

  function openHistoryOrderDetail(orderId) {
    let found = lastRenderedHistoryMap.get(orderId) || null;
    if (!found) {
      try {
        const localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
        found = localOrders.find((o) => o && o.order_id === orderId) || null;
      } catch {}
    }
    if (!found) {
      resumeFromHistory(orderId);
      return;
    }
    const st = String(found.status || "").toUpperCase();
    if (st === "SUCCESS" || st === "DELIVERED" || st === "PAID") {
      closeHistoryModal();
      syncOrderUrlParam(found.order_id);
      showSuccessReceipt(found);
      openAnimatedModal("checkoutModal");
      return;
    }
    if (st === "EXPIRED" || st === "CANCELLED" || st === "EXCHANGED" || st === "REFUNDED") {
      closeHistoryModal();
      syncOrderUrlParam(found.order_id);
      renderQrisStep(found);
      if (st === "CANCELLED" && (found.paid || found.cancelled_by) && found.access_token) {
        void (async () => {
          try {
            const res = await fetch(`/api/orders/${encodeURIComponent(found.order_id)}/status`, {
              headers: { "X-Order-Token": found.access_token },
              signal: AbortSignal.timeout(5000),
            });
            if (res.ok) {
              const snap = await res.json();
              if (snap.success && snap.status && currentOrderData && currentOrderData.order_id === found.order_id) {
                applyLiveOrderStatus(snap.status, snap);
              }
            }
          } catch {}
        })();
      }
      return;
    }
    resumeFromHistory(orderId);
  }

  function resumeFromHistory(orderId) {
    closeHistoryModal();
    syncOrderUrlParam(orderId);
    resumeOrderIfAvailable();
  }

  async function lookupOrderHistory() {
    historyViewMode = "search";
    updateHistoryModeTabButtons();
    const rawQuery = document.getElementById("historyQueryInput").value.trim();
    const container = document.getElementById("historyResultContainer");
    const isId = isIdLang();
    if (!rawQuery) {
      container.innerHTML = `<div class="text-xs text-amber-400">${isId ? "Masukkan Gamertag, Order ID, atau Nomor WhatsApp terlebih dahulu." : "Please enter a Gamertag, Order ID, or WhatsApp number."}</div>`;
      return;
    }

    const isPhone = /^(\+?62|08)\d{7,13}$/.test(rawQuery.replace(/[\s-]/g, ""));
    const isOrderId = /^(zw|ord|hive|sim)-/i.test(rawQuery);
    const normalizedPhone = isPhone ? normalizeWhatsappNumber(rawQuery) : "";

    container.innerHTML = `<div class="text-xs text-slate-400">${isId ? "Mengambil semua riwayat pesanan..." : "Fetching order history..."}</div>`;

    let localOrders = [];
    try {
      localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
    } catch {}

    const rawLower = rawQuery.toLowerCase();
    let localMatches = localOrders.filter((o) => {
      if (isPhone) return o.phone_number === normalizedPhone;
      if (isOrderId) return (o.order_id || "").toLowerCase() === rawLower;
      if ((o.gamertag || "").toLowerCase() === rawLower) return true;
      return Array.isArray(o.previous_gamertags) && o.previous_gamertags.some((g) => String(g).toLowerCase() === rawLower);
    });

    if (localMatches.length > 0) {
      localMatches = await refreshLocalOrdersLiveStatus(localMatches);
    }

    const mergedById = new Map();
    localMatches.forEach((o) => {
      if (o && o.order_id) mergedById.set(o.order_id, o);
    });

    let infoNote = "";

    // Fetch complete server history across Web + WhatsApp + Manual Archive by Gamertag
    if (!isPhone && !isOrderId && rawQuery.length >= 2) {
      try {
        const res = await fetch(`/api/orders/public/gamertag/${encodeURIComponent(rawQuery)}?limit=100`, {
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.orders)) {
            data.orders.forEach((srv) => {
              const prev = mergedById.get(srv.orderId) || {};
              mergedById.set(srv.orderId, {
                ...prev,
                order_id: srv.orderId,
                gamertag: srv.gamertag || prev.gamertag,
                item_name: srv.itemName || prev.item_name,
                amount: Number(srv.totalNominal ?? prev.amount ?? 0),
                original_price: srv.originalPrice ?? prev.original_price ?? 0,
                base_price: srv.basePrice ?? prev.base_price ?? 0,
                unique_code: srv.uniqueCode ?? prev.unique_code ?? 0,
                voucher_discount: srv.voucherDiscountNominal ?? prev.voucher_discount ?? 0,
                credit_applied: srv.creditAppliedNominal ?? prev.credit_applied ?? 0,
                parent_order_id: srv.parentOrderId ?? prev.parent_order_id ?? null,
                recovery_attempts: srv.recoveryAttempts ?? prev.recovery_attempts ?? 0,
                recovery: srv.recovery || prev.recovery || null,
                pricing: srv.pricing || prev.pricing || null,
                voucher_code: srv.voucherCode || prev.voucher_code || "",
                platform: srv.platform || prev.platform || "web",
                status: (srv.status || prev.status || "PENDING_PAYMENT").toUpperCase(),
                paid: srv.paid !== undefined ? Boolean(srv.paid) : prev.paid,
                failure_reason: srv.failureReason ?? prev.failure_reason ?? null,
                cancelled_by: srv.cancelledBy ?? prev.cancelled_by ?? null,
                cancel_reason: srv.cancelReason ?? prev.cancel_reason ?? null,
                cancelled_at: srv.cancelledAt ?? prev.cancelled_at ?? null,
                refund_requested_at: srv.refundRequestedAt ?? prev.refund_requested_at ?? null,
                refund_requested_reason: srv.refundRequestedReason ?? prev.refund_requested_reason ?? null,
                refunded_at: srv.refundedAt ?? prev.refunded_at ?? null,
                refund_note: srv.refundNote ?? prev.refund_note ?? null,
                created_at: srv.createdAt || prev.created_at,
                expired_at: srv.expiresAt || prev.expired_at,
                from_server: true,
              });
            });
          }
        } else if (res.status === 404) {
          infoNote = isId
            ? "Endpoint riwayat global belum aktif di server; menampilkan riwayat browser ini dulu."
            : "Global history endpoint pending server deploy; showing browser history.";
        }
      } catch {}
    }

    const mergedList = Array.from(mergedById.values()).sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });

    renderOrderHistoryCards(mergedList, rawQuery, infoNote);
  }

  function openHistoryModal(autoSearch) {
    const queryInput = document.getElementById("historyQueryInput");

    if (queryInput && savedPlayerGamertag && (autoSearch || !queryInput.value.trim())) {
      queryInput.value = savedPlayerGamertag;
    }

    openAnimatedModal("historyModal");

    let hasLocalOrders = false;
    try {
      const localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
      hasLocalOrders = Array.isArray(localOrders) && localOrders.length > 0;
    } catch {}

    if (hasLocalOrders) {
      setHistoryViewMode("local");
    } else if (queryInput && queryInput.value.trim()) {
      void lookupOrderHistory();
    } else {
      setHistoryViewMode("local");
    }

    setTimeout(() => document.getElementById("historyQueryInput").focus(), 80);
  }

  function closeHistoryModal() {
    closeAnimatedModal("historyModal");
  }

  // =========================================================================
  // LEGAL MODAL
  // =========================================================================
  function openLegalModal(type) {
    if (!legalContentMap) return;
    const isId = isIdLang();
    const item = legalContentMap[type] || legalContentMap.terms;
    if (!item) return;
    document.getElementById("legalModalTitle").textContent = isId ? (item.titleId || item.title) : (item.titleEn || item.titleId || item.title);
    document.getElementById("legalModalBody").innerHTML = isId ? (item.htmlId || item.html) : (item.htmlEn || item.htmlId || item.html);
    openAnimatedModal("legalModal");
  }

  function closeLegalModal() {
    closeAnimatedModal("legalModal");
  }

  // =========================================================================
  // ORDER RECOVERY (RETRY GAMERTAG & ALREADY-OWNED ITEM EXCHANGE)
  // =========================================================================
  function setAlreadyOwnedTab(tab) {
    alreadyOwnedActiveTab = tab || "exchange";
    const retryPanel = document.getElementById("retryGamertagPanel");
    const retrySecWa = document.getElementById("retrySecondaryWaLink");
    const exchangePanel = document.getElementById("exchangeItemPanel");
    const waBtn = document.getElementById("qrisFailedWaBtn");
    const waBtnText = document.getElementById("qrisFailedWaBtnText");
    const buyerCancelSection = document.getElementById("buyerPaidCancelSection");
    const openBuyerCancelBtn = document.getElementById("openBuyerCancelFormBtn");
    const buyerCancelForm = document.getElementById("buyerPaidCancelForm");
    const isId = isIdLang();
    const canBuyerCancel = Boolean(currentOrderData && currentOrderData.access_token);

    const tabs = [
      { id: "tabRetryGtBtn", key: "gamertag" },
      { id: "tabExchangeItemBtn", key: "exchange" },
      { id: "tabRefundWaBtn", key: "refund" },
    ];
    for (const t of tabs) {
      const el = document.getElementById(t.id);
      if (!el) continue;
      const active = alreadyOwnedActiveTab === t.key;
      el.className = active
        ? "py-2 px-2 rounded-xl border border-[#2D8CFF] bg-[#2D8CFF]/20 text-white text-[11px] font-extrabold transition-colors text-center"
        : "py-2 px-2 rounded-xl border border-[#15284D] bg-[#050D1E] text-slate-300 hover:text-white hover:border-[#254B8C] text-[11px] font-bold transition-colors text-center";
    }

    if (retryPanel) retryPanel.classList.toggle("hidden", alreadyOwnedActiveTab !== "gamertag");
    if (retrySecWa) retrySecWa.classList.add("hidden");
    if (exchangePanel) exchangePanel.classList.toggle("hidden", alreadyOwnedActiveTab !== "exchange");

    if (alreadyOwnedActiveTab === "refund") {
      if (canBuyerCancel) {
        if (waBtn) waBtn.classList.add("hidden");
        if (buyerCancelSection) buyerCancelSection.classList.remove("hidden");
        if (openBuyerCancelBtn) openBuyerCancelBtn.classList.add("hidden");
        if (buyerCancelForm) buyerCancelForm.classList.remove("hidden");
      } else {
        if (buyerCancelSection) buyerCancelSection.classList.add("hidden");
        if (waBtn) waBtn.classList.remove("hidden");
        if (waBtnText) {
          waBtnText.textContent = isId ? "Ajukan Refund via WhatsApp →" : "Request Refund via WhatsApp →";
        }
      }
    } else {
      if (waBtn) waBtn.classList.add("hidden");
      if (buyerCancelSection) buyerCancelSection.classList.add("hidden");
      if (buyerCancelForm) buyerCancelForm.classList.add("hidden");
      if (openBuyerCancelBtn) openBuyerCancelBtn.classList.remove("hidden");
    }

    if (alreadyOwnedActiveTab === "exchange") {
      void fetchExchangeOptionsForOrder();
    }
  }

  async function submitRetryGamertag() {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    const isId = isIdLang();
    const input = document.getElementById("retryGamertagInput");
    const errEl = document.getElementById("retryGamertagError");
    const btn = document.getElementById("retryGamertagSubmitBtn");
    const newGamertag = (input ? input.value : "").trim();

    if (errEl) errEl.classList.add("hidden");
    if (newGamertag.length < 3 || newGamertag.length > 16) {
      if (errEl) {
        errEl.textContent = isId
          ? "Masukkan Gamertag Minecraft Bedrock (3–16 karakter)."
          : "Please enter a valid Bedrock Gamertag (3–16 characters).";
        errEl.classList.remove("hidden");
      }
      return;
    }

    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = isId ? "Mengirim Ulang..." : "Resending Gift...";
    }

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(currentOrderData.order_id)}/retry-gamertag`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Order-Token": currentOrderData.access_token,
        },
        body: JSON.stringify({ gamertag: newGamertag }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || (isId ? "Gagal mengirim ulang ke Gamertag baru." : "Failed to resend gift."));
      }

      const prevGt = currentOrderData.gamertag;
      if (prevGt && prevGt.toLowerCase() !== String(data.gamertag || newGamertag).toLowerCase()) {
        const prevList = Array.isArray(currentOrderData.previous_gamertags)
          ? [...currentOrderData.previous_gamertags]
          : [];
        if (!prevList.some((x) => x.toLowerCase() === prevGt.toLowerCase())) {
          prevList.push(prevGt);
        }
        currentOrderData = {
          ...currentOrderData,
          previous_gamertags: prevList,
        };
      }
      if (input) input.value = "";
      applyLiveOrderStatus(data.status || "QUEUED", data);
      startPaymentPolling();
    } catch (err) {
      if (errEl) {
        errEl.textContent = (err && err.message) || (isId ? "Gagal mengirim ulang pesanan." : "Failed to retry order.");
        errEl.classList.remove("hidden");
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  function getExchangeModeCounts() {
    let bundleCount = 0;
    let upgradeCount = 0;
    for (const it of exchangeOptionsList) {
      const t = it.exchangeType || (Number(it.diffIdr) > 0 ? "UPGRADE" : "SAME_PRICE");
      if (t === "UPGRADE") upgradeCount += 1;
      else bundleCount += 1;
    }
    return { bundleCount, upgradeCount };
  }

  function updateExchangeSubModeLabels() {
    const isId = isIdLang();
    const bundleBtn = document.getElementById("exchangeModeBundleBtn");
    const upgradeBtn = document.getElementById("exchangeModeUpgradeBtn");
    const hasLoaded = exchangeOptionsList.length > 0;
    const { bundleCount, upgradeCount } = getExchangeModeCounts();
    if (bundleBtn) {
      const base = isId ? "Tukar ≤ Kredit (Multi-Item)" : "Swap ≤ Credit (Multi-Item)";
      bundleBtn.textContent = hasLoaded
        ? isId
          ? `Tukar ≤ Kredit (${bundleCount})`
          : `Swap ≤ Credit (${bundleCount})`
        : base;
    }
    if (upgradeBtn) {
      const base = isId ? "Upgrade (+ Selisih QRIS)" : "Upgrade (+ Pay Diff)";
      upgradeBtn.textContent = hasLoaded ? `Upgrade (${upgradeCount})` : base;
    }
  }

  function clearExchangeItemSearch() {
    if (exchangeSearchDebounceTimer) clearTimeout(exchangeSearchDebounceTimer);
    exchangeListLimit = 40;
    const searchEl = document.getElementById("exchangeItemSearch");
    if (searchEl) searchEl.value = "";
    renderExchangeItemList();
  }

  function onExchangeSearchInput() {
    exchangeListLimit = 40;
    if (exchangeSearchDebounceTimer) clearTimeout(exchangeSearchDebounceTimer);
    exchangeSearchDebounceTimer = setTimeout(() => {
      renderExchangeItemList();
    }, 100);
  }

  function loadMoreExchangeItems() {
    exchangeListLimit += 40;
    renderExchangeItemList({ preserveScroll: true });
  }

  function setExchangeSubMode(mode) {
    exchangeSubMode = mode === "upgrade" ? "upgrade" : "bundle";
    exchangeListLimit = 40;
    const isId = isIdLang();
    const bundleBtn = document.getElementById("exchangeModeBundleBtn");
    const upgradeBtn = document.getElementById("exchangeModeUpgradeBtn");
    const activeCls =
      "py-1.5 px-2 rounded-lg border border-[#2D8CFF] bg-[#2D8CFF]/20 text-white text-[11px] font-extrabold transition-colors text-center";
    const idleCls =
      "py-1.5 px-2 rounded-lg border border-[#15284D] bg-[#0C1A35] text-slate-300 hover:text-white text-[11px] font-bold transition-colors text-center";
    if (bundleBtn) bundleBtn.className = exchangeSubMode === "bundle" ? activeCls : idleCls;
    if (upgradeBtn) upgradeBtn.className = exchangeSubMode === "upgrade" ? activeCls : idleCls;
    updateExchangeSubModeLabels();

    const searchEl = document.getElementById("exchangeItemSearch");
    if (searchEl) {
      searchEl.placeholder =
        exchangeSubMode === "upgrade"
          ? isId
            ? "Cari item upgrade (+ selisih QRIS)..."
            : "Search upgrade item (+ pay difference)..."
          : isId
          ? "Cari item pengganti..."
          : "Search replacement items...";
    }
    const errEl = document.getElementById("exchangeItemError");
    if (errEl) errEl.classList.add("hidden");
    if (exchangeOptionsLoading && exchangeOptionsList.length === 0) return;
    renderExchangePanelState();
  }

  async function fetchExchangeOptionsForOrder(selectedOverride) {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    if (Array.isArray(selectedOverride)) {
      const maxAllowed = Number(exchangeBundleSummary?.maxItems) || 30;
      selectedBundleItemNames = selectedOverride.slice(0, maxAllowed);
    }

    const isSameOrder = exchangeOptionsOrderId === currentOrderData.order_id;
    const isInitialLoad = !isSameOrder || exchangeOptionsList.length === 0;
    if (!isSameOrder) {
      selectedExchangeItem = null;
      selectedBundleItemNames = [];
      exchangeBundleSummary = null;
      const forfeitCb = document.getElementById("exchangeForfeitCheckbox");
      if (forfeitCb) forfeitCb.checked = false;
    }

    const reqSeq = ++exchangeOptionsReqSeq;
    const listEl = document.getElementById("exchangeItemList");
    const creditNote = document.getElementById("exchangeCreditNote");
    const isId = isIdLang();
    exchangeOptionsLoading = true;

    if (isInitialLoad && listEl) {
      const confirmBar = document.getElementById("exchangeConfirmBar");
      if (confirmBar) confirmBar.classList.add("hidden");
      listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${isId ? "Memuat daftar item pengganti..." : "Loading replacement items..."}</div>`;
    }

    try {
      const qs = new URLSearchParams();
      for (const name of selectedBundleItemNames) {
        qs.append("selected", name);
      }
      const queryStr = qs.toString();
      const url = `/api/orders/${encodeURIComponent(currentOrderData.order_id)}/exchange-options${queryStr ? `?${queryStr}` : ""}`;
      const res = await fetch(url, {
        headers: { "X-Order-Token": currentOrderData.access_token },
        signal: AbortSignal.timeout(10000),
      });
      const data = await res.json().catch(() => ({}));
      if (reqSeq !== exchangeOptionsReqSeq) return;
      if (!res.ok || !data.success) {
        throw new Error(data.message || (isId ? "Gagal memuat daftar item pengganti." : "Failed to load exchange options."));
      }
      exchangeOptionsList = (Array.isArray(data.items) ? data.items : []).map((it, idx) => ({
        ...it,
        _optIdx: idx,
        _searchKey: String(it.name || "").toLowerCase(),
      }));
      exchangeBundleSummary = data.bundleSummary || null;
      exchangeCreditIdr = Number(data.creditIdr) || 0;
      if (exchangeBundleSummary && Array.isArray(exchangeBundleSummary.selectedItems)) {
        selectedBundleItemNames = exchangeBundleSummary.selectedItems.map((it) => it.name);
      }
      exchangeOptionsOrderId = currentOrderData.order_id;
      if (creditNote) {
        creditNote.textContent = isId
          ? `Kredit: ${formatIdrExact(exchangeCreditIdr)}`
          : `Credit: ${formatIdrExact(exchangeCreditIdr)}`;
      }
      if (isInitialLoad) {
        const { bundleCount, upgradeCount } = getExchangeModeCounts();
        if (bundleCount === 0 && upgradeCount > 0) {
          exchangeSubMode = "upgrade";
        } else if (exchangeSubMode === "upgrade" && upgradeCount === 0 && bundleCount > 0) {
          exchangeSubMode = "bundle";
        }
      }
      exchangeBundleSyncing = false;
      setExchangeSubMode(exchangeSubMode);
    } catch (err) {
      if (reqSeq !== exchangeOptionsReqSeq) return;
      exchangeBundleSyncing = false;
      if (listEl) {
        listEl.innerHTML = `<div class="p-3 text-center text-red-400 text-[11px]">${escapeHtml(err?.message || (isId ? "Gagal memuat opsi." : "Failed to load options."))}</div>`;
      }
    } finally {
      if (reqSeq === exchangeOptionsReqSeq) {
        exchangeOptionsLoading = false;
        exchangeBundleSyncing = false;
      }
    }
  }

  function renderExchangeBundleChips() {
    const chipsEl = document.getElementById("exchangeBundleChips");
    if (!chipsEl) return;
    const isId = isIdLang();
    const summary = exchangeBundleSummary;
    let selectedItems = summary && Array.isArray(summary.selectedItems) ? summary.selectedItems : [];
    if (exchangeBundleSyncing) {
      selectedItems = selectedBundleItemNames.map((name) => {
        const match = exchangeOptionsList.find((it) => String(it.name || "").toLowerCase() === String(name).toLowerCase());
        return { name, storePriceIdr: match ? match.storePriceIdr : null };
      });
    }
    if (exchangeSubMode !== "bundle" || selectedItems.length === 0) {
      chipsEl.classList.add("hidden");
      chipsEl.innerHTML = "";
      return;
    }
    chipsEl.classList.remove("hidden");
    chipsEl.innerHTML = `
      <div class="flex items-center justify-between text-[10px] text-slate-400 font-mono">
        <span>${isId ? `Item Terpilih (${selectedItems.length})` : `Selected (${selectedItems.length})`}</span>
        <button type="button" onclick="clearBundleSelections()" class="text-red-300 hover:text-red-200 underline">${isId ? "Reset" : "Clear"}</button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${selectedItems
          .map(
            (it, idx) => `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#14274E] border border-[#2D8CFF]/60 text-[11px] text-white font-semibold max-w-full">
              <span class="truncate">${escapeHtml(it.name)}</span>
              ${typeof it.storePriceIdr === "number" ? `<span class="font-mono text-[10px] text-sky-300 shrink-0">${formatIdrExact(it.storePriceIdr)}</span>` : ""}
              <button type="button" onclick="removeBundleItemByIndex(${idx})" class="text-slate-300 hover:text-red-300 font-bold pl-0.5 leading-none" aria-label="Remove">×</button>
            </span>
          `
          )
          .join("")}
      </div>
    `;
  }

  function renderExchangeConfirmBar() {
    const confirmBar = document.getElementById("exchangeConfirmBar");
    const bundleBox = document.getElementById("exchangeBundleSummaryBox");
    const singleRow = document.getElementById("exchangeSingleSummaryRow");
    const bundleTotalVal = document.getElementById("exchangeBundleTotalValue");
    const bundleRemVal = document.getElementById("exchangeBundleRemainingValue");
    const forfeitWrap = document.getElementById("exchangeForfeitConsentWrap");
    const forfeitCb = document.getElementById("exchangeForfeitCheckbox");
    const forfeitText = document.getElementById("exchangeForfeitNoticeText");
    const nameEl = document.getElementById("exchangeSelectedName");
    const diffEl = document.getElementById("exchangeSelectedDiff");
    const submitBtn = document.getElementById("exchangeSubmitBtn");
    const isId = isIdLang();
    if (!confirmBar) return;

    if (exchangeSubMode === "bundle") {
      if (exchangeBundleSyncing) {
        if (selectedBundleItemNames.length === 0) {
          confirmBar.classList.add("hidden");
          return;
        }
        confirmBar.classList.remove("hidden");
        if (bundleBox) bundleBox.classList.remove("hidden");
        if (singleRow) singleRow.classList.add("hidden");
        if (bundleTotalVal) bundleTotalVal.textContent = isId ? "Menghitung..." : "Calculating...";
        if (bundleRemVal) bundleRemVal.textContent = "...";
        if (forfeitWrap) forfeitWrap.classList.add("hidden");
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = isId ? "Memperbarui..." : "Updating...";
        }
        return;
      }

      const s = exchangeBundleSummary;
      if (!s || s.itemCount === 0) {
        confirmBar.classList.add("hidden");
        return;
      }
      confirmBar.classList.remove("hidden");
      if (bundleBox) bundleBox.classList.remove("hidden");
      if (singleRow) singleRow.classList.add("hidden");
      if (bundleTotalVal) bundleTotalVal.textContent = formatIdrExact(s.totalPriceIdr);
      if (bundleRemVal) bundleRemVal.textContent = formatIdrExact(s.remainingCreditIdr);

      const forfeited = Number(s.forfeitedCreditIdr) || 0;
      if (forfeitWrap && forfeitText && forfeitCb) {
        if (forfeited > 0) {
          forfeitWrap.classList.remove("hidden");
          forfeitText.textContent = isId
            ? `Saya menyetujui sisa kredit sebesar ${formatIdrExact(forfeited)} tidak dapat di-refund atau digunakan kembali.`
            : `I agree that the remaining ${formatIdrExact(forfeited)} credit cannot be refunded or reused.`;
        } else {
          forfeitWrap.classList.add("hidden");
          forfeitCb.checked = false;
        }
      }

      if (submitBtn) {
        const needsConsent = forfeited > 0 && !forfeitCb?.checked;
        submitBtn.disabled = !s.canSubmit || needsConsent;
        submitBtn.textContent = isId
          ? `Tukar & Kirim ${s.itemCount} Item Sekarang →`
          : `Swap & Deliver ${s.itemCount} Item(s) Now →`;
      }
      return;
    }

    // Upgrade mode
    if (bundleBox) bundleBox.classList.add("hidden");
    if (singleRow) singleRow.classList.remove("hidden");
    if (!selectedExchangeItem) {
      confirmBar.classList.add("hidden");
      return;
    }
    const diff = Number(selectedExchangeItem.diffIdr) || 0;
    confirmBar.classList.remove("hidden");
    if (nameEl) nameEl.textContent = selectedExchangeItem.name;
    if (diffEl) {
      diffEl.textContent = isId ? `Tambah ${formatIdrExact(diff)} (QRIS)` : `Pay +${formatIdrExact(diff)} (QRIS)`;
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = isId ? "Lanjut Bayar Selisih QRIS →" : "Pay Difference via QRIS →";
    }
  }

  function renderExchangePanelState(options) {
    renderExchangeBundleChips();
    renderExchangeItemList(options);
    renderExchangeConfirmBar();
  }

  function scheduleBundleServerSync(nextNames) {
    const maxAllowed = Number(exchangeBundleSummary?.maxItems) || 30;
    selectedBundleItemNames = nextNames.slice(0, maxAllowed);
    const selectedSet = new Set(selectedBundleItemNames.map((n) => String(n).toLowerCase()));
    for (const it of exchangeOptionsList) {
      it.selectedInBundle = selectedSet.has(it._searchKey || String(it.name || "").toLowerCase());
    }
    exchangeBundleSyncing = true;
    renderExchangePanelState({ preserveScroll: true });

    if (exchangeBundleSyncTimer) clearTimeout(exchangeBundleSyncTimer);
    const snapshotNames = [...selectedBundleItemNames];
    exchangeBundleSyncTimer = setTimeout(() => {
      void fetchExchangeOptionsForOrder(snapshotNames);
    }, 180);
  }

  function onExchangeForfeitCheckboxChange() {
    renderExchangeConfirmBar();
  }

  function clearBundleSelections() {
    const forfeitCb = document.getElementById("exchangeForfeitCheckbox");
    if (forfeitCb) forfeitCb.checked = false;
    scheduleBundleServerSync([]);
  }

  function removeBundleItemByIndex(idx) {
    const next = selectedBundleItemNames.filter((_, i) => i !== idx);
    scheduleBundleServerSync(next);
  }

  function renderExchangeItemList(options = {}) {
    const listEl = document.getElementById("exchangeItemList");
    const searchEl = document.getElementById("exchangeItemSearch");
    if (!listEl) return;
    const isId = isIdLang();
    const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
    const prevScrollTop = options && options.preserveScroll ? listEl.scrollTop : 0;

    if (exchangeOptionsLoading && exchangeOptionsList.length === 0) {
      listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${isId ? "Memuat daftar item pengganti..." : "Loading replacement items..."}</div>`;
      return;
    }

    const modeFiltered = exchangeOptionsList.filter((it) => {
      const t = it.exchangeType || (Number(it.diffIdr) > 0 ? "UPGRADE" : "SAME_PRICE");
      return exchangeSubMode === "upgrade" ? t === "UPGRADE" : t === "SAME_PRICE" || t === "BUNDLE_ELIGIBLE";
    });
    const filtered = q
      ? modeFiltered.filter((it) => (it._searchKey || String(it.name || "").toLowerCase()).includes(q))
      : modeFiltered;
    if (filtered.length === 0) {
      const { bundleCount: availBundle, upgradeCount: availUpgrade } = getExchangeModeCounts();
      if (modeFiltered.length > 0 && q) {
        listEl.innerHTML = `
          <div class="p-3 text-center text-slate-400 text-[11px] space-y-2">
            <div>${isId ? "Tidak ada item yang cocok dengan pencarian." : "No items match your search."}</div>
            <button type="button" onclick="clearExchangeItemSearch()" class="px-2.5 py-1 rounded-lg bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-[10px]">${isId ? "Reset Pencarian" : "Reset Search"}</button>
          </div>
        `;
      } else if (exchangeSubMode === "upgrade" && modeFiltered.length === 0 && availBundle > 0) {
        listEl.innerHTML = `
          <div class="p-3 text-center text-slate-300 text-[11px] space-y-2">
            <div>${isId ? "Item ini sudah berada di harga tertinggi. Gunakan tab <strong>Tukar ≤ Kredit</strong> untuk menukar dengan item lain." : "This item is already at the top price tier. Use <strong>Swap ≤ Credit</strong> to choose replacement items."}</div>
            <button type="button" onclick="setExchangeSubMode('bundle')" class="px-2.5 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px]">${isId ? "Buka Tab Tukar ≤ Kredit →" : "Open Swap ≤ Credit →"}</button>
          </div>
        `;
      } else if (exchangeSubMode === "bundle" && modeFiltered.length === 0 && availUpgrade > 0) {
        listEl.innerHTML = `
          <div class="p-3 text-center text-slate-300 text-[11px] space-y-2">
            <div>${isId ? "Tidak ada item yang lebih murah atau seharga dari kredit pesanan ini. Gunakan tab <strong>Upgrade</strong> untuk naik ke item lebih tinggi." : "No items are cheaper or equal to this order credit. Use <strong>Upgrade</strong> to switch to a higher-tier item."}</div>
            <button type="button" onclick="setExchangeSubMode('upgrade')" class="px-2.5 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px]">${isId ? "Buka Tab Upgrade →" : "Open Upgrade Tab →"}</button>
          </div>
        `;
      } else {
        listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${isId ? "Tidak ada item pengganti yang tersedia." : "No replacement items available."}</div>`;
      }
      return;
    }

    const bundleCount = selectedBundleItemNames.length;
    const visibleItems = filtered.slice(0, exchangeListLimit);
    const remainingCount = filtered.length - visibleItems.length;

    const rowsHtml = visibleItems
      .map((it) => {
        const optIdx = typeof it._optIdx === "number" ? it._optIdx : exchangeOptionsList.indexOf(it);
        const diff = Number(it.diffIdr) || 0;
        if (exchangeSubMode === "upgrade") {
          const isSelected = selectedExchangeItem && selectedExchangeItem.name === it.name;
          return `
            <button
              type="button"
              onclick="selectExchangeOption(${optIdx})"
              class="zwush-list-row w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                isSelected
                  ? "bg-[#14274E] border-[#2D8CFF] text-white"
                  : "bg-[#0C1A35] border-[#15284D] hover:border-[#254B8C] text-slate-200"
              }"
            >
              <div class="min-w-0">
                <div class="font-bold text-xs truncate">${escapeHtml(it.name)}</div>
                <div class="text-[10px] text-slate-400 font-mono">${formatIdrExact(it.storePriceIdr)} • ${it.minecoins || 0} Coins</div>
              </div>
              <span class="px-2 py-0.5 rounded-lg border font-mono text-[10px] font-extrabold shrink-0 bg-sky-500/15 border-sky-400/35 text-sky-300">+ ${formatIdrExact(diff)}</span>
            </button>
          `;
        }

        const isSelected = Boolean(it.selectedInBundle);
        const canAdd = Boolean(it.canAddToBundle);
        const disabled = !isSelected && !canAdd;
        const badgeText = isSelected
          ? isId
            ? "Dipilih ✓"
            : "Selected ✓"
          : diff === 0 && bundleCount === 0
          ? isId
            ? "Pas Kredit"
            : "Exact Match"
          : disabled
          ? isId
            ? "Melebihi Sisa"
            : "Over Credit"
          : isId
          ? "+ Pilih"
          : "+ Add";
        const badgeCls = isSelected
          ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300"
          : disabled
          ? "bg-slate-800/70 border-slate-700 text-slate-500"
          : "bg-sky-500/15 border-sky-400/35 text-sky-300";

        return `
          <button
            type="button"
            ${disabled ? "disabled" : ""}
            onclick="toggleBundleExchangeOption(${optIdx})"
            class="zwush-list-row w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
              isSelected
                ? "bg-[#14274E] border-[#2D8CFF] text-white"
                : disabled
                ? "bg-[#081226] border-[#111F3D] text-slate-500 opacity-60 cursor-not-allowed"
                : "bg-[#0C1A35] border-[#15284D] hover:border-[#254B8C] text-slate-200"
            }"
          >
            <div class="min-w-0">
              <div class="font-bold text-xs truncate">${escapeHtml(it.name)}</div>
              <div class="text-[10px] text-slate-400 font-mono">${formatIdrExact(it.storePriceIdr)} • ${it.minecoins || 0} Coins</div>
            </div>
            <span class="px-2 py-0.5 rounded-lg border font-mono text-[10px] font-extrabold shrink-0 ${badgeCls}">${badgeText}</span>
          </button>
        `;
      })
      .join("");

    const loadMoreHtml =
      remainingCount > 0
        ? `<button type="button" onclick="loadMoreExchangeItems()" class="w-full py-2 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-sky-300 font-bold text-[11px] transition-colors">${isId ? `Tampilkan lebih banyak (+${remainingCount})` : `Show more (+${remainingCount})`}</button>`
        : "";

    listEl.innerHTML = rowsHtml + loadMoreHtml;
    if (options && options.preserveScroll) {
      listEl.scrollTop = prevScrollTop;
    }
  }

  function toggleBundleExchangeOption(optIdx) {
    const item = typeof optIdx === "number" ? exchangeOptionsList[optIdx] || null : null;
    if (!item) return;
    const errEl = document.getElementById("exchangeItemError");
    if (errEl) errEl.classList.add("hidden");

    const exists = selectedBundleItemNames.some((n) => n.toLowerCase() === item.name.toLowerCase());
    if (exists) {
      const next = selectedBundleItemNames.filter((n) => n.toLowerCase() !== item.name.toLowerCase());
      scheduleBundleServerSync(next);
      return;
    }
    if (!item.canAddToBundle) return;
    const next = [...selectedBundleItemNames, item.name];
    scheduleBundleServerSync(next);
  }

  function selectExchangeOption(optIndexOrName) {
    const found =
      typeof optIndexOrName === "number"
        ? exchangeOptionsList[optIndexOrName] || null
        : exchangeOptionsList.find((i) => i.name === optIndexOrName) || null;
    selectedExchangeItem = found;
    const errEl = document.getElementById("exchangeItemError");
    if (errEl) errEl.classList.add("hidden");
    renderExchangePanelState();
  }

  function toggleBuyerPaidCancelForm(forceOpen) {
    const form = document.getElementById("buyerPaidCancelForm");
    const errEl = document.getElementById("buyerCancelError");
    const input = document.getElementById("buyerCancelReasonInput");
    const ownedTabs = document.getElementById("alreadyOwnedActionTabs");
    if (!form) return;
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : form.classList.contains("hidden");
    if (!shouldOpen && ownedTabs && !ownedTabs.classList.contains("hidden") && alreadyOwnedActiveTab === "refund") {
      setAlreadyOwnedTab("exchange");
      return;
    }
    form.classList.toggle("hidden", !shouldOpen);
    if (errEl) errEl.classList.add("hidden");
    if (shouldOpen && input) {
      input.focus();
    }
  }

  function pickBuyerCancelReason(text) {
    const input = document.getElementById("buyerCancelReasonInput");
    const errEl = document.getElementById("buyerCancelError");
    if (errEl) errEl.classList.add("hidden");
    if (input) {
      input.value = String(text || "");
      input.focus();
    }
  }

  async function submitBuyerPaidCancel() {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    const isId = isIdLang();
    const input = document.getElementById("buyerCancelReasonInput");
    const errEl = document.getElementById("buyerCancelError");
    const btn = document.getElementById("buyerCancelConfirmBtn");
    const reason = (input ? input.value : "").trim();
    if (errEl) errEl.classList.add("hidden");
    if (reason.length < 3) {
      if (errEl) {
        errEl.textContent = isId
          ? "Mohon isi alasan pembatalan minimal 3 karakter."
          : "Please enter a cancellation reason (at least 3 characters).";
        errEl.classList.remove("hidden");
      }
      if (input) input.focus();
      return;
    }

    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = isId ? "Membatalkan..." : "Cancelling...";
    }

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(currentOrderData.order_id)}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Order-Token": currentOrderData.access_token,
        },
        body: JSON.stringify({ reason }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || (isId ? "Gagal membatalkan pesanan." : "Failed to cancel order."));
      }

      if (input) input.value = "";
      applyLiveOrderStatus("CANCELLED", {
        ...data,
        paid: data.paid !== undefined ? data.paid : true,
        cancelledBy: data.cancelledBy || "BUYER",
        cancelReason: data.cancelReason || reason,
        cancelledAt: data.cancelledAt || new Date().toISOString(),
        refundRequestedAt: data.refundRequestedAt || new Date().toISOString(),
        refundRequestedReason: data.refundRequestedReason || reason,
      });
    } catch (err) {
      if (errEl) {
        errEl.textContent = (err && err.message) || (isId ? "Gagal membatalkan pesanan." : "Failed to cancel order.");
        errEl.classList.remove("hidden");
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  function notifyRefundRequestInBackground(orderId, accessToken, reason, source) {
    if (!orderId || !accessToken) return;
    fetch(`/api/orders/${encodeURIComponent(orderId)}/request-refund`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Order-Token": accessToken,
      },
      body: JSON.stringify({ reason, source }),
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((data) => {
        if (!data || !data.success) return;
        const requestedAt = data.refundRequestedAt || new Date().toISOString();
        const requestedReason = data.refundRequestedReason || reason;
        if (currentOrderData && currentOrderData.order_id === orderId) {
          currentOrderData.refund_requested_at = requestedAt;
          currentOrderData.refund_requested_reason = requestedReason;
          saveOrderToLocalHistory({ ...currentOrderData });
          const noticeEl = document.getElementById("qrisRefundLoggedNotice");
          const expBadge = document.getElementById("qrisCancelledPaidBadge");
          const isId = isIdLang();
          if (noticeEl && String(currentOrderData.status || "").toUpperCase() === "CANCELLED") {
            noticeEl.textContent = isId
              ? "✓ Permintaan refund sudah tercatat di Admin. Klik tombol di bawah jika belum chat WhatsApp."
              : "✓ Refund request logged with Admin. Tap below if you haven't messaged WhatsApp yet.";
            noticeEl.classList.remove("hidden");
          }
          if (expBadge && String(currentOrderData.status || "").toUpperCase() === "CANCELLED") {
            expBadge.textContent = isId ? "DIBATALKAN • MENUNGGU REFUND" : "CANCELLED • REFUND REQUESTED";
          }
        } else {
          const histOrd = lastRenderedHistoryMap.get(orderId);
          if (histOrd) {
            histOrd.refund_requested_at = requestedAt;
            histOrd.refund_requested_reason = requestedReason;
            saveOrderToLocalHistory({ ...histOrd });
          }
        }
      })
      .catch(() => {});
  }

  function onRefundWaLinkClick(source) {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    const reason =
      currentOrderData.cancel_reason ||
      currentOrderData.failure_reason ||
      "Pembeli klik tombol Refund via WhatsApp";
    const sourceLabel =
      source === "retry_panel_refund"
        ? "Web (Ganti Gamertag → Refund WA)"
        : source === "cancelled_refund_btn"
        ? "Web (Ajukan Refund WA)"
        : "Web (Kendala Pesanan → WA)";
    notifyRefundRequestInBackground(currentOrderData.order_id, currentOrderData.access_token, reason, sourceLabel);
  }

  function onHistoryRefundWaClick(orderId) {
    if (!orderId) return;
    let ord = lastRenderedHistoryMap.get(orderId) || null;
    if (!ord) {
      try {
        const localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
        ord = localOrders.find((o) => o && o.order_id === orderId) || null;
      } catch {}
    }
    if (!ord || !ord.access_token) return;
    const reason = ord.cancel_reason || ord.failure_reason || "Pembeli klik Refund WA dari Riwayat";
    notifyRefundRequestInBackground(orderId, ord.access_token, reason, "Web (Riwayat Pesanan)");
  }

  async function submitExchangeItem() {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    const isId = isIdLang();
    const errEl = document.getElementById("exchangeItemError");
    const btn = document.getElementById("exchangeSubmitBtn");
    if (errEl) errEl.classList.add("hidden");

    let payloadBody = null;
    if (exchangeSubMode === "bundle") {
      if (!exchangeBundleSummary || !exchangeBundleSummary.canSubmit || selectedBundleItemNames.length === 0) return;
      const forfeitCb = document.getElementById("exchangeForfeitCheckbox");
      const forfeited = Number(exchangeBundleSummary.forfeitedCreditIdr) || 0;
      if (forfeited > 0 && !forfeitCb?.checked) {
        if (errEl) {
          errEl.textContent = isId
            ? "Centang persetujuan sisa kredit tidak dapat di-refund terlebih dahulu."
            : "Please confirm the non-refundable credit remainder notice first.";
          errEl.classList.remove("hidden");
        }
        return;
      }
      payloadBody = {
        itemNames: selectedBundleItemNames,
        confirmForfeitRemainder: Boolean(forfeitCb?.checked),
      };
    } else {
      if (!selectedExchangeItem) return;
      payloadBody = { itemName: selectedExchangeItem.name };
    }

    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = isId ? "Memproses..." : "Processing...";
    }

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(currentOrderData.order_id)}/exchange-item`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Order-Token": currentOrderData.access_token,
        },
        body: JSON.stringify(payloadBody),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || (isId ? "Gagal menukar item." : "Failed to exchange item."));
      }

      if (data.mode === "UPGRADE_QRIS") {
        const ord = data.order || data;
        const upgradePayload = {
          order_id: ord.id || ord.orderId,
          access_token: ord.accessToken || "",
          item_id: selectedExchangeItem?.id || currentOrderData.item_id,
          item_name: ord.itemName || selectedExchangeItem?.name,
          num_badge: currentOrderData.num_badge || "UPG",
          gamertag: ord.gamertag || currentOrderData.gamertag,
          phone_number: currentOrderData.phone_number || "",
          voucher_code: "",
          voucher_discount: 0,
          original_price: Number(ord.originalPrice) || 0,
          base_price: Number(ord.basePrice) || 0,
          unique_code: Number(ord.uniqueCode) || 0,
          credit_applied: Number(ord.creditAppliedNominal ?? data.creditAppliedNominal) || 0,
          parent_order_id: ord.parentOrderId || data.parentOrderId || currentOrderData.order_id,
          recovery_attempts: 0,
          recovery: null,
          amount: ord.totalNominal,
          pricing: ord.pricing || null,
          qris_url: ord.qrDataUrl || "",
          qris_string: ord.qrisString || "",
          status: ord.status || "PENDING_PAYMENT",
          created_at: ord.createdAt || new Date().toISOString(),
          expired_at: ord.expiresAt,
        };
        saveOrderToLocalHistory(upgradePayload);
        persistActiveOrder(upgradePayload);
        syncOrderUrlParam(upgradePayload.order_id);
        renderQrisStep(upgradePayload);
        return;
      }

      if (data.mode === "BUNDLE_SWAP" && Array.isArray(data.childOrders)) {
        saveOrderToLocalHistory({
          ...currentOrderData,
          status: "EXCHANGED",
          failure_reason: data.parent?.failureReason || "Exchanged",
        });

        const childPayloads = data.childOrders.map((ch) => {
          const payload = {
            order_id: ch.orderId,
            access_token: ch.accessToken || "",
            item_name: ch.itemName,
            num_badge: "BDL",
            gamertag: ch.gamertag || currentOrderData.gamertag,
            phone_number: currentOrderData.phone_number || "",
            voucher_code: "",
            voucher_discount: 0,
            original_price: Number(ch.originalPrice) || 0,
            base_price: Number(ch.basePrice) || 0,
            unique_code: Number(ch.uniqueCode) || 0,
            credit_applied: Number(ch.creditAppliedNominal) || 0,
            parent_order_id: ch.parentOrderId || data.parentOrderId || currentOrderData.order_id,
            recovery_attempts: Number(ch.recoveryAttempts) || 0,
            recovery: ch.recovery || null,
            amount: Number(ch.totalNominal) || 0,
            pricing: ch.pricing || null,
            status: ch.status || "QUEUED",
            created_at: ch.createdAt || new Date().toISOString(),
            expired_at: ch.expiresAt,
          };
          saveOrderToLocalHistory(payload);
          return payload;
        });

        const bundleParentOrder = {
          ...currentOrderData,
          order_id: data.parentOrderId || currentOrderData.order_id,
          item_name: isId
            ? `${childPayloads.length} Item Pengganti`
            : `${childPayloads.length} Replacement Items`,
          amount: Number(currentOrderData.amount ?? data.creditIdr) || 0,
          credit_applied: Number(data.totalBundlePriceIdr) || 0,
          status: computeCompositeBundleStatus(childPayloads),
          failure_reason: null,
          bundle_orders: childPayloads,
        };
        persistActiveOrder(bundleParentOrder);
        syncOrderUrlParam(bundleParentOrder.order_id);
        renderQrisStep(bundleParentOrder);
        return;
      }

      // Instant Swap (same price 1-item)
      applyLiveOrderStatus(data.status || "QUEUED", data);
      startPaymentPolling();
    } catch (err) {
      if (errEl) {
        errEl.textContent = (err && err.message) || (isId ? "Gagal memproses penukaran item." : "Exchange failed.");
        errEl.classList.remove("hidden");
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
        renderExchangeConfirmBar();
      }
    }
  }

  // Expose inline HTML handlers
  Object.assign(window, {
    openGamertagSetupModal,
    closeGamertagSetupModal,
    skipInitialGamertag,
    saveInitialGamertag,
    toggleAccountPopover,
    closeAccountPopover,
    selectRegionManual,
    setThemePreference,
    toggleQuickTheme,
    toggleCompareDropdown,
    selectCompareItem,
    toggleCatalogSortDropdown,
    selectCatalogSort,
    setCatalogCategory,
    stepPromoSlide,
    goToPromoSlide,
    triggerPromoBannerAction,
    goToCatalogPage,
    clearCatalogSearch,
    openCheckoutModal,
    closeCheckoutModal,
    toggleModalItemPicker,
    selectModalItem,
    applyVoucherCode,
    removeVoucherCode,
    openGamertagConfirmModal,
    closeGamertagConfirmModal,
    confirmAndCreateQrisOrder,
    createQrisOrder,
    bootstrapStorefront,
    hydrateFromBackend,
    downloadQrisImage,
    checkPaymentOnce,
    cancelActiveOrderAndBack,
    copyReceiptText,
    finishAndResetModal,
    openHistoryModal,
    closeHistoryModal,
    setHistoryViewMode,
    openHistoryOrderDetail,
    reopenActiveOrderModal,
    resumeFromHistory,
    copyHistoryOrderReceipt,
    openLegalModal,
    closeLegalModal,
    setAlreadyOwnedTab,
    submitRetryGamertag,
    setExchangeSubMode,
    clearExchangeItemSearch,
    onExchangeSearchInput,
    loadMoreExchangeItems,
    renderExchangeItemList,
    toggleBundleExchangeOption,
    removeBundleItemByIndex,
    clearBundleSelections,
    onExchangeForfeitCheckboxChange,
    openBundleChildRecovery,
    selectExchangeOption,
    submitExchangeItem,
    toggleBuyerPaidCancelForm,
    pickBuyerCancelReason,
    submitBuyerPaidCancel,
    onRefundWaLinkClick,
    onHistoryRefundWaClick,
  });

  // =========================================================================
  // NAVBAR SCROLL GLASS, SECTION SPY & SCROLL REVEAL
  // =========================================================================
  function initNavbarScrollAndSpy() {
    const pill = document.getElementById("navGlassPill");
    const sections = [
      { sectionEl: document.getElementById("cara-pesan"), linkId: "navLinkSteps", linkEl: document.getElementById("navLinkSteps"), top: 0 },
      { sectionEl: document.getElementById("perbandingan"), linkId: "navLinkCompare", linkEl: document.getElementById("navLinkCompare"), top: 0 },
      { sectionEl: document.getElementById("katalog"), linkId: "navLinkCatalog", linkEl: document.getElementById("navLinkCatalog"), top: 0 },
    ];

    const recomputeOffsets = () => {
      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        if (s.sectionEl) s.top = s.sectionEl.offsetTop;
      }
    };
    refreshNavSpyOffsets = recomputeOffsets;
    recomputeOffsets();

    let ticking = false;
    let lastScrolled = null;
    let lastActiveLinkId = null;

    const updateNav = () => {
      ticking = false;
      const y = window.scrollY || window.pageYOffset || 0;
      const scrolled = y > 16;
      if (pill && scrolled !== lastScrolled) {
        lastScrolled = scrolled;
        pill.classList.toggle("is-scrolled", scrolled);
      }

      if (window.innerWidth < 1024) return;

      let activeLinkId = "";
      const marker = y + 150;
      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        if (s.sectionEl && s.top <= marker) {
          activeLinkId = s.linkId;
        }
      }

      if (activeLinkId !== lastActiveLinkId) {
        lastActiveLinkId = activeLinkId;
        for (let i = 0; i < sections.length; i++) {
          const s = sections[i];
          if (s.linkEl) {
            s.linkEl.classList.toggle("is-active", s.linkId === activeLinkId);
          }
        }
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateNav);
      }
    };

    let resizeTimer = null;
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(
      "resize",
      () => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(recomputeOffsets, 150);
      },
      { passive: true }
    );
    updateNav();
  }

  function initScrollReveal() {
    const els = document.querySelectorAll("[data-reveal]");
    if (!els || els.length === 0) return;

    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );

    els.forEach((el) => observer.observe(el));
  }

  // =========================================================================
  // INITIALIZATION & EVENT WIRING
  // =========================================================================
  async function bootstrapStorefront() {
    renderCatalog();
    const ok = await loadStorefrontConfigFromCore();
    if (!ok) return;
    await detectBuyerCountryOnLoad();
    await hydrateFromBackend();
    await resumeOrderIfAvailable();
    renderActiveOrderBar();
    const checkoutEl = document.getElementById("checkoutModal");
    const checkoutOpen = Boolean(
      checkoutEl && (checkoutEl.dataset.modalActive === "1" || !checkoutEl.classList.contains("hidden"))
    );
    let skippedThisSession = false;
    try {
      skippedThisSession = sessionStorage.getItem(GAMERTAG_SKIPPED_SESSION_KEY) === "1";
    } catch {}
    if (!savedPlayerGamertag && !skippedThisSession && !checkoutOpen) {
      openGamertagSetupModal(true);
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    initThemeSystem();
    purgeLegacyDemoOrders();
    mountLogos();
    loadSavedGamertag();
    void bootstrapStorefront();
    initNavbarScrollAndSpy();
    initScrollReveal();
    setInterval(rotateLiveFeed, 4500);

    const gtSetupInput = document.getElementById("gtSetupInput");
    if (gtSetupInput) {
      gtSetupInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          saveInitialGamertag();
        }
      });
    }

    const mobileToggleBtn = document.getElementById("mobileMenuToggleBtn");
    const mobileDrawer = document.getElementById("mobileNavDrawer");
    if (mobileToggleBtn && mobileDrawer) {
      mobileToggleBtn.addEventListener("click", () => {
        closeAccountPopover();
        const isOpen = !mobileDrawer.classList.contains("is-open");
        setMobileDrawerOpen(isOpen);
      });
      mobileDrawer.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => setMobileDrawerOpen(false));
      });
    }

    const catalogSearch = document.getElementById("catalogSearchInput");
    const clearSearchBtn = document.getElementById("clearCatalogSearchBtn");
    if (catalogSearch) {
      let searchDebounceTimer = null;
      catalogSearch.addEventListener("input", (e) => {
        catalogSearchQuery = e.target.value;
        currentCatalogPage = 1;
        if (clearSearchBtn) {
          clearSearchBtn.classList.toggle("hidden", !catalogSearchQuery.trim());
        }
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          renderCatalog();
        }, 140);
      });
    }

    renderCatalogSortDropdown();

    const modalPickerSearch = document.getElementById("modalPickerSearch");
    if (modalPickerSearch) {
      let modalPickerDebounceTimer = null;
      modalPickerSearch.addEventListener("input", (e) => {
        const val = e.target.value;
        if (modalPickerDebounceTimer) clearTimeout(modalPickerDebounceTimer);
        modalPickerDebounceTimer = setTimeout(() => {
          renderModalPickerList(val);
        }, 100);
      });
    }

    const modalGamertag = document.getElementById("modalGamertag");
    if (modalGamertag) {
      modalGamertag.addEventListener("input", () => {
        updateModalPriceSummary();
      });
    }

    const closeHistBtn = document.getElementById("closeHistoryModal");
    const searchHistBtn = document.getElementById("searchHistoryBtn");
    const histQueryInput = document.getElementById("historyQueryInput");

    if (closeHistBtn) closeHistBtn.addEventListener("click", closeHistoryModal);
    if (searchHistBtn) searchHistBtn.addEventListener("click", lookupOrderHistory);
    if (histQueryInput) {
      histQueryInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          lookupOrderHistory();
        }
      });
    }

    // Backdrop click dismissal for animated modals
    const modalClosers = [
      { id: "checkoutModal", fn: closeCheckoutModal },
      { id: "historyModal", fn: closeHistoryModal },
      { id: "legalModal", fn: closeLegalModal },
      { id: "gamertagSetupModal", fn: closeGamertagSetupModal },
      { id: "gamertagConfirmModal", fn: () => closeGamertagConfirmModal(false) },
    ];
    modalClosers.forEach(({ id, fn }) => {
      const m = document.getElementById(id);
      if (m) {
        m.addEventListener("click", (e) => {
          if (e.target === m) fn();
        });
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      closeAccountPopover();
      setMobileDrawerOpen(false);
      const cmpMenu = document.getElementById("compareDropdownMenu");
      if (cmpMenu) cmpMenu.classList.remove("is-open");
      setCatalogSortMenuOpen(false);
      const pickMenu = document.getElementById("modalItemPickerMenu");
      if (pickMenu) pickMenu.classList.remove("is-open");

      const topOrder = ["gamertagConfirmModal", "legalModal", "historyModal", "checkoutModal", "gamertagSetupModal"];
      for (const id of topOrder) {
        const el = document.getElementById(id);
        if (el && el.dataset.modalActive === "1") {
          if (id === "gamertagConfirmModal") closeGamertagConfirmModal(false);
          else if (id === "legalModal") closeLegalModal();
          else if (id === "historyModal") closeHistoryModal();
          else if (id === "checkoutModal") closeCheckoutModal();
          else if (id === "gamertagSetupModal") closeGamertagSetupModal();
          break;
        }
      }
    });

    document.addEventListener("click", (e) => {
      const accWrap = document.getElementById("accountDropdownWrapper");
      const accPop = document.getElementById("accountPopover");
      if (accWrap && accPop && !accWrap.contains(e.target)) {
        accPop.classList.remove("is-open");
      }

      if (mobileToggleBtn && mobileDrawer && !mobileToggleBtn.contains(e.target) && !mobileDrawer.contains(e.target)) {
        setMobileDrawerOpen(false);
      }

      const cmpWrap = document.getElementById("compareDropdownWrapper");
      const cmpMenu = document.getElementById("compareDropdownMenu");
      if (cmpWrap && cmpMenu && !cmpWrap.contains(e.target)) {
        cmpMenu.classList.remove("is-open");
      }

      const sortWrap = document.getElementById("catalogSortDropdownWrapper");
      if (sortWrap && !sortWrap.contains(e.target)) {
        setCatalogSortMenuOpen(false);
      }

      const pickWrap = document.getElementById("modalItemPickerWrapper");
      const pickMenu = document.getElementById("modalItemPickerMenu");
      if (pickWrap && pickMenu && !pickWrap.contains(e.target)) {
        pickMenu.classList.remove("is-open");
      }
    });
  });
})();
