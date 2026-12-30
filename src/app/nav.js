export function initNavbarScrollAndSpy(onRefreshReady) {
  const header = document.getElementById("siteHeader");
  const pill = document.getElementById("navGlassPill");
  const mobileDrawer = document.getElementById("mobileNavDrawer");
  const sections = [
    { sectionEl: document.getElementById("cara-pesan"), linkId: "navLinkSteps", linkEl: document.getElementById("navLinkSteps"), top: 0 },
    { sectionEl: document.getElementById("perbandingan"), linkId: "navLinkCompare", linkEl: document.getElementById("navLinkCompare"), top: 0 },
    { sectionEl: document.getElementById("katalog"), linkId: "navLinkCatalog", linkEl: document.getElementById("navLinkCatalog"), top: 0 },
  ];

  let stickyOffsetPx = 96;

  const syncStickyHeaderOffset = () => {
    if (!header) return;
    let totalHeight = 0;
    const style = window.getComputedStyle(header);
    totalHeight += (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    for (const child of header.children) {
      if (child === mobileDrawer) continue;
      if (child.classList.contains("hidden")) continue;
      const rect = child.getBoundingClientRect();
      if (rect.height <= 0) continue;
      const cs = window.getComputedStyle(child);
      totalHeight += rect.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    }
    stickyOffsetPx = Math.max(76, Math.ceil(totalHeight + 14));
    document.documentElement.style.setProperty("--zw-sticky-offset", `${stickyOffsetPx}px`);
  };

  const recomputeOffsets = () => {
    syncStickyHeaderOffset();
    if (window.innerWidth < 1024) return;
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];
      if (s.sectionEl) s.top = s.sectionEl.offsetTop;
    }
  };
  if (typeof onRefreshReady === "function") {
    onRefreshReady(() => requestAnimationFrame(recomputeOffsets));
  }

  let ticking = false;
  let lastScrolled = null;
  let lastActiveLinkId = null;

  const updateNav = () => {
    ticking = false;
    const y = window.scrollY || window.pageYOffset || 0;
    const scrolled = y > 16;
    if (scrolled !== lastScrolled) {
      lastScrolled = scrolled;
      if (pill) pill.classList.toggle("is-scrolled", scrolled);
      if (header) header.classList.toggle("is-scrolled", scrolled);
    }

    if (window.innerWidth < 1024) return;

    let activeLinkId = "";
    const marker = y + stickyOffsetPx + 24;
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

  if (header && typeof ResizeObserver === "function") {
    const headerRo = new ResizeObserver(() => {
      syncStickyHeaderOffset();
    });
    headerRo.observe(header);
  }

  let resizeTimer = null;
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener(
    "resize",
    () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => requestAnimationFrame(recomputeOffsets), 150);
    },
    { passive: true }
  );
  requestAnimationFrame(() => {
    recomputeOffsets();
    updateNav();
  });
}

export function initScrollReveal() {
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
