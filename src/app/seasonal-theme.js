/**
 * Server-driven adaptive seasonal theme & ultra-lightweight voxel particle engine
 * for zwush.store. Supports: default, christmas (Natal), summer, halloween.
 * Automatically scales canvas buffer & FPS across 3 tiers (high / mid / low)
 * with a live FPS watchdog so 1GB RAM / older mobile devices remain smooth.
 */
export const ZWUSH_EVENT_THEMES = {
  default: {
    sym: "",
    particleKind: "voxel",
    cubeeProp: "",
    skyProps: "",
    islandProps: "",
    navInner: "",
    heroOuterTop: "",
    topDecor: "",
    saleOuterTop: "",
    saleInner: "",
  },
  christmas: {
    sym: "❄",
    particleKind: "christmas",
    cubeeProp:
      '<polygon points="274,82 308,52 338,82" fill="#DC2626" stroke="#0F172A" stroke-width="3"/><rect x="270" y="78" width="72" height="9" rx="4" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5"/><circle cx="308" cy="50" r="6" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5"/><rect x="276" y="132" width="62" height="7" rx="2" fill="#DC2626" stroke="#0F172A" stroke-width="2"/><rect x="288" y="132" width="12" height="13" rx="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>',
    skyProps:
      '<rect x="196" y="22" width="6" height="6" fill="#E0F2FE" opacity="0.75"/><rect x="242" y="42" width="4" height="4" fill="#BAE6FD" opacity="0.7"/><rect x="112" y="34" width="5" height="5" fill="#FFFFFF" opacity="0.65"/>',
    islandProps:
      '<rect x="156" y="99" width="98" height="6" rx="2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/><rect x="142" y="156" width="14" height="20" fill="#78350F" stroke="#0F172A" stroke-width="2.5"/><polygon points="124,160 149,130 174,160" fill="#15803D" stroke="#0F172A" stroke-width="2.5"/><polygon points="129,142 149,116 169,142" fill="#16A34A" stroke="#0F172A" stroke-width="2.5"/><rect x="145" y="108" width="8" height="8" fill="#FECD35" stroke="#0F172A" stroke-width="2"/><rect x="139" y="148" width="5" height="5" fill="#EF4444"/><rect x="155" y="136" width="5" height="5" fill="#38BDF8"/><rect x="152" y="150" width="5" height="5" fill="#FECD35"/>',
    navInner: "",
    heroOuterTop: '<div class="zwush-snow-cap-tile"></div>',
    topDecor:
      '<svg class="pointer-events-none absolute top-0 left-0 right-0 w-full h-14 sm:h-16" viewBox="0 0 1000 64" preserveAspectRatio="none" fill="none">' +
      '<path d="M0,10 Q125,42 250,12 Q375,44 500,12 Q625,44 750,12 Q875,42 1000,10" stroke="var(--zw-garland-wire, #1E293B)" stroke-width="2.5"/>' +
      '<g class="zwush-twinkle-a">' +
      '<circle cx="62" cy="24" r="5" fill="#FDE047"/><circle cx="62" cy="24" r="11" fill="#FDE047" opacity="0.22"/>' +
      '<circle cx="312" cy="26" r="5" fill="#38BDF8"/><circle cx="312" cy="26" r="11" fill="#38BDF8" opacity="0.24"/>' +
      '<circle cx="562" cy="26" r="5" fill="#F87171"/><circle cx="562" cy="26" r="11" fill="#F87171" opacity="0.24"/>' +
      '<circle cx="812" cy="25" r="5" fill="#4ADE80"/><circle cx="812" cy="25" r="11" fill="#4ADE80" opacity="0.22"/>' +
      "</g>" +
      '<g class="zwush-twinkle-b">' +
      '<circle cx="188" cy="24" r="5" fill="#F87171"/><circle cx="188" cy="24" r="11" fill="#F87171" opacity="0.24"/>' +
      '<circle cx="438" cy="26" r="5" fill="#FDE047"/><circle cx="438" cy="26" r="11" fill="#FDE047" opacity="0.22"/>' +
      '<circle cx="688" cy="26" r="5" fill="#38BDF8"/><circle cx="688" cy="26" r="11" fill="#38BDF8" opacity="0.24"/>' +
      '<circle cx="938" cy="23" r="5" fill="#FDE047"/><circle cx="938" cy="23" r="11" fill="#FDE047" opacity="0.22"/>' +
      "</g></svg>" +
      '<svg class="pointer-events-none absolute bottom-4 right-5 w-16 h-16 opacity-25" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#BAE6FD"/><rect x="4" y="22" width="40" height="4" fill="#BAE6FD"/>' +
      '<rect x="11" y="11" width="5" height="5" fill="#E0F2FE"/><rect x="32" y="32" width="5" height="5" fill="#E0F2FE"/>' +
      '<rect x="32" y="11" width="5" height="5" fill="#E0F2FE"/><rect x="11" y="32" width="5" height="5" fill="#E0F2FE"/>' +
      "</svg>" +
      '<svg class="pointer-events-none absolute bottom-4 left-5 w-11 h-11 opacity-20" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#BAE6FD"/><rect x="4" y="22" width="40" height="4" fill="#BAE6FD"/>' +
      "</svg>",
    saleOuterTop: '<div class="zwush-snow-cap-tile zwush-snow-cap-sale"></div>',
    saleInner:
      '<svg class="pointer-events-none absolute top-2 right-3 w-12 h-12 opacity-20" viewBox="0 0 48 48" fill="none">' +
      '<rect x="22" y="4" width="4" height="40" fill="#BAE6FD"/><rect x="4" y="22" width="40" height="4" fill="#BAE6FD"/>' +
      '<rect x="12" y="12" width="4" height="4" fill="#E0F2FE"/><rect x="32" y="32" width="4" height="4" fill="#E0F2FE"/>' +
      "</svg>",
  },
  summer: {
    sym: "☀",
    particleKind: "summer",
    cubeeProp:
      '<rect x="277" y="99" width="15" height="10" rx="1" fill="#0F172A"/><rect x="295" y="99" width="15" height="10" rx="1" fill="#0F172A"/><rect x="292" y="102" width="3" height="3" fill="#0F172A"/><rect x="279" y="101" width="6" height="3" fill="#38BDF8"/><rect x="297" y="101" width="6" height="3" fill="#38BDF8"/>',
    skyProps:
      '<rect x="352" y="14" width="38" height="38" rx="4" fill="#FECD35" stroke="#F59E0B" stroke-width="3"/><rect x="358" y="20" width="26" height="26" rx="2" fill="#FEF08A"/><rect x="368" y="2" width="6" height="8" fill="#FDE047"/><rect x="368" y="56" width="6" height="8" fill="#FDE047"/><rect x="340" y="30" width="8" height="6" fill="#FDE047"/><rect x="394" y="30" width="8" height="6" fill="#FDE047"/>',
    islandProps:
      '<rect x="142" y="122" width="12" height="54" fill="#92400E" stroke="#0F172A" stroke-width="2.5"/><rect x="144" y="132" width="8" height="3" fill="#78350F"/><rect x="144" y="148" width="8" height="3" fill="#78350F"/><rect x="116" y="112" width="34" height="12" rx="2" fill="#16A34A" stroke="#0F172A" stroke-width="2.5"/><rect x="146" y="110" width="34" height="12" rx="2" fill="#22C55E" stroke="#0F172A" stroke-width="2.5"/><rect x="128" y="102" width="36" height="10" rx="2" fill="#4ADE80" stroke="#0F172A" stroke-width="2.5"/><rect x="256" y="158" width="22" height="18" rx="3" fill="#06B6D4" stroke="#0F172A" stroke-width="2.5"/><rect x="258" y="158" width="18" height="6" fill="#F97316"/>',
    navInner:
      '<svg class="pointer-events-none absolute right-0 top-0 h-full w-32 opacity-30" viewBox="0 0 128 56" fill="none">' +
      '<rect x="86" y="0" width="42" height="12" fill="#16A34A"/><rect x="98" y="12" width="30" height="10" fill="#22C55E"/>' +
      '<rect x="74" y="8" width="24" height="8" fill="#4ADE80"/>' +
      "</svg>",
    heroOuterTop: "",
    topDecor:
      '<svg class="pointer-events-none absolute top-0 right-0 w-72 h-64 opacity-35" viewBox="0 0 288 256" fill="none">' +
      '<polygon points="288,0 200,0 70,256 150,256" fill="url(#zwushSunRay)"/>' +
      '<polygon points="288,0 288,75 180,256 245,256" fill="url(#zwushSunRay)"/>' +
      '<defs><linearGradient id="zwushSunRay" x1="288" y1="0" x2="120" y2="256" gradientUnits="userSpaceOnUse">' +
      '<stop stop-color="#FEF08A" stop-opacity="0.75"/><stop offset="1" stop-color="#FEF08A" stop-opacity="0"/>' +
      "</linearGradient></defs></svg>" +
      '<svg class="pointer-events-none absolute top-0 left-0 w-28 sm:w-36 h-24 sm:h-28" viewBox="0 0 144 112" fill="none">' +
      '<path d="M0,0 H76 V16 H52 V28 H28 V44 H12 V64 H0 Z" fill="#15803D"/>' +
      '<path d="M0,0 H62 V12 H38 V24 H18 V40 H0 Z" fill="#22C55E"/>' +
      '<path d="M0,0 H34 V10 H16 V22 H0 Z" fill="#4ADE80"/>' +
      '<rect x="52" y="16" width="16" height="8" fill="#16A34A"/>' +
      '<rect x="28" y="28" width="18" height="8" fill="#16A34A"/>' +
      "</svg>" +
      '<svg class="pointer-events-none absolute top-0 right-0 w-28 sm:w-36 h-24 sm:h-28" viewBox="0 0 144 112" fill="none">' +
      '<path d="M144,0 H68 V16 H92 V28 H116 V44 H132 V64 H144 Z" fill="#15803D"/>' +
      '<path d="M144,0 H82 V12 H106 V24 H126 V40 H144 Z" fill="#22C55E"/>' +
      '<path d="M144,0 H110 V10 H128 V22 H144 Z" fill="#4ADE80"/>' +
      '<rect x="92" y="22" width="18" height="18" rx="2" fill="#FDE047" opacity="0.9"/>' +
      "</svg>" +
      '<div class="zwush-summer-wave-tile"></div>',
    saleOuterTop: "",
    saleInner:
      '<svg class="pointer-events-none absolute top-0 left-0 right-0 w-full h-6 opacity-90" viewBox="0 0 1000 24" preserveAspectRatio="none" fill="none">' +
      '<line x1="0" y1="2" x2="1000" y2="2" stroke="#FDE68A" stroke-width="2" opacity="0.5"/>' +
      '<polygon points="20,2 56,2 38,16" fill="#F59E0B"/>' +
      '<polygon points="76,2 112,2 94,16" fill="#06B6D4"/>' +
      '<polygon points="132,2 168,2 150,16" fill="#FDE047"/>' +
      '<polygon points="188,2 224,2 206,16" fill="#FB7185"/>' +
      '<polygon points="244,2 280,2 262,16" fill="#10B981"/>' +
      '<polygon points="720,2 756,2 738,16" fill="#10B981"/>' +
      '<polygon points="776,2 812,2 794,16" fill="#FB7185"/>' +
      '<polygon points="832,2 868,2 850,16" fill="#FDE047"/>' +
      '<polygon points="888,2 924,2 906,16" fill="#06B6D4"/>' +
      '<polygon points="944,2 980,2 962,16" fill="#F59E0B"/>' +
      "</svg>",
  },
  halloween: {
    sym: "🎃",
    particleKind: "halloween",
    cubeeProp:
      '<polygon points="274,82 308,44 338,82" fill="#581C87" stroke="#0F172A" stroke-width="3"/><rect x="266" y="76" width="82" height="9" rx="3" fill="#7E22CE" stroke="#0F172A" stroke-width="2.5"/><rect x="284" y="70" width="44" height="6" fill="#F97316"/><rect x="302" y="69" width="8" height="8" fill="#FECD35" stroke="#0F172A" stroke-width="1.5"/>',
    skyProps:
      '<rect x="346" y="16" width="42" height="42" rx="6" fill="#FEF3C7" stroke="#F59E0B" stroke-width="3"/><rect x="356" y="24" width="10" height="10" fill="#FDE68A"/><rect x="372" y="38" width="8" height="8" fill="#FDE68A"/><path d="M188 32 h6 v-4 h4 v4 h6 v4 h-4 v4 h-4 v-4 h-4 v4 h-4 v-4 h-4 v-4 h4 z" fill="#0F172A" opacity="0.85"/><path d="M236 52 h5 v-3 h3 v3 h5 v3 h-3 v3 h-3 v-3 h-3 v3 h-3 v-3 h-3 v-3 h2 z" fill="#0F172A" opacity="0.75"/>',
    islandProps:
      '<rect x="252" y="144" width="34" height="32" rx="4" fill="#F97316" stroke="#0F172A" stroke-width="3"/><rect x="265" y="136" width="8" height="10" fill="#15803D" stroke="#0F172A" stroke-width="2.5"/><rect x="258" y="153" width="7" height="6" fill="#FEF08A"/><rect x="273" y="153" width="7" height="6" fill="#FEF08A"/><rect x="260" y="164" width="18" height="5" fill="#FEF08A"/><rect x="264" y="164" width="3" height="2" fill="#F97316"/><rect x="271" y="164" width="3" height="2" fill="#F97316"/><rect x="138" y="158" width="18" height="18" rx="3" fill="#EA580C" stroke="#0F172A" stroke-width="2.5"/><rect x="142" y="164" width="4" height="4" fill="#FEF08A"/><rect x="149" y="164" width="4" height="4" fill="#FEF08A"/>',
    navInner:
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 left-0 w-16 h-14 opacity-35" viewBox="0 0 64 56" fill="none">' +
      '<path d="M0,0 L64,0 M0,0 L0,56 M0,0 L48,48 M0,0 L56,22 M0,0 L22,52" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M18,0 Q16,16 0,18 M36,0 Q32,32 0,36" stroke="currentColor" stroke-width="1.3" fill="none"/>' +
      "</svg>",
    heroOuterTop: "",
    topDecor:
      '<svg class="pointer-events-none absolute top-3 right-6 sm:right-8 w-28 sm:w-36 h-28 sm:h-36 opacity-75" viewBox="0 0 144 144" fill="none">' +
      '<circle cx="92" cy="48" r="40" fill="#F97316" opacity="0.16"/>' +
      '<rect x="68" y="24" width="48" height="48" rx="6" fill="#FDBA74" opacity="0.88"/>' +
      '<rect x="76" y="34" width="10" height="8" fill="#FB923C" opacity="0.5"/>' +
      '<rect x="96" y="50" width="12" height="10" fill="#FB923C" opacity="0.45"/>' +
      '<path d="M16,44 h6 v4 h4 v-4 h6 v8 h-4 v4 h-8 v-4 h-4 Z" fill="#18181B"/>' +
      '<path d="M44,24 h4 v3 h4 v-3 h4 v6 h-3 v3 h-6 v-3 h-3 Z" fill="#18181B"/>' +
      "</svg>" +
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 left-0 w-24 sm:w-32 h-24 sm:h-32 opacity-45" viewBox="0 0 128 128" fill="none">' +
      '<path d="M0,0 L128,0 M0,0 L0,128 M0,0 L96,96 M0,0 L118,46 M0,0 L46,118" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M26,0 Q24,24 0,26 M54,0 Q48,48 0,54 M84,0 Q72,72 0,84 M114,0 Q96,96 0,114" stroke="currentColor" stroke-width="1.5" fill="none"/>' +
      "</svg>" +
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 right-0 w-24 sm:w-28 h-24 sm:h-28 opacity-40" viewBox="0 0 112 112" fill="none">' +
      '<path d="M112,0 L0,0 M112,0 L112,112 M112,0 L28,84 M112,0 L12,42 M112,0 L70,100" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M88,0 Q90,22 112,24 M62,0 Q68,44 112,50 M34,0 Q46,66 112,78" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      "</svg>" +
      '<svg class="zwush-bob-unit hidden sm:block pointer-events-none absolute top-0 left-24 w-7 h-16" viewBox="0 0 28 64" fill="none">' +
      '<rect x="13" y="0" width="2" height="34" fill="#CBD5E1" opacity="0.7"/>' +
      '<rect x="8" y="34" width="12" height="10" fill="#18181B"/>' +
      '<rect x="10" y="38" width="3" height="3" fill="#F97316"/><rect x="15" y="38" width="3" height="3" fill="#F97316"/>' +
      '<rect x="4" y="35" width="4" height="2" fill="#18181B"/><rect x="20" y="35" width="4" height="2" fill="#18181B"/>' +
      '<rect x="4" y="40" width="4" height="2" fill="#18181B"/><rect x="20" y="40" width="4" height="2" fill="#18181B"/>' +
      "</svg>" +
      '<div class="zwush-halloween-fence-tile"></div>',
    saleOuterTop: "",
    saleInner:
      '<svg class="zwush-cobweb-art pointer-events-none absolute top-0 right-0 w-24 h-24 opacity-35" viewBox="0 0 96 96" fill="none">' +
      '<path d="M96,0 L0,0 M96,0 L96,96 M96,0 L24,72 M96,0 L10,36" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M72,0 Q74,22 96,24 M46,0 Q52,44 96,50" stroke="currentColor" stroke-width="1.4" fill="none"/>' +
      "</svg>" +
      '<svg class="pointer-events-none absolute bottom-2 right-3 w-10 h-10 opacity-45" viewBox="0 0 40 40" fill="none">' +
      '<rect x="6" y="10" width="28" height="24" rx="3" fill="#EA580C"/>' +
      '<rect x="17" y="4" width="6" height="6" fill="#15803D"/>' +
      '<rect x="11" y="17" width="6" height="5" fill="#FEF08A"/><rect x="23" y="17" width="6" height="5" fill="#FEF08A"/>' +
      '<rect x="12" y="26" width="16" height="4" fill="#FEF08A"/>' +
      "</svg>",
  },
};

const TIER_SPECS = {
  high: { scale: 1, fps: 36, richCount: 30, otherCount: 16 },
  mid: { scale: 0.75, fps: 24, richCount: 18, otherCount: 10 },
  low: { scale: 0.5, fps: 18, richCount: 12, otherCount: 7 },
};

function detectInitialPerfTier() {
  try {
    const mem = Number(navigator.deviceMemory) || 0;
    const cores = Number(navigator.hardwareConcurrency) || 0;
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    const isTouch = typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
    const isSmall = window.innerWidth <= 767;
    if (saveData || (mem > 0 && mem <= 2) || (cores > 0 && cores <= 2)) return "low";
    if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4) || (isTouch && isSmall)) return "mid";
    return "high";
  } catch {
    return "mid";
  }
}

export function createSeasonalThemeEngine() {
  let perfTier = detectInitialPerfTier();
  let currentEvent = "default";
  let fxEnabled = true;
  let particles = [];
  let rafId = null;
  let lastDrawTs = 0;
  let slowFrameStreak = 0;
  let scrollPaused = false;
  let scrollResumeTimer = null;
  let resizeTimer = null;
  let initialized = false;

  function applyPerfAttr() {
    document.documentElement.dataset.perf = perfTier;
    const canvas = document.getElementById("zwushSeasonalCanvas");
    if (canvas) canvas.classList.toggle("is-pixelated", perfTier !== "high");
  }

  function getCanvasCtx() {
    const canvas = document.getElementById("zwushSeasonalCanvas");
    if (!canvas) return null;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;
    return { canvas, ctx };
  }

  function resizeCanvas() {
    const c = getCanvasCtx();
    if (!c) return;
    const scale = TIER_SPECS[perfTier].scale;
    c.canvas.width = Math.max(120, Math.round(window.innerWidth * scale));
    c.canvas.height = Math.max(120, Math.round(window.innerHeight * scale));
  }

  function seedParticles(kind) {
    const c = getCanvasCtx();
    if (!c) return;
    particles = [];
    const spec = TIER_SPECS[perfTier];
    const W = c.canvas.width || 320;
    const H = c.canvas.height || 480;
    const scale = spec.scale;
    const isRich = kind === "christmas" || kind === "halloween";
    const count = isRich ? spec.richCount : spec.otherCount;
    for (let i = 0; i < count; i++) {
      const isSpecial = isRich && i % 6 === 0;
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.max(1.5, (isSpecial ? 6.5 + Math.random() * 3.5 : 2 + Math.random() * 2.8) * scale),
        vx: (Math.random() - 0.5) * (isSpecial ? 0.9 : 0.38) * scale,
        vy: (kind === "christmas" ? 0.55 + Math.random() * 0.95 : -(0.22 + Math.random() * 0.45)) * scale,
        a: 0.28 + Math.random() * 0.48,
        phase: Math.random() * 6.283,
        isSpecial,
      });
    }
  }

  function downgradeTierIfNeeded() {
    if (perfTier === "high") perfTier = "mid";
    else if (perfTier === "mid") perfTier = "low";
    else return;
    slowFrameStreak = 0;
    applyPerfAttr();
    resizeCanvas();
    const theme = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    seedParticles(theme.particleKind || "voxel");
  }

  function animate(ts) {
    if (document.hidden || !fxEnabled) {
      rafId = null;
      return;
    }
    const reduced =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const c0 = getCanvasCtx();
      if (c0) c0.ctx.clearRect(0, 0, c0.canvas.width, c0.canvas.height);
      rafId = null;
      return;
    }

    rafId = requestAnimationFrame(animate);
    if (scrollPaused) return;

    const spec = TIER_SPECS[perfTier];
    const minInterval = 1000 / spec.fps;
    const dt = ts - lastDrawTs;
    if (lastDrawTs && dt < minInterval) return;

    if (lastDrawTs && dt > Math.max(65, minInterval * 2.2)) {
      slowFrameStreak++;
      if (slowFrameStreak >= 12) downgradeTierIfNeeded();
    } else if (slowFrameStreak > 0) {
      slowFrameStreak--;
    }

    const stepFactor = lastDrawTs ? Math.min(2.2, dt / 16.67) : 1;
    lastDrawTs = ts;

    const c = getCanvasCtx();
    if (!c) return;
    const { canvas, ctx } = c;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const theme = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
    const kind = theme.particleKind || "voxel";
    const isLight = document.documentElement.dataset.theme === "light";

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.phase += 0.022 * stepFactor;
      p.x += (p.vx + Math.sin(p.phase) * 0.24 * spec.scale) * stepFactor;
      p.y += p.vy * stepFactor;
      if (p.y > H + 12) {
        p.y = -10;
        p.x = Math.random() * W;
      } else if (p.y < -14) {
        p.y = H + 10;
        p.x = Math.random() * W;
      }
      if (p.x > W + 12) p.x = -10;
      else if (p.x < -12) p.x = W + 10;

      const rx = p.x | 0;
      const ry = p.y | 0;
      const rr = Math.max(1, p.r | 0);

      if (kind === "christmas") {
        if (p.isSpecial) {
          ctx.globalAlpha = isLight ? p.a * 0.5 : p.a * 0.74;
          ctx.fillStyle = isLight ? "#7DD3FC" : "#E0F2FE";
          ctx.fillRect(rx, ry, rr, rr);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(rx + 1, ry + 1, Math.max(1, rr >> 1), Math.max(1, rr >> 1));
        } else {
          ctx.globalAlpha = isLight ? p.a * 0.55 : p.a * 0.85;
          ctx.fillStyle = isLight ? "#38BDF8" : "#F0F9FF";
          ctx.fillRect(rx, ry, rr, rr);
        }
      } else if (kind === "halloween") {
        if (p.isSpecial) {
          ctx.globalAlpha = isLight ? p.a * 0.52 : p.a * 0.78;
          ctx.fillStyle = "#F97316";
          ctx.fillRect(rx, ry, rr, rr);
          ctx.fillStyle = "#FEF08A";
          ctx.fillRect(rx + 1, ry + 1, Math.max(1, rr >> 1), Math.max(1, rr >> 1));
        } else {
          ctx.globalAlpha = isLight ? p.a * 0.45 : p.a * 0.72;
          ctx.fillStyle = i & 1 ? "#A855F7" : "#FB923C";
          ctx.fillRect(rx, ry, rr, rr);
        }
      } else if (kind === "summer") {
        ctx.globalAlpha = isLight ? p.a * 0.45 : p.a * 0.56;
        ctx.fillStyle = i & 1 ? "#F59E0B" : "#06B6D4";
        ctx.fillRect(rx, ry, rr, rr);
      } else {
        ctx.globalAlpha = isLight ? p.a * 0.24 : p.a * 0.34;
        ctx.fillStyle = i & 1 ? "#FECD35" : "#94A3B8";
        ctx.fillRect(rx, ry, rr, rr);
      }
    }
    ctx.globalAlpha = 1;
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    lastDrawTs = 0;
    if (fxEnabled && !document.hidden) {
      rafId = requestAnimationFrame(animate);
    } else {
      const c = getCanvasCtx();
      if (c) c.ctx.clearRect(0, 0, c.canvas.width, c.canvas.height);
    }
  }

  function applyServerThemeConfig(cfg) {
    const safe = cfg && typeof cfg === "object" ? cfg : {};
    let eventKey = String(safe.event || "default").trim().toLowerCase();
    if (eventKey === "winter" || eventKey === "natal") eventKey = "christmas";
    if (eventKey === "spooky" || eventKey === "october") eventKey = "halloween";
    currentEvent = ZWUSH_EVENT_THEMES[eventKey] ? eventKey : "default";
    fxEnabled = safe.fxEnabled !== false;

    const t = ZWUSH_EVENT_THEMES[currentEvent];
    document.documentElement.dataset.event = currentEvent;
    applyPerfAttr();

    if (safe.cssVars && typeof safe.cssVars === "object") {
      Object.entries(safe.cssVars).forEach(([k, v]) => {
        if (/^--ev-[a-z0-9-]+$/i.test(k) && typeof v === "string") {
          document.documentElement.style.setProperty(k, v);
        }
      });
    }

    const symEl = document.getElementById("zwushEventSym");
    if (symEl) {
      const sym = safe.symbol || t.sym || "";
      symEl.textContent = sym;
      symEl.classList.toggle("hidden", !sym);
    }
    const cubeeEl = document.getElementById("zwushCubeeProp");
    if (cubeeEl) cubeeEl.innerHTML = t.cubeeProp || "";
    const skyEl = document.getElementById("zwushDioramaSkyProps");
    if (skyEl) skyEl.innerHTML = t.skyProps || "";
    const islandEl = document.getElementById("zwushDioramaIslandProps");
    if (islandEl) islandEl.innerHTML = t.islandProps || "";
    const navInnerEl = document.getElementById("zwushNavInnerDecor");
    if (navInnerEl) navInnerEl.innerHTML = t.navInner || "";
    const heroOuterTopEl = document.getElementById("zwushHeroOuterTop");
    if (heroOuterTopEl) heroOuterTopEl.innerHTML = t.heroOuterTop || "";
    const topDecorEl = document.getElementById("zwushHeroTopDecor");
    if (topDecorEl) topDecorEl.innerHTML = t.topDecor || "";
    const saleOuterTopEl = document.getElementById("zwushSaleOuterTop");
    if (saleOuterTopEl) saleOuterTopEl.innerHTML = t.saleOuterTop || "";
    const saleInnerEl = document.getElementById("zwushSaleInnerDecor");
    if (saleInnerEl) saleInnerEl.innerHTML = t.saleInner || "";

    resizeCanvas();
    seedParticles(safe.particleKind || t.particleKind || "voxel");
    startLoop();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    applyPerfAttr();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (fxEnabled) {
        startLoop();
      }
    });

    window.addEventListener(
      "scroll",
      () => {
        if (perfTier !== "low") return;
        scrollPaused = true;
        if (scrollResumeTimer) clearTimeout(scrollResumeTimer);
        scrollResumeTimer = setTimeout(() => {
          scrollPaused = false;
        }, 120);
      },
      { passive: true }
    );

    window.addEventListener(
      "resize",
      () => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          resizeCanvas();
          const t = ZWUSH_EVENT_THEMES[currentEvent] || ZWUSH_EVENT_THEMES.default;
          seedParticles(t.particleKind || "voxel");
        }, 200);
      },
      { passive: true }
    );

    applyServerThemeConfig({ event: "default", fxEnabled: true });
  }

  return {
    init,
    applyServerThemeConfig,
  };
}
