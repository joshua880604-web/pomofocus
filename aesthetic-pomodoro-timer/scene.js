"use strict";

(() => {
  const picker = document.querySelector("[data-scene-picker]");
  const stage = picker.closest("[data-scene]");
  const trigger = stage.querySelector("[data-wallpaper-trigger]");
  const name = trigger.querySelector("[data-wallpaper-current]");
  const choices = Array.from(picker.querySelectorAll("[data-scene-choice]"));
  const storageKey = "pomofocus.aesthetic.scene";

  function applyScene(choice) {
    stage.dataset.scene = choice.dataset.sceneChoice;
    name.textContent = choice.querySelector("span").textContent;
    for (const button of choices) button.setAttribute("aria-pressed", String(button === choice));
  }

  try {
    const saved = localStorage.getItem(storageKey);
    const choice = choices.find((button) => button.dataset.sceneChoice === saved);
    if (choice) applyScene(choice);
  } catch {
    // Keep the default scene when browser storage is blocked.
  }

  for (const button of choices) {
    button.addEventListener("click", () => {
      applyScene(button);
      try {
        localStorage.setItem(storageKey, button.dataset.sceneChoice);
      } catch {
        // The scene remains selected for this visit.
      }
      picker.close();
    });
  }

  trigger.addEventListener("click", () => {
    picker.showModal();
    picker.querySelector('[aria-pressed="true"]').focus();
  });
  picker.querySelector("[data-wallpaper-close]").addEventListener("click", () => picker.close());
  picker.addEventListener("close", () => trigger.focus({ preventScroll: true }));
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape") event.stopPropagation();
  });
  trigger.hidden = false;
})();
