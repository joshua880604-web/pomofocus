"use strict";

(() => {
  const stopwatch = document.querySelector("#stopwatch");
  const elapsedReadout = stopwatch.querySelector("[data-elapsed]");
  const fractionReadout = stopwatch.querySelector("[data-fraction]");
  const toggle = stopwatch.querySelector("[data-stopwatch-toggle]");
  const lap = stopwatch.querySelector("[data-stopwatch-lap]");
  const reset = stopwatch.querySelector("[data-stopwatch-reset]");
  const status = stopwatch.querySelector("[data-stopwatch-status]");
  const empty = stopwatch.querySelector("[data-laps-empty]");
  const lapScroll = stopwatch.querySelector("[data-lap-scroll]");
  const lapList = stopwatch.querySelector("[data-lap-list]");
  const storageKey = "pomofocus.stopwatch.session";
  let { elapsed, startedAt, laps } = load();
  let refreshInterval;

  function load() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved && Number.isSafeInteger(saved.elapsed) && saved.elapsed >= 0 &&
          (saved.startedAt === null || Number.isSafeInteger(saved.startedAt) && saved.startedAt > 0) &&
          Array.isArray(saved.laps) && saved.laps.every((time, index) =>
            Number.isSafeInteger(time) && time >= (saved.laps[index - 1] ?? 0))) {
        return saved;
      }
    } catch {
      // Start fresh when browser storage is unavailable or the record is unreadable.
    }
    return { elapsed: 0, startedAt: null, laps: [] };
  }

  function save() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ elapsed, startedAt, laps }));
    } catch {
      // The current session still works while the page stays open.
    }
  }

  function elapsedTime() {
    const runningTime = startedAt === null ? 0 : Math.max(0, Date.now() - startedAt);
    return Math.max(elapsed + runningTime, laps.at(-1) ?? 0);
  }

  function timeText(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const fraction = Math.floor(milliseconds / 10) % 100;
    return [hours, minutes, seconds % 60].map((value) => String(value).padStart(2, "0")).join(":") +
      "." + String(fraction).padStart(2, "0");
  }

  function drawTime() {
    const time = timeText(elapsedTime());
    const whole = time.slice(0, -3);
    const fraction = time.slice(-3);
    if (elapsedReadout.textContent !== whole) elapsedReadout.textContent = whole;
    if (fractionReadout.textContent !== fraction) fractionReadout.textContent = fraction;
  }

  function refreshDisplay() {
    clearInterval(refreshInterval);
    drawTime();
    if (startedAt !== null && !document.hidden) refreshInterval = setInterval(drawTime, 33);
  }

  function renderControls() {
    const running = startedAt !== null;
    toggle.textContent = running ? "Pause" : elapsed > 0 || laps.length > 0 ? "Resume" : "Start";
    toggle.disabled = false;
    lap.disabled = !running;
    reset.disabled = !running && elapsed === 0 && laps.length === 0;
    window.timerWakeLock?.setRunning(running);
    refreshDisplay();
  }

  function addLapRow(total, index) {
    const split = total - (laps[index - 1] ?? 0);
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = String(index + 1);
    row.append(heading);
    row.insertCell().textContent = timeText(split);
    row.insertCell().textContent = timeText(total);
    lapList.prepend(row);
    return split;
  }

  function showLapList() {
    empty.hidden = laps.length !== 0;
    lapScroll.hidden = laps.length === 0;
  }

  toggle.addEventListener("click", () => {
    if (startedAt === null) {
      startedAt = Date.now();
      status.textContent = "Stopwatch running.";
    } else {
      elapsed = elapsedTime();
      startedAt = null;
      status.textContent = "Stopwatch paused.";
    }
    save();
    renderControls();
  });

  lap.addEventListener("click", () => {
    if (startedAt === null) return;
    const total = elapsedTime();
    laps.push(total);
    const split = addLapRow(total, laps.length - 1);
    showLapList();
    lapScroll.scrollTop = 0;
    status.textContent = "Lap " + laps.length + " recorded. Split time " + timeText(split) + ".";
    save();
  });

  reset.addEventListener("click", () => {
    startedAt = null;
    elapsed = 0;
    laps = [];
    lapList.replaceChildren();
    showLapList();
    toggle.focus();
    status.textContent = "Stopwatch reset.";
    save();
    renderControls();
  });

  laps.forEach(addLapRow);
  showLapList();
  renderControls();
  document.addEventListener("visibilitychange", refreshDisplay);
})();
