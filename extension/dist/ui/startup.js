"use strict";
(() => {
  // src/ui/app/navigation-state.ts
  function atlasPage(value) {
    return ["home", "sites", "settings", "vault", "access"].includes(value) ? value : null;
  }

  // src/ui/startup.ts
  var requested = atlasPage(location.hash.slice(1)) ?? (new URL(location.href).searchParams.get("view") === "access" ? "access" : "home");
  var page = requested;
  document.body.dataset.page = page;
  document.body.dataset.section = page === "vault" ? history.state?.atlasVaultSection === "settings" ? "settings" : "sites" : page;
  document.body.dataset.mode = "control";
})();
//# sourceMappingURL=startup.js.map
