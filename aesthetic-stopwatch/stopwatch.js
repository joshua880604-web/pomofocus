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
  const copyButton = stopwatch.querySelector("[data-copy-laps]");
  const copyFeedback = stopwatch.querySelector("[data-copy-laps-feedback]");
  const copyValue = stopwatch.querySelector("[data-copy-laps-value]");
  const storageKey = "pomofocus.stopwatch.session";
  let { elapsed, startedAt, laps, hasStarted } = load();
  let refreshInterval;
  let copying = false;

  function load() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved && Number.isSafeInteger(saved.elapsed) && saved.elapsed >= 0 &&
          (saved.startedAt === null || Number.isSafeInteger(saved.startedAt) && saved.startedAt > 0) &&
          Array.isArray(saved.laps) && saved.laps.every((time, index) =>
            Number.isSafeInteger(time) && time >= (saved.laps[index - 1] ?? 0))) {
        return {
          ...saved,
          hasStarted: saved.hasStarted === true || saved.startedAt !== null || saved.elapsed > 0 || saved.laps.length > 0
        };
      }
    } catch {
      // Start fresh when browser storage is unavailable or the record is unreadable.
    }
    return { elapsed: 0, startedAt: null, laps: [], hasStarted: false };
  }

  function save() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ elapsed, startedAt, laps, hasStarted }));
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
    toggle.textContent = running ? "Pause" : hasStarted ? "Resume" : "Start";
    toggle.disabled = false;
    lap.disabled = !running;
    reset.disabled = !hasStarted;
    window.timerWakeLock?.setRunning(running);
    refreshDisplay();
  }

  function lapValues(total, index) {
    return [String(index + 1), timeText(total - (laps[index - 1] ?? 0)), timeText(total)];
  }

  function addLapRow(total, index) {
    const [number, split, elapsedText] = lapValues(total, index);
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = number;
    row.append(heading);
    row.insertCell().textContent = split;
    row.insertCell().textContent = elapsedText;
    lapList.prepend(row);
    return split;
  }

  function showLapList() {
    empty.hidden = laps.length !== 0;
    lapScroll.hidden = laps.length === 0;
    copyButton.hidden = laps.length === 0;
  }

  toggle.addEventListener("click", () => {
    const startingSession = !hasStarted;
    if (startedAt === null) {
      startedAt = Date.now();
      hasStarted = true;
      status.textContent = "Stopwatch running.";
    } else {
      elapsed = elapsedTime();
      startedAt = null;
      status.textContent = "Stopwatch paused.";
    }
    save();
    renderControls();
    if (startingSession) window.timerAnalytics?.startStopwatch?.();
  });

  lap.addEventListener("click", () => {
    if (startedAt === null) return;
    const total = elapsedTime();
    laps.push(total);
    const split = addLapRow(total, laps.length - 1);
    showLapList();
    lapScroll.scrollTop = 0;
    status.textContent = "Lap " + laps.length + " recorded. Split time " + split + ".";
    save();
    if (laps.length === 1) window.timerAnalytics?.recordFirstLap?.();
  });

  copyButton.addEventListener("click", async () => {
    if (copying || laps.length === 0) return;
    const session = laps;
    const count = laps.length;
    const text = ["Lap\tSplit\tTotal", ...laps.map((total, index) => lapValues(total, index).join("\t"))].join("\n");
    copying = true;
    copyButton.setAttribute("aria-disabled", "true");
    copyFeedback.textContent = "";
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      window.timerAnalytics?.copyStopwatchLaps?.();
    } catch {
      // Select the same snapshot so the user can copy it manually.
    } finally {
      copying = false;
      copyButton.removeAttribute("aria-disabled");
    }

    if (session !== laps) return;
    copyValue.hidden = copied;
    if (copied) {
      copyFeedback.textContent = count === 1 ? "1 lap copied." : count + " laps copied.";
    } else {
      copyValue.value = text;
      copyValue.focus();
      copyValue.select();
      copyFeedback.textContent = "Copy the selected lap times.";
    }
  });

  reset.addEventListener("click", () => {
    startedAt = null;
    elapsed = 0;
    laps = [];
    hasStarted = false;
    lapList.replaceChildren();
    copyFeedback.textContent = "";
    copyValue.value = "";
    copyValue.hidden = true;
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
