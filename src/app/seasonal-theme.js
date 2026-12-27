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
    topDecor: "",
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
    topDecor:
      '<svg viewBox="0 0 800 28" preserveAspectRatio="none" class="w-full h-7 opacity-90"><path d="M0 4 Q100 22 200 6 T400 8 T600 6 T800 8" stroke="#166534" stroke-width="2.5" fill="none"/><rect x="46" y="11" width="7" height="10" rx="2" fill="#EF4444"/><rect x="118" y="14" width="7" height="10" rx="2" fill="#FECD35"/><rect x="196" y="7" width="7" height="10" rx="2" fill="#38BDF8"/><rect x="278" y="13" width="7" height="10" rx="2" fill="#22C55E"/><rect x="358" y="11" width="7" height="10" rx="2" fill="#EF4444"/><rect x="442" y="10" width="7" height="10" rx="2" fill="#FECD35"/><rect x="524" y="12" width="7" height="10" rx="2" fill="#38BDF8"/><rect x="604" y="7" width="7" height="10" rx="2" fill="#22C55E"/><rect x="688" y="12" width="7" height="10" rx="2" fill="#EF4444"/><rect x="756" y="9" width="7" height="10" rx="2" fill="#FECD35"/></svg>',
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
    topDecor:
      '<div style="height:4px;background:linear-gradient(90deg,transparent,#FDE047 25%,#F97316 55%,#06B6D4 85%,transparent);opacity:0.85;"></div>',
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
    topDecor:
      '<svg viewBox="0 0 800 44" preserveAspectRatio="none" class="w-full h-11 opacity-45"><path d="M0 0 L82 0 M0 0 L68 24 M0 0 L42 40 M0 0 L12 44 M22 0 Q18 14 6 20 M46 0 Q38 22 14 34 M72 0 Q60 28 28 42" stroke="#E9D5FF" stroke-width="1.4" fill="none"/><path d="M800 0 L718 0 M800 0 L732 24 M800 0 L758 40 M800 0 L788 44 M778 0 Q782 14 794 20 M754 0 Q762 22 786 34 M728 0 Q740 28 772 42" stroke="#E9D5FF" stroke-width="1.4" fill="none"/></svg>',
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
    const topDecorEl = document.getElementById("zwushHeroTopDecor");
    if (topDecorEl) topDecorEl.innerHTML = t.topDecor || "";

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
