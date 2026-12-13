export function initDelegatedActions(actionHandlers) {
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (!action) return;
    const handler = actionHandlers[action];
    if (typeof handler !== "function") return;
    const arg = target.getAttribute("data-arg");
    const arg2 = target.getAttribute("data-arg2");
    handler(arg, arg2, target, event);
  });
}
