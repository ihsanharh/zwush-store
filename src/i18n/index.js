import idDict from "../../public/i18n/id.json";

const SUPPORTED_LANGS = new Set(["id", "en", "zh", "ja", "ko"]);
const I18N_ASSET_VERSION = "20261213a";

const DICTS = { id: idDict };
const pendingLoads = new Map();

function normalizeLang(lang) {
  const clean = String(lang || "").trim().toLowerCase();
  return SUPPORTED_LANGS.has(clean) ? clean : "en";
}

function isLoaded(lang) {
  const clean = normalizeLang(lang);
  return Boolean(DICTS[clean]);
}

async function ensureLanguage(lang) {
  const clean = normalizeLang(lang);
  if (DICTS[clean]) return true;
  if (pendingLoads.has(clean)) {
    return pendingLoads.get(clean);
  }

  const loadPromise = (async () => {
    try {
      const res = await fetch(`./i18n/${encodeURIComponent(clean)}.json?v=${I18N_ASSET_VERSION}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && typeof data === "object") {
        DICTS[clean] = data;
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      pendingLoads.delete(clean);
    }
  })();

  pendingLoads.set(clean, loadPromise);
  return loadPromise;
}

function t(lang, key, params) {
  const l = normalizeLang(lang);
  let str = DICTS[l] ? DICTS[l][key] : undefined;
  if (str === undefined && DICTS.en) str = DICTS.en[key];
  if (str === undefined && DICTS.id) str = DICTS.id[key];
  if (str === undefined) return key;
  if (params && typeof params === "object") {
    return String(str).replace(/\{(\w+)\}/g, (_m, k) =>
      params[k] !== undefined && params[k] !== null ? String(params[k]) : ""
    );
  }
  return str;
}

function formatRelativeTime(iso, lang) {
  const labels = {
    id: { justNow: "baru saja", s: " detik lalu", m: " menit lalu", h: " jam lalu", d: " hari lalu" },
    en: { justNow: "just now", s: "s ago", m: "m ago", h: "h ago", d: "d ago" },
    zh: { justNow: "刚刚", s: " 秒前", m: " 分钟前", h: " 小时前", d: " 天前" },
    ja: { justNow: "たった今", s: "秒前", m: "分前", h: "時間前", d: "日前" },
    ko: { justNow: "방금 전", s: "초 전", m: "분 전", h: "시간 전", d: "일 전" },
  };
  const l = labels[lang] || labels.en;
  if (!iso) return l.justNow;
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return diffSec + l.s;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins + l.m;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + l.h;
  return Math.floor(hrs / 24) + l.d;
}

window.ZWUSH_I18N = { DICTS, t, formatRelativeTime, ensureLanguage, isLoaded };
