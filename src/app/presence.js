const SESSION_ID_KEY = "zwush_presence_sid";
const VISITOR_ID_KEY = "zwush_vid";
const HEARTBEAT_MS = 60_000;
const DEBOUNCE_MS = 1100;

function randomHex(byteLen) {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(byteLen);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/gi, "");
}

function getOrCreateSessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const sid = `zw_${randomHex(8).slice(0, 14)}`;
    sessionStorage.setItem(SESSION_ID_KEY, sid);
    return sid;
  } catch {
    return `zw_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }
}

function getOrCreateVisitorId(fallbackId) {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const vid = `v_${randomHex(8).slice(0, 14)}`;
    localStorage.setItem(VISITOR_ID_KEY, vid);
    return vid;
  } catch {
    return fallbackId;
  }
}

function detectDeviceType() {
  try {
    if (window.innerWidth < 768) return "mobile";
    if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) {
      return "mobile";
    }
  } catch {}
  return "desktop";
}

export function createPresenceTracker(getContext) {
  const sessionId = getOrCreateSessionId();
  const visitorId = getOrCreateVisitorId(sessionId);
  const device = detectDeviceType();

  let started = false;
  let heartbeatTimer = null;
  let debounceTimer = null;
  let lastSentAt = 0;
  let lastPayloadSig = "";
  let visibleSection = "hero";

  let activity = {
    stage: "browsing",
    section: "hero",
    action: "viewing_hero",
    detail: "",
    itemName: "",
    orderId: "",
  };

  function buildPayload() {
    const meta = typeof getContext === "function" ? getContext() || {} : {};
    const payload = {
      visitorId,
      sessionId,
      stage: activity.stage || "browsing",
      section: activity.section || visibleSection || "hero",
      action: activity.action || `viewing_${visibleSection || "hero"}`,
      storeMode: meta.storeMode === "minecoins" ? "minecoins" : "hive",
      region: meta.region || "ID",
      currency: meta.currency || "IDR",
      lang: meta.lang || "id",
      device,
    };
    if (activity.detail) payload.detail = String(activity.detail).slice(0, 80);
    if (activity.itemName) payload.itemName = String(activity.itemName).slice(0, 80);
    if (activity.orderId) payload.orderId = String(activity.orderId).slice(0, 32);
    if (meta.gamertag) payload.gamertag = String(meta.gamertag).slice(0, 24);
    if (meta.savedGamertag) payload.savedGamertag = String(meta.savedGamertag).slice(0, 24);
    return payload;
  }

  function sendPing(force = false) {
    if (document.visibilityState !== "visible") return;
    const payload = buildPayload();
    const sig = JSON.stringify(payload);
    const now = Date.now();
    if (!force && sig === lastPayloadSig && now - lastSentAt < HEARTBEAT_MS - 1000) {
      return;
    }
    lastPayloadSig = sig;
    lastSentAt = now;

    fetch("/api/presence/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: sig,
      keepalive: true,
    }).catch(() => {});
  }

  function sendLeaveBeacon() {
    const body = JSON.stringify({ sessionId, leave: true });
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/presence/ping", new Blob([body], { type: "text/plain" }));
        return;
      }
    } catch {}
    fetch("/api/presence/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }

  function schedulePing(delayMs) {
    if (!started) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      sendPing(false);
    }, delayMs);
  }

  function report(patch = {}, options = {}) {
    if (patch.stage !== undefined) activity.stage = patch.stage;
    if (patch.section !== undefined) activity.section = patch.section;
    if (patch.action !== undefined) activity.action = patch.action;
    if (patch.detail !== undefined) activity.detail = patch.detail || "";
    if (patch.itemName !== undefined) activity.itemName = patch.itemName || "";
    if (patch.orderId !== undefined) activity.orderId = patch.orderId || "";
    schedulePing(options.immediate ? 150 : DEBOUNCE_MS);
  }

  function returnToBrowsing() {
    activity = {
      stage: "browsing",
      section: visibleSection || "hero",
      action: `viewing_${visibleSection || "hero"}`,
      detail: "",
      itemName: "",
      orderId: "",
    };
    schedulePing(250);
  }

  function observeSections() {
    if (typeof IntersectionObserver !== "function") return;
    const sectionMap = [
      { id: "top", key: "hero" },
      { id: "cara-pesan", key: "steps" },
      { id: "perbandingan", key: "compare" },
      { id: "promoBannerSection", key: "promo" },
      { id: "katalog", key: "catalog" },
    ];

    const observer = new IntersectionObserver(
      (entries) => {
        let bestKey = "";
        let bestRatio = 0;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.isIntersecting && e.intersectionRatio >= bestRatio) {
            bestRatio = e.intersectionRatio;
            bestKey = e.target.getAttribute("data-presence-section") || "";
          }
        }
        if (bestKey && bestKey !== visibleSection) {
          visibleSection = bestKey;
          if (activity.stage === "browsing") {
            activity.section = bestKey;
            activity.action = `viewing_${bestKey}`;
            if (bestKey !== "catalog") activity.detail = "";
            schedulePing(DEBOUNCE_MS);
          }
        }
      },
      { threshold: [0.18, 0.45] }
    );

    for (let i = 0; i < sectionMap.length; i++) {
      const el = document.getElementById(sectionMap[i].id);
      if (el) {
        el.setAttribute("data-presence-section", sectionMap[i].key);
        observer.observe(el);
      }
    }
  }

  function boot() {
    if (started) return;
    started = true;
    observeSections();
    sendPing(true);

    heartbeatTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        sendPing(true);
      }
    }, HEARTBEAT_MS);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - lastSentAt > 5000) {
        sendPing(true);
      }
    });

    window.addEventListener("pagehide", sendLeaveBeacon);
  }

  function init() {
    if (started) return;
    const startDeferred = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => boot(), { timeout: 2200 });
      } else {
        setTimeout(() => boot(), 1600);
      }
    };
    if (document.readyState === "complete") {
      setTimeout(startDeferred, 400);
    } else {
      window.addEventListener("load", () => setTimeout(startDeferred, 500), { once: true });
    }
  }

  return {
    init,
    report,
    returnToBrowsing,
    getVisitorId: () => visitorId,
  };
}
