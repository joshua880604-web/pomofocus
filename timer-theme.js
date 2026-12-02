"use strict";

(() => {
  const select = document.querySelector("[data-theme-switch]");
  if (!select) return;

  // Keep the storage key used by existing 25-minute timer installations.
  const storageKey = "pomofocus.countdown25.theme";
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(saved) {
    const theme = saved === "night" || saved === "forest" ? "night" : "day";
    select.value = theme;
    document.documentElement.dataset.theme = theme;
    themeColor.content = theme === "night" ? "#080808" : "#f0f3ec";
  }

  let saved = null;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // Use Day when browser storage is blocked.
  }
  applyTheme(saved);
  select.closest("label").hidden = false;

  select.addEventListener("change", () => {
    applyTheme(select.value);
    try {
      localStorage.setItem(storageKey, select.value);
    } catch {
      // The theme remains active for this page.
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) applyTheme(event.newValue);
  });
})();
