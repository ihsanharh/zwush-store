import {
  buildPaginationRange,
  copyTextToClipboardSafe,
  escapeHtml,
  formatIdrExact,
  isBannerImageUrl,
  normalizeWhatsappNumber,
} from "./utils.js";
import {
  closeAnimatedModal as closeModalWithA11y,
  initModalFocusTrap,
  openAnimatedModal as openModalWithA11y,
  syncBodyScrollLock,
} from "./modal-a11y.js";
import { initDelegatedActions } from "./actions.js";
import { createThemeController } from "./theme.js";
import { initNavbarScrollAndSpy as initNavSpyModule, initScrollReveal } from "./nav.js";
import { findCatalogItemByQuery, findPromoBannerIndex, parseStorefrontDeepLink } from "./deeplink.js";
import { createSeasonalThemeEngine } from "./seasonal-theme.js";
import { createPresenceTracker } from "./presence.js";

(function () {
  "use strict";

  const seasonalThemeEngine = createSeasonalThemeEngine();
  const presenceTracker = createPresenceTracker(() => {
    const checkoutEl = document.getElementById("checkoutModal");
    const isCheckoutOpen = Boolean(checkoutEl && !checkoutEl.classList.contains("hidden"));
    const activeTargetGt = isCheckoutOpen
      ? ((document.getElementById("modalGamertag")?.value || "").trim() ||
          (currentOrderData && currentOrderData.gamertag) ||
          savedPlayerGamertag ||
          "")
      : savedPlayerGamertag || "";
    return {
      storeMode: activeStoreMode,
      region: activeRegion?.code || "ID",
      currency: activeRegion?.currency || "IDR",
      lang: activeLang || "id",
      savedGamertag: savedPlayerGamertag || "",
      gamertag: activeTargetGt,
    };
  });

  let storefrontConfig = null;
  let storefrontConfigState = "loading"; // "loading" | "ready" | "error"
  let regionMap = {};
  let regionsList = [];
  let supportedLanguagesList = [];
  let categoriesList = [];
  let legalContentMap = null;
  let whatsappSupportNumber = "";

  const SAVED_GAMERTAG_STORAGE_KEY = "zwush_saved_gamertag";
  const SAVED_WHATSAPP_STORAGE_KEY = "zwush_saved_whatsapp";
  const SAVE_CHECKOUT_INFO_STORAGE_KEY = "zwush_save_checkout_info";
  const GAMERTAG_SKIPPED_SESSION_KEY = "zwush_gamertag_skipped";
  const ACTIVE_ORDER_STORAGE_KEY = "zwush_active_order";
  const LOCAL_HISTORY_STORAGE_KEY = "zwush_order_history";
  const REGION_PREF_STORAGE_KEY = "zwush_region_override";
  const LANG_PREF_STORAGE_KEY = "zwush_lang_override";
  const THEME_PREF_STORAGE_KEY = "zwush_theme_pref";

  let catalogItems = [];
  let catalogLoadState = "loading"; // "loading" | "ready" | "empty" | "error"
  let activeStoreMode = "hive"; // "hive" | "minecoins"
  let activeHiveSaleMeta = null;
  let activeHeroBannerConfig = null;

  const STORE_MODE_UI_I18N = {
    id: {
      heroBadge: "Minecraft Bedrock Minecoins • Kode Redeem 24/7",
      heroTitleHtml: 'Top Up Minecoins Bedrock <span class="text-[#2D8CFF]">Lebih Hemat &amp; Instan</span>',
      heroSubtitle:
        "Nggak perlu kartu kredit atau bayar pajak store lebih mahal. Cukup pilih paket Minecoins, selesaikan pembayaran, dan kode redeem Minecoins langsung dikirim tanpa Gamertag & tanpa password Microsoft.",
      heroPrimaryBtn: "Pilih Paket Minecoins →",
      stepsNoPassword: "Tanpa Gamertag & tanpa password akun Microsoft, langsung dapat kode redeem.",
      step1Title: "Pilih Paket Minecoins",
      step1Desc: "Pilih nominal paket Minecoins Bedrock yang tersedia dari katalog server Zwush Store.",
      step2Title: "Konfirmasi Pesanan",
      step2Desc: "Tidak perlu Gamertag. Pilih paket yang diinginkan lalu lanjutkan konfirmasi pesanan.",
      step3Title: "Selesaikan Pembayaran",
      step3Desc: "Selesaikan pembayaran melalui QRIS dari e-wallet atau mobile banking pilihanmu.",
      step4Title: "Terima & Tukar Kode Redeem",
      step4Desc: "Kode redeem Minecoins langsung dikirim dan bisa ditukar di minecraft.net/redeem.",
      compareDescWithTax:
        "Pilih paket Minecoins di bawah untuk melihat perbandingan harga Store Resmi (termasuk {tax}) vs. harga bersih di Zwush Store.",
      compareDescNoTax:
        "Pilih paket Minecoins di bawah untuk melihat perbandingan langsung harga Store Resmi Minecraft vs. Zwush Store.",
      cmpColOfficial: "Store Resmi (Minecraft)",
      cmpColZwush: "Zwush Store (Minecoins)",
      cmpMethodOfficial: "Beli langsung + pajak store",
      cmpMethodZwush: "Kode Redeem Instan",
      catalogTitle: "Katalog Top Up Minecoins",
      catalogSubtitle:
        "Pilih paket Minecoins Bedrock untuk langsung pesan kode redeem (tanpa Gamertag).",
      catalogSearchPlaceholder: "Cari paket Minecoins...",
      unavailableShort: "Belum tersedia",
      unavailableMinecoinsTitle: "Katalog Minecoins Belum Tersedia",
      unavailableMinecoinsDesc:
        "Data produk Minecoins belum tersedia dari server saat ini. Silakan cek kembali nanti atau kembali ke katalog The Hive Gift.",
      unavailableHiveTitle: "Katalog Belum Tersedia",
      unavailableHiveDesc: "Belum ada data item yang tersedia dari server saat ini.",
      backToHiveBtn: "← Kembali ke The Hive Gift",
    },
    en: {
      heroBadge: "Minecraft Bedrock Minecoins • 24/7 Redeem Codes",
      heroTitleHtml: 'Top Up Bedrock Minecoins <span class="text-[#2D8CFF]">Cheaper &amp; Instant</span>',
      heroSubtitle:
        "No credit card or extra store markup needed. Pick a Minecoins pack, complete payment, and receive your Minecraft Bedrock redeem code with no Gamertag or Microsoft password required.",
      heroPrimaryBtn: "Browse Minecoins Packs →",
      stepsNoPassword: "No Gamertag & no Microsoft password needed. Receive redeem codes directly.",
      step1Title: "Choose Minecoins Pack",
      step1Desc: "Pick an available Bedrock Minecoins pack from the live Zwush Store server catalog.",
      step2Title: "Confirm Your Pack",
      step2Desc: "No Gamertag required. Select the pack you want and confirm your order.",
      step3Title: "Complete Payment",
      step3Desc: "Complete payment easily via QRIS from your preferred e-wallet or banking app.",
      step4Title: "Receive & Redeem Code",
      step4Desc: "Your Minecoins redeem code is delivered and redeemable at minecraft.net/redeem.",
      compareDescWithTax:
        "Select a Minecoins pack below to compare Official Minecraft Store pricing (including {tax}) against Zwush Store.",
      compareDescNoTax:
        "Select a Minecoins pack below to compare Official Minecraft Store pricing against Zwush Store.",
      cmpColOfficial: "Official Store (Minecraft)",
      cmpColZwush: "Zwush Store (Minecoins)",
      cmpMethodOfficial: "Direct purchase + store tax",
      cmpMethodZwush: "Instant Redeem Code",
      catalogTitle: "Minecoins Top Up Catalog",
      catalogSubtitle: "Select any Bedrock Minecoins pack to order redeem codes (no Gamertag needed).",
      catalogSearchPlaceholder: "Search Minecoins packs...",
      unavailableShort: "Not available yet",
      unavailableMinecoinsTitle: "Minecoins Catalog Not Available Yet",
      unavailableMinecoinsDesc:
        "Minecoins product data is not yet available from the server. Please check back later or return to The Hive Gift catalog.",
      unavailableHiveTitle: "Catalog Not Available Yet",
      unavailableHiveDesc: "No items are currently available from the server.",
      backToHiveBtn: "← Back to The Hive Gift",
    },
    zh: {
      heroBadge: "Minecraft 基岩版 Minecoins • 24/7 自动发码",
      heroTitleHtml: '充值基岩版 Minecoins <span class="text-[#2D8CFF]">更省钱 · 即时发码</span>',
      heroSubtitle:
        "无需信用卡或额外商店税费。选择 Minecoins 套餐并完成付款，即可获得 Minecoins 兑换码，无需 Gamertag，也无需微软密码。",
      heroPrimaryBtn: "选择 Minecoins 套餐 →",
      stepsNoPassword: "无需 Gamertag 或微软密码，付款后直接获取兑换码。",
      step1Title: "选择 Minecoins 套餐",
      step1Desc: "从服务器实时目录中选择所需的 Minecoins 套餐。",
      step2Title: "确认订单",
      step2Desc: "无需填写 Gamertag，选择对应套餐即可确认下单。",
      step3Title: "完成支付",
      step3Desc: "使用电子钱包或手机银行扫码完成 QRIS 付款。",
      step4Title: "获取并兑换代码",
      step4Desc: "获取 Minecoins 兑换码并前往 minecraft.net/redeem 兑换。",
      compareDescWithTax: "选择下方 Minecoins 套餐，对比官方商店价格（含 {tax}）与 Zwush Store 净价。",
      compareDescNoTax: "选择下方 Minecoins 套餐，直接对比官方商店与 Zwush Store 价格。",
      cmpColOfficial: "官方商店 (Minecraft)",
      cmpColZwush: "Zwush Store (Minecoins)",
      cmpMethodOfficial: "官方直充 + 税费",
      cmpMethodZwush: "兑换码即时发放",
      catalogTitle: "Minecoins 充值目录",
      catalogSubtitle: "点击任意套餐即可下单兑换码（无需 Gamertag）。",
      catalogSearchPlaceholder: "搜索 Minecoins 套餐...",
      unavailableShort: "暂未开放",
      unavailableMinecoinsTitle: "Minecoins 目录暂未开放",
      unavailableMinecoinsDesc: "服务器暂未提供 Minecoins 商品数据，请稍后再试或返回 The Hive 礼物目录。",
      unavailableHiveTitle: "商品目录暂不可用",
      unavailableHiveDesc: "服务器当前暂无可用商品数据。",
      backToHiveBtn: "← 返回 The Hive 礼物",
    },
    ja: {
      heroBadge: "Minecraft 統合版 Minecoins • 24時間コード発行",
      heroTitleHtml: 'Minecoins チャージを <span class="text-[#2D8CFF]">もっとお得に・即時発行</span>',
      heroSubtitle:
        "クレジットカード不要。パックを選んで支払うだけで引き換えコードをお届けします。ゲーマータグも Microsoft パスワードも不要です。",
      heroPrimaryBtn: "Minecoins パックを見る →",
      stepsNoPassword: "ゲーマータグ・Microsoft パスワード不要で、引き換えコードを直接発行。",
      step1Title: "Minecoins パックを選択",
      step1Desc: "サーバーから取得した最新の Minecoins パックを選択します。",
      step2Title: "注文内容を確認",
      step2Desc: "ゲーマータグは不要です。ご希望のパックを選択して確認します。",
      step3Title: "お支払いを完了",
      step3Desc: "QRIS 等でお支払いを完了します。",
      step4Title: "引き換えコードを受け取る",
      step4Desc: "受け取った引き換えコードは minecraft.net/redeem で利用できます。",
      compareDescWithTax: "下の Minecoins パックを選び、公式ストア価格（{tax} 込み）と Zwush Store を比較してください。",
      compareDescNoTax: "下の Minecoins パックを選び、公式ストアと Zwush Store の価格を比較してください。",
      cmpColOfficial: "公式ストア (Minecraft)",
      cmpColZwush: "Zwush Store (Minecoins)",
      cmpMethodOfficial: "公式購入 + ストア税",
      cmpMethodZwush: "引き換えコード即時発行",
      catalogTitle: "Minecoins チャージ一覧",
      catalogSubtitle: "パックをクリックして引き換えコードをご注文いただけます（ゲーマータグ不要）。",
      catalogSearchPlaceholder: "Minecoins パックを検索...",
      unavailableShort: "未対応・準備中",
      unavailableMinecoinsTitle: "Minecoins カタログは現在利用できません",
      unavailableMinecoinsDesc:
        "サーバーに Minecoins 商品データがまだありません。後ほど確認するか The Hive ギフト一覧へお戻りください。",
      unavailableHiveTitle: "カタログは現在利用できません",
      unavailableHiveDesc: "サーバーから利用可能な商品データが見つかりませんでした。",
      backToHiveBtn: "← The Hive ギフトへ戻る",
    },
    ko: {
      heroBadge: "Minecraft 베드락 Minecoins • 24/7 리딤 코드",
      heroTitleHtml: '베드락 Minecoins 충전 <span class="text-[#2D8CFF]">더 저렴하고 즉시 발급</span>',
      heroSubtitle:
        "신용카드나 추가 수수료 없이 패키지를 선택하고 결제하면 Minecoins 리딤 코드를 받아볼 수 있습니다. 게이머태그와 Microsoft 비밀번호가 필요 없습니다.",
      heroPrimaryBtn: "Minecoins 패키지 보기 →",
      stepsNoPassword: "게이머태그 및 Microsoft 비밀번호 불필요, 리딤 코드 즉시 발급.",
      step1Title: "Minecoins 패키지 선택",
      step1Desc: "서버 실시간 카탈로그에서 원하는 Minecoins 패키지를 선택하세요.",
      step2Title: "주문 확인",
      step2Desc: "게이머태그는 필요 없습니다. 원하는 패키지를 선택해 주문을 진행하세요.",
      step3Title: "결제 완료",
      step3Desc: "QRIS 등 간편 결제로 결제를 완료하세요.",
      step4Title: "리딤 코드 수령",
      step4Desc: "받은 리딤 코드는 minecraft.net/redeem 에서 바로 등록할 수 있습니다.",
      compareDescWithTax: "아래 Minecoins 패키지를 선택해 공식 스토어 가격({tax} 포함)과 Zwush Store를 비교하세요.",
      compareDescNoTax: "아래 Minecoins 패키지를 선택해 공식 스토어와 Zwush Store 가격을 비교하세요.",
      cmpColOfficial: "공식 스토어 (Minecraft)",
      cmpColZwush: "Zwush Store (Minecoins)",
      cmpMethodOfficial: "직접 구매 + 스토어 세금",
      cmpMethodZwush: "리딤 코드 즉시 발급",
      catalogTitle: "Minecoins 충전 카탈로그",
      catalogSubtitle: "패키지를 클릭해 리딤 코드를 주문할 수 있습니다 (게이머태그 불필요).",
      catalogSearchPlaceholder: "Minecoins 패키지 검색...",
      unavailableShort: "준비 중",
      unavailableMinecoinsTitle: "Minecoins 카탈로그 준비 중",
      unavailableMinecoinsDesc:
        "현재 서버에 Minecoins 상품 데이터가 없습니다. 나중에 다시 확인하거나 The Hive 기프트 카탈로그로 돌아가세요.",
      unavailableHiveTitle: "카탈로그를 이용할 수 없습니다",
      unavailableHiveDesc: "현재 서버에서 제공되는 상품 데이터가 없습니다.",
      backToHiveBtn: "← The Hive 기프트로 돌아가기",
    },
  };

  function trMode(key, params) {
    const pack = STORE_MODE_UI_I18N[activeLang] || STORE_MODE_UI_I18N.id;
    let text = pack[key] || STORE_MODE_UI_I18N.id[key] || key;
    if (params && typeof params === "object") {
      text = String(text).replace(/\{(\w+)\}/g, (_m, k) => (params[k] !== undefined ? String(params[k]) : ""));
    }
    return text;
  }

  function applyStoreModeSectionCopy() {
    const isCoins = activeStoreMode === "minecoins";
    document.documentElement.dataset.storeMode = activeStoreMode;
    document.querySelectorAll("[data-store-mode-btn]").forEach((btn) => {
      const target = btn.getAttribute("data-store-mode-btn");
      const active = target === activeStoreMode;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    });
    const setT = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    const setH = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = val;
    };
    const setP = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.placeholder = val;
    };
    if (isCoins) {
      setT("heroBadgeText", trMode("heroBadge"));
      setH("heroTitle", trMode("heroTitleHtml"));
      setT("heroSubtitle", trMode("heroSubtitle"));
      setT("heroPrimaryBtn", trMode("heroPrimaryBtn"));
      setT("stepsNoPasswordNote", trMode("stepsNoPassword"));
      setT("step1Title", trMode("step1Title"));
      setT("step1Desc", trMode("step1Desc"));
      setT("step2Title", trMode("step2Title"));
      setT("step2Desc", trMode("step2Desc"));
      setT("step3Title", trMode("step3Title"));
      setT("step3Desc", trMode("step3Desc"));
      setT("step4Title", trMode("step4Title"));
      setT("step4Desc", trMode("step4Desc"));
      setT(
        "compareSectionDesc",
        activeRegion?.taxLabel
          ? trMode("compareDescWithTax", { tax: activeRegion.taxLabel })
          : trMode("compareDescNoTax")
      );
      setT("cmpColOfficial", trMode("cmpColOfficial"));
      setT("cmpColZwush", trMode("cmpColZwush"));
      setT("cmpMethodOfficial", trMode("cmpMethodOfficial"));
      setT("cmpMethodZwush", trMode("cmpMethodZwush"));
      setT("catalogSectionTitle", trMode("catalogTitle"));
      setT("catalogSubtitle", trMode("catalogSubtitle"));
      setP("catalogSearchInput", trMode("catalogSearchPlaceholder"));
    } else {
      setT("heroBadgeText", tr("heroBadge"));
      setH("heroTitle", tr("heroTitleHtml"));
      setT("heroSubtitle", tr("heroSubtitle"));
      setT("heroPrimaryBtn", tr("heroPrimaryBtn"));
      setT("stepsNoPasswordNote", tr("stepsNoPassword"));
      setT("step1Title", tr("step1Title"));
      setT("step1Desc", tr("step1Desc"));
      setT("step2Title", tr("step2Title"));
      setT("step2Desc", tr("step2Desc"));
      setT("step3Title", tr("step3Title"));
      setT("step3Desc", tr("step3Desc"));
      setT("step4Title", tr("step4Title"));
      setT("step4Desc", tr("step4Desc"));
      setT(
        "compareSectionDesc",
        activeRegion?.taxLabel ? tr("compareDescWithTax", { tax: activeRegion.taxLabel }) : tr("compareDescNoTax")
      );
      setT("cmpColOfficial", tr("cmpColOfficial"));
      setT("cmpColZwush", tr("cmpColZwush"));
      setT("cmpMethodOfficial", tr("cmpMethodOfficial"));
      setT("cmpMethodZwush", tr("cmpMethodZwush"));
      setT("catalogSectionTitle", tr("catalogTitle"));
      setT("catalogSubtitle", tr("catalogSubtitle"));
      setP("catalogSearchInput", tr("catalogSearchPlaceholder"));
    }
  }

  function setStoreMode(mode, options = {}) {
    const next = mode === "minecoins" ? "minecoins" : "hive";
    const changed = next !== activeStoreMode;
    activeStoreMode = next;
    applyStoreModeSectionCopy();
    if (changed || options.forceReload) {
      catalogItems = [];
      activeHiveSaleMeta = null;
      selectedCompareItemId = null;
      activeCatalogCategory = "all";
      currentCatalogPage = 1;
      lastCategoryTabsKey = "";
      catalogLoadState = "loading";
      renderComparisonTable();
      renderHeroLimitedStrip();
      renderHiveSaleShowcase();
      renderCatalog();
      if (storefrontConfigState === "ready") void hydrateFromBackend();
      presenceTracker.report({
        stage: "browsing",
        section: "catalog",
        action: next === "minecoins" ? "viewing_minecoins" : "viewing_hive",
        detail: next === "minecoins" ? "Minecoins" : "The Hive",
      }, { immediate: true });
    }
    if (options.scrollTo) {
      const targetEl = document.getElementById(options.scrollTo);
      if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  async function loadServerThemeConfig(prefetchedThemePromise) {
    try {
      const res = await (prefetchedThemePromise || fetch("/api/theme/config", { signal: AbortSignal.timeout(5000) }));
      if (res && res.ok) {
        const data = await res.json();
        const cfg = data?.theme || data?.config || data;
        if (cfg) {
          seasonalThemeEngine.applyServerThemeConfig(cfg);
          renderHeroLimitedStrip();
          return;
        }
      }
    } catch {}
    if (storefrontConfig?.theme) {
      seasonalThemeEngine.applyServerThemeConfig(storefrontConfig.theme);
    } else if (!window.__ZWUSH_SERVER_THEME__) {
      seasonalThemeEngine.applyServerThemeConfig({ event: "default", fxEnabled: true }, { persist: false });
    }
    renderHeroLimitedStrip();
  }

  let liveFeedItems = [];
  let liveFeedIndex = 0;
  let liveTotalCompleted = null;
  let liveTotalTokensSent = null;
  let liveAvgDeliverySeconds = null;
  let statsLoadState = "loading"; // "loading" | "ready" | "error"

  let savedPlayerGamertag = "";
  let savedPlayerWhatsapp = "";
  let rememberCheckoutInfo = true;
  let activeRegion = null;
  let activeLang = "id";
  let manualLangOverride = "";
  let selectedCompareItemId = "";
  let activeCatalogCategory = "all";
  let catalogSearchQuery = "";
  let catalogSortBy = "popular";
  const CATALOG_PAGE_SIZE = 12;
  let currentCatalogPage = 1;
  const ACTIVE_VOUCHER_SESSION_KEY = "zwush_active_voucher";
  let pendingPrefillVoucherCode = "";
  let activeCatalogVoucher = null;
  let catalogHydrateSeq = 0;

  function sanitizeVoucherCodeInput(rawCode) {
    return String(rawCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 32);
  }

  function loadSessionVoucherCode() {
    try {
      return sanitizeVoucherCodeInput(sessionStorage.getItem(ACTIVE_VOUCHER_SESSION_KEY) || "");
    } catch {
      return "";
    }
  }

  function saveSessionVoucherCode(rawCode) {
    const clean = sanitizeVoucherCodeInput(rawCode);
    try {
      if (clean) {
        sessionStorage.setItem(ACTIVE_VOUCHER_SESSION_KEY, clean);
      } else {
        sessionStorage.removeItem(ACTIVE_VOUCHER_SESSION_KEY);
      }
    } catch {}
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Fetches an endpoint with automatic exponential-backoff retries on transient
   * network errors, timeouts, 408/429, or 5xx responses (never retries 400/403/404).
   */
  async function fetchWithRetry(url, options = {}) {
    const attempts = Math.max(1, Number(options.attempts) || 3);
    const timeoutMs = Math.max(2000, Number(options.timeoutMs) || 8500);
    const retryDelays = Array.isArray(options.retryDelays) ? options.retryDelays : [750, 1750];
    let lastRes = null;

    for (let i = 0; i < attempts; i++) {
      try {
        const res =
          i === 0 && options.initialPromise
            ? await options.initialPromise
            : await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
        if (res && res.ok) return res;
        lastRes = res || null;
        const status = res ? Number(res.status) || 0 : 0;
        const retryable = !res || status === 0 || status === 408 || status === 429 || status >= 500;
        if (!retryable) return res;
      } catch {
        lastRes = null;
      }
      if (i < attempts - 1) {
        const delay = Number(retryDelays[Math.min(i, retryDelays.length - 1)]) || 1000;
        await sleepMs(delay);
      }
    }
    return lastRes;
  }

  function formatPromoCtaInnerHtml(labelText, options = {}) {
    const clean = String(labelText || "").trim();
    const appendArrow = options.appendArrow !== false;
    const hasTrailingSymbol = /[→↓↗✓]$/.test(clean);
    if (!appendArrow || hasTrailingSymbol) {
      return `<span>${escapeHtml(clean)}</span>`;
    }
    return `<span>${escapeHtml(clean)}</span><span aria-hidden="true">→</span>`;
  }

  function resolveLocalizedBannerCta(rawCta, actionType, defaultCta) {
    const custom = String(rawCta || "").trim();
    if (!custom) return defaultCta;
    if (actionType === "ITEM" && /^(beli(\s+sekarang)?|buy(\s+now)?)\s*[→↓]?$/i.test(custom)) {
      return defaultCta;
    }
    if (activeLang !== "id") {
      if (
        /^(beli(\s+sekarang)?|lihat\s+item(\s+promo)?|lihat\s+kategori|lihat\s+info|pakai\s+kode\s+promo|aktifkan\s+voucher)\s*[→↓]?$/i.test(
          custom
        )
      ) {
        return defaultCta;
      }
    }
    return custom;
  }

  function syncPromoBannerVoucherStates() {
    const activeCode = sanitizeVoucherCodeInput(
      (activeCatalogVoucher && activeCatalogVoucher.valid ? activeCatalogVoucher.code : "") ||
        pendingPrefillVoucherCode
    );
    document.querySelectorAll(".zwush-promo-cta[data-voucher-code]").forEach((el) => {
      const code = sanitizeVoucherCodeInput(el.getAttribute("data-voucher-code"));
      const defaultCta = el.getAttribute("data-default-cta") || tr("promoCtaVoucher");
      const isMatch = Boolean(code && activeCode && code === activeCode);
      el.classList.toggle("is-voucher-active", isMatch);
      const nextLabel = isMatch ? tr("promoCtaVoucherActive") : defaultCta;
      el.innerHTML = formatPromoCtaInnerHtml(nextLabel);
      if (el.tagName === "BUTTON") {
        const titleAttr = el.getAttribute("data-banner-title") || "";
        el.setAttribute("aria-label", titleAttr ? `${nextLabel} — ${titleAttr}` : nextLabel);
        el.setAttribute("aria-pressed", isMatch ? "true" : "false");
      }
    });
  }
  let spotlightItemId = "";
  let spotlightTimerId = null;
  let bannerSpotlightTimerId = null;
  let urlDeepLinksApplied = false;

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
  let returnToHistoryOnCheckoutClose = false;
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
  // UTILITIES & I18N HELPERS
  // =========================================================================
  let loadedCatalogCurrency = "";

  function tr(key, params) {
    if (window.ZWUSH_I18N && typeof window.ZWUSH_I18N.t === "function") {
      return window.ZWUSH_I18N.t(activeLang, key, params);
    }
    return key;
  }

  function getActiveLocale() {
    const found = supportedLanguagesList.find((l) => l.code === activeLang);
    if (found && found.locale) return found.locale;
    const fallbackLocales = { id: "id-ID", en: "en-US", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR" };
    return fallbackLocales[activeLang] || "en-US";
  }

  function isIdLang() {
    return activeLang === "id";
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

  function formatRelativeTime(iso) {
    if (window.ZWUSH_I18N && typeof window.ZWUSH_I18N.formatRelativeTime === "function") {
      return window.ZWUSH_I18N.formatRelativeTime(iso, activeLang);
    }
    return "";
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
      if (slot.querySelector("img")) return;
      slot.innerHTML = `
        <span class="zwush-logo-adaptive">
          <picture class="zwush-logo-on-dark">
            <source srcset="./assets/zwushstore-dark-96.webp?v=20261230" type="image/webp" />
            <img
              src="./assets/zwushstore-dark-96.png?v=20261230"
              alt="Zwush Store Logo"
              width="36"
              height="36"
              loading="lazy"
              decoding="async"
            />
          </picture>
          <picture class="zwush-logo-on-light">
            <source srcset="./assets/zwushstore-light-96.webp?v=20261230" type="image/webp" />
            <img
              src="./assets/zwushstore-light-96.png?v=20261230"
              alt="Zwush Store Logo"
              width="36"
              height="36"
              loading="lazy"
              decoding="async"
            />
          </picture>
        </span>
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

    if (liveFeedItems.length === 0) {
      if (statsLoadState === "loading") {
        if (feedWrap) feedWrap.classList.remove("hidden");
        feedEl.textContent = tr("liveFeedLoading");
      } else if (feedWrap) {
        feedWrap.classList.add("hidden");
      }
      return;
    }

    if (feedWrap) feedWrap.classList.remove("hidden");
    const entry = liveFeedItems[liveFeedIndex % liveFeedItems.length];
    const timeLabel = formatRelativeTime(entry.createdAt);
    feedEl.textContent = tr("liveFeedEntry", { user: entry.user, item: entry.item, time: timeLabel });
    replayAnimation(feedEl, "zwush-ticker-enter");
  }

  function rotateLiveFeed() {
    if (document.hidden || liveFeedItems.length === 0) return;
    liveFeedIndex = (liveFeedIndex + 1) % liveFeedItems.length;
    renderCurrentLiveFeed();
  }

  function updateDynamicCatalogCounts() {
    const totalCount = catalogItems.length;

    const navCatLink = document.getElementById("navLinkCatalog");
    if (navCatLink) {
      navCatLink.textContent = totalCount > 0
        ? tr("navCatalogCount", { count: totalCount })
        : tr("navCatalog");
    }

    const mobileCatLink = document.getElementById("mobileNavLinkCatalog");
    if (mobileCatLink) {
      mobileCatLink.textContent = totalCount > 0
        ? tr("mobileNavCatalogCount", { count: totalCount })
        : tr("mobileNavCatalog");
    }
  }

  function renderHeroStats() {
    const locale = getActiveLocale();
    const countEl = document.getElementById("heroCompletedCount");
    const tokensEl = document.getElementById("heroTokensCount");
    const avgEl = document.getElementById("heroAvgDelivery");

    if (countEl) {
      if (typeof liveTotalCompleted === "number") {
        const formattedGifts = liveTotalCompleted.toLocaleString(locale);
        countEl.textContent = tr("heroGiftsSent", { count: formattedGifts });
      } else {
        countEl.textContent = statsLoadState === "loading" ? tr("loadingShort") : "-";
      }
    }

    if (tokensEl) {
      if (typeof liveTotalTokensSent === "number") {
        const formattedTokens = liveTotalTokensSent.toLocaleString(locale);
        tokensEl.textContent = tr("heroGiftTokens", { count: formattedTokens });
      } else {
        tokensEl.textContent = statsLoadState === "loading" ? tr("loadingShort") : "-";
      }
    }

    if (avgEl) {
      if (typeof liveAvgDeliverySeconds === "number" && liveAvgDeliverySeconds > 0) {
        const secs = Math.round(liveAvgDeliverySeconds);
        avgEl.textContent = tr("heroAvgSecs", { secs });
      } else {
        avgEl.textContent = statsLoadState === "loading"
          ? tr("loadingShort")
          : tr("heroAvgInstant");
      }
    }
  }

  const PROMO_AUTO_MS = 5000;
  const PROMO_CLONE_COUNT = 2;
  let promoBanners = [];
  let activePromoIndex = 0;
  let promoVirtualIndex = 0;
  let promoAutoTimer = null;
  let promoTransitionFallbackTimer = null;
  let promoIsTransitioning = false;
  let promoIsHoverPaused = false;
  let promoDragMoved = false;
  let promoControlsBound = false;
  let promoResizeObserver = null;

  function prefersReducedPromoMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      return false;
    }
  }

  function getPromoPeekMetrics() {
    const viewport = document.getElementById("promoCarouselViewport");
    const vpWidth = viewport?.clientWidth || Math.min(window.innerWidth || 1024, 1152);
    const isMulti = promoBanners.length > 1;
    if (!isMulti) {
      return { isMulti: false, vpWidth, slideWidth: vpWidth, gap: 0, centerOffset: 0 };
    }
    let slideWidth;
    let gap;
    if (vpWidth < 640) {
      slideWidth = Math.round(vpWidth * 0.86);
      gap = 10;
    } else if (vpWidth < 1024) {
      slideWidth = Math.round(vpWidth * 0.76);
      gap = 14;
    } else {
      slideWidth = Math.min(680, Math.round(vpWidth * 0.64));
      gap = 16;
    }
    const centerOffset = (vpWidth - slideWidth) / 2;
    return { isMulti: true, vpWidth, slideWidth, gap, centerOffset };
  }

  function setPromoPausedClass(paused) {
    const card = document.getElementById("promoBannerCard");
    if (card) {
      card.classList.toggle("is-paused", Boolean(paused));
    }
  }

  function stopPromoAutoAdvance() {
    if (promoAutoTimer) {
      clearInterval(promoAutoTimer);
      promoAutoTimer = null;
    }
  }

  function startPromoAutoAdvance() {
    stopPromoAutoAdvance();
    if (promoBanners.length <= 1 || promoIsHoverPaused || prefersReducedPromoMotion()) {
      setPromoPausedClass(true);
      return;
    }
    setPromoPausedClass(false);
    promoAutoTimer = setInterval(() => {
      if (!document.hidden && !promoIsHoverPaused) {
        stepPromoSlide(1, { announce: false, restartAuto: false });
      }
    }, PROMO_AUTO_MS);
  }

  function updatePromoDots(animateProgress = true) {
    const reduced = prefersReducedPromoMotion();
    const shouldAnimate = Boolean(animateProgress && !reduced && promoBanners.length > 1);
    document.querySelectorAll("[data-promo-dot]").forEach((dot) => {
      const idx = Number(dot.getAttribute("data-promo-dot"));
      const isActive = idx === activePromoIndex;
      dot.setAttribute("aria-current", isActive ? "true" : "false");
      const trackPill = dot.querySelector("[data-promo-dot-pill]");
      if (!trackPill) return;
      if (isActive) {
        trackPill.innerHTML = `<span class="zwush-peek-dot-fill${shouldAnimate ? " is-auto" : ""}"></span>`;
      } else {
        trackPill.innerHTML = "";
      }
    });
  }

  function announcePromoSlideStatus() {
    const statusEl = document.getElementById("promoCarouselStatus");
    if (!statusEl || promoBanners.length <= 1) return;
    const banner = promoBanners[activePromoIndex];
    const titlePart = banner?.title ? `: ${banner.title}` : "";
    statusEl.textContent = `Slide ${activePromoIndex + 1} / ${promoBanners.length}${titlePart}`;
  }

  function applyPromoTrackTransform(animate = false, extraOffsetPx = 0) {
    const track = document.getElementById("promoCarouselTrack");
    if (!track) return;
    const slides = track.querySelectorAll(".zwush-promo-slide");
    const metrics = getPromoPeekMetrics();

    if (!metrics.isMulti) {
      track.style.gap = "0px";
      track.classList.remove("is-animating");
      track.style.transform = "translate3d(0px, 0, 0)";
      slides.forEach((slide) => {
        slide.style.width = "";
        slide.classList.add("is-active");
      });
      return;
    }

    track.style.gap = `${metrics.gap}px`;
    slides.forEach((slide) => {
      slide.style.width = `${metrics.slideWidth}px`;
      const vi = Number(slide.getAttribute("data-promo-vi"));
      const isActive = vi === promoVirtualIndex;
      slide.classList.toggle("is-active", isActive);
    });
    track.classList.toggle("is-animating", Boolean(animate && !prefersReducedPromoMotion()));
    const x = metrics.centerOffset - promoVirtualIndex * (metrics.slideWidth + metrics.gap) + extraOffsetPx;
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  function normalizePromoClonePosition() {
    if (promoTransitionFallbackTimer) {
      clearTimeout(promoTransitionFallbackTimer);
      promoTransitionFallbackTimer = null;
    }
    promoIsTransitioning = false;
    const n = promoBanners.length;
    if (n <= 1) return;

    let jumped = false;
    while (promoVirtualIndex >= PROMO_CLONE_COUNT + n) {
      promoVirtualIndex -= n;
      jumped = true;
    }
    while (promoVirtualIndex < PROMO_CLONE_COUNT) {
      promoVirtualIndex += n;
      jumped = true;
    }
    if (!jumped) return;

    const track = document.getElementById("promoCarouselTrack");
    if (!track) return;
    track.classList.remove("is-animating");
    track.classList.add("no-slide-anim");
    applyPromoTrackTransform(false, 0);
    void track.offsetWidth;
    track.classList.remove("no-slide-anim");
  }

  function bindPromoCarouselGestures() {
    if (promoControlsBound) return;
    const viewport = document.getElementById("promoCarouselViewport");
    const track = document.getElementById("promoCarouselTrack");
    const card = document.getElementById("promoBannerCard");
    if (!viewport || !track || !card) return;
    promoControlsBound = true;

    track.addEventListener("transitionend", (e) => {
      if (e.target !== track || e.propertyName !== "transform") return;
      normalizePromoClonePosition();
    });

    // Click handler for active slide (trigger promo action) & neighbor peeking slides (advance smoothly)
    track.addEventListener("click", (e) => {
      if (promoDragMoved) return;
      if (e.target.closest("button")) return;
      const slideEl = e.target.closest(".zwush-promo-slide");
      if (!slideEl) return;

      const n = promoBanners.length;
      if (n > 1) {
        const vi = Number(slideEl.getAttribute("data-promo-vi"));
        if (vi !== promoVirtualIndex) {
          stepPromoSlide(vi > promoVirtualIndex ? 1 : -1, { announce: true, restartAuto: true });
          return;
        }
      }

      const ri = Number(slideEl.getAttribute("data-promo-ri"));
      const banner = promoBanners[ri];
      if (banner && banner.actionType && banner.actionType !== "NONE") {
        triggerPromoBannerAction(ri);
      }
    });

    // Unified Pointer drag / swipe with vertical-scroll intent preservation
    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let lastDx = 0;
    let lockedHorizontal = false;
    let abortedVertical = false;

    viewport.addEventListener("pointerdown", (e) => {
      if (promoBanners.length <= 1) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest("button")) return;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastDx = 0;
      lockedHorizontal = false;
      abortedVertical = false;
      promoDragMoved = false;
    });

    viewport.addEventListener("pointermove", (e) => {
      if (activePointerId === null || e.pointerId !== activePointerId || abortedVertical) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!lockedHorizontal) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          abortedVertical = true;
          activePointerId = null;
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          lockedHorizontal = true;
          promoDragMoved = true;
          stopPromoAutoAdvance();
          setPromoPausedClass(true);
          if (promoIsTransitioning) {
            normalizePromoClonePosition();
          }
          try {
            viewport.setPointerCapture(e.pointerId);
          } catch {}
        } else {
          return;
        }
      }

      lastDx = dx;
      applyPromoTrackTransform(false, dx);
    });

    const finishDrag = (e) => {
      if (activePointerId === null || (e && e.pointerId !== activePointerId)) return;
      const wasHorizontal = lockedHorizontal;
      const dx = lastDx;
      activePointerId = null;
      lockedHorizontal = false;
      abortedVertical = false;

      if (!wasHorizontal) return;

      if (dx < -42) {
        stepPromoSlide(1, { announce: true, restartAuto: true });
      } else if (dx > 42) {
        stepPromoSlide(-1, { announce: true, restartAuto: true });
      } else {
        applyPromoTrackTransform(true, 0);
        startPromoAutoAdvance();
      }

      setTimeout(() => {
        promoDragMoved = false;
      }, 60);
    };

    viewport.addEventListener("pointerup", finishDrag);
    viewport.addEventListener("pointercancel", finishDrag);

    // Pause auto-swipe on desktop hover or keyboard focus inside carousel
    card.addEventListener("mouseenter", () => {
      promoIsHoverPaused = true;
      setPromoPausedClass(true);
      stopPromoAutoAdvance();
    });
    card.addEventListener("mouseleave", () => {
      promoIsHoverPaused = false;
      updatePromoDots(true);
      startPromoAutoAdvance();
    });
    card.addEventListener("focusin", () => {
      promoIsHoverPaused = true;
      setPromoPausedClass(true);
      stopPromoAutoAdvance();
    });
    card.addEventListener("focusout", (e) => {
      if (!card.contains(e.relatedTarget)) {
        promoIsHoverPaused = false;
        updatePromoDots(true);
        startPromoAutoAdvance();
      }
    });

    // Keep centering crisp on viewport resize / orientation change
    if (typeof ResizeObserver === "function") {
      promoResizeObserver = new ResizeObserver(() => {
        if (promoBanners.length > 0) {
          applyPromoTrackTransform(false, 0);
        }
      });
      promoResizeObserver.observe(viewport);
    } else {
      window.addEventListener(
        "resize",
        () => {
          if (promoBanners.length > 0) applyPromoTrackTransform(false, 0);
        },
        { passive: true }
      );
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && promoBanners.length > 1) {
        normalizePromoClonePosition();
        applyPromoTrackTransform(false, 0);
      }
    });
  }

  let promoBannerSeq = 0;

  async function fetchPromoBanners(options = {}) {
    const reqSeq = ++promoBannerSeq;
    const rawCurrency = (activeRegion?.currency || storefrontConfig?.supportedCurrencies?.[0] || "IDR").toUpperCase();
    const reqCurrency = encodeURIComponent(rawCurrency);
    let resolved = [];
    try {
      const canUsePrefetch =
        options.prefetchedBannersPromise &&
        String(options.prefetchedBannersCurrency || "").toUpperCase() === rawCurrency;
      const bRes = await fetchWithRetry(`/api/banners?currency=${reqCurrency}`, {
        initialPromise: canUsePrefetch ? options.prefetchedBannersPromise : null,
        attempts: 3,
        timeoutMs: 8500,
        retryDelays: [750, 1750],
      });
      if (bRes && bRes.ok) {
        const bJson = await bRes.json();
        if (bJson.serverTime) {
          syncServerClockOffset(bJson.serverTime);
        }
        if (bJson.success && Array.isArray(bJson.banners) && bJson.banners.length > 0) {
          resolved = bJson.banners;
        }
      }
    } catch {}

    if (reqSeq !== promoBannerSeq) return;
    promoBanners = resolved;
    if (activePromoIndex >= promoBanners.length) {
      activePromoIndex = 0;
    }
    renderPromoCarousel();
  }

  function stepPromoSlide(delta, options = {}) {
    const n = promoBanners.length;
    if (n <= 1 || !delta) return;
    const announce = options.announce !== false;
    const restartAuto = options.restartAuto !== false;

    if (promoIsTransitioning) {
      normalizePromoClonePosition();
    }

    const reduced = prefersReducedPromoMotion();
    promoVirtualIndex += delta;
    activePromoIndex = (((promoVirtualIndex - PROMO_CLONE_COUNT) % n) + n) % n;

    if (reduced) {
      promoVirtualIndex = PROMO_CLONE_COUNT + activePromoIndex;
      applyPromoTrackTransform(false, 0);
    } else {
      promoIsTransitioning = true;
      applyPromoTrackTransform(true, 0);
      if (promoTransitionFallbackTimer) clearTimeout(promoTransitionFallbackTimer);
      promoTransitionFallbackTimer = setTimeout(() => {
        normalizePromoClonePosition();
      }, 560);
    }

    updatePromoDots(!promoIsHoverPaused);
    if (announce) {
      announcePromoSlideStatus();
    }
    if (restartAuto) {
      startPromoAutoAdvance();
    }
  }

  function goToPromoSlide(idx, restartAuto = false) {
    const n = promoBanners.length;
    if (n === 0) return;
    const targetReal = ((idx % n) + n) % n;
    if (n === 1) {
      activePromoIndex = 0;
      promoVirtualIndex = 0;
      applyPromoTrackTransform(false, 0);
      return;
    }
    if (targetReal === activePromoIndex) {
      if (restartAuto) startPromoAutoAdvance();
      return;
    }

    // Prefer seamless forward wrap when going from last slide to first
    let delta = targetReal - activePromoIndex;
    if (activePromoIndex === n - 1 && targetReal === 0) {
      delta = 1;
    } else if (activePromoIndex === 0 && targetReal === n - 1) {
      delta = -1;
    }
    stepPromoSlide(delta, { announce: true, restartAuto });
  }

  function scrollToHiveSaleShowcase() {
    const showcaseSec = document.getElementById("hiveSaleShowcaseSection");
    const showcaseCard = document.getElementById("hiveSaleShowcaseCard");
    const isShowcaseVisible = Boolean(showcaseSec && !showcaseSec.classList.contains("hidden"));
    const targetEl = isShowcaseVisible ? showcaseSec : document.getElementById("katalog");
    if (targetEl) {
      if (targetEl.id === "katalog") targetEl.classList.add("is-visible");
      if (typeof scrollToElementWithHeaderOffset === "function") {
        scrollToElementWithHeaderOffset(targetEl);
      } else {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    if (showcaseCard && isShowcaseVisible) {
      showcaseCard.classList.remove("zwush-banner-spotlight");
      void showcaseCard.offsetWidth;
      showcaseCard.classList.add("zwush-banner-spotlight");
      setTimeout(() => showcaseCard.classList.remove("zwush-banner-spotlight"), 4200);
    }
  }

  function triggerPromoBannerAction(idx) {
    const banner = promoBanners[idx];
    if (!banner) return;
    const actionType = String(banner.actionType || "NONE").toUpperCase();
    const actionValue = String(banner.actionValue || "").trim();

    if (actionType === "EVENT_SALE") {
      if (activeStoreMode !== "hive") {
        setStoreMode("hive");
        setTimeout(() => scrollToHiveSaleShowcase(), 350);
      } else {
        scrollToHiveSaleShowcase();
      }
      return;
    }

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
      const cleanCode = sanitizeVoucherCodeInput(actionValue);
      if (!cleanCode) return;
      setPrefilledVoucherCode(cleanCode, { syncCatalog: true });
      if (navigator.clipboard) {
        navigator.clipboard.writeText(cleanCode).catch(() => {});
      }
      const msgText = tr("promoVoucherReady", { code: cleanCode });
      document.querySelectorAll(".js-promo-voucher-toast").forEach((el) => {
        el.textContent = msgText;
        el.classList.remove("hidden");
        setTimeout(() => el.classList.add("hidden"), 3500);
      });
      const catalogEl = document.getElementById("katalog");
      if (catalogEl) {
        catalogEl.classList.add("is-visible");
        if (typeof scrollToElementWithHeaderOffset === "function") {
          scrollToElementWithHeaderOffset(catalogEl);
        } else {
          catalogEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
      return;
    }

    if (actionType === "URL" && /^https:\/\//i.test(actionValue)) {
      window.open(actionValue, "_blank", "noopener,noreferrer");
    }
  }

  let serverClockOffsetMs = 0;
  let eventCountdownTimerId = null;
  let eventSaleExpiryRefreshQueued = false;

  function syncServerClockOffset(serverTimeIso) {
    if (!serverTimeIso) return;
    const ms = Date.parse(serverTimeIso);
    if (Number.isFinite(ms)) {
      serverClockOffsetMs = ms - Date.now();
    }
  }

  function getCountdownParts(endsAtIso) {
    const endMs = Date.parse(endsAtIso);
    if (!Number.isFinite(endMs)) return null;
    const diffMs = endMs - (Date.now() + serverClockOffsetMs);
    if (diffMs <= 0) {
      return { diffMs, days: 0, hours: 0, minutes: 0, seconds: 0, expired: true, urgent: false };
    }
    const totalSec = Math.floor(diffMs / 1000);
    return {
      diffMs,
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
      expired: false,
      urgent: diffMs < 86_400_000,
    };
  }

  function formatCountdownRemaining(endsAtIso, kind, style = "compact") {
    const parts = getCountdownParts(endsAtIso);
    if (!parts) return "";
    if (parts.expired) {
      if (kind === "SEASONAL") {
        return tr("countdownEndingSoon");
      }
      return "";
    }
    const pad = (n) => String(n).padStart(2, "0");
    const uD = tr("unitDaysCompact");
    const uH = tr("unitHoursCompact");
    const uM = tr("unitMinsCompact");
    const uS = tr("unitSecsCompact");

    if (style === "clock") {
      if (parts.days >= 1) {
        return `${pad(parts.days)}${uD} : ${pad(parts.hours)}${uH} : ${pad(parts.minutes)}${uM} : ${pad(parts.seconds)}${uS}`;
      }
      return `${pad(parts.hours)}${uH} : ${pad(parts.minutes)}${uM} : ${pad(parts.seconds)}${uS}`;
    }

    if (parts.days >= 1) {
      return `${parts.days}${uD} ${pad(parts.hours)}${uH} ${pad(parts.minutes)}${uM} ${pad(parts.seconds)}${uS}`;
    }
    return `${pad(parts.hours)}:${pad(parts.minutes)}:${pad(parts.seconds)}`;
  }

  function classifyDropKind(rawLabel) {
    const clean = String(rawLabel || "").trim().toLowerCase();
    if (clean === "seasonal") {
      return { type: "seasonal", label: tr("cardSeasonalTag") };
    }
    return { type: "limited", label: tr("cardLimitedTag") };
  }

  function syncEventCountdownNodes() {
    const textNodes = document.querySelectorAll("[data-countdown-ends]");
    const blockNodes = document.querySelectorAll("[data-countdown-blocks]");
    if (textNodes.length === 0 && blockNodes.length === 0) {
      if (eventCountdownTimerId) {
        clearInterval(eventCountdownTimerId);
        eventCountdownTimerId = null;
      }
      return;
    }

    let expiredSaleDetected = false;
    const pad = (n) => String(n).padStart(2, "0");

    textNodes.forEach((node) => {
      const endsAt = node.getAttribute("data-countdown-ends") || "";
      const kind = node.getAttribute("data-countdown-kind") || "EVENT_SALE";
      const prefix = node.getAttribute("data-countdown-prefix") || "";
      const style = node.getAttribute("data-countdown-style") || "compact";
      const urgentSelector = node.getAttribute("data-countdown-urgent-closest") || "";
      const urgentTarget = urgentSelector ? node.closest(urgentSelector) || node : node;
      const parts = getCountdownParts(endsAt);
      const text = formatCountdownRemaining(endsAt, kind, style);

      if (!text) {
        if (kind === "EVENT_SALE") {
          expiredSaleDetected = true;
          node.classList.add("hidden");
        }
        if (urgentTarget) urgentTarget.classList.remove("zwush-cd-urgent");
        return;
      }

      node.classList.remove("hidden");
      if (urgentTarget) {
        urgentTarget.classList.toggle("zwush-cd-urgent", Boolean(parts && parts.urgent));
      }
      const fullText = prefix && text !== tr("countdownEndingSoon") ? `${prefix} ${text}` : text;
      const textTarget = node.querySelector(".js-cd-text") || node;
      if (textTarget.textContent !== fullText) {
        textTarget.textContent = fullText;
      }
    });

    blockNodes.forEach((block) => {
      const endsAt = block.getAttribute("data-countdown-blocks") || "";
      const kind = block.getAttribute("data-countdown-kind") || "EVENT_SALE";
      const urgentSelector = block.getAttribute("data-countdown-urgent-closest") || "";
      const urgentTarget = urgentSelector ? block.closest(urgentSelector) || block : block;
      const parts = getCountdownParts(endsAt);
      if (!parts) return;

      const grid = block.querySelector(".zwush-drop-clock-grid, .zwush-hero-limited-clock");
      const soon = block.querySelector(".js-cd-ending-soon");

      if (parts.expired) {
        if (urgentTarget) urgentTarget.classList.remove("zwush-cd-urgent");
        if (kind === "EVENT_SALE") {
          expiredSaleDetected = true;
          block.classList.add("hidden");
        } else {
          if (grid) grid.classList.add("hidden");
          if (soon) {
            soon.textContent = tr("countdownEndingSoon");
            soon.classList.remove("hidden");
          }
        }
        return;
      }

      block.classList.remove("hidden");
      if (urgentTarget) urgentTarget.classList.toggle("zwush-cd-urgent", parts.urgent);
      if (grid) grid.classList.remove("hidden");
      if (soon) soon.classList.add("hidden");

      const dEl = block.querySelector(".js-cd-d");
      const hEl = block.querySelector(".js-cd-h");
      const mEl = block.querySelector(".js-cd-m");
      const sEl = block.querySelector(".js-cd-s");
      const dStr = pad(parts.days);
      const hStr = pad(parts.hours);
      const mStr = pad(parts.minutes);
      const sStr = pad(parts.seconds);
      if (dEl && dEl.textContent !== dStr) dEl.textContent = dStr;
      if (hEl && hEl.textContent !== hStr) hEl.textContent = hStr;
      if (mEl && mEl.textContent !== mStr) mEl.textContent = mStr;
      if (sEl && sEl.textContent !== sStr) sEl.textContent = sStr;
    });

    if (expiredSaleDetected && !eventSaleExpiryRefreshQueued) {
      eventSaleExpiryRefreshQueued = true;
      setTimeout(() => {
        eventSaleExpiryRefreshQueued = false;
        void hydrateFromBackend();
      }, 2500);
    }
  }

  function ensureEventCountdownTicker() {
    syncEventCountdownNodes();
    if (eventCountdownTimerId) return;
    if (
      document.querySelectorAll("[data-countdown-ends]").length === 0 &&
      document.querySelectorAll("[data-countdown-blocks]").length === 0
    ) {
      return;
    }
    eventCountdownTimerId = setInterval(() => {
      if (document.hidden) return;
      syncEventCountdownNodes();
    }, 1000);
  }

  function renderHeroLimitedStrip() {
    const strip = document.getElementById("heroLimitedStrip");
    const badgeEl = document.getElementById("heroLimitedBadge");
    const badgeText = document.getElementById("heroLimitedBadgeText");
    const titleEl = document.getElementById("heroLimitedTitle");
    const subEl = document.getElementById("heroLimitedSub");
    const clockWrap = document.getElementById("heroLimitedClockWrap");
    const ctaBtn = document.getElementById("heroLimitedCtaBtn");
    const ctaText = document.getElementById("heroLimitedCtaText");
    if (!strip) return;

    const hb =
      activeStoreMode === "hive" &&
      activeHeroBannerConfig &&
      activeHeroBannerConfig.enabled &&
      String(activeHeroBannerConfig.title || "").trim()
        ? activeHeroBannerConfig
        : null;

    if (!hb) {
      strip.classList.add("hidden");
      strip.classList.remove("zwush-cd-urgent");
      if (clockWrap) {
        clockWrap.removeAttribute("data-countdown-blocks");
        clockWrap.classList.add("hidden");
      }
      return;
    }

    const accent = hb.accent === "sale" || hb.accent === "theme" ? hb.accent : "urgent";
    strip.setAttribute("data-accent", accent);

    const cleanBadge = String(hb.badge || "").trim();
    if (badgeEl && badgeText) {
      if (cleanBadge) {
        badgeText.textContent = cleanBadge;
        badgeEl.classList.remove("hidden");
      } else {
        badgeEl.classList.add("hidden");
      }
    }
    if (titleEl) titleEl.textContent = String(hb.title || "").trim();
    if (subEl) {
      const cleanSub = String(hb.subtitle || "").trim();
      subEl.textContent = cleanSub;
      subEl.classList.toggle("hidden", !cleanSub);
    }
    if (ctaBtn && ctaText) {
      const defaultCta =
        hb.actionType === "EVENT_SALE"
          ? tr("promoCtaEventSale")
          : hb.actionType === "LIMITED"
          ? tr("heroLimitedCta")
          : tr("promoCtaItem");
      ctaText.textContent = String(hb.ctaLabel || "").trim() || defaultCta;
    }

    const unitD = document.getElementById("heroLimitedUnitD");
    const unitH = document.getElementById("heroLimitedUnitH");
    const unitM = document.getElementById("heroLimitedUnitM");
    const unitS = document.getElementById("heroLimitedUnitS");
    if (unitD) unitD.textContent = tr("unitDaysShort");
    if (unitH) unitH.textContent = tr("unitHoursShort");
    if (unitM) unitM.textContent = tr("unitMinsShort");
    if (unitS) unitS.textContent = tr("unitSecsShort");

    const cdEndsAt = hb.endsAt || null;
    const cdKind = hb.countdownKind === "EVENT_SALE" ? "EVENT_SALE" : "SEASONAL";
    const cdParts = cdEndsAt ? getCountdownParts(cdEndsAt) : null;
    const showClock = Boolean(cdEndsAt && cdParts && (!cdParts.expired || cdKind === "SEASONAL"));

    if (clockWrap && showClock) {
      clockWrap.setAttribute("data-countdown-blocks", cdEndsAt);
      clockWrap.setAttribute("data-countdown-kind", cdKind);
      clockWrap.setAttribute("data-countdown-urgent-closest", "#heroLimitedStrip");
      clockWrap.classList.remove("hidden");
    } else if (clockWrap) {
      clockWrap.removeAttribute("data-countdown-blocks");
      clockWrap.classList.add("hidden");
    }

    strip.classList.remove("hidden");
    ensureEventCountdownTicker();
  }

  function scrollToElementWithHeaderOffset(el) {
    if (!el) return;
    const revealParent = el.closest("[data-reveal]");
    if (revealParent) revealParent.classList.add("is-visible");
    if (el.hasAttribute("data-reveal")) el.classList.add("is-visible");
    const cssOffset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--zw-sticky-offset"));
    const headerOffset =
      Number.isFinite(cssOffset) && cssOffset > 0
        ? cssOffset
        : (document.getElementById("siteHeader")?.getBoundingClientRect().height || 76) + 14;
    const y = el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - headerOffset;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  function jumpToLimitedCatalog() {
    if (activeStoreMode !== "hive") {
      setStoreMode("hive");
    }
    const hb = activeHeroBannerConfig || null;
    const actionType = String(hb?.actionType || "LIMITED").toUpperCase();
    const actionValue = String(hb?.actionValue || "").trim();

    if (actionType === "EVENT_SALE") {
      const showcaseEl = document.getElementById("hiveSaleShowcaseSection");
      if (showcaseEl && !showcaseEl.classList.contains("hidden")) {
        scrollToElementWithHeaderOffset(showcaseEl);
        return;
      }
      scrollToElementWithHeaderOffset(document.getElementById("categoryTabsContainer") || document.getElementById("catalogGrid") || document.getElementById("katalog"));
      return;
    }

    if (actionType === "ITEM" && actionValue) {
      const lowerVal = actionValue.toLowerCase();
      const matched = catalogItems.find(
        (ci) =>
          String(ci.id || "").toLowerCase() === lowerVal ||
          String(ci.name || "").toLowerCase() === lowerVal ||
          String(ci.displayName || "").toLowerCase() === lowerVal
      );
      if (matched) {
        highlightCatalogItem(matched);
        return;
      }
    }

    if (catalogSearchQuery) {
      clearCatalogSearch();
    }

    if (actionType === "CATEGORY" && actionValue) {
      const matchedCat = categoriesList.find((c) => c.id.toLowerCase() === actionValue.toLowerCase());
      setCatalogCategory(matchedCat ? matchedCat.id : "all");
    } else {
      const hasSeasonal = catalogItems.some((item) => Boolean(item.seasonal));
      setCatalogCategory(hasSeasonal ? "limited" : "all");
    }

    const catalogSection = document.getElementById("katalog");
    if (catalogSection) catalogSection.classList.add("is-visible");
    requestAnimationFrame(() => {
      const target =
        document.getElementById("categoryTabsContainer") ||
        document.getElementById("catalogGrid") ||
        catalogSection;
      scrollToElementWithHeaderOffset(target);
    });
  }

  function renderPromoCarousel() {
    const section = document.getElementById("promoBannerSection");
    const cardShell = document.getElementById("promoBannerCard");
    const track = document.getElementById("promoCarouselTrack");
    const prevBtn = document.getElementById("promoPrevBtn");
    const nextBtn = document.getElementById("promoNextBtn");
    const dotsEl = document.getElementById("promoCarouselDots");
    if (!section || !track) return;

    const total = promoBanners.length;
    if (total === 0) {
      section.classList.add("hidden");
      stopPromoAutoAdvance();
      return;
    }

    section.classList.remove("hidden");
    bindPromoCarouselGestures();

    const multi = total > 1;
    if (cardShell) {
      cardShell.classList.toggle("is-multi", multi);
    }

    if (activePromoIndex >= total || activePromoIndex < 0) {
      activePromoIndex = 0;
    }
    promoIsTransitioning = false;
    if (promoTransitionFallbackTimer) {
      clearTimeout(promoTransitionFallbackTimer);
      promoTransitionFallbackTimer = null;
    }
    promoVirtualIndex = multi ? PROMO_CLONE_COUNT + activePromoIndex : 0;

    const activeCur = String(activeRegion?.currency || storefrontConfig?.supportedCurrencies?.[0] || "IDR").toUpperCase();

    const buildSlideHtml = (b, realIdx, virtualIdx, isClone) => {
      const matchedCatalogItem = b.item
        ? catalogItems.find((ci) => ci.name.toLowerCase() === String(b.item.name || "").toLowerCase()) || null
        : null;
      const catalogHasCurrentCurrency =
        matchedCatalogItem &&
        matchedCatalogItem.pricing &&
        String(matchedCatalogItem.pricing.currency || "").toUpperCase() === activeCur;
      const bannerPricing =
        b.item && b.item.pricing && String(b.item.pricing.currency || "").toUpperCase() === activeCur
          ? b.item.pricing
          : null;
      const linkedItem = b.item
        ? {
            id: matchedCatalogItem?.id || b.item.id,
            name: matchedCatalogItem?.name || b.item.name,
            price: Number(b.item.rupiahPrice ?? matchedCatalogItem?.price) || 0,
            pricing:
              bannerPricing ||
              (catalogHasCurrentCurrency
                ? matchedCatalogItem.pricing
                : b.item.pricing || matchedCatalogItem?.pricing || null),
          }
        : null;

      let priceRowHtml = "";
      const lp = linkedItem && linkedItem.pricing ? linkedItem.pricing : null;
      if (linkedItem && lp && lp.storePriceDisplay > 0) {
        const officialFormatted = formatServerMoney(lp.officialTotalDisplay, lp.currency);
        const storeFormatted = formatServerMoney(lp.storePriceDisplay, lp.currency);
        const savePct = Number(lp.storeDiscountPercent) || 0;
        priceRowHtml = `
          <div class="zwush-peek-price-row">
            <span class="zwush-peek-price">${storeFormatted}</span>
            ${
              savePct > 0
                ? `<span class="zwush-peek-old-price">${officialFormatted}</span>
                   <span class="zwush-peek-save">-${savePct}%</span>`
                : ""
            }
          </div>
        `;
      } else if (linkedItem && linkedItem.price > 0) {
        priceRowHtml = `
          <div class="zwush-peek-price-row">
            <span class="zwush-peek-price">${formatIdrExact(linkedItem.price)}</span>
          </div>
        `;
      }

      const normalizedActionType = String(b.actionType || "NONE").toUpperCase();
      const hasAction = Boolean(normalizedActionType && normalizedActionType !== "NONE");
      const defaultCta =
        normalizedActionType === "EVENT_SALE"
          ? tr("promoCtaEventSale")
          : normalizedActionType === "CATEGORY"
          ? tr("promoCtaCategory")
          : normalizedActionType === "VOUCHER"
          ? tr("promoCtaVoucher")
          : normalizedActionType === "URL"
          ? tr("promoCtaUrl")
          : tr("promoCtaItem");
      const ctaText = resolveLocalizedBannerCta(b.ctaLabel, normalizedActionType, defaultCta);
      const isItemAction = normalizedActionType === "ITEM";
      const titleText = String(b.title || "").trim();
      const subtitleText = String(b.subtitle || "").trim();
      const badgeText = String(b.badge || "").trim();

      const bannerCountdown = b.countdown && b.countdown.endsAt ? b.countdown : null;
      const bannerCountdownKind = bannerCountdown?.kind === "SEASONAL" ? "SEASONAL" : "EVENT_SALE";
      const cdParts = bannerCountdown ? getCountdownParts(bannerCountdown.endsAt) : null;
      const showBannerClock = Boolean(
        bannerCountdown && cdParts && (!cdParts.expired || bannerCountdownKind === "SEASONAL")
      );
      const isSaleClock = bannerCountdownKind === "EVENT_SALE";
      const dropInfo = !isSaleClock && bannerCountdown ? classifyDropKind(bannerCountdown.label) : null;
      const isSeasonalClock = Boolean(dropInfo && dropInfo.type === "seasonal");

      const pillVariantCls = isSaleClock
        ? " zwush-peek-pill-sale"
        : isSeasonalClock
        ? " zwush-peek-pill-seasonal"
        : " zwush-peek-pill-limited";
      const dotVariantCls = isSaleClock
        ? " zwush-pulse-dot-sale"
        : isSeasonalClock
        ? " zwush-pulse-dot-seasonal"
        : "";
      const pillLabelText = badgeText
        ? escapeHtml(badgeText)
        : isSaleClock
        ? escapeHtml(tr("dropLabelEventSale"))
        : escapeHtml(dropInfo ? dropInfo.label : tr("dropLabelLimited"));

      let topPillHtml = "";
      if (showBannerClock) {
        const cdFormatted = formatCountdownRemaining(bannerCountdown.endsAt, bannerCountdownKind, "compact");
        topPillHtml = `
          <div class="zwush-peek-pill${pillVariantCls}${cdParts.urgent ? " zwush-cd-urgent" : ""}">
            <span class="zwush-pulse-dot${dotVariantCls}" aria-hidden="true"></span>
            <span class="truncate uppercase">${pillLabelText}</span>
            ${
              cdFormatted
                ? `<span class="zwush-peek-pill-sep" aria-hidden="true">•</span>
                   <time
                     class="zwush-peek-pill-cd"
                     datetime="${escapeHtml(bannerCountdown.endsAt)}"
                     data-countdown-ends="${escapeHtml(bannerCountdown.endsAt)}"
                     data-countdown-kind="${bannerCountdownKind}"
                     data-countdown-style="compact"
                     data-countdown-urgent-closest=".zwush-peek-pill"
                   >${escapeHtml(cdFormatted)}</time>`
                : ""
            }
          </div>
        `;
      } else if (badgeText) {
        topPillHtml = `
          <div class="zwush-peek-pill">
            <span class="truncate uppercase">${escapeHtml(badgeText)}</span>
          </div>
        `;
      }

      const showScrim = Boolean(titleText || priceRowHtml || hasAction);
      const isInitialActive = !isClone && realIdx === activePromoIndex;
      const isVoucherAction = normalizedActionType === "VOUCHER";
      const bannerVoucherCode = isVoucherAction ? sanitizeVoucherCodeInput(b.actionValue) : "";
      const activeGlobalVoucherCode = sanitizeVoucherCodeInput(
        (activeCatalogVoucher && activeCatalogVoucher.valid ? activeCatalogVoucher.code : "") ||
          pendingPrefillVoucherCode
      );
      const isBannerVoucherActive = Boolean(
        bannerVoucherCode && activeGlobalVoucherCode && bannerVoucherCode === activeGlobalVoucherCode
      );
      const displayCtaText = isBannerVoucherActive ? tr("promoCtaVoucherActive") : ctaText;
      const voucherDataAttrs = bannerVoucherCode
        ? ` data-voucher-code="${escapeHtml(bannerVoucherCode)}" data-default-cta="${escapeHtml(ctaText)}" data-banner-title="${escapeHtml(titleText)}"`
        : "";
      const voucherToastHtml = isVoucherAction
        ? `<div class="js-promo-voucher-toast zwush-peek-voucher-toast hidden"></div>`
        : "";
      const ctaInnerHtml = formatPromoCtaInnerHtml(displayCtaText, { appendArrow: !isItemAction });

      const ctaHtml = hasAction
        ? isClone
          ? `<span class="zwush-promo-cta${isBannerVoucherActive ? " is-voucher-active" : ""}"${voucherDataAttrs} aria-hidden="true">${ctaInnerHtml}</span>`
          : `<button
              type="button"
              data-action="triggerPromoBannerAction"
              data-arg="${realIdx}"${voucherDataAttrs}
              aria-label="${escapeHtml(displayCtaText)}${titleText ? ` — ${escapeHtml(titleText)}` : ""}"
              ${isVoucherAction ? `aria-pressed="${isBannerVoucherActive ? "true" : "false"}"` : ""}
              class="zwush-promo-cta${isBannerVoucherActive ? " is-voucher-active" : ""}"
            >
              ${ctaInnerHtml}
            </button>`
        : "";

      const scrimHtml = showScrim
        ? `
          <div class="zwush-peek-scrim">
            <div class="zwush-peek-meta">
              ${titleText ? `<h3 class="zwush-peek-title">${escapeHtml(titleText)}</h3>` : ""}
              ${priceRowHtml || (subtitleText ? `<p class="zwush-peek-sub">${escapeHtml(subtitleText)}</p>` : "")}
              ${voucherToastHtml}
            </div>
            ${ctaHtml}
          </div>
        `
        : "";

      const slideAttrs = isClone
        ? `data-promo-vi="${virtualIdx}" data-promo-ri="${realIdx}" data-promo-clone="true" aria-hidden="true" inert`
        : `data-promo-vi="${virtualIdx}" data-promo-ri="${realIdx}" role="group" aria-roledescription="slide" aria-label="Slide ${realIdx + 1} / ${total}"`;

      return `
        <div class="zwush-promo-slide${!multi ? " is-single is-active" : virtualIdx === promoVirtualIndex ? " is-active" : ""}" ${slideAttrs}>
          <div class="zwush-peek-card${hasAction ? " is-clickable" : ""}">
            ${topPillHtml}
            <img
              src="${escapeHtml(b.imageUrl)}"
              alt="${escapeHtml(titleText || badgeText || "Promo Zwush Store")}"
              loading="${isInitialActive ? "eager" : "lazy"}"
              decoding="async"
              fetchpriority="${isInitialActive ? "high" : "low"}"
              width="1280"
              height="720"
              draggable="false"
              class="zwush-peek-img"
            />
            ${scrimHtml}
          </div>
        </div>
      `;
    };

    const slidesToRender = [];
    if (multi) {
      for (let c = PROMO_CLONE_COUNT; c >= 1; c--) {
        const ri = (((total - c) % total) + total) % total;
        slidesToRender.push({ banner: promoBanners[ri], ri, isClone: true });
      }
      for (let i = 0; i < total; i++) {
        slidesToRender.push({ banner: promoBanners[i], ri: i, isClone: false });
      }
      for (let c = 0; c < PROMO_CLONE_COUNT; c++) {
        const ri = c % total;
        slidesToRender.push({ banner: promoBanners[ri], ri, isClone: true });
      }
    } else {
      slidesToRender.push({ banner: promoBanners[0], ri: 0, isClone: false });
    }

    track.innerHTML = slidesToRender
      .map((entry, vi) => buildSlideHtml(entry.banner, entry.ri, vi, entry.isClone))
      .join("");
    ensureEventCountdownTicker();

    if (prevBtn) prevBtn.classList.toggle("hidden", !multi);
    if (nextBtn) nextBtn.classList.toggle("hidden", !multi);
    if (dotsEl) {
      dotsEl.classList.toggle("hidden", !multi);
      dotsEl.innerHTML = multi
        ? promoBanners
            .map(
              (b, idx) =>
                `<button type="button" data-promo-dot="${idx}" data-action="goToPromoSlide" data-arg="${idx}" aria-label="Slide ${idx + 1}${b.title ? `: ${escapeHtml(b.title)}` : ""}" class="zwush-peek-dot-btn"><span data-promo-dot-pill class="zwush-peek-dot-track"></span></button>`
            )
            .join("")
        : "";
    }

    applyPromoTrackTransform(false, 0);
    updatePromoDots(!promoIsHoverPaused);
    startPromoAutoAdvance();
  }

  async function hydrateFromBackend(options = {}) {
    if (storefrontConfigState !== "ready") {
      return;
    }
    if (catalogItems.length === 0) {
      catalogLoadState = "loading";
      renderCatalog();
    }

    const reqCurrency = (activeRegion?.currency || storefrontConfig?.supportedCurrencies?.[0] || "IDR").toUpperCase();
    const reqVoucher = pendingPrefillVoucherCode || "";
    const reqSeq = ++catalogHydrateSeq;
    const catalogParams = new URLSearchParams({ currency: reqCurrency });
    if (reqVoucher) {
      catalogParams.set("voucher", reqVoucher);
    }

    const bannersPromise = fetchPromoBanners({
      prefetchedBannersPromise: options.prefetchedBannersPromise,
      prefetchedBannersCurrency: options.prefetchedBannersCurrency,
    });
    const statsFetch = fetchWithRetry("/api/stats/public", {
      initialPromise: options.prefetchedStatsPromise || null,
      attempts: 3,
      timeoutMs: 8500,
      retryDelays: [750, 1750],
    });

    const canUseCatalogPrefetch =
      activeStoreMode === "hive" &&
      options.prefetchedCatalogPromise &&
      String(options.prefetchedCatalogCurrency || "").toUpperCase() === reqCurrency &&
      String(options.prefetchedCatalogVoucher || "") === reqVoucher;

    const catalogUrl =
      activeStoreMode === "minecoins"
        ? `/api/catalog/minecoins?${catalogParams.toString()}`
        : `/api/catalog?${catalogParams.toString()}`;
    const catalogFetch = fetchWithRetry(catalogUrl, {
      initialPromise: canUseCatalogPrefetch ? options.prefetchedCatalogPromise : null,
      attempts: 3,
      timeoutMs: 9000,
      retryDelays: [750, 1750],
    });

    const [catRes, statsRes] = await Promise.allSettled([
      catalogFetch,
      statsFetch,
    ]);

    let catalogLoadedOk = false;
    if (catRes.status === "fulfilled" && catRes.value && catRes.value.ok) {
      try {
        const data = await catRes.value.json();
        if (reqSeq !== catalogHydrateSeq) {
          await bannersPromise;
          return;
        }
        if (data.success && Array.isArray(data.items) && data.items.length > 0) {
          loadedCatalogCurrency = (data.currency || reqCurrency).toUpperCase();
          activeHiveSaleMeta =
            activeStoreMode === "hive" && data.hiveSale && typeof data.hiveSale === "object"
              ? data.hiveSale
              : null;
          activeHeroBannerConfig =
            activeStoreMode === "hive" && data.heroBanner && typeof data.heroBanner === "object"
              ? data.heroBanner
              : null;
          if (data.voucher && typeof data.voucher === "object") {
            if (data.voucher.valid) {
              activeCatalogVoucher = data.voucher;
              pendingPrefillVoucherCode = data.voucher.code || reqVoucher;
              saveSessionVoucherCode(pendingPrefillVoucherCode);
            } else {
              activeCatalogVoucher = data.voucher;
              pendingPrefillVoucherCode = "";
              saveSessionVoucherCode("");
            }
          } else if (activeStoreMode === "hive") {
            activeCatalogVoucher = null;
          }
          renderVoucherPrefillBar();
          syncPromoBannerVoucherStates();

          if (data.serverTime) {
            syncServerClockOffset(data.serverTime);
          }
          catalogItems = data.items.map((item, idx) => {
            const num = `#${String(idx + 1).padStart(2, "0")}`;
            const name = item.name;
            const displayName = item.displayName || item.name;
            const soldCount = Math.max(0, Math.floor(Number(item.soldCount) || 0));
            const serverPricing = item.pricing || null;
            const mcAmount = Number(item.minecoinAmount ?? item.minecoins) || 0;
            return {
              id: item.id || `item-${idx + 1}`,
              num,
              name,
              displayName,
              badge: item.badge || null,
              description: item.description || null,
              isMinecoinProduct: activeStoreMode === "minecoins",
              searchKey: `${name} ${displayName} ${num}`.toLowerCase(),
              category: String(item.categoryId || (activeStoreMode === "minecoins" ? "minecoins" : "extra")).toLowerCase(),
              currency: (item.currency || loadedCatalogCurrency).toUpperCase(),
              price: Number(serverPricing?.storePriceIdr ?? item.rupiahPrice) || 0,
              displayPrice:
                typeof serverPricing?.storePriceDisplay === "number"
                  ? serverPricing.storePriceDisplay
                  : typeof item.displayPrice === "number"
                  ? item.displayPrice
                  : null,
              pricing: serverPricing,
              hiveEventEndsAt: item.hiveEventEndsAt || null,
              seasonal: item.seasonal || null,
              coins: `${mcAmount.toLocaleString(getActiveLocale())} Minecoins`,
              soldCount,
              imageUrl: item.imageUrl || null,
              popular: Boolean(item.popular || item.badge),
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
              const useVoucher = Boolean(activeCatalogVoucher?.valid && mp && Number(mp.voucherDiscountIdr) > 0);
              const metaPrice = mp
                ? formatServerMoney(useVoucher ? mp.finalPriceDisplay : mp.storePriceDisplay, mp.currency)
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
          renderHeroLimitedStrip();
          renderHiveSaleShowcase();
          renderCatalog();
          renderPromoCarousel();
        }
      } catch {}
    }

    if (!catalogLoadedOk) {
      const httpHandledEmpty =
        catRes.status === "fulfilled" && (catRes.value.ok || catRes.value.status === 404 || catRes.value.status === 403);
      catalogItems = [];
      activeHiveSaleMeta = null;
      selectedCompareItemId = null;
      catalogLoadState = httpHandledEmpty ? "empty" : "error";
      updateDynamicCatalogCounts();
      renderComparisonTable();
      renderHeroLimitedStrip();
      renderHiveSaleShowcase();
      renderCatalog();
    }

    await bannersPromise;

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
              createdAt: o.createdAt,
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
    const isActive = Boolean(liveMaintenance && liveMaintenance.active);

    if (bar && textEl) {
      if (isActive) {
        const msg = liveMaintenance.reason || tr("maintDefault");
        textEl.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"></span><span><strong>${escapeHtml(tr("maintTitle"))}:</strong> ${escapeHtml(msg)}</span>`;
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
  // ANIMATED MODAL & SCROLL LOCK HELPERS (with Focus Trap & Restoration)
  // =========================================================================
  function openAnimatedModal(id) {
    openModalWithA11y(id, { onCheckoutToggle: renderActiveOrderBar });
  }

  function closeAnimatedModal(id) {
    closeModalWithA11y(id, { onCheckoutToggle: renderActiveOrderBar });
  }

  // =========================================================================
  // MANDATORY GAMERTAG LOGIN / SETUP & NO-PRECHECK WARNING
  // =========================================================================
  function loadSavedGamertag() {
    try {
      savedPlayerGamertag = (localStorage.getItem(SAVED_GAMERTAG_STORAGE_KEY) || "").trim();
      savedPlayerWhatsapp = (localStorage.getItem(SAVED_WHATSAPP_STORAGE_KEY) || "").trim();
      rememberCheckoutInfo = localStorage.getItem(SAVE_CHECKOUT_INFO_STORAGE_KEY) !== "0";
    } catch {
      savedPlayerGamertag = "";
      savedPlayerWhatsapp = "";
      rememberCheckoutInfo = true;
    }
    const saveCb = document.getElementById("modalSaveInfoCheckbox");
    if (saveCb) saveCb.checked = rememberCheckoutInfo;
    updateNavbarGamertagBadge();
  }

  function updateNavbarGamertagBadge() {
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
        popStatusEl.textContent = tr("accActive");
        popStatusEl.className = "px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-300";
      }
      if (menuBtn) {
        menuBtn.title = tr("accTitleWithGt", { gt: savedPlayerGamertag });
      }
    } else {
      if (dotEl) {
        dotEl.className = "absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#07142D]";
      }
      if (svgEl) svgEl.classList.remove("hidden");
      if (initEl) initEl.classList.add("hidden");
      if (popGtEl) popGtEl.textContent = tr("accNoGt");
      if (popStatusEl) {
        popStatusEl.textContent = tr("accNotSet");
        popStatusEl.className = "px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 font-mono text-[10px] font-bold text-amber-300";
      }
      if (menuBtn) {
        menuBtn.title = tr("accTitleNoGt");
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
        grid.innerHTML = `<button type="button" data-action="bootstrapStorefront" class="col-span-4 py-1.5 px-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 font-bold text-[11px]">${escapeHtml(tr("regionLoadFail"))}</button>`;
      } else {
        grid.innerHTML = `<div class="col-span-4 py-1.5 text-center text-[11px] text-slate-400">${escapeHtml(tr("regionLoading"))}</div>`;
      }
      return;
    }

    const remainder = regionsList.length % 4;
    grid.innerHTML = regionsList
      .map((reg, idx) => {
        const isLast = idx === regionsList.length - 1;
        const spanCls = isLast && remainder === 3 ? "col-span-2 " : isLast && remainder === 2 ? "col-span-3 " : isLast && remainder === 1 ? "col-span-4 " : "";
        return `<button type="button" data-region-opt="${escapeHtml(reg.code)}" data-span-cls="${spanCls}" data-action="selectRegionManual" data-arg="${escapeHtml(reg.code)}" class="${spanCls}py-1.5 px-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-mono font-bold text-slate-200 flex items-center justify-center gap-1 transition-colors"><span>${escapeHtml(reg.flag)}</span><span>${escapeHtml(reg.currency)}</span></button>`;
      })
      .join("");
    syncAccountRegionButtons();
  }

  function renderAccountLanguageGrid() {
    const grid = document.getElementById("accountLangGrid");
    if (!grid) return;
    const langs = supportedLanguagesList.length > 0
      ? supportedLanguagesList
      : [
          { code: "id", label: "ID", nativeLabel: "Indonesia" },
          { code: "en", label: "EN", nativeLabel: "English" },
          { code: "zh", label: "中文", nativeLabel: "简体中文" },
          { code: "ja", label: "日本語", nativeLabel: "日本語" },
          { code: "ko", label: "한국어", nativeLabel: "한국어" },
        ];
    grid.innerHTML = langs
      .map(
        (l) =>
          `<button type="button" data-lang-opt="${escapeHtml(l.code)}" title="${escapeHtml(l.nativeLabel || l.label)}" data-action="selectLanguageManual" data-arg="${escapeHtml(l.code)}" class="py-1.5 px-1 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-bold text-slate-200 flex items-center justify-center transition-colors">${escapeHtml(l.label)}</button>`
      )
      .join("");
    syncAccountLanguageButtons();
  }

  function syncAccountLanguageButtons() {
    document.querySelectorAll("[data-lang-opt]").forEach((btn) => {
      const code = btn.getAttribute("data-lang-opt");
      const active = code === activeLang;
      btn.className = active
        ? "py-1.5 px-1 rounded-lg border border-[#2D8CFF] bg-[#14274E] font-bold text-white flex items-center justify-center transition-colors"
        : "py-1.5 px-1 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:border-[#2D8CFF] font-bold text-slate-200 flex items-center justify-center transition-colors";
    });
  }

  function ensureActiveLangLoaded() {
    if (!window.ZWUSH_I18N || typeof window.ZWUSH_I18N.ensureLanguage !== "function") {
      return Promise.resolve(false);
    }
    if (typeof window.ZWUSH_I18N.isLoaded === "function" && window.ZWUSH_I18N.isLoaded(activeLang)) {
      return Promise.resolve(true);
    }
    const targetLang = activeLang;
    return window.ZWUSH_I18N.ensureLanguage(targetLang).then((loaded) => {
      if (loaded && activeLang === targetLang) {
        applyRegionLocalization();
      }
      return loaded;
    });
  }

  function selectLanguageManual(langCode) {
    const clean = String(langCode || "").trim().toLowerCase();
    const valid = supportedLanguagesList.some((l) => l.code === clean);
    if (!valid) return;
    activeLang = clean;
    manualLangOverride = clean;
    try {
      localStorage.setItem(LANG_PREF_STORAGE_KEY, clean);
    } catch {}
    document.documentElement.lang = activeLang;
    syncAccountLanguageButtons();
    if (window.ZWUSH_I18N && typeof window.ZWUSH_I18N.isLoaded === "function" && !window.ZWUSH_I18N.isLoaded(activeLang)) {
      void ensureActiveLangLoaded();
    } else {
      applyRegionLocalization();
    }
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
    const val = (input ? input.value : "").trim();

    if (!val || val.length < 3 || val.length > 16) {
      if (errEl) {
        errEl.textContent = tr("gtInvalidErr");
        errEl.classList.remove("hidden");
      }
      if (input) input.focus();
      return;
    }

    savedPlayerGamertag = val;
    rememberCheckoutInfo = true;
    try {
      localStorage.setItem(SAVED_GAMERTAG_STORAGE_KEY, val);
      localStorage.removeItem(SAVE_CHECKOUT_INFO_STORAGE_KEY);
      sessionStorage.removeItem(GAMERTAG_SKIPPED_SESSION_KEY);
    } catch {}
    const saveCb = document.getElementById("modalSaveInfoCheckbox");
    if (saveCb) saveCb.checked = true;

    updateNavbarGamertagBadge();
    const checkoutGt = document.getElementById("modalGamertag");
    if (checkoutGt) {
      checkoutGt.value = val;
    }
    presenceTracker.report({}, { immediate: true });
    closeGamertagSetupModal();
  }

  // =========================================================================
  // THEME SYSTEM (Follows System by Default + Manual Override)
  // =========================================================================
  const themeCtrl = createThemeController({ storageKey: THEME_PREF_STORAGE_KEY, tr });
  const {
    resolveEffectiveTheme,
    syncQuickThemeButton,
    setThemePreference,
    toggleQuickTheme,
    initThemeSystem,
    getPreference: getThemePreference,
  } = themeCtrl;

  // =========================================================================
  // REGION SWITCHER & LOCALIZATION
  // =========================================================================
  function selectRegionManual(code) {
    closeAccountPopover();
    setRegionCode(code, true);
  }

  function applyRegionLocalization() {
    if (!activeRegion) return;
    document.documentElement.lang = activeLang;
    syncAccountRegionButtons();
    syncAccountLanguageButtons();

    const taxNoteEl = document.getElementById("catalogTaxNote");
    if (taxNoteEl) {
      if (activeRegion.taxLabel) {
        taxNoteEl.classList.remove("hidden");
        taxNoteEl.innerHTML = activeRegion.taxMode === "inclusive"
          ? tr("taxNoteInclusiveHtml", { tax: escapeHtml(activeRegion.taxLabel) })
          : tr("taxNoteExclusiveHtml", { tax: escapeHtml(activeRegion.taxLabel) });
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
        noticeText.innerHTML = tr("regionCrossBorderHtml", {
          name: escapeHtml(activeRegion.name),
          currency: escapeHtml(activeRegion.currency),
          network: escapeHtml(activeRegion.qrNetwork.split(" (")[0]),
        });
      } else {
        const qrisCountries = regionsList.filter((r) => r.qrisSupported).map((r) => r.name);
        const qrisListText = qrisCountries.length > 1
          ? `${qrisCountries.slice(0, -1).join(", ")} & ${qrisCountries[qrisCountries.length - 1]}`
          : (qrisCountries[0] || "selected regions");
        noticeBar.className = `${baseFloatingNotice} bg-amber-950/90 backdrop-blur-md border border-amber-500/40 text-amber-200`;
        noticeText.innerHTML = tr("regionUnsupportedHtml", {
          name: escapeHtml(activeRegion.name),
          list: escapeHtml(qrisListText),
        });
      }
    }

    const setT = (id, key, params) => {
      const el = document.getElementById(id);
      if (el) el.textContent = tr(key, params);
    };
    const setH = (id, key, params) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = tr(key, params);
    };
    const setP = (id, key, params) => {
      const el = document.getElementById(id);
      if (el) el.placeholder = tr(key, params);
    };

    const localizedTitle = tr("pageTitle");
    if (localizedTitle && localizedTitle !== "pageTitle") {
      document.title = localizedTitle;
    }

    setT("navLinkSteps", "navSteps");
    setT("navLinkCompare", "navCompare");
    setT("mobileNavLinkSteps", "mobileNavSteps");
    setT("mobileNavLinkCompare", "mobileNavCompare");
    updateDynamicCatalogCounts();
    setT("accountPopoverCaption", "accCaption");
    setT("accountChangeGtText", "accChangeGt");
    setT("accountCheckHistoryText", "accCheckHistory");
    document.querySelectorAll(".js-theme-heading").forEach((el) => {
      el.textContent = tr("themeHeading");
    });
    document.querySelectorAll(".js-theme-system").forEach((el) => {
      el.textContent = tr("themeSystem");
    });
    document.querySelectorAll(".js-theme-light").forEach((el) => {
      el.textContent = tr("themeLight");
    });
    document.querySelectorAll(".js-theme-dark").forEach((el) => {
      el.textContent = tr("themeDark");
    });
    syncQuickThemeButton(resolveEffectiveTheme(getThemePreference()));
    setT("accountLangHeading", "langHeading");
    setT("accountRegionHeading", "regionHeading");

    const crossBorderCodes = regionsList
      .filter((r) => r.qrisSupported && r.code !== (storefrontConfig?.defaultRegion || "ID"))
      .map((r) => r.code)
      .join(", ");
    setT("heroBadgeText", "heroBadge");
    setH("heroTitle", "heroTitleHtml");
    setT("heroSubtitle", "heroSubtitle");
    setT("heroPrimaryBtn", "heroPrimaryBtn");
    setT("heroSecondaryBtn", "heroSecondaryBtn");
    setT("heroWhyHeading", "heroWhyHeading");
    setT("heroFeat1Title", "heroFeat1Title");
    setT("heroFeat1Desc", "heroFeat1Desc");
    setT("heroFeat2Title", "heroFeat2Title");
    setT("heroFeat2Desc", "heroFeat2Desc");
    setT("heroFeat3Title", "heroFeat3Title");
    setT("heroFeat3Desc", "heroFeat3Desc", { codes: crossBorderCodes || "MY, SG, CN, KR, JP" });
    setT("heroCompletedLabel", "heroCompletedLabel");
    setT("heroTokensLabel", "heroTokensLabel");
    setT("heroEstDeliveryLabel", "heroEstDeliveryLabel");
    setT("storeModeHelperNote", "storeModeHelperNote");
    if (typeof refreshNavSpyOffsets === "function") {
      refreshNavSpyOffsets();
    }

    setT("stepsKicker", "stepsKicker");
    setT("stepsSectionTitle", "stepsTitle");
    setT("stepsNoPasswordNote", "stepsNoPassword");
    setT("step1Title", "step1Title");
    setT("step1Desc", "step1Desc");
    setT("step2Title", "step2Title");
    setT("step2Desc", "step2Desc");
    setT("step3Title", "step3Title");
    setT("step3Desc", "step3Desc");
    setT("step4Title", "step4Title");
    setT("step4Desc", "step4Desc");

    setT("compareKicker", "compareKicker");
    setT("compareSectionTitle", "compareTitle");
    setT(
      "compareSectionDesc",
      activeRegion.taxLabel ? "compareDescWithTax" : "compareDescNoTax",
      activeRegion.taxLabel ? { tax: activeRegion.taxLabel } : undefined
    );
    setT("cmpColDetail", "cmpColDetail");
    setT("cmpColOfficial", "cmpColOfficial");
    setT("cmpColZwush", "cmpColZwush");
    setT("cmpRowBaseLabel", "cmpRowBaseLabel");
    setT("cmpTaxLabel", "cmpTaxLabel");
    setT("cmpRowMethodLabel", "cmpRowMethodLabel");
    setT("cmpMethodOfficial", "cmpMethodOfficial");
    setT("cmpMethodZwush", "cmpMethodZwush");
    setT("cmpRowTotalLabel", "cmpRowTotalLabel");
    const taxRow = document.getElementById("cmpTaxRow");
    if (taxRow) {
      taxRow.classList.toggle("hidden", !activeRegion.taxLabel);
    }

    setT("catalogKicker", "catalogKicker");
    setT("catalogSectionTitle", "catalogTitle");
    setT("catalogSubtitle", "catalogSubtitle");
    setP("catalogSearchInput", "catalogSearchPlaceholder");
    renderCatalogSortDropdown();

    setT("footerTagline", "footerTagline");
    setT("footerTermsBtn", "footerTerms");
    setT("footerPrivacyBtn", "footerPrivacy");
    setT("footerRefundBtn", "footerRefund");
    setT("footerWaSupportLink", "footerWaSupport");

    setT("historyModalTitle", "historyModalTitle");
    setH("historyModalDesc", "historyModalDescHtml");
    setT("historyInputLabel", "historyInputLabel");
    setP("historyQueryInput", "historyQueryPlaceholder");
    setT("searchHistoryBtn", "historySearchBtn");
    setT("historyTabLocalBtn", "historyTabLocal");
    setT("historyTabSearchBtn", "historyTabSearch");
    setT("historyFooterHint", "historyFooterHint");
    setT("historySupportLink", "footerWaSupport");
    setT("activeOrderBarOpenBtn", "activeOrderOpen");
    renderActiveOrderBar();

    setT("gtModalTitle", "gtModalTitle");
    setH("gtModalDesc", "gtModalDescHtml");
    setH("gtSetupInputLabel", "gtSetupInputLabelHtml");
    setP("gtSetupInput", "modalGamertagPlaceholder");
    setT("saveGamertagBtn", "saveGamertagBtn");
    setT("skipGamertagBtn", "skipGamertagBtn");
    setT("createQrisOrderBtn", "proceedPaymentBtn");
    setT("gtConfirmTitle", "gtConfirmTitle");
    setT("gtConfirmTargetLabel", "gtConfirmTargetLabel");
    setH("gtConfirmWarningHeading", "gtConfirmWarningHeadingHtml");
    setH("gtConfirmWarningBody", "gtConfirmWarningBodyHtml");
    setT("confirmCreateQrisBtn", "confirmCreateQrisBtn");
    setT("cancelGtConfirmBtn", "cancelGtConfirmBtn");
    setT("modalNonQrisNotice", "modalNonQrisNotice");
    updateNavbarGamertagBadge();

    const regionPillEl = document.getElementById("modalRegionPill");
    if (regionPillEl) regionPillEl.textContent = `${activeRegion.code} • ${activeRegion.currency}`;
    setT("modalPickerFieldLabel", "modalPickerFieldLabel");
    setT("modalPickerChangeText", "modalPickerChangeText");
    setP("modalPickerSearch", "modalPickerSearchPlaceholder");
    setH("modalGamertagLabel", "modalGamertagLabelHtml");
    setP("modalGamertag", "modalGamertagPlaceholder");
    setH("modalWaFieldLabel", "modalWaFieldLabelHtml");
    setT("modalSaveInfoLabel", "modalSaveInfoLabel");
    setH("modalVoucherFieldLabel", "modalVoucherFieldLabelHtml");
    setP("modalVoucherInput", "modalVoucherPlaceholder");
    setT("applyVoucherBtn", "applyVoucherBtn");
    setT("removeVoucherPillBtn", "removeVoucherPillBtn");
    setT("summaryOfficialLabel", "summaryOfficialLabel");
    setT("summaryStoreDiscountLabel", "summaryStoreDiscountLabel");
    setT("summaryRemoveVoucherLink", "summaryRemoveVoucherLink");
    setT("summaryUniqueCodeLabel", "summaryUniqueCodeLabel");
    setT("summaryUniqueCodeValue", "summaryUniqueCodeValue");
    setT("summaryTotalLabel", activeRegion.code === "ID" ? "summaryTotalQrisLabel" : "summaryTotalEstLabel");

    setT("qrisOrderIdLabel", "qrisOrderIdLabel");
    setT("qrisExpiryLabel", "qrisExpiryLabel");
    setT("qrisSinglePayHint", "qrisSinglePayHint");
    setT("activeOrderConflictTitle", "activeOrderConflictTitle");
    setT("activeOrderResumeBtn", "activeOrderResumeBtn");
    setT("activeOrderReplaceBtn", "activeOrderReplaceBtn");
    setT("qrisTotalCaption", "qrisTotalCaption");
    setT("qrisTargetGtPrefix", "qrisTargetGtPrefix");
    setT("downloadQrisBtn", "downloadQrisBtn");
    setT("manualCheckBtn", "manualCheckBtn");
    setT("qrisHowToPayTitle", "qrisHowToPayTitle");
    setH("qrisHowToPaySteps", "qrisHowToPayStepsHtml", { network: escapeHtml(activeRegion.qrNetwork) });
    setT("cancelOrderLinkBtn", "cancelOrderLinkBtn");
    setT("qrisSupportHintText", "qrisSupportPaymentTrouble");
    setT("qrisSupportWaLink", "qrisSupportWaLink");
    syncQrisSupportLink();
    setT("qrisPaidTitle", "paidTitleDelivering");
    setT("paidStep1Label", "paidStep1Label");
    setT("paidStep2Label", "paidStep2Delivering");
    setT("paidStep3Label", "paidStep3Label");
    setT("failedStep1Label", "paidStep1Label");
    setT("failedStep2Label", "failedStep2Failed");
    setT("failedStep3Label", "paidStep3Label");
    setT("doneStep1Label", "paidStep1Label");
    setT("doneStep2Label", "doneStep2Delivered");
    setT("doneStep3Label", "paidStep3Label");
    setT("qrisPaidTotalLabel", "qrisTotalLabel");
    setT("qrisFailedTotalLabel", "qrisTotalLabel");
    setT("qrisCancelledTotalLabel", "qrisTotalLabel");
    setT("qrisPaidStatusPill", "statusPaidPill");
    setT("qrisFailedPaidPill", "statusPaidPill");
    setT("qrisUpgradeCreditLabel", "qrisUpgradeCreditLabel");
    setT("receiptCreditLabel", "receiptCreditLabel");
    setT("tabRetryGtBtn", "tabRetryGtBtn");
    setT("tabExchangeItemBtn", "tabExchangeItemBtn");
    setT("tabRefundWaBtn", "tabRefundWaBtn");
    setT("retryGamertagLabel", "retryGamertagLabel");
    setP("retryGamertagInput", "retryGamertagPlaceholder");
    setT("retryGamertagSubmitBtn", "retryGamertagSubmitBtn");
    setT("retrySecondaryWaLink", "retrySecondaryWaLink");
    setT("exchangePanelTitle", "exchangePanelTitle");
    setT("exchangeModeBundleBtn", "exchangeModeBundleBase");
    setT("exchangeModeUpgradeBtn", "exchangeModeUpgradeBase");
    setT("exchangeBundleTotalLabel", "exchangeBundleTotalLabel");
    setT("exchangeBundleRemainingLabel", "exchangeBundleRemainingLabel");
    setP(
      "exchangeItemSearch",
      exchangeSubMode === "upgrade" ? "exchangeSearchUpgradePlaceholder" : "exchangeSearchBundlePlaceholder"
    );
    setT("qrisFailedWaBtnText", "qrisFailedContactAdminBtn");
    setT("openBuyerCancelFormBtn", "openBuyerCancelFormBtn");
    setT("buyerCancelFormTitle", "buyerCancelFormTitle");
    setT("buyerCancelCloseBtn", "buyerCancelCloseBtn");
    setT("buyerCancelChip1", "buyerCancelChip1");
    setT("buyerCancelChip2", "buyerCancelChip2");
    setT("buyerCancelChip3", "buyerCancelChip3");
    setP("buyerCancelReasonInput", "buyerCancelInputPlaceholder");
    setT("buyerCancelNotice", "buyerCancelNotice");
    setT("buyerCancelBackBtn", "buyerCancelBackBtn");
    setT("buyerCancelConfirmBtn", "buyerCancelConfirmBtn");
    setT("qrisExpiredTitle", "titleCancelled");
    setT("qrisExpiredCheckBtn", "qrisExpiredCheckBtn");
    setT("qrisExpiredBackBtnText", "qrisExpiredBackBtnText");
    setT("qrisCancelledByLabel", "cancelledByLabel");
    setT("qrisCancelledReasonLabel", "cancelledReasonLabel");
    setT("qrisCancelledAtLabel", "cancelledAtLabel");
    setT("qrisRefundedAtLabel", "refundedAtLabel");
    setT("qrisRefundNoteLabel", "refundNoteLabel");
    setT("receiptBadgeText", "receiptBadgeText");
    setT("receiptTitleText", "receiptTitleText");
    const receiptDescEl = document.getElementById("receiptDescText");
    if (receiptDescEl) {
      const targetGt = (currentOrderData && currentOrderData.gamertag) || "Gamertag";
      receiptDescEl.innerHTML = tr("receiptDescHtml", { gt: escapeHtml(targetGt) });
    }
    setT("receiptTextBoxLabel", "receiptTextBoxLabel");
    setT("receiptDateLabel", "receiptDateLabel");
    setT("receiptUniqueCodeLabel", "receiptUniqueCodeLabel");
    setT("receiptTotalLabel", "receiptTotalLabel");
    setT("copyFullReceiptBtn", "copyFullReceiptBtn");
    setT("copyOrderIdBtn", "copyOrderIdBtn");
    setT("copyReceiptToast", "copyReceiptToast");
    setT("receiptDoneBtn", returnToHistoryOnCheckoutClose ? "receiptBackToHistoryBtn" : "receiptDoneBtn");

    renderMaintenanceBanner();
    renderVoucherPrefillBar();
    applyStoreModeSectionCopy();
    renderHeroStats();
    renderCurrentLiveFeed();
    renderComparisonTable();
    renderHeroLimitedStrip();
    renderHiveSaleShowcase();
    renderCatalog();
    renderPromoCarousel();
    if (currentModalItem) {
      updateModalPriceSummary();
    }
    const step2 = document.getElementById("checkoutStep2");
    if (currentOrderData && step2 && !step2.classList.contains("hidden")) {
      applyLiveOrderStatus(currentOrderData.status, null);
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

  async function loadStorefrontConfigFromCore(prefetchedConfigPromise) {
    storefrontConfigState = "loading";
    renderAccountRegionGrid();

    try {
      const res = await fetchWithRetry("/api/pricing/config", {
        initialPromise: prefetchedConfigPromise || null,
        attempts: 3,
        timeoutMs: 8500,
        retryDelays: [750, 1750],
      });
      if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : "ERR"}`);
      const data = await res.json();
      if (!data?.success || !data?.config || !Array.isArray(data.config.regions) || data.config.regions.length === 0) {
        throw new Error("Invalid storefront config payload");
      }

      const cfg = data.config;
      storefrontConfig = cfg;
      whatsappSupportNumber = String(cfg.whatsappSupportNumber || "").replace(/\D/g, "");
      regionsList = cfg.regions;
      supportedLanguagesList = Array.isArray(cfg.supportedLanguages) ? cfg.supportedLanguages : [];
      try {
        const savedLang = (localStorage.getItem(LANG_PREF_STORAGE_KEY) || "").trim().toLowerCase();
        manualLangOverride = supportedLanguagesList.some((l) => l.code === savedLang) ? savedLang : "";
      } catch {
        manualLangOverride = "";
      }
      regionMap = {};
      for (const r of regionsList) {
        if (r && r.code) regionMap[String(r.code).toUpperCase()] = r;
      }
      categoriesList = Array.isArray(cfg.categories) ? cfg.categories : [];
      legalContentMap = cfg.legal || null;
      storefrontConfigState = "ready";

      syncStaticWaSupportLinks();
      renderAccountLanguageGrid();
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
        localStorage.removeItem(LANG_PREF_STORAGE_KEY);
      } catch {}
      manualLangOverride = "";
      activeLang = activeRegion.lang || "en";
    } else {
      activeLang = manualLangOverride || activeRegion.lang || "en";
    }
    if (window.ZWUSH_I18N && typeof window.ZWUSH_I18N.isLoaded === "function" && !window.ZWUSH_I18N.isLoaded(activeLang)) {
      void ensureActiveLangLoaded();
    }
    applyRegionLocalization();
    if (loadedCatalogCurrency && loadedCatalogCurrency !== activeRegion.currency) {
      void hydrateFromBackend();
    }
  }

  async function detectBuyerCountryOnLoad(prefetchedGeoPromise) {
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
      const res = await (prefetchedGeoPromise || fetch("/api/geo", { signal: AbortSignal.timeout(3000) }));
      if (res && res.ok) {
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
    const selectedLabel = document.getElementById("compareSelectedLabel");
    const optionsBox = document.getElementById("compareDropdownOptions");

    if (catalogItems.length === 0) {
      const isEmpty = catalogLoadState === "empty";
      const isErr = catalogLoadState === "error";
      if (selectedLabel) {
        selectedLabel.textContent = isEmpty
          ? trMode("unavailableShort")
          : isErr
          ? tr("catalogLoadFailShort")
          : tr("catalogLoading");
      }
      if (optionsBox) {
        optionsBox.innerHTML = isEmpty
          ? `<div class="px-3 py-2.5 text-center text-slate-400">${escapeHtml(trMode("unavailableShort"))}</div>`
          : "";
      }
      ["cmpOfficialBase", "cmpZwushBase", "cmpOfficialTax", "cmpZwushTax", "cmpOfficialTotal", "cmpZwushTotal"].forEach(
        (id) => {
          const el = document.getElementById(id);
          if (el) el.textContent = "-";
        }
      );
      const badgeEl = document.getElementById("cmpSavingsBadge");
      if (badgeEl) badgeEl.textContent = isEmpty ? trMode("unavailableShort") : isErr ? "-" : tr("loadingShort");
      return;
    }

    const item = catalogItems.find((i) => i.id === selectedCompareItemId) || catalogItems[0];
    if (!item) return;

    if (selectedLabel) {
      selectedLabel.textContent = `${item.displayName || item.name} (${item.coins})`;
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
          const cmpAmount = ip
            ? Number(ip.voucherDiscountIdr) > 0
              ? ip.finalPriceDisplay
              : ip.storePriceDisplay
            : null;
          const priceLabel = ip
            ? formatServerMoney(cmpAmount, ip.currency)
            : formatIdrExact(it.price);
          return `
            <button
              type="button"
              data-action="selectCompareItem"
              data-arg="${escapeHtml(it.id)}"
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
      const zwushDisplay =
        Number(cp.voucherDiscountIdr) > 0 ? cp.finalPriceDisplay : cp.storePriceDisplay;
      document.getElementById("cmpOfficialBase").textContent = formatServerMoney(cp.officialBaseDisplay, cp.currency);
      document.getElementById("cmpZwushBase").textContent = formatServerMoney(zwushDisplay, cp.currency);
      const cmpTaxEl = document.getElementById("cmpOfficialTax");
      const cmpZwushTaxEl = document.getElementById("cmpZwushTax");
      if (cmpTaxEl) {
        if (cp.taxLabel && cp.officialTaxDisplay > 0) {
          cmpTaxEl.textContent = cp.taxMode === "inclusive"
            ? tr("cmpTaxIncl", { amount: formatServerMoney(cp.officialTaxDisplay, cp.currency), tax: cp.taxLabel })
            : tr("cmpTaxExcl", { amount: formatServerMoney(cp.officialTaxDisplay, cp.currency), tax: cp.taxLabel });
        } else {
          cmpTaxEl.textContent = "-";
        }
      }
      if (cmpZwushTaxEl) {
        cmpZwushTaxEl.textContent = cp.taxLabel
          ? tr("cmpNoTax", { amount: formatServerMoney(0, cp.currency) })
          : "-";
      }
      document.getElementById("cmpOfficialTotal").textContent = formatServerMoney(cp.officialTotalDisplay, cp.currency);
      document.getElementById("cmpZwushTotal").textContent = formatServerMoney(zwushDisplay, cp.currency);
      document.getElementById("cmpSavingsBadge").textContent = tr("cmpSaveBadge", {
        amount: formatServerMoney(cp.totalSavedDisplay, cp.currency),
      });
    } else {
      document.getElementById("cmpOfficialBase").textContent = formatIdrExact(item.price);
      document.getElementById("cmpZwushBase").textContent = formatIdrExact(item.price);
      document.getElementById("cmpOfficialTotal").textContent = formatIdrExact(item.price);
      document.getElementById("cmpZwushTotal").textContent = formatIdrExact(item.price);
      document.getElementById("cmpSavingsBadge").textContent = tr("cmpSaveBadge", { amount: formatIdrExact(0) });
    }
  }

  // =========================================================================
  // CATALOG RENDERING & FILTERING
  // =========================================================================
  function setCatalogCategory(catId) {
    activeCatalogCategory = catId;
    currentCatalogPage = 1;
    renderCatalog();
    presenceTracker.report({
      stage: "browsing",
      section: "catalog",
      action: catId === "all" ? "viewing_catalog" : "filtering_category",
      detail: catId === "all" ? "" : String(catId),
    });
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

  function isMinecoinIntentQuery(rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return false;
    return /(top\s*-?\s*up|topup|mine\s*coin|minecoins|mcoin|mcoins|\bcoins?\b|\bkoin\b|\bmc\b|redeem|kode\s*redeem|voucher\s*mc|marketplace|\b(320|1020|1720|3500|8800)\b)/i.test(
      q
    );
  }

  function isHiveIntentQuery(rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return false;
    return /(hive|rank|hive\+|ultimate|pet|mount|costume|hat|backbling|bundle|replay|pass|jetpack|gift|booster|avatar|hub|title)/i.test(
      q
    );
  }

  function switchToSuggestedMode(targetMode) {
    const next = targetMode === "minecoins" ? "minecoins" : "hive";
    if (next === "minecoins") {
      // Clear search so the full Minecoins pack list immediately appears
      catalogSearchQuery = "";
      currentCatalogPage = 1;
      const input = document.getElementById("catalogSearchInput");
      if (input) input.value = "";
      const clearBtn = document.getElementById("clearCatalogSearchBtn");
      if (clearBtn) clearBtn.classList.add("hidden");
    }
    setStoreMode(next, { scrollTo: "katalog" });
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

  const CATALOG_SORT_OPTIONS = [
    { id: "popular", key: "sortPopular" },
    { id: "price-asc", key: "sortPriceAsc" },
    { id: "price-desc", key: "sortPriceDesc" },
    { id: "discount-desc", key: "sortDiscountDesc" },
    { id: "name-asc", key: "sortNameAsc" },
    { id: "name-desc", key: "sortNameDesc" },
  ];

  function renderCatalogSortDropdown() {
    const btn = document.getElementById("catalogSortDropdownBtn");
    const labelEl = document.getElementById("catalogSortSelectedLabel");
    const optionsEl = document.getElementById("catalogSortDropdownOptions");
    const current = CATALOG_SORT_OPTIONS.find((o) => o.id === catalogSortBy) || CATALOG_SORT_OPTIONS[0];
    if (btn) {
      btn.setAttribute("aria-label", tr("sortLabel"));
    }
    if (labelEl) {
      labelEl.textContent = tr(current.key);
    }
    if (optionsEl) {
      optionsEl.innerHTML = CATALOG_SORT_OPTIONS.map((opt) => {
        const active = opt.id === current.id;
        return `
          <button
            type="button"
            role="option"
            aria-selected="${active ? "true" : "false"}"
            data-action="selectCatalogSort"
            data-arg="${escapeHtml(opt.id)}"
            class="w-full px-3 py-2 rounded-lg flex items-center justify-between text-left transition-colors ${
              active
                ? "bg-[#254B8C]/40 border border-[#2D8CFF]/40 text-white font-bold"
                : "text-slate-300 hover:bg-[#14274E] hover:text-white font-medium"
            }"
          >
            <span class="truncate">${escapeHtml(tr(opt.key))}</span>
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

  function getSortedFilteredCatalogItems() {
    const query = catalogSearchQuery.trim().toLowerCase();
    const getStorePriceSortVal = (item) =>
      Number(item.pricing?.finalPriceIdr ?? item.pricing?.storePriceIdr ?? item.price) || 0;
    const getSavePctSortVal = (item) =>
      Number(
        (item.pricing?.voucherDiscountIdr > 0
          ? item.pricing?.totalSavedPercent
          : item.pricing?.storeDiscountPercent) ?? 0
      );

    const filtered = catalogItems.filter((item) => {
      const matchCat =
        activeCatalogCategory === "all"
          ? true
          : activeCatalogCategory === "limited"
          ? Boolean(item.seasonal)
          : item.category === activeCatalogCategory;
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

    return filtered;
  }

  function scrollElementIntoFocus(el) {
    if (!el) return;
    const revealParent = el.closest("[data-reveal]");
    if (revealParent) revealParent.classList.add("is-visible");
    if (el.hasAttribute("data-reveal")) el.classList.add("is-visible");

    const headerHeight = document.getElementById("siteHeader")?.getBoundingClientRect().height || 76;
    const rect = el.getBoundingClientRect();
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const viewH = window.innerHeight || 800;
    const availableH = Math.max(200, viewH - headerHeight - 16);
    const offset =
      rect.height < availableH
        ? headerHeight + Math.round((availableH - rect.height) / 2)
        : headerHeight + 16;
    const targetY = Math.max(0, Math.round(rect.top + scrollY - offset));
    window.scrollTo({ top: targetY, behavior: "smooth" });
  }

  function clearItemSpotlight() {
    if (spotlightTimerId) {
      clearTimeout(spotlightTimerId);
      spotlightTimerId = null;
    }
    spotlightItemId = "";
    document.querySelectorAll(".zwush-card-spotlight").forEach((el) => {
      el.classList.remove("zwush-card-spotlight");
    });
  }

  function highlightCatalogItem(item, { openCheckout = false } = {}) {
    if (!item) return false;
    let filtered = getSortedFilteredCatalogItems();
    let idx = filtered.findIndex((i) => i.id === item.id);
    if (idx < 0) {
      activeCatalogCategory = "all";
      catalogSearchQuery = "";
      const searchEl = document.getElementById("catalogSearchInput");
      if (searchEl) searchEl.value = "";
      const clearBtn = document.getElementById("clearCatalogSearchBtn");
      if (clearBtn) clearBtn.classList.add("hidden");
      filtered = getSortedFilteredCatalogItems();
      idx = filtered.findIndex((i) => i.id === item.id);
    }
    if (idx < 0) return false;

    clearItemSpotlight();
    currentCatalogPage = Math.floor(idx / CATALOG_PAGE_SIZE) + 1;
    spotlightItemId = item.id;
    renderCatalog();

    const catalogSection = document.getElementById("katalog");
    if (catalogSection) catalogSection.classList.add("is-visible");

    const runScroll = () => {
      const gridEl = document.getElementById("catalogGrid");
      const safeId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(String(item.id))
          : String(item.id).replace(/"/g, '\\"');
      const cardEl = gridEl?.querySelector(`[data-item-id="${safeId}"]`) || catalogSection;
      scrollElementIntoFocus(cardEl);
    };

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(runScroll));
    } else {
      runScroll();
    }

    spotlightTimerId = setTimeout(() => {
      clearItemSpotlight();
    }, 4400);

    if (openCheckout) {
      setTimeout(() => {
        openCheckoutModal(item.id);
      }, 450);
    }
    return true;
  }

  function highlightPromoBanner(rawTarget) {
    if (promoBanners.length === 0) return false;
    const idx = findPromoBannerIndex(promoBanners, rawTarget);
    if (idx < 0) return false;

    goToPromoSlide(idx, true);

    const bannerCard = document.getElementById("promoBannerCard") || document.getElementById("promoBannerSection");
    if (!bannerCard) return false;

    if (bannerSpotlightTimerId) {
      clearTimeout(bannerSpotlightTimerId);
      bannerSpotlightTimerId = null;
    }

    bannerCard.classList.remove("zwush-banner-spotlight");
    void bannerCard.offsetWidth;
    bannerCard.classList.add("zwush-banner-spotlight");

    const runScroll = () => {
      scrollElementIntoFocus(bannerCard);
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(runScroll));
    } else {
      runScroll();
    }

    bannerSpotlightTimerId = setTimeout(() => {
      bannerCard.classList.remove("zwush-banner-spotlight");
      bannerSpotlightTimerId = null;
    }, 4400);

    return true;
  }

  function clearVoucherUrlParams() {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      for (const key of ["voucher", "code", "promo_code"]) {
        if (url.searchParams.has(key)) {
          url.searchParams.delete(key);
          changed = true;
        }
      }
      if (changed) {
        window.history.replaceState({}, "", url.toString());
      }
    } catch {}
  }

  function renderVoucherPrefillBar() {
    const bar = document.getElementById("voucherPrefillBar");
    const dot = document.getElementById("voucherPrefillBarDot");
    const textEl = document.getElementById("voucherPrefillBarText");
    if (!bar || !textEl) return;

    if (activeCatalogVoucher && activeCatalogVoucher.valid) {
      bar.classList.remove("is-invalid");
      if (dot) {
        dot.className = "w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0";
      }
      const dType = String(activeCatalogVoucher.discountType || "").toUpperCase();
      const dVal = Number(activeCatalogVoucher.discountValue) || 0;
      const vCur = String(activeCatalogVoucher.currency || loadedCatalogCurrency || activeRegion?.currency || "IDR").toUpperCase();
      const flatDisplay =
        typeof activeCatalogVoucher.discountDisplay === "number" && activeCatalogVoucher.discountDisplay > 0
          ? activeCatalogVoucher.discountDisplay
          : catalogItems[0]?.pricing?.voucherDiscountDisplay || dVal;
      const discountLabel =
        dType === "PERCENT"
          ? `-${dVal}%`
          : `-${vCur === "IDR" ? formatIdrExact(dVal) : formatServerMoney(flatDisplay, vCur)}`;
      textEl.textContent = tr("catalogVoucherActive", {
        code: activeCatalogVoucher.code,
        discount: discountLabel,
      });
      bar.classList.remove("hidden");
      return;
    }

    if (activeCatalogVoucher && !activeCatalogVoucher.valid) {
      bar.classList.add("is-invalid");
      if (dot) {
        dot.className = "w-2 h-2 rounded-full bg-red-400 shrink-0";
      }
      textEl.textContent = activeCatalogVoucher.message || tr("voucherInvalidErr");
      bar.classList.remove("hidden");
      return;
    }

    if (!pendingPrefillVoucherCode) {
      bar.classList.remove("is-invalid");
      bar.classList.add("hidden");
      return;
    }

    bar.classList.remove("is-invalid");
    if (dot) {
      dot.className = "w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0";
    }
    textEl.textContent = tr("promoVoucherReady", { code: pendingPrefillVoucherCode });
    bar.classList.remove("hidden");
  }

  function setPrefilledVoucherCode(rawCode, options = {}) {
    const clean = sanitizeVoucherCodeInput(rawCode);
    const prevCode = pendingPrefillVoucherCode;
    const hadActiveVoucher = Boolean(activeCatalogVoucher);
    const shouldSync = options.syncCatalog !== false;

    pendingPrefillVoucherCode = clean;
    saveSessionVoucherCode(clean);
    if (!clean) {
      activeCatalogVoucher = null;
    }
    renderVoucherPrefillBar();
    syncPromoBannerVoucherStates();

    const input = document.getElementById("modalVoucherInput");
    if (input && clean) {
      input.value = clean;
    }

    const needsReload =
      shouldSync &&
      storefrontConfigState === "ready" &&
      (clean !== prevCode ||
        (clean && activeCatalogVoucher?.code !== clean) ||
        (!clean && hadActiveVoucher));
    if (needsReload) {
      void hydrateFromBackend();
    }
  }

  function dismissPrefilledVoucher() {
    const hadCatalogVoucher = Boolean(pendingPrefillVoucherCode || activeCatalogVoucher);
    pendingPrefillVoucherCode = "";
    activeCatalogVoucher = null;
    saveSessionVoucherCode("");
    clearVoucherUrlParams();
    renderVoucherPrefillBar();
    syncPromoBannerVoucherStates();
    clearAppliedVoucherState(true);
    updateModalPriceSummary();
    if (hadCatalogVoucher && storefrontConfigState === "ready") {
      void hydrateFromBackend();
    }
  }

  function findCategoryByQuery(rawCategory) {
    const norm = String(rawCategory || "").trim().toLowerCase();
    if (!norm) return null;
    return (
      categoriesList.find((c) => {
        if (String(c.id || "").toLowerCase() === norm) return true;
        if (String(c.labelEn || "").toLowerCase() === norm) return true;
        if (String(c.labelId || "").toLowerCase() === norm) return true;
        if (c.labels && Object.values(c.labels).some((lbl) => String(lbl || "").toLowerCase() === norm)) {
          return true;
        }
        return false;
      }) || null
    );
  }

  async function applyInitialUrlDeepLinks() {
    if (urlDeepLinksApplied) return false;
    urlDeepLinksApplied = true;

    const dl = parseStorefrontDeepLink(window.location.search);
    if (!dl.hasAnyDeepLink || dl.hasOrderParam) {
      return false;
    }

    if (dl.voucher) {
      if (activeCatalogVoucher && activeCatalogVoucher.code === dl.voucher) {
        if (activeCatalogVoucher.valid) {
          saveSessionVoucherCode(dl.voucher);
          const input = document.getElementById("modalVoucherInput");
          if (input) input.value = dl.voucher;
        }
        renderVoucherPrefillBar();
        syncPromoBannerVoucherStates();
      } else {
        setPrefilledVoucherCode(dl.voucher, { syncCatalog: true });
      }
    }

    if (dl.sort && CATALOG_SORT_OPTIONS.some((o) => o.id === dl.sort)) {
      catalogSortBy = dl.sort;
      renderCatalogSortDropdown();
    }

    if (dl.item) {
      const matchedItem = findCatalogItemByQuery(catalogItems, dl.item);
      if (matchedItem) {
        return highlightCatalogItem(matchedItem, { openCheckout: dl.openCheckout });
      }

      const searchEl = document.getElementById("catalogSearchInput");
      const clearBtn = document.getElementById("clearCatalogSearchBtn");
      catalogSearchQuery = dl.item;
      activeCatalogCategory = "all";
      currentCatalogPage = 1;
      if (searchEl) searchEl.value = dl.item;
      if (clearBtn) clearBtn.classList.remove("hidden");
      renderCatalog();
      scrollElementIntoFocus(document.getElementById("katalog"));
      return true;
    }

    if (dl.eventSale) {
      if (activeStoreMode !== "hive") {
        setStoreMode("hive");
        setTimeout(() => scrollToHiveSaleShowcase(), 350);
      } else if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToHiveSaleShowcase()));
      } else {
        scrollToHiveSaleShowcase();
      }
      return true;
    }

    if (dl.banner) {
      if (highlightPromoBanner(dl.banner)) {
        return true;
      }
      scrollElementIntoFocus(document.getElementById("katalog"));
      return true;
    }

    if (dl.featured) {
      if (promoBanners.length > 0) {
        return highlightPromoBanner(dl.featured.toLowerCase() === "banner" ? "1" : dl.featured);
      }
      const fallbackItem = catalogItems.find((i) => i.popular) || catalogItems[0] || null;
      if (fallbackItem) {
        return highlightCatalogItem(fallbackItem, { openCheckout: dl.openCheckout });
      }
      scrollElementIntoFocus(document.getElementById("katalog"));
      return true;
    }

    if (dl.category || dl.search) {
      if (dl.category) {
        const matchedCat = findCategoryByQuery(dl.category);
        activeCatalogCategory = matchedCat?.id || "all";
      }
      if (dl.search) {
        catalogSearchQuery = dl.search;
        const searchEl = document.getElementById("catalogSearchInput");
        const clearBtn = document.getElementById("clearCatalogSearchBtn");
        if (searchEl) searchEl.value = dl.search;
        if (clearBtn) clearBtn.classList.remove("hidden");
      }
      currentCatalogPage = 1;
      renderCatalog();
      scrollElementIntoFocus(document.getElementById("katalog"));
      return true;
    }

    if (dl.sort) {
      renderCatalog();
      scrollElementIntoFocus(document.getElementById("katalog"));
      return true;
    }

    return Boolean(dl.voucher);
  }

  let hiveSaleShowcaseBound = false;
  let hiveSaleLastAnnouncedIdx = -1;
  let hiveSaleScrollDebounceTimer = null;
  let hiveSaleSlideCount = 0;

  function syncHiveSaleShowcaseNavState(announceStatus = false) {
    const track = document.getElementById("hiveSaleShowcaseTrack");
    const controls = document.getElementById("hiveSaleShowcaseControls");
    const prevBtn = document.getElementById("hiveSalePrevBtn");
    const nextBtn = document.getElementById("hiveSaleNextBtn");
    const statusEl = document.getElementById("hiveSaleShowcaseStatus");
    if (!track || !controls || !prevBtn || !nextBtn) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const hasOverflow = maxScroll > 6;
    if (!hasOverflow) {
      controls.classList.add("hidden");
      controls.classList.remove("flex");
      prevBtn.disabled = true;
      nextBtn.disabled = true;
      return;
    }

    controls.classList.remove("hidden");
    controls.classList.add("flex");

    const atStart = track.scrollLeft <= 2;
    const atEnd = track.scrollLeft >= maxScroll - 2;
    const activeEl = document.activeElement;

    prevBtn.disabled = atStart;
    nextBtn.disabled = atEnd;

    if (atStart && activeEl === prevBtn && !nextBtn.disabled) {
      nextBtn.focus();
    } else if (atEnd && activeEl === nextBtn && !prevBtn.disabled) {
      prevBtn.focus();
    }

    if (announceStatus && statusEl && hiveSaleSlideCount > 0) {
      const slides = track.querySelectorAll(".zwush-sale-slide");
      if (slides.length > 0) {
        let nearestIdx = 0;
        let minDist = Infinity;
        const trackLeft = track.scrollLeft;
        for (let i = 0; i < slides.length; i++) {
          const dist = Math.abs(slides[i].offsetLeft - trackLeft);
          if (dist < minDist) {
            minDist = dist;
            nearestIdx = i;
          }
        }
        if (nearestIdx !== hiveSaleLastAnnouncedIdx) {
          hiveSaleLastAnnouncedIdx = nearestIdx;
          statusEl.textContent = tr("hiveSaleStatusAnnounce", {
            idx: nearestIdx + 1,
            total: hiveSaleSlideCount,
          });
        }
      }
    }
  }

  function bindHiveSaleShowcaseEvents() {
    if (hiveSaleShowcaseBound) return;
    const track = document.getElementById("hiveSaleShowcaseTrack");
    if (!track) return;
    hiveSaleShowcaseBound = true;

    const onSettled = () => syncHiveSaleShowcaseNavState(true);
    if ("onscrollend" in window) {
      track.addEventListener("scrollend", onSettled, { passive: true });
    } else {
      track.addEventListener(
        "scroll",
        () => {
          if (hiveSaleScrollDebounceTimer) clearTimeout(hiveSaleScrollDebounceTimer);
          hiveSaleScrollDebounceTimer = setTimeout(onSettled, 140);
        },
        { passive: true }
      );
    }

    if (typeof ResizeObserver === "function") {
      let roRafId = null;
      const ro = new ResizeObserver(() => {
        if (roRafId) return;
        roRafId = requestAnimationFrame(() => {
          roRafId = null;
          syncHiveSaleShowcaseNavState(false);
        });
      });
      ro.observe(track);
    } else {
      window.addEventListener("resize", () => requestAnimationFrame(() => syncHiveSaleShowcaseNavState(false)), { passive: true });
    }
  }

  function stepHiveSaleShowcase(dir) {
    const track = document.getElementById("hiveSaleShowcaseTrack");
    if (!track) return;
    const firstSlide = track.querySelector(".zwush-sale-slide");
    const gap = parseFloat(window.getComputedStyle(track).columnGap || window.getComputedStyle(track).gap || "14") || 14;
    const stepPx = firstSlide ? Math.max(180, firstSlide.offsetWidth + gap) : Math.max(220, Math.round(track.clientWidth * 0.78));
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: (dir < 0 ? -1 : 1) * stepPx,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  function renderHiveSaleShowcase() {
    const section = document.getElementById("hiveSaleShowcaseSection");
    const track = document.getElementById("hiveSaleShowcaseTrack");
    if (!section || !track) return;

    const showAllowed = activeHiveSaleMeta ? activeHiveSaleMeta.showShowcase !== false : true;
    const saleItems =
      activeStoreMode === "hive" && showAllowed
        ? catalogItems.filter((item) => {
            const ip = item.pricing;
            return Boolean(ip && Number(ip.hiveEventDiscountPercent) > 0 && Number(ip.hiveEventDiscountDisplay) > 0);
          })
        : [];

    if (saleItems.length === 0) {
      section.classList.add("hidden");
      track.innerHTML = "";
      hiveSaleSlideCount = 0;
      hiveSaleLastAnnouncedIdx = -1;
      return;
    }

    const sortedSaleItems = [...saleItems].sort((a, b) => {
      const rankA = a.category === "rank" ? 1 : 0;
      const rankB = b.category === "rank" ? 1 : 0;
      if (rankA !== rankB) return rankB - rankA;
      if (a.popular !== b.popular) return Number(b.popular) - Number(a.popular);
      if ((b.soldCount || 0) !== (a.soldCount || 0)) return (b.soldCount || 0) - (a.soldCount || 0);
      return (a.price || 0) - (b.price || 0);
    });

    const eventName =
      activeHiveSaleMeta?.eventName ||
      sortedSaleItems[0]?.pricing?.hiveEventName ||
      "Hive Event Sale";
    const maxEventPct = sortedSaleItems.reduce((mx, item) => {
      const pct = Number(item.pricing?.hiveEventDiscountPercent) || 0;
      return Math.max(mx, pct);
    }, Number(activeHiveSaleMeta?.discountPercent) || 0);
    const maxStorePct = sortedSaleItems.reduce((mx, item) => {
      const pct = Number(item.pricing?.storeDiscountPercent) || 0;
      return Math.max(mx, pct);
    }, 0);

    const titleEl = document.getElementById("hiveSaleShowcaseTitle");
    const countdownEl = document.getElementById("hiveSaleShowcaseCountdown");
    const subtitleEl = document.getElementById("hiveSaleShowcaseSubtitle");
    const prevBtn = document.getElementById("hiveSalePrevBtn");
    const nextBtn = document.getElementById("hiveSaleNextBtn");
    const statusEl = document.getElementById("hiveSaleShowcaseStatus");

    if (titleEl) {
      if (maxEventPct > 0 && maxStorePct > 0) {
        titleEl.textContent = `${eventName} -${maxEventPct}% + ${maxStorePct}%`;
      } else if (maxEventPct > 0) {
        titleEl.textContent = `${eventName} -${maxEventPct}%`;
      } else {
        titleEl.textContent = eventName;
      }
    }
    if (countdownEl) {
      const saleEndsAt = activeHiveSaleMeta?.endsAt || sortedSaleItems[0]?.hiveEventEndsAt || null;
      const cdText = saleEndsAt ? formatCountdownRemaining(saleEndsAt, "EVENT_SALE", "clock") : "";
      if (saleEndsAt && cdText) {
        countdownEl.setAttribute("datetime", saleEndsAt);
        countdownEl.setAttribute("data-countdown-ends", saleEndsAt);
        countdownEl.setAttribute("data-countdown-kind", "EVENT_SALE");
        countdownEl.setAttribute("data-countdown-style", "clock");
        countdownEl.setAttribute("data-countdown-prefix", "");
        countdownEl.innerHTML = `<span class="zwush-pulse-dot zwush-pulse-dot-sale"></span><span class="js-cd-text">${escapeHtml(cdText)}</span>`;
        countdownEl.classList.remove("hidden");
      } else {
        countdownEl.removeAttribute("data-countdown-ends");
        countdownEl.setAttribute("datetime", "");
        countdownEl.innerHTML = "";
        countdownEl.classList.add("hidden");
      }
    }
    if (subtitleEl) {
      const customSub = String(activeHiveSaleMeta?.showcaseSubtitle || "").trim();
      const customLooksIndonesian =
        /\b(diskon|dobel|ngasih|lebih\s+murah|potongan|hemat|harga|di\s+zwush|cuma|khusus)\b/i.test(customSub);
      if (customSub && (activeLang === "id" || !customLooksIndonesian)) {
        subtitleEl.textContent = customSub.replace(/\{pct\}/gi, String(maxEventPct));
      } else {
        subtitleEl.textContent =
          maxEventPct > 0
            ? tr("hiveSaleSubtitlePct", { pct: maxEventPct })
            : tr("hiveSaleSubtitleGeneric");
      }
    }
    if (prevBtn) prevBtn.setAttribute("aria-label", tr("hiveSalePrevAria"));
    if (nextBtn) nextBtn.setAttribute("aria-label", tr("hiveSaleNextAria"));
    track.setAttribute("aria-label", tr("hiveSaleTrackAria", { event: eventName }));

    hiveSaleSlideCount = sortedSaleItems.length;
    hiveSaleLastAnnouncedIdx = 0;
    if (statusEl) statusEl.textContent = "";

    const buyLabel = tr("hiveSaleBuyBtn");

    track.innerHTML = sortedSaleItems
      .map((item, idx) => {
        const badge = getCategoryIconBadge(item.category, item.name);
        const cardTitle = item.displayName || item.name;
        const ip = item.pricing;
        const hasVoucherDiscount = Boolean(
          activeCatalogVoucher?.valid && ip && Number(ip.voucherDiscountIdr) > 0
        );
        const eventPct = ip ? Number(ip.hiveEventDiscountPercent) || 0 : 0;
        const storePct = ip ? Number(ip.storeDiscountPercent) || 0 : 0;
        const totalSavePct = ip ? Number(ip.totalSavedPercent) || 0 : 0;
        const stackedBadgeText =
          eventPct > 0 && storePct > 0
            ? `-${eventPct}%+${storePct}%`
            : `-${eventPct}%`;
        const officialFormatted = ip
          ? formatServerMoney(ip.officialTotalDisplay, ip.currency)
          : formatIdrExact(item.price);
        const activePriceFormatted = ip
          ? formatServerMoney(hasVoucherDiscount ? ip.finalPriceDisplay : ip.storePriceDisplay, ip.currency)
          : formatIdrExact(item.price);
        const isBanner =
          isBannerImageUrl(item.imageUrl) || (item.imageUrl && item.imageUrl.startsWith("/api/catalog/"));
        const fallbackIconHtml = `<div class="${item.imageUrl ? "hidden " : ""}w-11 h-11 rounded-lg bg-[#0C1A35] border border-[#254B8C]/60 flex items-center justify-center font-mono text-[11px] font-black text-sky-300">${escapeHtml(badge.label)}</div>`;
        const artworkHtml = item.imageUrl
          ? isBanner
            ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" width="240" height="135" class="zwush-banner-img w-full h-full object-cover" onerror="this.classList.add('hidden');this.parentElement.classList.remove('zwush-stage-banner');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}<div class="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-slate-950/75 via-slate-950/25 to-transparent"></div>`
            : `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" width="64" height="64" class="zwush-item-img w-12 h-12 object-contain" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}`
          : fallbackIconHtml;
        const slideAria = tr("hiveSaleSlideAria", {
          idx: idx + 1,
          total: sortedSaleItems.length,
          item: cardTitle,
        });

        return `
          <div
            role="group"
            aria-roledescription="slide"
            aria-label="${escapeHtml(slideAria)}"
            data-sale-item-id="${escapeHtml(item.id)}"
            class="zwush-sale-slide group relative"
          >
            <div class="min-w-0">
              <div class="relative h-[74px] rounded-lg zwush-item-stage ${isBanner ? "zwush-stage-banner" : "p-2"} border border-[#15284D] flex items-center justify-center overflow-hidden">
                <span class="zwush-stage-pill absolute top-1.5 left-1.5 z-10 px-1 py-0.5 rounded border font-mono text-[8px] font-extrabold leading-none ${badge.cls}">${escapeHtml(badge.label)}</span>
                <span class="zwush-sale-card-badge absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded font-mono text-[9px] font-black leading-none">${stackedBadgeText}</span>
                ${artworkHtml}
              </div>

              <h3 class="line-clamp-2 min-h-[2rem] font-extrabold text-xs text-white leading-tight mt-2" title="${escapeHtml(cardTitle)}">${escapeHtml(cardTitle)}</h3>

              <div class="mt-1 space-y-0.5 min-w-0">
                <div class="flex flex-wrap items-center gap-1 min-w-0">
                  <span class="font-mono text-[10px] text-slate-400 line-through leading-tight">${officialFormatted}</span>
                  ${totalSavePct > 0 ? `<span class="px-1 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[8.5px] font-extrabold text-emerald-300 leading-none shrink-0">-${totalSavePct}%</span>` : ""}
                </div>
                <div class="flex flex-wrap items-center gap-1 min-w-0">
                  <div class="font-mono text-[13px] font-black text-emerald-400 leading-tight">${activePriceFormatted}</div>
                  ${
                    hasVoucherDiscount
                      ? `<span class="zwush-card-voucher-pill" title="${escapeHtml(activeCatalogVoucher.code)}">${escapeHtml(activeCatalogVoucher.code)}</span>`
                      : ""
                  }
                </div>
              </div>
            </div>

            <button
              type="button"
              data-action="openCheckoutModal"
              data-arg="${escapeHtml(item.id)}"
              class="zwush-sale-buy-btn"
            >
              ${escapeHtml(buyLabel)}
            </button>
          </div>
        `;
      })
      .join("");

    section.classList.remove("hidden");
    bindHiveSaleShowcaseEvents();
    ensureEventCountdownTicker();
    requestAnimationFrame(() => syncHiveSaleShowcaseNavState(false));
  }

  function renderCatalog() {
    const tabsEl = document.getElementById("categoryTabsContainer");
    const seasonalCount =
      activeStoreMode === "hive" ? catalogItems.reduce((acc, item) => acc + (item.seasonal ? 1 : 0), 0) : 0;
    if (activeCatalogCategory === "limited" && seasonalCount === 0) {
      activeCatalogCategory = "all";
    }
    const nextTabsKey = `${categoriesList.length}:${catalogItems.length}:${seasonalCount}:${activeCatalogCategory}:${activeLang}:${activeStoreMode}`;
    if (tabsEl && activeStoreMode === "minecoins") {
      tabsEl.innerHTML = "";
    } else if (tabsEl && nextTabsKey !== lastCategoryTabsKey) {
      lastCategoryTabsKey = nextTabsKey;
      const catCounts = {};
      for (let idx = 0; idx < catalogItems.length; idx++) {
        const c = catalogItems[idx].category;
        catCounts[c] = (catCounts[c] || 0) + 1;
      }
      const tabButtons = [];
      for (let i = 0; i < categoriesList.length; i++) {
        const cat = categoriesList[i];
        const count = cat.id === "all" ? catalogItems.length : (catCounts[cat.id] || 0);
        if (cat.id !== "all" && count === 0) continue;
        const active = activeCatalogCategory === cat.id;
        const catLabel = (cat.labels && cat.labels[activeLang]) || (isIdLang() ? cat.labelId : cat.labelEn) || cat.id;
        tabButtons.push(`
          <button
            type="button"
            data-action="setCatalogCategory"
            data-arg="${escapeHtml(cat.id)}"
            class="px-3 py-2 sm:px-3.5 rounded-xl font-bold text-[11px] sm:text-xs border transition-colors flex items-center gap-1.5 ${
              active
                ? "bg-[#2D8CFF] border-[#2D8CFF] text-[#061638]"
                : "bg-[#0C1A35] border-[#15284D] hover:border-[#254B8C] text-slate-300"
            }"
          >
            <span>${escapeHtml(catLabel)}</span>
            <span class="font-mono text-[10px] ${active ? "text-[#061638]/80" : "text-slate-400"}">(${count})</span>
          </button>
        `);
        if (cat.id === "all" && seasonalCount > 0) {
          const limActive = activeCatalogCategory === "limited";
          tabButtons.push(`
            <button
              type="button"
              data-action="setCatalogCategory"
              data-arg="limited"
              class="zwush-limited-tab${limActive ? " is-active" : ""} px-3 py-2 sm:px-3.5 rounded-xl font-extrabold text-[11px] sm:text-xs border transition-colors flex items-center gap-1.5"
            >
              <span class="zwush-pulse-dot"></span>
              <span>${escapeHtml(tr("limitedTabLabel"))}</span>
              <span class="zwush-limited-tab-count font-mono text-[10px]">(${seasonalCount})</span>
            </button>
          `);
        }
      }
      tabsEl.innerHTML = tabButtons.join("");
    }

    const query = catalogSearchQuery.trim().toLowerCase();
    const filtered = getSortedFilteredCatalogItems();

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

      if (catalogLoadState === "empty") {
        const isCoins = activeStoreMode === "minecoins";
        if (tabsEl) tabsEl.innerHTML = "";
        gridEl.innerHTML = `
          <div class="col-span-full p-8 sm:p-10 rounded-2xl bg-[#0C1A35] border border-[#254B8C] text-center space-y-3">
            <div class="w-12 h-12 mx-auto rounded-xl bg-[#061638] border border-[#254B8C] flex items-center justify-center text-xl">${isCoins ? "🪙" : "📦"}</div>
            <div class="text-base font-extrabold text-white">${escapeHtml(isCoins ? trMode("unavailableMinecoinsTitle") : trMode("unavailableHiveTitle"))}</div>
            <p class="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">${escapeHtml(isCoins ? trMode("unavailableMinecoinsDesc") : trMode("unavailableHiveDesc"))}</p>
            <div class="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              ${isCoins ? `<button type="button" data-action="setStoreMode" data-arg="hive" class="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-500 text-white font-extrabold text-xs transition-colors">${escapeHtml(trMode("backToHiveBtn"))}</button>` : ""}
              <button type="button" data-action="hydrateFromBackend" class="px-4 py-2.5 rounded-xl bg-[#050D1E] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-xs transition-colors">${escapeHtml(tr("catalogReloadBtn"))}</button>
            </div>
          </div>
        `;
        return;
      }

      const isConfigErr = storefrontConfigState === "error";
      gridEl.innerHTML = `
        <div class="col-span-full p-8 rounded-2xl bg-[#0C1A35] border border-[#254B8C] text-center space-y-3">
          <div class="text-sm font-bold text-white">${escapeHtml(tr("catalogErrTitle"))}</div>
          <p class="text-xs text-slate-400">${escapeHtml(tr("catalogErrDesc"))}</p>
          <button
            type="button"
            data-action="${isConfigErr ? "bootstrapStorefront" : "hydrateFromBackend"}"
            class="px-4 py-2.5 rounded-xl bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-xs transition-colors"
          >
            ${escapeHtml(tr("catalogReloadBtn"))}
          </button>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      if (paginationEl) paginationEl.classList.add("hidden");
      const suggestMinecoins = activeStoreMode === "hive" && isMinecoinIntentQuery(query);
      const suggestHive = activeStoreMode === "minecoins" && isHiveIntentQuery(query);
      const suggestCardHtml = suggestMinecoins
        ? `
          <div class="max-w-md mx-auto p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 text-center space-y-2.5">
            <div class="text-xs sm:text-sm font-extrabold text-amber-200">🪙 ${escapeHtml(tr("searchSuggestMinecoinsTitle"))}</div>
            <p class="text-[11px] sm:text-xs text-slate-300 leading-relaxed">${escapeHtml(tr("searchSuggestMinecoinsDesc"))}</p>
            <button
              type="button"
              data-action="switchToSuggestedMode"
              data-arg="minecoins"
              class="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#061638] font-extrabold text-xs transition-colors"
            >
              ${escapeHtml(tr("searchSuggestMinecoinsBtn"))}
            </button>
          </div>
        `
        : suggestHive
        ? `
          <div class="max-w-md mx-auto p-4 rounded-xl bg-sky-500/10 border border-sky-500/35 text-center space-y-2.5">
            <div class="text-xs sm:text-sm font-extrabold text-sky-200">🐝 ${escapeHtml(tr("searchSuggestHiveTitle"))}</div>
            <p class="text-[11px] sm:text-xs text-slate-300 leading-relaxed">${escapeHtml(tr("searchSuggestHiveDesc"))}</p>
            <button
              type="button"
              data-action="switchToSuggestedMode"
              data-arg="hive"
              class="px-4 py-2.5 rounded-xl bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-xs transition-colors"
            >
              ${escapeHtml(tr("searchSuggestHiveBtn"))}
            </button>
          </div>
        `
        : "";
      gridEl.innerHTML = `
        <div class="col-span-full p-8 rounded-2xl bg-[#0C1A35] border border-[#15284D] text-center space-y-3">
          ${suggestCardHtml}
          <div class="text-sm font-bold text-white">${escapeHtml(tr("catalogEmptyTitle"))}</div>
          <p class="text-xs text-slate-400">${escapeHtml(tr("catalogEmptyDesc"))}</p>
          ${
            query
              ? `<button type="button" data-action="clearCatalogSearch" class="px-4 py-2 rounded-xl bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-xs transition-colors">${escapeHtml(tr("resetSearch"))}</button>`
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
    const inlineMinecoinBannerHtml =
      activeStoreMode === "hive" && isMinecoinIntentQuery(query)
        ? `
          <div class="col-span-full px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2.5">
            <div class="text-xs text-amber-100 font-semibold">
              🪙 ${escapeHtml(tr("searchSuggestMinecoinsInline"))} <span class="text-slate-300 font-normal">${escapeHtml(tr("searchSuggestMinecoinsDesc"))}</span>
            </div>
            <button
              type="button"
              data-action="switchToSuggestedMode"
              data-arg="minecoins"
              class="shrink-0 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#061638] font-extrabold text-[11px] transition-colors"
            >
              ${escapeHtml(tr("searchSuggestMinecoinsBtn"))}
            </button>
          </div>
        `
        : "";

    gridEl.innerHTML = inlineMinecoinBannerHtml + visibleItems
      .map((item) => {
        const badge = item.isMinecoinProduct
          ? { label: item.badge || "COINS", cls: "bg-amber-500/20 border-amber-500/40 text-amber-300" }
          : getCategoryIconBadge(item.category, item.name);
        const cardTitle = item.displayName || item.name;
        const ip = item.pricing;
        const hasVoucherDiscount = Boolean(
          activeCatalogVoucher?.valid && ip && Number(ip.voucherDiscountIdr) > 0
        );
        const hasHiveEventSale = Boolean(
          ip && Number(ip.hiveEventDiscountPercent) > 0 && Number(ip.hiveEventDiscountDisplay) > 0
        );
        const savePct = ip
          ? Number(hasVoucherDiscount || hasHiveEventSale ? ip.totalSavedPercent : ip.storeDiscountPercent) || 0
          : 0;
        const officialFormatted = ip
          ? formatServerMoney(ip.officialTotalDisplay, ip.currency)
          : formatIdrExact(item.price);
        const storeFormatted = ip
          ? formatServerMoney(ip.storePriceDisplay, ip.currency)
          : formatIdrExact(item.price);
        const activePriceFormatted = ip
          ? formatServerMoney(hasVoucherDiscount ? ip.finalPriceDisplay : ip.storePriceDisplay, ip.currency)
          : formatIdrExact(item.price);
        const strikeFormatted =
          savePct > 0
            ? officialFormatted
            : hasVoucherDiscount && ip && Number(ip.storePriceDisplay) > Number(ip.finalPriceDisplay)
            ? storeFormatted
            : "";
        const isBanner = isBannerImageUrl(item.imageUrl) || (item.imageUrl && item.imageUrl.startsWith("/api/catalog/"));
        const fallbackIconHtml = `<div class="${item.imageUrl ? "hidden " : ""}w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#0C1A35] border border-[#254B8C]/60 flex items-center justify-center font-mono text-xs sm:text-sm font-black text-sky-300">${escapeHtml(badge.label)}</div>`;
        const artworkHtml = item.imageUrl
          ? isBanner
            ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" width="400" height="225" class="zwush-banner-img w-full h-full object-cover" onerror="this.classList.add('hidden');this.parentElement.classList.remove('zwush-stage-banner');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}<div class="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent"></div>`
            : `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(cardTitle)}" loading="lazy" decoding="async" width="96" height="96" class="zwush-item-img w-20 h-20 sm:w-24 sm:h-24 object-contain" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden');" />${fallbackIconHtml}`
          : fallbackIconHtml;

        const dropInfo = item.seasonal ? classifyDropKind(item.seasonal.label) : null;
        const isSeasonalDrop = Boolean(dropInfo && dropInfo.type === "seasonal");
        const cardOutlineCls = item.seasonal
          ? isSeasonalDrop
            ? " zwush-card-seasonal"
            : " zwush-card-limited"
          : hasHiveEventSale
          ? " zwush-card-event-sale"
          : "";

        let stageTimerBarHtml = "";
        if (item.seasonal && item.seasonal.endsAt) {
          const sEndsAt = item.seasonal.endsAt;
          const sParts = getCountdownParts(sEndsAt);
          const sText = formatCountdownRemaining(sEndsAt, "SEASONAL", "compact");
          if (sText) {
            stageTimerBarHtml = `
              <div class="zwush-card-timer-bar${isSeasonalDrop ? " zwush-card-timer-bar-seasonal" : ""}${sParts && sParts.urgent ? " zwush-cd-urgent" : ""}">
                <span class="zwush-pulse-dot${isSeasonalDrop ? " zwush-pulse-dot-seasonal" : ""}"></span>
                <time datetime="${escapeHtml(sEndsAt)}" data-countdown-ends="${escapeHtml(sEndsAt)}" data-countdown-kind="SEASONAL" data-countdown-style="compact" data-countdown-prefix="" data-countdown-urgent-closest=".zwush-card-timer-bar">${escapeHtml(sText)}</time>
              </div>
            `;
          }
        } else if (hasHiveEventSale && item.hiveEventEndsAt) {
          const eParts = getCountdownParts(item.hiveEventEndsAt);
          const eText = formatCountdownRemaining(item.hiveEventEndsAt, "EVENT_SALE", "compact");
          if (eText) {
            stageTimerBarHtml = `
              <div class="zwush-card-timer-bar zwush-card-timer-bar-sale${eParts && eParts.urgent ? " zwush-cd-urgent" : ""}">
                <span class="zwush-pulse-dot zwush-pulse-dot-sale"></span>
                <time datetime="${escapeHtml(item.hiveEventEndsAt)}" data-countdown-ends="${escapeHtml(item.hiveEventEndsAt)}" data-countdown-kind="EVENT_SALE" data-countdown-style="compact" data-countdown-prefix="" data-countdown-urgent-closest=".zwush-card-timer-bar">${escapeHtml(eText)}</time>
              </div>
            `;
          }
        }

        const topRightBadgeHtml = dropInfo
          ? `<span class="zwush-drop-corner-tag ${isSeasonalDrop ? "zwush-drop-corner-seasonal" : "zwush-drop-corner-limited"}">${escapeHtml(dropInfo.label)}</span>`
          : item.popular
          ? `<span class="zwush-stage-pill absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/35 font-mono text-[9px] font-bold text-emerald-300">${escapeHtml(tr("popularBadge"))}</span>`
          : `<span class="zwush-stage-num absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded font-mono text-[10px] text-slate-300">${escapeHtml(item.num)}</span>`;

        return `
          <article
            data-item-id="${escapeHtml(item.id)}"
            class="zwush-card group relative rounded-2xl bg-[#0C1A35]/95 hover:bg-[#102246] border border-[#15284D] hover:border-[#2D8CFF] p-3 sm:p-3.5 flex flex-col gap-2.5 sm:gap-3 shadow-sm min-w-0${cardOutlineCls}${spotlightItemId === item.id ? " zwush-card-spotlight" : ""}"
          >
            <div class="relative aspect-video rounded-xl zwush-item-stage ${isBanner ? "zwush-stage-banner" : "p-3"} border border-[#15284D] flex items-center justify-center overflow-hidden">
              <span class="zwush-stage-pill absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded border font-mono text-[9px] sm:text-[10px] font-bold ${badge.cls}">${escapeHtml(badge.label)}</span>
              ${topRightBadgeHtml}
              ${artworkHtml}
              ${stageTimerBarHtml}
            </div>

            <div class="min-w-0 space-y-1">
              <h3 class="line-clamp-2 min-h-[2.4rem] sm:min-h-[2.6rem] font-extrabold text-[13px] sm:text-sm text-white group-hover:text-sky-300 transition-colors leading-snug">${escapeHtml(cardTitle)}</h3>
              <div class="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[10.5px] sm:text-[11px] text-slate-400 leading-snug">
                <span>${escapeHtml(item.coins)}</span>${
                  item.soldCount > 0
                    ? `<span class="text-slate-300 font-semibold">• ${item.soldCount.toLocaleString(getActiveLocale())} ${escapeHtml(tr("soldCountLabel"))}</span>`
                    : ""
                }
              </div>
            </div>

            <div class="mt-auto pt-2.5 border-t border-[#15284D] space-y-2.5">
              <div class="min-w-0 space-y-1">
                ${
                  strikeFormatted
                    ? `<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        ${savePct > 0 ? `<span class="text-[10px] text-slate-500 shrink-0">${escapeHtml(tr("storeWord"))}</span>` : ""}
                        <span class="font-mono text-[11px] text-slate-500 line-through">${strikeFormatted}</span>
                        ${savePct > 0 ? `<span class="px-1 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[9px] font-extrabold text-emerald-300 leading-none shrink-0">-${savePct}%</span>` : ""}
                      </div>`
                    : ""
                }
                ${
                  hasHiveEventSale
                    ? `<div class="flex flex-wrap items-center gap-1 min-w-0">
                        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[9.5px] font-bold tracking-tight text-amber-300 leading-tight" title="${escapeHtml(ip.hiveEventName || tr("hiveSaleDoubleBadge"))}">⚡ ${escapeHtml(tr("hiveSaleDoubleBadge"))}</span>
                      </div>`
                    : ""
                }
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <div class="font-mono text-sm sm:text-base font-black text-emerald-400 leading-tight">${activePriceFormatted}</div>
                  ${
                    hasVoucherDiscount
                      ? `<span class="zwush-card-voucher-pill" title="${escapeHtml(activeCatalogVoucher.code)}">${escapeHtml(activeCatalogVoucher.code)}</span>`
                      : ""
                  }
                </div>
              </div>
              <button
                type="button"
                data-action="openCheckoutModal"
                data-arg="${escapeHtml(item.id)}"
                class="zwush-card-trigger w-full py-2.5 sm:py-3 px-3 rounded-xl bg-[#16A34A] group-hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm text-center shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                ${escapeHtml(tr("buyNowBtn"))}
              </button>
            </div>
          </article>
        `;
      })
      .join("");
    ensureEventCountdownTicker();

    if (paginationEl) {
      const endIdx = Math.min(startIdx + visibleItems.length, totalFiltered);
      const rangeText = tr("paginationShowingHtml", {
        start: startIdx + 1,
        end: endIdx,
        total: totalFiltered,
      });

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
                data-action="goToCatalogPage"
                data-arg="${p}"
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
              data-action="goToCatalogPage"
              data-arg="${currentCatalogPage - 1}"
              ${currentCatalogPage <= 1 ? "disabled" : ""}
              class="min-h-[38px] px-3 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] disabled:opacity-40 disabled:cursor-not-allowed border border-[#15284D] hover:border-[#2D8CFF] text-slate-200 font-bold text-xs transition-colors"
            >
              ← ${escapeHtml(tr("prevPage"))}
            </button>
            ${pageButtons}
            <button
              type="button"
              data-action="goToCatalogPage"
              data-arg="${currentCatalogPage + 1}"
              ${currentCatalogPage >= totalPages ? "disabled" : ""}
              class="min-h-[38px] px-3 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] disabled:opacity-40 disabled:cursor-not-allowed border border-[#15284D] hover:border-[#2D8CFF] text-slate-200 font-bold text-xs transition-colors"
            >
              ${escapeHtml(tr("nextPage"))} →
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
      appliedVoucher.pricing &&
      Number(appliedVoucher.pricing.voucherDiscountIdr) > 0
    ) {
      return appliedVoucher.pricing;
    }
    const base = currentModalItem?.pricing || null;
    if (!base) return null;
    if (Number(base.voucherDiscountIdr) > 0) {
      return {
        ...base,
        voucherDiscountIdr: 0,
        voucherDiscountDisplay: 0,
        finalPriceIdr: base.storePriceIdr,
        finalPriceDisplay: base.storePriceDisplay,
        totalSavedIdr: base.storeDiscountIdr,
        totalSavedDisplay: base.storeDiscountDisplay,
        totalSavedPercent: base.storeDiscountPercent,
      };
    }
    return base;
  }

  async function applyVoucherCode(options = {}) {
    const silent = Boolean(options && options.silent);
    const input = document.getElementById("modalVoucherInput");
    const feedback = document.getElementById("voucherFeedbackText");
    const code = (input ? input.value : "").trim().toUpperCase();

    if (!code) {
      if (!silent && feedback) {
        feedback.textContent = tr("voucherEmptyErr");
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
          feedback.textContent = data.message || tr("voucherInvalidErr");
          feedback.className = "mt-1 text-[11px] text-red-400";
          feedback.classList.remove("hidden");
        }
        if (activeCatalogVoucher && activeCatalogVoucher.code === code) {
          pendingPrefillVoucherCode = "";
          activeCatalogVoucher = null;
          clearVoucherUrlParams();
          renderVoucherPrefillBar();
          if (storefrontConfigState === "ready") {
            void hydrateFromBackend();
          }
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
      if (!silent) seasonalThemeEngine.triggerVoucherSparkle();
    } catch {
      if (seq !== voucherValidateSeq || !currentModalItem || currentModalItem.name !== targetItemName) {
        return;
      }
      appliedVoucher = null;
      if (!silent && feedback) {
        feedback.textContent = tr("voucherNetworkErr");
        feedback.className = "mt-1 text-[11px] text-red-400";
        feedback.classList.remove("hidden");
      }
      updateModalPriceSummary();
    }
  }

  function removeVoucherCode() {
    const hadCatalogVoucher = Boolean(pendingPrefillVoucherCode || activeCatalogVoucher);
    pendingPrefillVoucherCode = "";
    activeCatalogVoucher = null;
    clearVoucherUrlParams();
    renderVoucherPrefillBar();
    clearAppliedVoucherState(true);
    updateModalPriceSummary();
    if (hadCatalogVoucher && storefrontConfigState === "ready") {
      void hydrateFromBackend();
    }
  }

  function updateModalPriceSummary() {
    if (!currentModalItem) return;
    const p = getActiveCheckoutPricing();
    const cur = p?.currency || currentModalItem.currency || activeRegion.currency || "IDR";
    const storeDiscount = Number(p?.storeDiscountDisplay) || 0;
    const storeDiscountPct = Number(p?.storeDiscountPercent) || 0;
    const hiveEventName = p?.hiveEventName || null;
    const hiveEventPct = Number(p?.hiveEventDiscountPercent) || 0;
    const hiveEventDiscount = Number(p?.hiveEventDiscountDisplay) || 0;
    const hasAnyOfficialDiscount = storeDiscount > 0 || hiveEventDiscount > 0;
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
    const modalCdBanner = document.getElementById("modalItemCountdownBanner");
    const modalCdLabel = document.getElementById("modalItemCountdownLabel");
    const modalCdTime = document.getElementById("modalItemCountdownTime");

    if (modalCdBanner && modalCdLabel && modalCdTime) {
      const seasonalMeta = currentModalItem.seasonal || null;
      const saleEndsAt = hiveEventPct > 0 && hiveEventDiscount > 0 ? currentModalItem.hiveEventEndsAt || activeHiveSaleMeta?.endsAt || null : null;
      if (seasonalMeta && seasonalMeta.endsAt) {
        const dropInfo = classifyDropKind(seasonalMeta.label);
        const isSea = dropInfo.type === "seasonal";
        const cdParts = getCountdownParts(seasonalMeta.endsAt);
        const cdText = formatCountdownRemaining(seasonalMeta.endsAt, "SEASONAL", "clock");
        modalCdBanner.className = `px-3 py-2 rounded-xl ${isSea ? "zwush-modal-cd-seasonal" : "zwush-modal-cd-limited"}${cdParts && cdParts.urgent ? " zwush-cd-urgent" : ""} flex items-center justify-between gap-2 text-[11px]`;
        modalCdLabel.className = "font-bold truncate flex items-center gap-1.5";
        modalCdLabel.innerHTML = `<span class="zwush-pulse-dot${isSea ? " zwush-pulse-dot-seasonal" : ""}"></span><span class="truncate">${escapeHtml(dropInfo.label)} · ${escapeHtml(tr("countdownModalSeasonal"))}</span>`;
        modalCdTime.className = "font-mono font-extrabold shrink-0 tabular-nums";
        modalCdTime.setAttribute("datetime", seasonalMeta.endsAt);
        modalCdTime.setAttribute("data-countdown-ends", seasonalMeta.endsAt);
        modalCdTime.setAttribute("data-countdown-kind", "SEASONAL");
        modalCdTime.setAttribute("data-countdown-style", "clock");
        modalCdTime.setAttribute("data-countdown-prefix", "");
        modalCdTime.setAttribute("data-countdown-urgent-closest", "#modalItemCountdownBanner");
        modalCdTime.textContent = cdText;
        ensureEventCountdownTicker();
      } else if (saleEndsAt && formatCountdownRemaining(saleEndsAt, "EVENT_SALE", "clock")) {
        const cdParts = getCountdownParts(saleEndsAt);
        const cdText = formatCountdownRemaining(saleEndsAt, "EVENT_SALE", "clock");
        modalCdBanner.className = `px-3 py-2 rounded-xl zwush-modal-cd-sale${cdParts && cdParts.urgent ? " zwush-cd-urgent" : ""} flex items-center justify-between gap-2 text-[11px]`;
        modalCdLabel.className = "font-bold truncate flex items-center gap-1.5";
        modalCdLabel.innerHTML = `<span class="zwush-pulse-dot zwush-pulse-dot-sale"></span><span class="truncate">⚡ ${escapeHtml(tr("countdownModalSale"))}</span>`;
        modalCdTime.className = "font-mono font-extrabold shrink-0 tabular-nums";
        modalCdTime.setAttribute("datetime", saleEndsAt);
        modalCdTime.setAttribute("data-countdown-ends", saleEndsAt);
        modalCdTime.setAttribute("data-countdown-kind", "EVENT_SALE");
        modalCdTime.setAttribute("data-countdown-style", "clock");
        modalCdTime.setAttribute("data-countdown-prefix", "");
        modalCdTime.setAttribute("data-countdown-urgent-closest", "#modalItemCountdownBanner");
        modalCdTime.textContent = cdText;
        ensureEventCountdownTicker();
      } else if (seasonalMeta) {
        const dropInfo = classifyDropKind(seasonalMeta.label);
        const isSea = dropInfo.type === "seasonal";
        modalCdBanner.className = `px-3 py-2 rounded-xl ${isSea ? "zwush-modal-cd-seasonal" : "zwush-modal-cd-limited"} flex items-center justify-between gap-2 text-[11px]`;
        modalCdLabel.className = "font-bold truncate flex items-center gap-1.5";
        modalCdLabel.innerHTML = `<span class="zwush-pulse-dot${isSea ? " zwush-pulse-dot-seasonal" : ""}"></span><span class="truncate">${escapeHtml(dropInfo.label)} · ${escapeHtml(tr("countdownModalSeasonalNoDate"))}</span>`;
        modalCdTime.removeAttribute("data-countdown-ends");
        modalCdTime.setAttribute("datetime", "");
        modalCdTime.textContent = "";
      } else {
        modalCdBanner.classList.add("hidden");
        modalCdTime.removeAttribute("data-countdown-ends");
        modalCdTime.setAttribute("datetime", "");
        modalCdTime.textContent = "";
      }
    }
    const hiveEventRow = document.getElementById("summaryHiveEventRow");
    const hiveEventLabel = document.getElementById("summaryHiveEventLabel");
    const hiveEventValue = document.getElementById("summaryHiveEventValue");
    const storeDiscountRow = document.getElementById("summaryStoreDiscountRow");
    const storeDiscountLabel = document.getElementById("summaryStoreDiscountLabel");
    const storeDiscountValue = document.getElementById("summaryStoreDiscountValue");
    const discountRow = document.getElementById("summaryDiscountRow");
    const savingsNote = document.getElementById("summaryTotalSavingsNote");

    if (officialLabel) {
      officialLabel.textContent =
        hasAnyOfficialDiscount
          ? tr("summaryOfficialLabel")
          : tr("summaryItemPriceLabel");
    }
    if (officialValue) {
      officialValue.textContent = formatServerMoney(
        hasAnyOfficialDiscount ? officialTotalDisplay : storePriceDisplay,
        cur
      );
      officialValue.className = "font-mono text-slate-200";
    }

    if (hiveEventRow && hiveEventLabel && hiveEventValue) {
      if (hiveEventPct > 0 && hiveEventDiscount > 0) {
        hiveEventRow.classList.remove("hidden");
        hiveEventRow.classList.add("flex");
        hiveEventLabel.textContent = `${hiveEventName || "Diskon Event The Hive"} (-${hiveEventPct}%)`;
        hiveEventValue.textContent = `- ${formatServerMoney(hiveEventDiscount, cur)}`;
      } else {
        hiveEventRow.classList.add("hidden");
        hiveEventRow.classList.remove("flex");
      }
    }

    if (storeDiscountRow && storeDiscountLabel && storeDiscountValue) {
      if (storeDiscount > 0) {
        storeDiscountRow.classList.remove("hidden");
        storeDiscountRow.classList.add("flex");
        storeDiscountLabel.textContent = tr("summaryStoreDiscountPct", { pct: storeDiscountPct });
        storeDiscountValue.textContent = `- ${formatServerMoney(storeDiscount, cur)}`;
      } else {
        storeDiscountRow.classList.add("hidden");
        storeDiscountRow.classList.remove("flex");
      }
    }

    if (appliedVoucher && voucherDiscountIdr > 0) {
      const formattedVoucherDiscount = formatServerMoney(
        cur === "IDR" ? voucherDiscountIdr : voucherDiscountDisplay,
        cur
      );
      if (clearBtn) clearBtn.classList.remove("hidden");
      if (activeBanner) {
        activeBanner.classList.remove("hidden");
        document.getElementById("activeVoucherLabel").textContent = `${appliedVoucher.code} (-${formattedVoucherDiscount})`;
      }
      if (discountRow) {
        discountRow.classList.remove("hidden");
        discountRow.classList.add("flex");
        document.getElementById("summaryDiscountLabel").textContent = `Voucher (${appliedVoucher.code})`;
        document.getElementById("summaryDiscountValue").textContent = `- ${formattedVoucherDiscount}`;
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
        savingsNote.textContent = tr("summaryTotalSave", {
          amount: formatServerMoney(totalSavedDisplay, cur),
          pct: totalSavedPct,
        });
      } else {
        savingsNote.classList.add("hidden");
      }
    }

    const idrSubNote = document.getElementById("summaryIdrSubNote");
    if (cur !== "IDR" && idrSubNote && finalTotalIdr > 0) {
      idrSubNote.classList.remove("hidden");
      idrSubNote.textContent = tr("summaryBilledIdrSub", { amount: formatIdrExact(finalTotalIdr) });
    } else if (idrSubNote) {
      idrSubNote.classList.add("hidden");
    }

    const uniqueCodeRow = document.getElementById("summaryUniqueCodeRow");
    if (uniqueCodeRow) {
      const showUnique = Boolean(activeRegion && activeRegion.qrisSupported);
      uniqueCodeRow.classList.toggle("hidden", !showUnique);
      uniqueCodeRow.classList.toggle("flex", showUnique);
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
        const hasCatalogVoucher = Boolean(
          activeCatalogVoucher?.valid && ip && Number(ip.voucherDiscountIdr) > 0
        );
        const pickerPriceLabel = ip
          ? formatServerMoney(hasCatalogVoucher ? ip.finalPriceDisplay : ip.storePriceDisplay, ip.currency)
          : formatIdrExact(it.price);
        return `
          <button
            type="button"
            data-action="selectModalItem"
            data-arg="${escapeHtml(it.id)}"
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
    hideActiveOrderConflictBox();
    const menu = document.getElementById("modalItemPickerMenu");
    if (menu) menu.classList.remove("is-open");

    const found = catalogItems.find((i) => i.id === itemId);
    if (!found) return;
    currentModalItem = { ...found };
    const foundPricing = found.pricing;
    const inputCode = (document.getElementById("modalVoucherInput")?.value || "").trim().toUpperCase();
    const useCatalogVoucher = Boolean(
      activeCatalogVoucher?.valid &&
        inputCode === activeCatalogVoucher.code &&
        foundPricing &&
        Number(foundPricing.voucherDiscountIdr) > 0
    );
    const foundMetaPrice = foundPricing
      ? formatServerMoney(
          useCatalogVoucher ? foundPricing.finalPriceDisplay : foundPricing.storePriceDisplay,
          foundPricing.currency
        )
      : formatIdrExact(found.price);
    document.getElementById("modalNumBadge").textContent = found.num;
    document.getElementById("modalSelectedItemName").textContent = found.name;
    document.getElementById("modalSelectedItemMeta").textContent = `${found.coins} • ${foundMetaPrice}`;
    if (useCatalogVoucher && (!appliedVoucher || appliedVoucher.itemName !== found.name)) {
      appliedVoucher = {
        code: activeCatalogVoucher.code,
        itemName: found.name,
        discountType: String(activeCatalogVoucher.discountType || "").toUpperCase(),
        discountValue: Number(activeCatalogVoucher.discountValue) || 0,
        discountNominal: Number(foundPricing.voucherDiscountIdr) || 0,
        pricing: foundPricing,
      };
      updateModalPriceSummary();
      void applyVoucherCode({ silent: true });
      return;
    }
    updateModalPriceSummary();
    if (appliedVoucher && appliedVoucher.itemName !== found.name) {
      applyVoucherCode({ silent: true });
    }
  }

  function openCheckoutModal(itemId) {
    hideActiveOrderConflictBox();
    if (catalogItems.length === 0) return;
    const found = catalogItems.find((i) => i.id === itemId) || catalogItems[0];
    if (!found) return;
    clearItemSpotlight();

    if (found.isMinecoinProduct) {
      const priceStr = found.pricing
        ? formatServerMoney(found.pricing.storePriceDisplay, found.pricing.currency)
        : formatIdrExact(found.price);
      const msg = isIdLang()
        ? `Halo Admin Zwush Store, saya ingin pesan Top Up Minecoins:\nPaket: ${found.displayName || found.name} (${found.coins})\nHarga: ${priceStr}\n\nMohon info pembayaran & kode redeemnya ya!`
        : `Hello Zwush Store Admin, I want to order a Minecoins Top Up:\nPackage: ${found.displayName || found.name} (${found.coins})\nPrice: ${priceStr}\n\nPlease share payment & redeem code details!`;
      if (whatsappSupportNumber) {
        window.open(`https://wa.me/${whatsappSupportNumber}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
      }
      return;
    }

    returnToHistoryOnCheckoutClose = false;
    currentModalItem = { ...found };
    clearAppliedVoucherState(true);

    const voucherInput = document.getElementById("modalVoucherInput");
    if (pendingPrefillVoucherCode && voucherInput) {
      voucherInput.value = pendingPrefillVoucherCode;
    }

    const foundPricing = found.pricing;
    const hasMatchingCatalogVoucher = Boolean(
      pendingPrefillVoucherCode &&
        activeCatalogVoucher?.valid &&
        activeCatalogVoucher.code === pendingPrefillVoucherCode &&
        foundPricing &&
        Number(foundPricing.voucherDiscountIdr) > 0
    );
    if (hasMatchingCatalogVoucher) {
      appliedVoucher = {
        code: activeCatalogVoucher.code,
        itemName: found.name,
        discountType: String(activeCatalogVoucher.discountType || "").toUpperCase(),
        discountValue: Number(activeCatalogVoucher.discountValue) || 0,
        discountNominal: Number(foundPricing.voucherDiscountIdr) || 0,
        pricing: foundPricing,
      };
    }

    const foundMetaPrice = foundPricing
      ? formatServerMoney(
          hasMatchingCatalogVoucher ? foundPricing.finalPriceDisplay : foundPricing.storePriceDisplay,
          foundPricing.currency
        )
      : formatIdrExact(found.price);
    document.getElementById("modalNumBadge").textContent = found.num;
    document.getElementById("modalSelectedItemName").textContent = found.displayName || found.name;
    document.getElementById("modalSelectedItemMeta").textContent = `${found.coins} • ${foundMetaPrice}`;
    document.getElementById("modalFormError").classList.add("hidden");
    const voucherFeedback = document.getElementById("voucherFeedbackText");
    if (voucherFeedback) voucherFeedback.classList.add("hidden");

    const saveCb = document.getElementById("modalSaveInfoCheckbox");
    if (saveCb) {
      saveCb.checked = rememberCheckoutInfo;
    }
    const gtInput = document.getElementById("modalGamertag");
    const waInput = document.getElementById("modalWhatsappInput");
    if (gtInput) {
      gtInput.value = rememberCheckoutInfo && savedPlayerGamertag ? savedPlayerGamertag : "";
    }
    if (waInput) {
      waInput.value = rememberCheckoutInfo && savedPlayerWhatsapp ? savedPlayerWhatsapp : "";
    }

    updateCheckoutGiftModeHint();
    updateModalPriceSummary();
    showCheckoutStep(1);
    openAnimatedModal("checkoutModal");
    if (pendingPrefillVoucherCode) {
      void applyVoucherCode({ silent: hasMatchingCatalogVoucher });
    }
  }

  function updateCheckoutGiftModeHint() {
    const hintEl = document.getElementById("modalGiftModeHint");
    const gtInput = document.getElementById("modalGamertag");
    if (!hintEl) return;
    const buyer = (savedPlayerGamertag || "").trim();
    const target = (gtInput ? gtInput.value : "").trim();
    if (buyer && target.length >= 3 && target.toLowerCase() !== buyer.toLowerCase()) {
      hintEl.textContent = tr("modalGiftModeHint", { target, buyer });
      hintEl.classList.remove("hidden");
    } else {
      hintEl.textContent = "";
      hintEl.classList.add("hidden");
    }
  }

  function showCheckoutStep(step) {
    const s1 = document.getElementById("checkoutStep1");
    const s2 = document.getElementById("checkoutStep2");
    const s3 = document.getElementById("checkoutStep3");
    const wasStep3Hidden = s3 ? s3.classList.contains("hidden") : false;
    if (s1) s1.classList.toggle("hidden", step !== 1);
    if (s2) s2.classList.toggle("hidden", step !== 2);
    if (s3) s3.classList.toggle("hidden", step !== 3);
    const activeStep = step === 1 ? s1 : step === 2 ? s2 : s3;
    replayAnimation(activeStep, "zwush-step-enter");
    if (step === 3 && wasStep3Hidden && !returnToHistoryOnCheckoutClose) {
      seasonalThemeEngine.triggerSuccessCelebration();
    } else if (step !== 3) {
      seasonalThemeEngine.stopSuccessCelebration();
    }

    const activeItemName =
      (currentOrderData && currentOrderData.item_name) ||
      (currentModalItem && (currentModalItem.displayName || currentModalItem.name)) ||
      "";
    const activeOrderId = (currentOrderData && currentOrderData.order_id) || "";
    if (step === 1) {
      presenceTracker.report(
        {
          stage: "checkout",
          section: "checkout",
          action: "opening_checkout",
          itemName: activeItemName,
          orderId: "",
          detail: activeItemName,
        },
        { immediate: true }
      );
    } else if (step === 2) {
      presenceTracker.report(
        {
          stage: "qris",
          section: "qris",
          action: "paying_qris",
          itemName: activeItemName,
          orderId: activeOrderId,
          detail: activeOrderId ? `${activeOrderId} • ${activeItemName}` : activeItemName,
        },
        { immediate: true }
      );
    } else if (step === 3) {
      presenceTracker.report(
        {
          stage: "done",
          section: "done",
          action: "order_completed",
          itemName: activeItemName,
          orderId: activeOrderId,
          detail: activeOrderId ? `${activeOrderId} • ${activeItemName}` : activeItemName,
        },
        { immediate: true }
      );
    }
  }

  function closeCheckoutModal() {
    hideActiveOrderConflictBox();
    if (pollIntervalId) clearInterval(pollIntervalId);
    if (countdownIntervalId) clearInterval(countdownIntervalId);
    seasonalThemeEngine.stopSuccessCelebration();
    clearAppliedVoucherState(true);
    const errBox = document.getElementById("modalFormError");
    if (errBox) errBox.classList.add("hidden");
    const voucherFeedback = document.getElementById("voucherFeedbackText");
    if (voucherFeedback) voucherFeedback.classList.add("hidden");
    const saveCb = document.getElementById("modalSaveInfoCheckbox");
    const shouldKeepSaved = saveCb ? saveCb.checked : rememberCheckoutInfo;
    const gtInput = document.getElementById("modalGamertag");
    const waInput = document.getElementById("modalWhatsappInput");
    if (!shouldKeepSaved) {
      if (gtInput) gtInput.value = "";
      if (waInput) waInput.value = "";
    } else if (gtInput) {
      gtInput.value = savedPlayerGamertag || "";
    }
    const shouldReturnToHistory = returnToHistoryOnCheckoutClose;
    returnToHistoryOnCheckoutClose = false;
    closeAnimatedModal("checkoutModal");
    if (shouldReturnToHistory) {
      openAnimatedModal("historyModal");
      if (historyViewMode === "local") {
        void loadLocalDeviceHistory();
      }
      presenceTracker.report({ stage: "history", section: "history", action: "viewing_history", detail: "", itemName: "", orderId: "" }, { immediate: true });
    } else {
      presenceTracker.returnToBrowsing();
    }
  }

  async function cancelActiveOrderAndBack() {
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
            errData.message || tr("cannotCancelPaidErr"),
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

  function finishAndResetModal(skipReturnToHistory) {
    if (skipReturnToHistory) {
      returnToHistoryOnCheckoutClose = false;
    }
    const hadCatalogVoucher = Boolean(pendingPrefillVoucherCode || activeCatalogVoucher);
    pendingPrefillVoucherCode = "";
    activeCatalogVoucher = null;
    clearVoucherUrlParams();
    renderVoucherPrefillBar();
    syncOrderUrlParam(null);
    closeCheckoutModal();
    if (hadCatalogVoucher && storefrontConfigState === "ready") {
      void hydrateFromBackend();
    }
  }

  // =========================================================================
  // PERSISTENCE & PLAIN-TEXT RECEIPT HELPERS
  // =========================================================================
  function persistActiveOrder(order) {
    if (!order || order.read_only_preview || (order.from_server && !order.access_token)) return;
    try {
      localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(order));
    } catch {}
    renderActiveOrderBar();
  }

  function clearPersistedActiveOrder(onlyOrderId) {
    try {
      if (onlyOrderId) {
        const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
        const stored = raw ? JSON.parse(raw) : null;
        if (!stored || stored.order_id !== onlyOrderId) return;
      }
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

    const meta = getHistoryStatusMeta(st === "BUNDLE_PARTIAL_FAILED" ? "FAILED" : st);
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
      btnEl.textContent = tr("activeOrderOpen");
    }
    bar.classList.remove("hidden");
  }

  function reopenActiveOrderModal() {
    returnToHistoryOnCheckoutClose = false;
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
    if (order.read_only_preview || (order.from_server && !order.access_token)) return;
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
    const dt = order.created_at ? new Date(order.created_at) : new Date();
    const dateStr = dt.toLocaleString(getActiveLocale(), {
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
            tr("txtReceiptBundleLabel"),
            ...order.bundle_orders.map((ch) => `  - ${ch.item_name} (#${ch.order_id})`),
          ]
        : [`Item         : ${order.item_name}`];
    return [
      tr("txtReceiptHeader"),
      `Order ID     : ${order.order_id}`,
      tr("txtReceiptDateLabel", { date: isIdLang() ? `${dateStr} WIB` : dateStr }),
      tr("txtReceiptStatusDone"),
      "--------------------------------------",
      ...bundleLines,
      `Gamertag     : ${order.gamertag}`,
      order.phone_number ? `WhatsApp     : ${order.phone_number}` : null,
      storeDiscount > 0
        ? tr("txtReceiptHivePrice", { amount: formatIdrExact(officialTotal) })
        : basePrice > 0
        ? tr("txtReceiptItemPrice", { amount: formatIdrExact(basePrice) })
        : null,
      storeDiscount > 0
        ? tr("txtReceiptStoreDisc", { amount: formatIdrExact(storeDiscount), pct: storeDiscountPct })
        : null,
      order.voucher_code
        ? `Voucher (${order.voucher_code}): ${voucherDiscount > 0 ? `- ${formatIdrExact(voucherDiscount)}` : tr("voucherAppliedFallback")}`
        : null,
      creditApplied > 0
        ? tr("txtReceiptCredit", { amount: formatIdrExact(creditApplied) })
        : null,
      uniqueCode > 0
        ? tr("txtReceiptUnique", { amount: formatIdrExact(uniqueCode) })
        : null,
      "--------------------------------------",
      tr("txtReceiptTotal", { amount: formatIdrExact(totalPaid) }),
      totalSaved > 0
        ? tr("txtReceiptSaved", { amount: formatIdrExact(totalSaved), pct: totalSavedPct })
        : null,
      "--------------------------------------",
      tr("txtReceiptFooter1"),
      tr("txtReceiptFooter2"),
    ]
      .filter(Boolean)
      .join("\n");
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
        loadingEl.textContent = tr("qrisUnavailableText");
        loadingEl.classList.remove("hidden");
      }
      imgTag.classList.add("hidden");
      return;
    }

    if (loadingEl) {
      loadingEl.textContent = tr("qrisLoadingText");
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
      loadingEl.textContent = tr("qrisLoadFailedText");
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
        in_late_grace:
          payload.inLateGrace !== undefined
            ? Boolean(payload.inLateGrace)
            : payload.in_late_grace !== undefined
            ? Boolean(payload.in_late_grace)
            : currentOrderData.in_late_grace,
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
      clearQrBlobUrl();
      const qrImg = document.getElementById("qrisImgTag");
      if (qrImg) {
        qrImg.removeAttribute("src");
        qrImg.classList.add("hidden");
      }
    }

    if (status === "SUCCESS" || status === "DELIVERED") {
      showSuccessReceipt({ ...currentOrderData, status: "DELIVERED" });
      hydrateFromBackend().catch(() => {});
      return;
    }

    const qrWrap = document.getElementById("qrisQrCardWrap");
    const singlePayHint = document.getElementById("qrisSinglePayHint");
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

    if (singlePayHint) {
      singlePayHint.classList.toggle("hidden", status !== "PENDING_PAYMENT");
    }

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
        supportHintText.textContent = tr("qrisSupportOrderHelp");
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
          ? tr("paidBadgeActionNeeded")
          : isPriorityQueue
          ? tr("paidBadgeReceived")
          : tr("paidBadgeConfirmed");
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
          ? tr("paidStep2Attention")
          : isPriorityQueue
          ? tr("paidStep2Processing")
          : tr("paidStep2Delivering");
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
          ? tr("paidTitlePartial")
          : isPriorityQueue
          ? tr("paidTitleQueuePriority")
          : bundleOrders
          ? tr("paidTitleBundleDelivering", { count: bundleOrders.length })
          : isQueued
          ? tr("paidTitleQueued")
          : tr("paidTitleDelivering");
      }

      const safeGt = escapeHtml(currentOrderData.gamertag || "-");
      if (paidSubEl) {
        if (isBundlePartialFailed) {
          paidSubEl.innerHTML = tr("paidSubPartialHtml", { gt: safeGt });
        } else if (isPriorityQueue) {
          paidSubEl.innerHTML = tr("paidSubPriorityHtml", { gt: safeGt });
        } else if (bundleOrders) {
          paidSubEl.innerHTML = tr("paidSubBundleHtml", { gt: safeGt });
        } else if (isQueued) {
          paidSubEl.innerHTML = tr("paidSubQueuedHtml", { gt: safeGt });
        } else {
          paidSubEl.innerHTML = tr("paidSubDeliveringHtml", { gt: safeGt });
        }
      }

      renderQrisBundleItemsList(bundleOrders, isBundlePartialFailed);

      if (paidFooterEl) {
        paidFooterEl.textContent = isBundlePartialFailed
          ? tr("paidFooterPartial")
          : isPriorityQueue
          ? tr("paidFooterPriority")
          : tr("paidFooterDefault");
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
          failedStep2LabelEl.textContent = tr("failedStep2Delayed");
        }
        if (failedTitleEl) {
          failedTitleEl.className = "text-sm font-extrabold text-amber-300 flex items-center gap-1.5";
          failedTitleEl.innerHTML = tr("failedTitleSysErrHtml");
        }
        if (reasonEl) reasonEl.classList.add("hidden");
        if (friendlyDescEl) {
          friendlyDescEl.classList.remove("hidden");
          friendlyDescEl.innerHTML = tr("failedDescSysErrHtml");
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
          waBtnText.textContent = tr("qrisFailedContactAdminBtn");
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
        failedStep2LabelEl.textContent = tr("failedStep2Failed");
      }

      if (failureKind === "PLAYER_NOT_FOUND") {
        if (failedTitleEl) {
          failedTitleEl.className = "text-sm font-extrabold text-red-300 flex items-center gap-1.5";
          failedTitleEl.innerHTML = tr("failedTitleNotFoundHtml");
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
            friendlyDescEl.innerHTML = tr("failedDescNotFoundRetryHtml", { gt: safeGt, max: maxRetries });
          }
          if (retryPanelEl) retryPanelEl.classList.remove("hidden");
          if (retryBadgeEl) {
            retryBadgeEl.textContent = tr("retryBadgeLeft", { rem: retriesRemaining, max: maxRetries });
          }
          if (retrySecWaEl) retrySecWaEl.classList.toggle("hidden", canBuyerCancelPaid);
          if (waBtn) waBtn.classList.add("hidden");
        } else {
          if (friendlyDescEl) {
            friendlyDescEl.classList.remove("hidden");
            friendlyDescEl.innerHTML = tr("failedDescNotFoundExhaustedHtml", { max: maxRetries });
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
              waBtnText.textContent = tr("qrisFailedRequestRefundBtn");
            }
          }
        }
        return;
      }

      // ALREADY_OWNED -> 3 options: Ganti Gamertag | Ganti Item | Refund
      if (failedTitleEl) {
        failedTitleEl.className = "text-sm font-extrabold text-red-300 flex items-center gap-1.5";
        failedTitleEl.innerHTML = tr("failedTitleOwnedHtml");
      }
      if (reasonEl) {
        reasonEl.classList.remove("hidden");
        reasonEl.textContent = rawReason || `${currentOrderData.gamertag} already owns ${currentOrderData.item_name}`;
      }
      if (friendlyDescEl) {
        friendlyDescEl.classList.remove("hidden");
        friendlyDescEl.innerHTML = tr("failedDescOwnedHtml", { gt: safeGt, item: safeItem });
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
        retryBadgeEl.textContent = tr("retryBadgeLeft", { rem: retriesRemaining, max: maxRetries });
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
      if (!currentOrderData.read_only_preview) clearPersistedActiveOrder(currentOrderData.order_id);

      if (qrWrap) qrWrap.classList.add("hidden");
      if (expiryWrap) expiryWrap.classList.add("hidden");
      if (amountBlock) amountBlock.classList.add("hidden");
      if (statusBar) statusBar.classList.add("hidden");
      if (actionRow) actionRow.classList.add("hidden");
      if (howToPayBox) howToPayBox.classList.add("hidden");
      if (cancelBtn) cancelBtn.classList.add("hidden");
      if (supportHintWrap) supportHintWrap.classList.remove("hidden");
      if (supportHintText) {
        supportHintText.textContent = tr("qrisSupportGeneralHelp");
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
          expBadge.textContent = tr("badgeRefunded");
        } else {
          expBadge.className =
            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/15 border border-red-500/35 font-mono text-[10px] font-bold text-red-300 tracking-wide";
          expBadge.textContent = currentOrderData.refund_requested_at
            ? tr("badgeCancelRefundRequested")
            : tr("badgeCancelPaid");
        }
      }
      if (expTitle) {
        expTitle.textContent = isRefunded
          ? tr("titleRefunded")
          : status === "EXCHANGED"
          ? tr("titleExchanged")
          : status === "CANCELLED"
          ? tr("titleCancelled")
          : tr("titleExpired");
      }
      if (expDesc) {
        expDesc.textContent = isRefunded
          ? tr("descRefunded")
          : showPaidCancelDetails
          ? tr("descPaidCancelled")
          : currentOrderData.failure_reason ||
            (status === "EXCHANGED"
              ? tr("descExchanged")
              : status === "CANCELLED"
              ? tr("descCancelled")
              : tr("descExpired"));
      }

      if (cancelDetailBox && cancelRefundWaBtn) {
        if (showPaidCancelDetails) {
          cancelDetailBox.classList.remove("hidden");
          cancelRefundWaBtn.classList.toggle("hidden", isRefunded);

          const byRaw = String(currentOrderData.cancelled_by || "").toUpperCase();
          const byLabel =
            byRaw === "ADMIN"
              ? tr("actorAdmin")
              : byRaw === "BUYER"
              ? tr("actorBuyer")
              : tr("actorSystem");
          const reasonLabel = currentOrderData.cancel_reason || currentOrderData.failure_reason || "-";
          const dateFmtOpts = {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          };
          const cancelledDateStr = currentOrderData.cancelled_at
            ? new Date(currentOrderData.cancelled_at).toLocaleString(getActiveLocale(), dateFmtOpts)
            : "-";
          const refundedDateStr = currentOrderData.refunded_at
            ? new Date(currentOrderData.refunded_at).toLocaleString(getActiveLocale(), dateFmtOpts)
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
          if (paidPillEl) paidPillEl.textContent = isRefunded ? tr("statusRefundedPill") : tr("statusPaidPill");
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
              refundLoggedNoticeEl.textContent = tr("refundLoggedNotice");
            }
          }

          if (!isRefunded) {
            if (cWaTextEl) {
              cWaTextEl.textContent = tr("qrisFailedRequestRefundBtn");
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

      const expCheckBtn = document.getElementById("qrisExpiredCheckBtn");
      const expCheckFb = document.getElementById("qrisExpiredCheckFeedback");
      const canLateCheck =
        status === "EXPIRED" &&
        !isCurrentOrderPaid &&
        Boolean(currentOrderData.access_token) &&
        !currentOrderData.read_only_preview &&
        currentOrderData.in_late_grace !== false;
      if (expCheckBtn) {
        expCheckBtn.classList.toggle("hidden", !canLateCheck);
        expCheckBtn.disabled = false;
        expCheckBtn.textContent = tr("qrisExpiredCheckBtn");
      }
      if (expCheckFb) {
        expCheckFb.classList.add("hidden");
        expCheckFb.textContent = "";
      }

      if (statusDot) statusDot.className = "w-2 h-2 rounded-full bg-slate-400 shrink-0";
      if (statusText) {
        statusText.textContent = tr("orderStatusLine", { status });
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
      supportHintText.textContent = tr("qrisSupportPaymentTrouble");
    }
    if (paidCard) paidCard.classList.add("hidden");
    if (failedCard) failedCard.classList.add("hidden");
    if (expiredCard) expiredCard.classList.add("hidden");
    if (statusDot) statusDot.className = "w-2 h-2 rounded-full bg-sky-400 animate-ping shrink-0";
    if (statusText) {
      statusText.textContent = tr("qrisWaitingText", { network: activeRegion.qrNetwork.split(" (")[0] });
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
    listEl.classList.remove("hidden");
    listEl.innerHTML = bundleOrders
      .map((child) => {
        const st = String(child.status || "QUEUED").toUpperCase();
        const isDone = st === "SUCCESS" || st === "DELIVERED";
        const isFailed = st === "FAILED";
        const badgeText = isDone
          ? tr("bundleDeliveredBadge")
          : isFailed
          ? tr("bundleFailedBadge")
          : tr("bundleSendingBadge");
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
                  ? `<button type="button" data-action="openBundleChildRecovery" data-arg="${escapeHtml(child.order_id)}" class="px-2 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px] transition-colors">${tr("bundleResolveBtn")}</button>`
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
    const headers = { "X-Order-Token": currentOrderData.access_token || "" };
    const manualBtn = document.getElementById("manualCheckBtn");

    if (!triggerManualVerify) {
      pollTickCount += 1;
    } else {
      showQrisFeedback("", "sky");
      if (manualBtn) {
        manualBtn.disabled = true;
        manualBtn.textContent = tr("checkingBtn");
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
        const rawExp = currentOrderData?.expired_at || currentOrderData?.expires_at;
        const expiresAtMs = rawExp ? new Date(rawExp).getTime() : 0;
        const wasExpired = Number.isFinite(expiresAtMs) && expiresAtMs > 0 && Date.now() >= expiresAtMs;
        applyLiveOrderStatus(wasExpired ? "EXPIRED" : "CANCELLED", {
          failureReason: wasExpired
            ? tr("descExpired")
            : tr("descNotFoundOrCancelled"),
        });
        return;
      }

      if (res.status === 429) {
        const errData = await res.json().catch(() => ({}));
        const sec = errData.remainingSeconds || 15;
        if (triggerManualVerify) {
          showQrisFeedback(tr("checkRateLimitMsg", { sec }), "amber");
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
            ? tr("checkSystemBusyMsg")
            : rawMsg || tr("checkStatusFailedMsg");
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
        showQrisFeedback(tr("checkNotDetectedMsg"), "amber");
      }
    } catch {
      if (triggerManualVerify) {
        showQrisFeedback(tr("checkNetworkErrMsg"), "red");
      }
    } finally {
      if (triggerManualVerify && manualBtn) {
        manualBtn.disabled = false;
        manualBtn.textContent = tr("manualCheckBtn");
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
    if (!order?.read_only_preview) clearPersistedActiveOrder(order?.order_id);

    const completedOrder = {
      ...order,
      status: "DELIVERED",
      created_at: order.created_at || new Date().toISOString(),
    };
    currentOrderData = completedOrder;
    saveOrderToLocalHistory(completedOrder);

    const isId = isIdLang();
    const dt = new Date(completedOrder.created_at);
    const dateStr = dt.toLocaleString(getActiveLocale(), {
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
    const receiptDescEl = document.getElementById("receiptDescText");
    if (receiptDescEl) {
      receiptDescEl.innerHTML = tr("receiptDescHtml", {
        gt: escapeHtml(completedOrder.gamertag || "Gamertag"),
      });
    }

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
          ? tr("summaryOfficialLabel")
          : tr("summaryItemPriceLabel");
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
        storeDiscLabelEl.textContent = tr("summaryStoreDiscountPct", { pct: storeDiscountPct });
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
            : tr("voucherAppliedFallback");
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
        receiptSavingsNote.textContent = tr("receiptSavingsNote", {
          amount: formatIdrExact(totalSaved),
          pct: totalSavedPct,
        });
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

    const doneBtnEl = document.getElementById("receiptDoneBtn");
    if (doneBtnEl) {
      doneBtnEl.textContent = tr(returnToHistoryOnCheckoutClose ? "receiptBackToHistoryBtn" : "receiptDoneBtn");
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
      : 1800;

    showCheckoutStep(2);
    openAnimatedModal("checkoutModal");

    const st = (orderObj.status || "PENDING_PAYMENT").toUpperCase();
    applyLiveOrderStatus(st, orderObj);

    if (st === "PENDING_PAYMENT") {
      startCountdown(remainingSec);
    }
    startPaymentPolling();
  }

  let pendingConflictOrder = null;

  function hideActiveOrderConflictBox() {
    pendingConflictOrder = null;
    const box = document.getElementById("activeOrderConflictBox");
    if (box) box.classList.add("hidden");
  }

  function mapServerOrderToPayload(ord, fallbackItem, fallbackGamertag, fallbackWa) {
    const matchedCatalog =
      catalogItems.find((i) => i.name === (ord.itemName || fallbackItem?.name)) || fallbackItem || null;
    return {
      order_id: ord.id || ord.orderId,
      access_token: ord.accessToken || "",
      item_id: matchedCatalog ? matchedCatalog.id : "",
      item_name: ord.itemName || (matchedCatalog ? matchedCatalog.name : ""),
      num_badge: matchedCatalog ? matchedCatalog.num : "QRIS",
      gamertag: ord.gamertag || fallbackGamertag || "",
      buyer_gamertag: ord.buyerGamertag || ord.buyer_gamertag || null,
      phone_number: fallbackWa || "",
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
  }

  function showActiveOrderConflictBox(activeOrd) {
    pendingConflictOrder = activeOrd;
    const box = document.getElementById("activeOrderConflictBox");
    const descEl = document.getElementById("activeOrderConflictDesc");
    const errBox = document.getElementById("modalFormError");
    if (errBox) errBox.classList.add("hidden");
    if (descEl) {
      descEl.textContent = tr("activeOrderConflictDesc", {
        item: activeOrd.itemName || "-",
        gt: activeOrd.gamertag || "-",
        amount: formatIdrExact(activeOrd.totalNominal || 0),
      });
    }
    if (box) {
      box.classList.remove("hidden");
      replayAnimation(box, "zwush-step-enter");
    }
  }

  function resumeConflictActiveOrder() {
    if (!pendingConflictOrder) return;
    const ord = pendingConflictOrder;
    hideActiveOrderConflictBox();
    const orderPayload = mapServerOrderToPayload(ord, currentModalItem, ord.gamertag, "");
    saveOrderToLocalHistory(orderPayload);
    persistActiveOrder(orderPayload);
    syncOrderUrlParam(orderPayload.order_id);
    renderQrisStep(orderPayload);
  }

  async function replaceConflictActiveOrder() {
    const replaceBtn = document.getElementById("activeOrderReplaceBtn");
    if (replaceBtn) replaceBtn.disabled = true;
    try {
      await createQrisOrder({ replaceActiveOrder: true });
    } finally {
      if (replaceBtn) replaceBtn.disabled = false;
    }
  }

  async function checkExpiredOrderPayment() {
    if (!currentOrderData || !currentOrderData.order_id || !currentOrderData.access_token) return;
    const btn = document.getElementById("qrisExpiredCheckBtn");
    const fb = document.getElementById("qrisExpiredCheckFeedback");
    const setFb = (msg, tone) => {
      if (!fb) return;
      if (!msg) {
        fb.classList.add("hidden");
        fb.textContent = "";
        return;
      }
      const cls =
        tone === "amber"
          ? "text-amber-300"
          : tone === "red"
          ? "text-red-300"
          : "text-emerald-300";
      fb.className = `text-[11px] font-medium px-2 leading-relaxed ${cls}`;
      fb.textContent = msg;
    };

    if (btn) {
      btn.disabled = true;
      btn.textContent = tr("qrisExpiredCheckingBtn");
    }
    setFb("", "amber");

    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(currentOrderData.order_id)}/check-payment`,
        {
          method: "POST",
          headers: { "X-Order-Token": currentOrderData.access_token },
          signal: AbortSignal.timeout(15000),
        }
      );
      const data = await res.json().catch(() => ({}));

      if (res.status === 429) {
        setFb(tr("checkRateLimitMsg", { sec: data.remainingSeconds || 15 }), "amber");
        return;
      }
      if (!res.ok) {
        if (data.code === "ORDER_NOT_PAYABLE") {
          currentOrderData.in_late_grace = false;
          if (btn) btn.classList.add("hidden");
          setFb(tr("expiredGraceEndedMsg"), "amber");
        } else {
          setFb(tr("checkSystemBusyMsg"), "red");
        }
        return;
      }

      if (data.verified) {
        const merged = data.order && typeof data.order === "object" ? { ...data, ...data.order } : data;
        const nextStatus = String(merged.status || "QUEUED").toUpperCase();
        applyLiveOrderStatus(nextStatus, merged);
        startPaymentPolling();
        return;
      }

      setFb(tr("expiredPaymentNotFoundMsg"), "amber");
    } catch {
      setFb(tr("checkNetworkErrMsg"), "red");
    } finally {
      if (btn && !btn.classList.contains("hidden")) {
        btn.disabled = false;
        btn.textContent = tr("qrisExpiredCheckBtn");
      }
    }
  }

  function validateCheckoutStep1Form() {
    const errorBox = document.getElementById("modalFormError");
    if (errorBox) errorBox.classList.add("hidden");

    if (!activeRegion.qrisSupported) {
      if (errorBox) {
        errorBox.textContent = tr("errRegionUnsupported");
        errorBox.classList.remove("hidden");
      }
      return null;
    }

    if (liveMaintenance && liveMaintenance.active) {
      if (errorBox) {
        errorBox.textContent = tr("errMaintenanceActive");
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
        errorBox.textContent = tr("gtInvalidErr");
        errorBox.classList.remove("hidden");
      }
      if (gtInput) gtInput.focus();
      return null;
    }

    return { gamertag, rawWa, normalizedWa, errorBox };
  }

  function openGamertagConfirmModal() {
    const valid = validateCheckoutStep1Form();
    if (!valid || !currentModalItem) return;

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
      confirmBtn.textContent = tr("confirmCreateQrisBtn");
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
    const confirmBtn = document.getElementById("confirmCreateQrisBtn");
    const origText = tr("confirmCreateQrisBtn");
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = tr("creatingQrisBtn");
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

  async function createQrisOrder(options) {
    const valid = validateCheckoutStep1Form();
    if (!valid || !currentModalItem) return;

    hideActiveOrderConflictBox();
    const { gamertag, rawWa, normalizedWa, errorBox } = valid;
    const effectiveItemName = currentModalItem.name;
    const defaultBuyerGamertag = (savedPlayerGamertag || "").trim();
    const replaceActiveOrder = Boolean(options && options.replaceActiveOrder);

    const saveCb = document.getElementById("modalSaveInfoCheckbox");
    const shouldSaveInfo = saveCb ? saveCb.checked : rememberCheckoutInfo;
    rememberCheckoutInfo = shouldSaveInfo;
    if (shouldSaveInfo) {
      // Only claim the typed gamertag if this visitor is currently a guest/anonymous.
      // If they already have a saved gamertag (e.g. Steve123), keep it intact so gifting
      // to someone else (e.g. Alex456) never overwrites the buyer's identity!
      if (!defaultBuyerGamertag) {
        savedPlayerGamertag = gamertag;
        try {
          localStorage.setItem(SAVED_GAMERTAG_STORAGE_KEY, gamertag);
        } catch {}
        updateNavbarGamertagBadge();
      }
      savedPlayerWhatsapp = rawWa || "";
      try {
        if (savedPlayerWhatsapp) {
          localStorage.setItem(SAVED_WHATSAPP_STORAGE_KEY, savedPlayerWhatsapp);
        } else {
          localStorage.removeItem(SAVED_WHATSAPP_STORAGE_KEY);
        }
        localStorage.removeItem(SAVE_CHECKOUT_INFO_STORAGE_KEY);
        sessionStorage.removeItem(GAMERTAG_SKIPPED_SESSION_KEY);
      } catch {}
    } else {
      try {
        localStorage.setItem(SAVE_CHECKOUT_INFO_STORAGE_KEY, "0");
      } catch {}
    }

    const effectiveBuyerGamertag = defaultBuyerGamertag || (shouldSaveInfo ? gamertag : "");

    const btn = document.getElementById("createQrisOrderBtn");
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = tr("creatingQrisBtn");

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
          visitorId: presenceTracker.getVisitorId(),
          buyerGamertag: effectiveBuyerGamertag || undefined,
          replaceActiveOrder: replaceActiveOrder || undefined,
        }),
        signal: AbortSignal.timeout(15000),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 503 && data.code === "MAINTENANCE_SYNC") {
        liveMaintenance = data.maintenance || { active: true, reason: data.message };
        renderMaintenanceBanner();
        throw new Error(data.message || tr("errMaintenanceActive"));
      }
      if (res.status === 409 && data.code === "ACTIVE_ORDER_EXISTS" && data.activeOrder) {
        btn.disabled = false;
        btn.textContent = originalText;
        showActiveOrderConflictBox(data.activeOrder);
        return;
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || tr("errCreateQrisFailed"));
      }

      const ord = data.order || data;
      const orderPayload = mapServerOrderToPayload(ord, currentModalItem, gamertag, normalizedWa);

      btn.disabled = false;
      btn.textContent = originalText;

      saveOrderToLocalHistory(orderPayload);
      persistActiveOrder(orderPayload);
      syncOrderUrlParam(orderPayload.order_id);
      renderQrisStep(orderPayload);
      if (data.reused) {
        showQrisFeedback(tr("qrisReusedActiveToast"), "sky");
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = originalText;
      errorBox.textContent =
        (err && err.name === "AbortError"
          ? tr("errTimeout")
          : err && err.message) ||
        tr("errNetworkPayment");
      errorBox.classList.remove("hidden");
    }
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
  function getHistoryStatusMeta(status) {
    switch (status) {
      case "SUCCESS":
      case "DELIVERED":
      case "PAID":
        return {
          label: tr("statusDelivered"),
          cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
        };
      case "QUEUED":
      case "PROCESSING":
      case "GIFTING":
        return {
          label: tr("statusDelivering"),
          cls: "bg-sky-500/15 border-sky-500/30 text-sky-300",
        };
      case "INSUFFICIENT_TOKENS":
        return {
          label: tr("statusPriorityQueue"),
          cls: "bg-amber-500/15 border-amber-500/30 text-amber-300",
        };
      case "FAILED":
        return {
          label: tr("statusFailed"),
          cls: "bg-red-500/15 border-red-500/30 text-red-400",
        };
      case "EXCHANGED":
        return {
          label: tr("statusExchanged"),
          cls: "bg-violet-500/15 border-violet-500/30 text-violet-300",
        };
      case "EXPIRED":
        return {
          label: tr("statusExpired"),
          cls: "bg-slate-500/15 border-slate-500/30 text-slate-400",
        };
      case "REFUNDED":
        return {
          label: tr("statusRefunded"),
          cls: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
        };
      case "CANCELLED":
        return {
          label: tr("statusCancelled"),
          cls: "bg-slate-500/15 border-slate-500/30 text-slate-400",
        };
      default:
        return {
          label: tr("statusPendingPay"),
          cls: "bg-amber-500/15 border-amber-500/30 text-amber-300",
        };
    }
  }

  function getPlatformChipLabel(platform) {
    const p = (platform || "web").toLowerCase();
    if (p === "whatsapp") return "WA";
    if (p === "manual_excel") return tr("platformArchive");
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
          <div>${tr("historyNoOrdersPrefix")} <strong class="text-slate-200">${escapeHtml(queryLabel)}</strong>.</div>
          ${infoNote ? `<div class="text-[11px] text-amber-300">${escapeHtml(infoNote)}</div>` : ""}
        </div>
      `;
      return;
    }

    container.innerHTML =
      `
      <div class="space-y-1 px-1">
        <div class="flex items-center justify-between text-[11px] text-slate-400">
          <span>${tr("historyFoundOrders", { count: orders.length })} <strong class="text-slate-200">${escapeHtml(queryLabel)}</strong></span>
          <span id="historyCopyToast" class="hidden font-bold text-emerald-400">${tr("historyCopyToast")}</span>
        </div>
        ${infoNote ? `<div class="text-[11px] text-amber-300">${escapeHtml(infoNote)}</div>` : ""}
      </div>
    ` +
      orders
        .map((ord) => {
          const status = (ord.status || "PENDING_PAYMENT").toUpperCase();
          const meta = getHistoryStatusMeta(status);
          const platformChip = getPlatformChipLabel(ord.platform);
          const dateLabel = ord.created_at
            ? new Date(ord.created_at).toLocaleString(getActiveLocale(), {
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
                  data-action="openHistoryOrderDetail" data-arg="${escapeHtml(ord.order_id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-white font-bold text-[11px]"
                >
                  ${tr("historyReceiptBtn")}
                </button>
                <button
                  type="button"
                  data-action="copyHistoryOrderReceipt" data-arg="${escapeHtml(ord.order_id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-[11px]"
                >
                  ${tr("historyCopyBtn")}
                </button>
              </div>
            `;
          } else if (status === "QUEUED" || status === "PROCESSING" || status === "GIFTING" || status === "INSUFFICIENT_TOKENS") {
            actionHtml = hasToken
              ? `
                <button
                  type="button"
                  data-action="resumeFromHistory" data-arg="${escapeHtml(ord.order_id)}"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-bold text-[11px]"
                >
                  ${tr("historyTrackBtn")}
                </button>
              `
              : `<span class="shrink-0 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-300 font-semibold text-[10px]">${tr("historyProcessingChip")}</span>`;
          } else if (status === "FAILED") {
            const failMsg = ord.failure_reason || "-";
            const waText = encodeURIComponent(
              `Halo Admin Zwush Store, pesanan saya berstatus FAILED:\nOrder ID: ${ord.order_id}\nGamertag: ${ord.gamertag}\nItem: ${ord.item_name}\nAlasan: ${failMsg}`
            );
            actionHtml = hasToken
              ? `
                <button
                  type="button"
                  data-action="resumeFromHistory" data-arg="${escapeHtml(ord.order_id)}"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[11px]"
                >
                  ${tr("historyResolveBtn")}
                </button>
              `
              : `
                <a
                  href="${whatsappSupportNumber ? `https://wa.me/${whatsappSupportNumber}?text=${waText}` : "#"}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-bold text-[11px]"
                >
                  ${tr("historyContactAdminBtn")}
                </a>
              `;
          } else if (status === "PENDING_PAYMENT" && hasToken) {
            actionHtml = `
              <button
                type="button"
                data-action="resumeFromHistory" data-arg="${escapeHtml(ord.order_id)}"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-500 text-white font-bold text-[11px]"
              >
                ${tr("historyResumePayBtn")}
              </button>
            `;
          } else if (status === "REFUNDED") {
            actionHtml = `
              <button
                type="button"
                data-action="openHistoryOrderDetail" data-arg="${escapeHtml(ord.order_id)}"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
              >
                ${tr("historyDetailsBtn")}
              </button>
            `;
          } else if (status === "CANCELLED" && (ord.paid || ord.cancelled_by)) {
            const byRaw = String(ord.cancelled_by || "").toUpperCase();
            const byLabel = byRaw === "ADMIN" ? tr("actorAdmin") : byRaw === "BUYER" ? tr("actorBuyer") : tr("actorUnknown");
            const waByLabel = byRaw === "ADMIN" ? (isId ? "Admin Zwush Store" : "Admin") : byRaw === "BUYER" ? (isId ? "Pembeli" : "Buyer") : (isId ? "Admin/Pembeli" : "Admin/Buyer");
            const cReason = ord.cancel_reason || "-";
            const waText = encodeURIComponent(
              `Halo Admin Zwush Store, saya ingin mengajukan *REFUND* untuk pesanan yang dibatalkan:\nOrder ID: ${ord.order_id}\nGamertag: ${ord.gamertag || "-"}\nItem: ${ord.item_name || "-"}\nDibatalkan oleh: ${waByLabel}\nAlasan: ${cReason}`
            );
            actionHtml = `
              <div class="flex flex-col sm:flex-row gap-1.5 shrink-0">
                <button
                  type="button"
                  data-action="openHistoryOrderDetail" data-arg="${escapeHtml(ord.order_id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
                >
                  ${tr("historyDetailsBtn")}
                </button>
                <a
                  href="${whatsappSupportNumber ? `https://wa.me/${whatsappSupportNumber}?text=${waText}` : "#"}"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-action="onHistoryRefundWaClick" data-arg="${escapeHtml(ord.order_id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-500 text-white font-bold text-[11px] text-center"
                >
                  ${tr("historyRefundWaBtn")}
                </a>
              </div>
            `;
          } else if (hasToken) {
            actionHtml = `
              <button
                type="button"
                data-action="openHistoryOrderDetail" data-arg="${escapeHtml(ord.order_id)}"
                class="shrink-0 px-3 py-1.5 rounded-lg bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-slate-200 font-bold text-[11px]"
              >
                ${tr("historyDetailsBtn")}
              </button>
            `;
          }

          const displayAmountNum =
            Number(ord.amount) > 0
              ? Number(ord.amount)
              : Number(ord.credit_applied || ord.pricing?.creditAppliedIdr || 0);
          const isCreditOnly = Number(ord.amount) === 0 && displayAmountNum > 0;
          const prevGts = Array.isArray(ord.previous_gamertags) ? ord.previous_gamertags : [];
          const maskGamertagPublic = (tag) => {
            const clean = String(tag || "").trim();
            if (!clean) return "Pla***";
            if (clean.includes("***")) return clean;
            if (clean.length <= 4) return clean.slice(0, 1) + "***";
            if (clean.length <= 7) return clean.slice(0, 2) + "***" + clean.slice(-1);
            return clean.slice(0, 3) + "***" + clean.slice(-2);
          };
          const cleanBuyerGt = String(ord.buyer_gamertag || ord.buyerGamertag || "").trim();
          const cleanTargetGt = String(ord.gamertag || "").trim();
          const isNonGuestGift = Boolean(
            cleanBuyerGt &&
            cleanTargetGt &&
            cleanBuyerGt.toLowerCase() !== cleanTargetGt.toLowerCase()
          );
          const queryLower = String(queryLabel || "").trim().toLowerCase();
          const savedLower = String(savedPlayerGamertag || "").trim().toLowerCase();
          const buyerLower = cleanBuyerGt.toLowerCase();
          const isBuyerViewer = Boolean(
            cleanBuyerGt &&
            !cleanBuyerGt.includes("***") &&
            ((queryLower && queryLower === buyerLower) || (!queryLower && savedLower && savedLower === buyerLower))
          );
          const giftBadgeHtml = isNonGuestGift
            ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 font-mono text-[10px] font-bold text-amber-300">${escapeHtml(
                isBuyerViewer
                  ? tr("historyGiftToBadge", { target: cleanTargetGt })
                  : tr("historyGiftFromBadge", { buyer: maskGamertagPublic(cleanBuyerGt) })
              )}</span>`
            : "";

          return `
            <div class="p-3.5 rounded-xl bg-[#050D1E] border border-[#15284D] flex items-start justify-between gap-3 text-xs">
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-mono font-bold text-white">${escapeHtml(ord.order_id)}</span>
                  <span class="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${meta.cls}">${escapeHtml(meta.label)}</span>
                  <span class="px-1.5 py-0.5 rounded bg-[#0C1A35] border border-[#15284D] font-mono text-[10px] text-slate-300">${escapeHtml(platformChip)}</span>
                  ${giftBadgeHtml}
                </div>
                <div class="font-bold text-slate-200 leading-snug break-words pt-0.5">${escapeHtml(ord.item_name)}</div>
                <div class="text-[11px] text-slate-400">
                  <span class="font-mono text-sky-300">${escapeHtml(ord.gamertag || "-")}</span>${
                    prevGts.length > 0
                      ? ` <span class="font-mono text-[10px] text-slate-500">${escapeHtml(tr("historyFromPrevGt", { gts: prevGts.join(", ") }))}</span>`
                      : ""
                  } • <span class="font-mono text-emerald-400">${formatIdrExact(displayAmountNum)}${
                    isCreditOnly ? ` (${tr("historyCreditTag")})` : ""
                  }</span>
                </div>
                ${dateLabel ? `<div class="text-[10px] text-slate-500 font-mono">${escapeHtml(dateLabel)}</div>` : ""}
                ${status === "FAILED" && ord.failure_reason ? `<div class="text-[10px] text-red-400 font-mono leading-snug break-words">${escapeHtml(ord.failure_reason)}</div>` : ""}
                ${
                  status === "REFUNDED"
                    ? `<div class="text-[10px] text-emerald-300 leading-snug break-words">${tr("historyRefundedWord")}${
                        ord.refunded_at
                          ? ` • ${escapeHtml(
                              new Date(ord.refunded_at).toLocaleString(getActiveLocale(), {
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
                    ? `<div class="text-[10px] text-slate-300 leading-snug break-words">${tr("historyCancelledByPrefix")} <strong>${escapeHtml(
                        String(ord.cancelled_by || "").toUpperCase() === "ADMIN"
                          ? tr("actorAdmin")
                          : String(ord.cancelled_by || "").toUpperCase() === "BUYER"
                          ? tr("actorBuyer")
                          : "-"
                      )}</strong>${ord.cancel_reason ? ` • ${escapeHtml(ord.cancel_reason)}` : ""}${
                        ord.refund_requested_at
                          ? ` <span class="text-emerald-300">• ${tr("historyRefundLoggedShort")}</span>`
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
        if (container) {
          container.innerHTML = `<div class="text-xs text-slate-400 text-center p-3">${tr("historyPromptSearch")}</div>`;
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
                buyer_gamertag:
                  snap.buyerGamertag !== undefined
                    ? (String(snap.buyerGamertag || "").includes("***") &&
                        ord.buyer_gamertag &&
                        !String(ord.buyer_gamertag).includes("***")
                        ? ord.buyer_gamertag
                        : snap.buyerGamertag)
                    : (ord.buyer_gamertag ?? null),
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
    let localOrders = [];
    try {
      localOrders = JSON.parse(localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY) || "[]");
    } catch {}
    if (!Array.isArray(localOrders) || localOrders.length === 0) {
      renderOrderHistoryCards([], tr("historyDeviceLabel"));
      return;
    }
    if (container) {
      renderOrderHistoryCards(localOrders, tr("historyDeviceLabel"));
    }
    const refreshed = await refreshLocalOrdersLiveStatus(localOrders);
    if (historyViewMode === "local") {
      renderOrderHistoryCards(refreshed, tr("historyDeviceLabel"));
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
      returnToHistoryOnCheckoutClose = true;
      closeHistoryModal();
      if (!found.read_only_preview) syncOrderUrlParam(found.order_id);
      showSuccessReceipt(found);
      openAnimatedModal("checkoutModal");
      return;
    }
    if (st === "EXPIRED" || st === "CANCELLED" || st === "EXCHANGED" || st === "REFUNDED") {
      returnToHistoryOnCheckoutClose = true;
      closeHistoryModal();
      if (!found.read_only_preview) syncOrderUrlParam(found.order_id);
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
    returnToHistoryOnCheckoutClose = true;
    closeHistoryModal();
    syncOrderUrlParam(orderId);
    resumeOrderIfAvailable();
  }

  async function lookupOrderHistory() {
    historyViewMode = "search";
    updateHistoryModeTabButtons();
    const rawQuery = document.getElementById("historyQueryInput").value.trim();
    const container = document.getElementById("historyResultContainer");
    if (!rawQuery) {
      container.innerHTML = `<div class="text-xs text-amber-400">${tr("historyEmptyQueryErr")}</div>`;
      return;
    }

    const isPhone = /^(\+?62|08)\d{7,13}$/.test(rawQuery.replace(/[\s-]/g, ""));
    const isOrderId = /^(zw|ord|hive|sim)-/i.test(rawQuery);
    const normalizedPhone = isPhone ? normalizeWhatsappNumber(rawQuery) : "";

    container.innerHTML = `<div class="text-xs text-slate-400">${tr("historyFetching")}</div>`;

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
              const prev = mergedById.get(srv.orderId) || null;
              const isLocalOrder = Boolean(prev && prev.order_id);
              mergedById.set(srv.orderId, {
                ...(prev || {}),
                order_id: srv.orderId,
                gamertag: srv.gamertag || prev?.gamertag,
                buyer_gamertag: srv.buyerGamertag !== undefined ? srv.buyerGamertag : (prev?.buyer_gamertag ?? null),
                item_name: srv.itemName || prev?.item_name,
                amount: Number(srv.totalNominal ?? prev?.amount ?? 0),
                original_price: srv.originalPrice ?? prev?.original_price ?? 0,
                base_price: srv.basePrice ?? prev?.base_price ?? 0,
                unique_code: srv.uniqueCode ?? prev?.unique_code ?? 0,
                voucher_discount: srv.voucherDiscountNominal ?? prev?.voucher_discount ?? 0,
                credit_applied: srv.creditAppliedNominal ?? prev?.credit_applied ?? 0,
                parent_order_id: srv.parentOrderId ?? prev?.parent_order_id ?? null,
                recovery_attempts: srv.recoveryAttempts ?? prev?.recovery_attempts ?? 0,
                recovery: srv.recovery || prev?.recovery || null,
                pricing: srv.pricing || prev?.pricing || null,
                voucher_code: srv.voucherCode || prev?.voucher_code || "",
                platform: srv.platform || prev?.platform || "web",
                status: (srv.status || prev?.status || "PENDING_PAYMENT").toUpperCase(),
                paid: srv.paid !== undefined ? Boolean(srv.paid) : prev?.paid,
                failure_reason: srv.failureReason ?? prev?.failure_reason ?? null,
                cancelled_by: srv.cancelledBy ?? prev?.cancelled_by ?? null,
                cancel_reason: srv.cancelReason ?? prev?.cancel_reason ?? null,
                cancelled_at: srv.cancelledAt ?? prev?.cancelled_at ?? null,
                refund_requested_at: srv.refundRequestedAt ?? prev?.refund_requested_at ?? null,
                refund_requested_reason: srv.refundRequestedReason ?? prev?.refund_requested_reason ?? null,
                refunded_at: srv.refundedAt ?? prev?.refunded_at ?? null,
                refund_note: srv.refundNote ?? prev?.refund_note ?? null,
                created_at: srv.createdAt || prev?.created_at,
                expired_at: srv.expiresAt || prev?.expired_at,
                from_server: true,
                read_only_preview: !isLocalOrder,
              });
            });
          }
        } else if (res.status === 404) {
          infoNote = tr("historyGlobalPendingNote");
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
    presenceTracker.report({ stage: "history", section: "history", action: "viewing_history", detail: "", itemName: "", orderId: "" }, { immediate: true });
  }

  function closeHistoryModal() {
    closeAnimatedModal("historyModal");
    presenceTracker.returnToBrowsing();
  }

  // =========================================================================
  // LEGAL MODAL
  // =========================================================================
  function openLegalModal(type) {
    if (!legalContentMap) return;
    const isId = isIdLang();
    const item = legalContentMap[type] || legalContentMap.terms;
    if (!item) return;
    document.getElementById("legalModalTitle").textContent =
      (item.titles && item.titles[activeLang]) ||
      (isId ? item.titleId || item.title : item.titleEn || item.titleId || item.title);
    document.getElementById("legalModalBody").innerHTML =
      (item.html && item.html[activeLang]) ||
      (isId ? item.htmlId || item.html : item.htmlEn || item.htmlId || item.html);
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
          waBtnText.textContent = tr("qrisFailedRequestRefundBtn");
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
    const input = document.getElementById("retryGamertagInput");
    const errEl = document.getElementById("retryGamertagError");
    const btn = document.getElementById("retryGamertagSubmitBtn");
    const newGamertag = (input ? input.value : "").trim();

    if (errEl) errEl.classList.add("hidden");
    if (newGamertag.length < 3 || newGamertag.length > 16) {
      if (errEl) {
        errEl.textContent = tr("gtInvalidErr");
        errEl.classList.remove("hidden");
      }
      return;
    }

    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = tr("resendingGiftBtn");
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
        throw new Error(data.message || tr("retryFailMsg"));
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
        errEl.textContent = (err && err.message) || tr("retryFailMsg");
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
    const bundleBtn = document.getElementById("exchangeModeBundleBtn");
    const upgradeBtn = document.getElementById("exchangeModeUpgradeBtn");
    const hasLoaded = exchangeOptionsList.length > 0;
    const { bundleCount, upgradeCount } = getExchangeModeCounts();
    if (bundleBtn) {
      bundleBtn.textContent = hasLoaded
        ? tr("exchangeModeBundleCount", { count: bundleCount })
        : tr("exchangeModeBundleBase");
    }
    if (upgradeBtn) {
      upgradeBtn.textContent = hasLoaded
        ? tr("exchangeModeUpgradeCount", { count: upgradeCount })
        : tr("exchangeModeUpgradeBase");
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
          ? tr("exchangeSearchUpgradePlaceholder")
          : tr("exchangeSearchBundlePlaceholder");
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
    exchangeOptionsLoading = true;

    if (isInitialLoad && listEl) {
      const confirmBar = document.getElementById("exchangeConfirmBar");
      if (confirmBar) confirmBar.classList.add("hidden");
      listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${tr("exchangeLoadingList")}</div>`;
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
        throw new Error(data.message || tr("exchangeLoadFail"));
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
        creditNote.textContent = tr("exchangeCreditNote", { amount: formatIdrExact(exchangeCreditIdr) });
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
        listEl.innerHTML = `<div class="p-3 text-center text-red-400 text-[11px]">${escapeHtml(err?.message || tr("exchangeLoadFail"))}</div>`;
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
        <span>${tr("exchangeSelectedCount", { count: selectedItems.length })}</span>
        <button type="button" data-action="clearBundleSelections" class="text-red-300 hover:text-red-200 underline">${tr("resetLabel")}</button>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${selectedItems
          .map(
            (it, idx) => `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#14274E] border border-[#2D8CFF]/60 text-[11px] text-white font-semibold max-w-full">
              <span class="truncate">${escapeHtml(it.name)}</span>
              ${typeof it.storePriceIdr === "number" ? `<span class="font-mono text-[10px] text-sky-300 shrink-0">${formatIdrExact(it.storePriceIdr)}</span>` : ""}
              <button type="button" data-action="removeBundleItemByIndex" data-arg="${idx}" class="text-slate-300 hover:text-red-300 font-bold pl-0.5 leading-none" aria-label="Remove">×</button>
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
        if (bundleTotalVal) bundleTotalVal.textContent = tr("calculatingLabel");
        if (bundleRemVal) bundleRemVal.textContent = "...";
        if (forfeitWrap) forfeitWrap.classList.add("hidden");
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = tr("updatingLabel");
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
          forfeitText.textContent = tr("exchangeForfeitText", { amount: formatIdrExact(forfeited) });
        } else {
          forfeitWrap.classList.add("hidden");
          forfeitCb.checked = false;
        }
      }

      if (submitBtn) {
        const needsConsent = forfeited > 0 && !forfeitCb?.checked;
        submitBtn.disabled = !s.canSubmit || needsConsent;
        submitBtn.textContent = tr("exchangeSubmitBundleBtn", { count: s.itemCount });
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
      diffEl.textContent = tr("exchangeDiffLabel", { amount: formatIdrExact(diff) });
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = tr("exchangeSubmitUpgradeBtn");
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
    const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
    const prevScrollTop = options && options.preserveScroll ? listEl.scrollTop : 0;

    if (exchangeOptionsLoading && exchangeOptionsList.length === 0) {
      listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${tr("exchangeLoadingList")}</div>`;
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
            <div>${tr("exchangeNoMatch")}</div>
            <button type="button" data-action="clearExchangeItemSearch" class="px-2.5 py-1 rounded-lg bg-[#14274E] hover:bg-[#1E3A6E] border border-[#254B8C] text-sky-300 font-bold text-[10px]">${tr("resetSearch")}</button>
          </div>
        `;
      } else if (exchangeSubMode === "upgrade" && modeFiltered.length === 0 && availBundle > 0) {
        listEl.innerHTML = `
          <div class="p-3 text-center text-slate-300 text-[11px] space-y-2">
            <div>${tr("exchangeUseBundleHintHtml")}</div>
            <button type="button" data-action="setExchangeSubMode" data-arg="bundle" class="px-2.5 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px]">${tr("exchangeOpenBundleTabBtn")}</button>
          </div>
        `;
      } else if (exchangeSubMode === "bundle" && modeFiltered.length === 0 && availUpgrade > 0) {
        listEl.innerHTML = `
          <div class="p-3 text-center text-slate-300 text-[11px] space-y-2">
            <div>${tr("exchangeUseUpgradeHintHtml")}</div>
            <button type="button" data-action="setExchangeSubMode" data-arg="upgrade" class="px-2.5 py-1 rounded-lg bg-[#2D8CFF] hover:bg-sky-400 text-[#061638] font-extrabold text-[10px]">${tr("exchangeOpenUpgradeTabBtn")}</button>
          </div>
        `;
      } else {
        listEl.innerHTML = `<div class="p-3 text-center text-slate-400 text-[11px]">${tr("exchangeNoneAvail")}</div>`;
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
              data-action="selectExchangeOption"
              data-arg="${optIdx}"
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
          ? tr("exchangeSelectedBadge")
          : diff === 0 && bundleCount === 0
          ? tr("exchangeExactBadge")
          : disabled
          ? tr("exchangeOverCreditBadge")
          : tr("exchangeAddBadge");
        const badgeCls = isSelected
          ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300"
          : disabled
          ? "bg-slate-800/70 border-slate-700 text-slate-500"
          : "bg-sky-500/15 border-sky-400/35 text-sky-300";

        return `
          <button
            type="button"
            ${disabled ? "disabled" : ""}
            data-action="toggleBundleExchangeOption"
            data-arg="${optIdx}"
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
        ? `<button type="button" data-action="loadMoreExchangeItems" class="w-full py-2 rounded-xl bg-[#0C1A35] hover:bg-[#14274E] border border-[#254B8C] text-sky-300 font-bold text-[11px] transition-colors">${tr("showMoreCount", { count: remainingCount })}</button>`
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
    const input = document.getElementById("buyerCancelReasonInput");
    const errEl = document.getElementById("buyerCancelError");
    const btn = document.getElementById("buyerCancelConfirmBtn");
    const reason = (input ? input.value : "").trim();
    if (errEl) errEl.classList.add("hidden");
    if (reason.length < 3) {
      if (errEl) {
        errEl.textContent = tr("buyerCancelMinLenErr");
        errEl.classList.remove("hidden");
      }
      if (input) input.focus();
      return;
    }

    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = tr("buyerCancelBusyBtn");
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
        throw new Error(data.message || tr("buyerCancelFailedErr"));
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
        errEl.textContent = (err && err.message) || tr("buyerCancelFailedErr");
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
          if (noticeEl && String(currentOrderData.status || "").toUpperCase() === "CANCELLED") {
            noticeEl.textContent = tr("refundLoggedNotice");
            noticeEl.classList.remove("hidden");
          }
          if (expBadge && String(currentOrderData.status || "").toUpperCase() === "CANCELLED") {
            expBadge.textContent = tr("badgeCancelRefundRequested");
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
          errEl.textContent = tr("exchangeForfeitRequiredErr");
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
      btn.textContent = tr("processingLabel");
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
        throw new Error(data.message || tr("exchangeFailedErr"));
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
          item_name: tr("bundleItemsCount", { count: childPayloads.length }),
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
        errEl.textContent = (err && err.message) || tr("exchangeFailedErr");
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
    selectLanguageManual,
    setThemePreference,
    toggleQuickTheme,
    toggleCompareDropdown,
    selectCompareItem,
    toggleCatalogSortDropdown,
    selectCatalogSort,
    setCatalogCategory,
    jumpToLimitedCatalog,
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
    dismissPrefilledVoucher,
    openGamertagConfirmModal,
    closeGamertagConfirmModal,
    confirmAndCreateQrisOrder,
    createQrisOrder,
    resumeConflictActiveOrder,
    replaceConflictActiveOrder,
    checkExpiredOrderPayment,
    setStoreMode,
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
    initNavSpyModule((fn) => {
      refreshNavSpyOffsets = fn;
    });
  }

  // =========================================================================
  // INITIALIZATION & EVENT WIRING
  // =========================================================================
  let bootstrapInFlight = false;
  let startupRecoveryBound = false;
  let lastAutoRecoveryAt = 0;

  function bindStartupAutoRecovery() {
    if (startupRecoveryBound) return;
    startupRecoveryBound = true;
    const maybeRecover = () => {
      if (document.hidden || bootstrapInFlight) return;
      const now = Date.now();
      if (now - lastAutoRecoveryAt < 6000) return;
      if (storefrontConfigState === "error") {
        lastAutoRecoveryAt = now;
        void bootstrapStorefront();
      } else if (catalogLoadState === "error" && storefrontConfigState === "ready") {
        lastAutoRecoveryAt = now;
        void hydrateFromBackend();
      }
    };
    window.addEventListener("online", maybeRecover);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) maybeRecover();
    });
  }

  async function bootstrapStorefront() {
    bindStartupAutoRecovery();
    if (bootstrapInFlight) return;
    bootstrapInFlight = true;

    try {
      if (catalogItems.length === 0) {
        catalogLoadState = "loading";
      }
      renderCatalog();

      let savedRegionCode = "";
      let savedLang = "";
      try {
        savedRegionCode = (localStorage.getItem(REGION_PREF_STORAGE_KEY) || "").trim().toUpperCase();
        savedLang = (localStorage.getItem(LANG_PREF_STORAGE_KEY) || "").trim().toLowerCase();
      } catch {}
      const hasSavedRegion = Boolean(savedRegionCode);
      const initialDl = parseStorefrontDeepLink(window.location.search);
      const initialVoucher = !initialDl.hasOrderParam
        ? initialDl.voucher || loadSessionVoucherCode()
        : "";

      // Fire independent startup requests in parallel to eliminate the serial waterfall
      const configPromise = fetch("/api/pricing/config", { signal: AbortSignal.timeout(8500) }).catch(() => null);
      const geoPromise = hasSavedRegion
        ? Promise.resolve(null)
        : fetch("/api/geo", { signal: AbortSignal.timeout(3000) }).catch(() => null);
      const statsPromise = fetch("/api/stats/public", { signal: AbortSignal.timeout(8500) }).catch(() => null);
      const themeConfigPromise = fetch("/api/theme/config", { signal: AbortSignal.timeout(5000) }).catch(() => null);

      // Speculatively prefetch IDR catalog & banners for default/ID visitors (reused if region resolves to IDR)
      let prefetchedCatalogPromise = null;
      let prefetchedCatalogCurrency = "";
      let prefetchedBannersPromise = null;
      let prefetchedBannersCurrency = "";
      if ((!hasSavedRegion || savedRegionCode === "ID") && activeStoreMode === "hive") {
        const catParams = new URLSearchParams({ currency: "IDR" });
        if (initialVoucher) catParams.set("voucher", initialVoucher);
        prefetchedCatalogCurrency = "IDR";
        prefetchedCatalogPromise = fetch(`/api/catalog?${catParams.toString()}`, {
          signal: AbortSignal.timeout(9000),
        }).catch(() => null);
        prefetchedBannersCurrency = "IDR";
        prefetchedBannersPromise = fetch("/api/banners?currency=IDR", {
          signal: AbortSignal.timeout(8500),
        }).catch(() => null);
      }

      if (savedLang && savedLang !== "id" && window.ZWUSH_I18N && typeof window.ZWUSH_I18N.ensureLanguage === "function") {
        void window.ZWUSH_I18N.ensureLanguage(savedLang);
      }

      const ok = await loadStorefrontConfigFromCore(configPromise);
      if (!ok) return;
      void loadServerThemeConfig(themeConfigPromise);

      await detectBuyerCountryOnLoad(geoPromise);
      if (initialVoucher) {
        pendingPrefillVoucherCode = initialVoucher;
        renderVoucherPrefillBar();
      }

      await Promise.all([
        ensureActiveLangLoaded(),
        hydrateFromBackend({
          prefetchedStatsPromise: statsPromise,
          prefetchedCatalogPromise,
          prefetchedCatalogCurrency,
          prefetchedCatalogVoucher: initialVoucher,
          prefetchedBannersPromise,
          prefetchedBannersCurrency,
        }),
        resumeOrderIfAvailable(),
      ]);

      // Ensure dynamically hydrated widgets (banners, Event Sale, stats, title) use the loaded non-ID locale
      if (activeLang !== "id") {
        applyRegionLocalization();
      }
    } finally {
      bootstrapInFlight = false;
    }

    renderActiveOrderBar();
    const checkoutEl = document.getElementById("checkoutModal");
    const checkoutOpen = Boolean(
      checkoutEl && (checkoutEl.dataset.modalActive === "1" || !checkoutEl.classList.contains("hidden"))
    );
    if (!checkoutOpen) {
      await applyInitialUrlDeepLinks();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    initThemeSystem();
    seasonalThemeEngine.init();
    initModalFocusTrap();
    initDelegatedActions({
      triggerPromoBannerAction: (arg) => triggerPromoBannerAction(Number(arg)),
      goToPromoSlide: (arg) => goToPromoSlide(Number(arg), true),
      stepHiveSaleShowcase: (arg) => stepHiveSaleShowcase(Number(arg)),
      setStoreMode: (arg) => setStoreMode(arg),
      switchToSuggestedMode: (arg) => switchToSuggestedMode(arg),
      bootstrapStorefront: () => void bootstrapStorefront(),
      hydrateFromBackend: () => void hydrateFromBackend(),
      selectRegionManual: (arg) => selectRegionManual(arg),
      selectLanguageManual: (arg) => selectLanguageManual(arg),
      selectCompareItem: (arg) => selectCompareItem(arg),
      selectCatalogSort: (arg) => selectCatalogSort(arg),
      setCatalogCategory: (arg) => setCatalogCategory(arg),
      jumpToLimitedCatalog: () => jumpToLimitedCatalog(),
      clearCatalogSearch: () => clearCatalogSearch(),
      openCheckoutModal: (arg) => openCheckoutModal(arg),
      goToCatalogPage: (arg) => goToCatalogPage(Number(arg)),
      selectModalItem: (arg) => selectModalItem(arg),
      openBundleChildRecovery: (arg) => openBundleChildRecovery(arg),
      openHistoryOrderDetail: (arg) => openHistoryOrderDetail(arg),
      copyHistoryOrderReceipt: (arg) => copyHistoryOrderReceipt(arg),
      resumeFromHistory: (arg) => resumeFromHistory(arg),
      onHistoryRefundWaClick: (arg) => onHistoryRefundWaClick(arg),
      clearBundleSelections: () => clearBundleSelections(),
      removeBundleItemByIndex: (arg) => removeBundleItemByIndex(Number(arg)),
      clearExchangeItemSearch: () => clearExchangeItemSearch(),
      setExchangeSubMode: (arg) => setExchangeSubMode(arg),
      selectExchangeOption: (arg) => selectExchangeOption(Number(arg)),
      toggleBundleExchangeOption: (arg) => toggleBundleExchangeOption(Number(arg)),
      loadMoreExchangeItems: () => loadMoreExchangeItems(),
    });
    mountLogos();
    loadSavedGamertag();
    void bootstrapStorefront();
    presenceTracker.init();
    initNavbarScrollAndSpy();
    initScrollReveal();
    setInterval(rotateLiveFeed, 4500);

    const bindEnterKey = (el, handler, options) => {
      if (!el) return;
      const allowShiftNewline = Boolean(options && options.allowShiftNewline);
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
        if (allowShiftNewline && e.shiftKey) return;
        e.preventDefault();
        handler(e);
      });
    };

    const gtSetupInput = document.getElementById("gtSetupInput");
    bindEnterKey(gtSetupInput, saveInitialGamertag);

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
          const q = catalogSearchQuery.trim();
          presenceTracker.report({
            stage: "browsing",
            section: "catalog",
            action: q ? "searching" : "viewing_catalog",
            detail: q,
          });
        }, 120);
      });
      bindEnterKey(catalogSearch, () => {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        catalogSearchQuery = catalogSearch.value;
        currentCatalogPage = 1;
        renderCatalog();
        catalogSearch.blur();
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
      bindEnterKey(modalPickerSearch, () => {
        if (modalPickerDebounceTimer) clearTimeout(modalPickerDebounceTimer);
        renderModalPickerList(modalPickerSearch.value);
        const firstBtn = document.querySelector("#modalPickerList button");
        if (firstBtn) firstBtn.click();
      });
    }

    const submitCheckoutIfReady = () => {
      if (!document.getElementById("createQrisOrderBtn")?.disabled) {
        openGamertagConfirmModal();
      }
    };

    const modalGamertag = document.getElementById("modalGamertag");
    if (modalGamertag) {
      modalGamertag.addEventListener("input", () => {
        updateCheckoutGiftModeHint();
        updateModalPriceSummary();
        presenceTracker.report({});
      });
      bindEnterKey(modalGamertag, submitCheckoutIfReady);
    }

    const modalWhatsappInput = document.getElementById("modalWhatsappInput");
    bindEnterKey(modalWhatsappInput, submitCheckoutIfReady);

    const modalSaveInfoCheckbox = document.getElementById("modalSaveInfoCheckbox");
    if (modalSaveInfoCheckbox) {
      modalSaveInfoCheckbox.addEventListener("change", () => {
        rememberCheckoutInfo = Boolean(modalSaveInfoCheckbox.checked);
        try {
          if (rememberCheckoutInfo) {
            localStorage.removeItem(SAVE_CHECKOUT_INFO_STORAGE_KEY);
          } else {
            localStorage.setItem(SAVE_CHECKOUT_INFO_STORAGE_KEY, "0");
          }
        } catch {}
      });
    }

    const modalVoucherInput = document.getElementById("modalVoucherInput");
    bindEnterKey(modalVoucherInput, () => {
      if (modalVoucherInput.value.trim()) {
        applyVoucherCode();
      } else {
        submitCheckoutIfReady();
      }
    });

    const retryGamertagInput = document.getElementById("retryGamertagInput");
    bindEnterKey(retryGamertagInput, () => {
      if (!document.getElementById("retryGamertagSubmitBtn")?.disabled) {
        submitRetryGamertag();
      }
    });

    const exchangeItemSearch = document.getElementById("exchangeItemSearch");
    bindEnterKey(exchangeItemSearch, () => {
      if (exchangeSearchDebounceTimer) clearTimeout(exchangeSearchDebounceTimer);
      renderExchangeItemList();
      exchangeItemSearch.blur();
    });

    const buyerCancelReasonInput = document.getElementById("buyerCancelReasonInput");
    bindEnterKey(
      buyerCancelReasonInput,
      () => {
        if (!document.getElementById("buyerCancelConfirmBtn")?.disabled) {
          submitBuyerPaidCancel();
        }
      },
      { allowShiftNewline: true }
    );

    const closeHistBtn = document.getElementById("closeHistoryModal");
    const searchHistBtn = document.getElementById("searchHistoryBtn");
    const histQueryInput = document.getElementById("historyQueryInput");

    if (closeHistBtn) closeHistBtn.addEventListener("click", closeHistoryModal);
    if (searchHistBtn) searchHistBtn.addEventListener("click", lookupOrderHistory);
    bindEnterKey(histQueryInput, lookupOrderHistory);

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
