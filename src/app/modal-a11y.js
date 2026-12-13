const MODAL_IDS = [
  "checkoutModal",
  "gamertagSetupModal",
  "gamertagConfirmModal",
  "historyModal",
  "legalModal",
];

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled]):not([tabindex='-1'])",
  "input:not([disabled]):not([type='hidden']):not([tabindex='-1'])",
  "select:not([disabled]):not([tabindex='-1'])",
  "textarea:not([disabled]):not([tabindex='-1'])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

const modalCloseTimers = new Map();
const modalReturnFocus = new Map();
const activeModalStack = [];

function isVisibleFocusable(el) {
  if (!el || typeof el.focus !== "function") return false;
  if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return false;
  return !el.closest(".hidden");
}

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisibleFocusable);
}

export function getTopActiveModalId() {
  for (let i = activeModalStack.length - 1; i >= 0; i--) {
    const id = activeModalStack[i];
    const el = document.getElementById(id);
    if (el && el.dataset.modalActive === "1") return id;
  }
  return null;
}

export function syncBodyScrollLock() {
  const anyModalOpen = MODAL_IDS.some((id) => {
    const el = document.getElementById(id);
    return el && el.dataset.modalActive === "1";
  });
  document.documentElement.classList.toggle("modal-locked", anyModalOpen);
  document.body.classList.toggle("modal-locked", anyModalOpen);
}

export function openAnimatedModal(id, hooks = {}) {
  const modal = document.getElementById(id);
  if (!modal) return;

  const prevTimer = modalCloseTimers.get(id);
  if (prevTimer) {
    clearTimeout(prevTimer);
    modalCloseTimers.delete(id);
  }

  if (modal.dataset.modalActive !== "1") {
    const active = document.activeElement;
    if (active && active instanceof HTMLElement && !modal.contains(active)) {
      modalReturnFocus.set(id, active);
    }
  }

  const stackIdx = activeModalStack.indexOf(id);
  if (stackIdx !== -1) activeModalStack.splice(stackIdx, 1);
  activeModalStack.push(id);

  modal.dataset.modalActive = "1";
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  syncBodyScrollLock();
  if (typeof hooks.onCheckoutToggle === "function" && id === "checkoutModal") {
    hooks.onCheckoutToggle();
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (modal.dataset.modalActive !== "1") return;
      modal.classList.add("is-open");
      if (!modal.contains(document.activeElement)) {
        const focusables = getFocusableElements(modal);
        const panel = modal.querySelector(".zwush-modal-panel") || modal;
        if (focusables.length > 0) {
          focusables[0].focus({ preventScroll: true });
        } else {
          if (!panel.hasAttribute("tabindex")) panel.setAttribute("tabindex", "-1");
          panel.focus({ preventScroll: true });
        }
      }
    });
  });
}

export function closeAnimatedModal(id, hooks = {}) {
  const modal = document.getElementById(id);
  if (!modal) return;
  delete modal.dataset.modalActive;
  modal.classList.remove("is-open");

  const stackIdx = activeModalStack.indexOf(id);
  if (stackIdx !== -1) activeModalStack.splice(stackIdx, 1);

  syncBodyScrollLock();
  if (typeof hooks.onCheckoutToggle === "function" && id === "checkoutModal") {
    hooks.onCheckoutToggle();
  }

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

  const returnEl = modalReturnFocus.get(id);
  modalReturnFocus.delete(id);
  if (returnEl && document.contains(returnEl) && !getTopActiveModalId()) {
    try {
      returnEl.focus({ preventScroll: true });
    } catch {}
  }
}

export function initModalFocusTrap() {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const topId = getTopActiveModalId();
    if (!topId) return;
    const modal = document.getElementById(topId);
    if (!modal) return;
    const focusables = getFocusableElements(modal);
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !modal.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !modal.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  });
}
