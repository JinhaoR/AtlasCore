"use strict";
(() => {
  // src/ui/dom.ts
  function setProperty(node, key, value) {
    if (node[key] !== value) node[key] = value;
  }
  function setAttribute(node, name, value) {
    if (node.getAttribute(name) === value) return;
    if (value === null) node.removeAttribute(name);
    else node.setAttribute(name, value);
  }

  // src/ui/components/feedback.ts
  function renderInlineFeedback(node, message, tone = null) {
    setAttribute(node, "data-tone", tone);
    setAttribute(node, "role", tone === "error" || tone === "uncertain" ? "alert" : "status");
    setProperty(node, "textContent", message);
  }

  // src/ui/presentation/presentation-storage.ts
  function savePresentation(source, key, value) {
    let storage;
    try {
      storage = typeof source === "function" ? source() : source;
    } catch {
      return "UNCERTAIN";
    }
    let before;
    try {
      before = storage.getItem(key);
    } catch {
    }
    try {
      storage.setItem(key, value);
      return "SAVED";
    } catch {
      try {
        const after = storage.getItem(key);
        if (after === value) return "SAVED";
        return before !== void 0 && after === before ? "FAILED" : "UNCERTAIN";
      } catch {
        return "UNCERTAIN";
      }
    }
  }

  // src/ui/ui-text.ts
  var themeText = {
    unavailable: "Appearance could not be loaded. Celestial is shown.",
    readFailed: "Appearance could not be refreshed. The last verified theme is still shown.",
    failed: "Appearance was not saved. The previous theme is still active.",
    uncertain: "Appearance save could not be verified. The previous theme is still active.",
    otherWindow: "Another window changed the saved appearance. You can retry your unsaved choice."
  };

  // src/ui/theme/theme.ts
  var themeIds = ["parchment", "celestial", "oppenheimer"];
  var themeKey = "atlas-theme-v1";
  function themeId(value) {
    if (value === "oppenheimer") return value;
    return value === "parchment" || value === "light-test" ? "parchment" : "celestial";
  }
  function readTheme(storage) {
    try {
      return { theme: themeId(storage().getItem(themeKey)), available: true };
    } catch {
      return { theme: "celestial", available: false };
    }
  }
  function saveTheme(storage, value) {
    if (!themeIds.some((id) => id === value)) return "FAILED";
    return savePresentation(storage, themeKey, value);
  }
  function initializeTheme(doc, win, storage = () => win.localStorage) {
    const initial = readTheme(storage);
    let saved = initial.theme;
    let draft = null;
    let message = initial.available ? "" : themeText.unavailable;
    let tone = initial.available ? null : "unavailable";
    function apply() {
      if (doc.documentElement.dataset.theme !== saved) doc.documentElement.dataset.theme = saved;
    }
    function controls() {
      const select = doc.getElementById("atlas-theme");
      if (select && select.value !== saved) select.value = saved;
      const status = doc.getElementById("theme-save-status");
      if (status) renderInlineFeedback(status, message, tone);
      const retry = doc.getElementById("theme-retry");
      if (retry) {
        retry.hidden = draft === null;
        if (draft) retry.textContent = "Retry saving " + draft[0].toUpperCase() + draft.slice(1);
      }
    }
    function save() {
      if (draft === null) return;
      const outcome = saveTheme(storage, draft);
      if (outcome === "SAVED") {
        saved = draft;
        draft = null;
        message = "";
        apply();
      } else message = outcome === "FAILED" ? themeText.failed : themeText.uncertain;
      tone = outcome === "SAVED" ? null : outcome === "FAILED" ? "error" : "uncertain";
      controls();
    }
    function change(event) {
      const target = event.target;
      if (target?.id !== "atlas-theme") return;
      const choice = themeIds.find((id) => id === target.value);
      if (!choice) return;
      draft = choice;
      save();
    }
    function click(event) {
      if (event.target?.id === "theme-retry") save();
    }
    function external(event) {
      if (event.key !== themeKey && event.key !== null) return;
      try {
        if (event.storageArea !== storage()) return;
      } catch {
        return;
      }
      const current = readTheme(storage);
      if (!current.available) {
        message = themeText.readFailed;
        tone = "unavailable";
        controls();
        return;
      }
      saved = current.theme;
      if (draft !== null) message = themeText.otherWindow;
      else message = "";
      tone = draft === null ? null : "uncertain";
      apply();
      controls();
    }
    const ready = () => controls();
    const dispose = () => {
      doc.removeEventListener("DOMContentLoaded", ready);
      doc.removeEventListener("change", change);
      doc.removeEventListener("click", click);
      win.removeEventListener("storage", external);
      win.removeEventListener("pagehide", dispose);
    };
    apply();
    controls();
    doc.addEventListener("DOMContentLoaded", ready, { once: true });
    doc.addEventListener("change", change);
    doc.addEventListener("click", click);
    win.addEventListener("storage", external);
    win.addEventListener("pagehide", dispose, { once: true });
    return dispose;
  }

  // src/ui/theme-startup.ts
  initializeTheme(document, window);
})();
//# sourceMappingURL=theme-startup.js.map
