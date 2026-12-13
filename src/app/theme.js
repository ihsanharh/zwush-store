export function createThemeController({ storageKey, tr }) {
  let themePreference = "dark";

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
      const nextLabel = resolved === "light" ? tr("themeSwitchToDark") : tr("themeSwitchToLight");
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
    if (meta) meta.setAttribute("content", chromeColor);
    const navMeta = document.querySelector('meta[name="msapplication-navbutton-color"]');
    if (navMeta) navMeta.setAttribute("content", chromeColor);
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
      localStorage.setItem(storageKey, normalized);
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
      saved = localStorage.getItem(storageKey) || "dark";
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

  function getPreference() {
    return themePreference;
  }

  return {
    resolveEffectiveTheme,
    syncQuickThemeButton,
    syncThemeOptionButtons,
    applyTheme,
    setThemePreference,
    toggleQuickTheme,
    initThemeSystem,
    getPreference,
  };
}
