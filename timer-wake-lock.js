"use strict";

(() => {
  const option = document.querySelector("[data-wake-lock-option]");
  if (!option || typeof navigator.wakeLock?.request !== "function") return;

  const checkbox = option.querySelector("[data-keep-awake]");
  const feedback = document.querySelector("[data-wake-lock-feedback]");
  const form = checkbox.closest("form");
  const storageKey = "pomofocus.timer.keepAwake";
  let enabled = readPreference();
  let deadline = null;
  let pageActive = true;
  let pending = false;
  let lock = null;

  function readPreference() {
    try {
      return localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  }

  function syncControl() {
    checkbox.checked = enabled;
  }

  function wantsLock() {
    return enabled && deadline > Date.now() && pageActive && document.visibilityState === "visible";
  }

  async function updateLock() {
    if (!wantsLock()) {
      feedback.hidden = true;
      const held = lock;
      lock = null;
      held?.release().catch(() => {});
      return;
    }
    if (lock || pending) return;

    pending = true;
    feedback.hidden = true;
    try {
      const acquired = await navigator.wakeLock.request("screen");
      if (!wantsLock()) {
        acquired.release().catch(() => {});
        return;
      }
      if (acquired.released) {
        feedback.hidden = false;
        return;
      }
      lock = acquired;
      acquired.addEventListener("release", () => {
        if (lock !== acquired) return;
        lock = null;
        feedback.hidden = !wantsLock();
      }, { once: true });
    } catch {
      feedback.hidden = !wantsLock();
    } finally {
      pending = false;
    }
  }

  function savePreference() {
    enabled = checkbox.checked;
    try {
      localStorage.setItem(storageKey, enabled ? "1" : "0");
    } catch {
      // The preference still applies while the page is open.
    }
    updateLock();
  }

  (form ?? checkbox).addEventListener(form ? "submit" : "change", savePreference);
  document.addEventListener("visibilitychange", updateLock);
  window.addEventListener("pagehide", () => {
    pageActive = false;
    updateLock();
  });
  window.addEventListener("pageshow", () => {
    pageActive = true;
    updateLock();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    enabled = readPreference();
    syncControl();
    updateLock();
  });

  function setDeadline(nextDeadline) {
    if (deadline === nextDeadline) return;
    deadline = nextDeadline;
    updateLock();
  }

  window.timerWakeLock = {
    syncControl,
    setDeadline,
    setRunning(running) {
      setDeadline(running ? Infinity : null);
    }
  };
  syncControl();
  option.hidden = false;
})();
