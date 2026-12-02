"use strict";

(() => {
  const timer = document.querySelector("[data-fullscreen-timer]");
  if (!timer) return;

  const button = timer.querySelector("[data-fullscreen]");
  const buttonIcon = button.querySelector("use");
  const themeSelect = document.querySelector("[data-theme-switch]");
  const themeControl = themeSelect?.closest("label");
  const themeHome = themeControl?.parentElement;
  const fullscreenOptions = timer.querySelector("[data-fullscreen-options]");
  const background = [];

  // The expanded view stays usable when the browser cannot show native fullscreen.
  for (let element = timer; element !== document.body; element = element.parentElement) {
    for (const sibling of element.parentElement.children) {
      if (sibling !== element && !sibling.inert) background.push(sibling);
    }
  }
  let expanded = false;

  function updateControls() {
    const fullscreen = document.fullscreenElement === timer;
    const label = fullscreen ? "Exit fullscreen" : expanded ? "Exit large view" : "Fullscreen";
    if (buttonIcon) buttonIcon.setAttribute("href", fullscreen || expanded ? "#icon-minimize" : "#icon-fullscreen");
    else button.textContent = label;
    button.setAttribute("aria-label", label);
    button.title = label;

    if (themeControl && fullscreenOptions) {
      const destination = fullscreen || expanded ? fullscreenOptions : themeHome;
      if (themeControl.parentElement !== destination) {
        const wasFocused = document.activeElement === themeSelect;
        destination.append(themeControl);
        if (wasFocused) themeSelect.focus({ preventScroll: true });
      }
    }
  }

  function setExpanded(value) {
    expanded = value;
    timer.classList.toggle("clock-expanded", value);
    document.body.classList.toggle("countdown-expanded", value);
    for (const element of background) element.inert = value;
    updateControls();
    button.focus({ preventScroll: true });
  }

  button.hidden = false;
  button.addEventListener("click", async () => {
    if (document.fullscreenElement === timer) {
      await document.exitFullscreen();
    } else if (expanded) {
      setExpanded(false);
    } else if (document.fullscreenEnabled && timer.requestFullscreen) {
      try {
        await timer.requestFullscreen();
      } catch {
        setExpanded(true);
      }
    } else {
      setExpanded(true);
    }
  });

  document.addEventListener("fullscreenchange", updateControls);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && expanded) setExpanded(false);
  });
})();
