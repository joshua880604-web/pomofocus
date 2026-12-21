"use strict";

const panel = document.querySelector("[data-countdown]");
const focusMinutes = Number(panel.dataset.countdown);
const breakMinutes = Number(panel.dataset.break || 0);
const display = panel.querySelector("[role=timer]");
const action = panel.querySelector("[data-toggle]");
const reset = panel.querySelector("[data-reset]");
const sound = panel.querySelector("[data-sound]");
const status = panel.querySelector("[role=status]");
const phaseLabel = panel.querySelector("[data-countdown-phase]");
const roundLabel = panel.querySelector("[data-round-label]");
const roundCountInput = panel.querySelector("[data-round-count]");
const autoAdvance = panel.querySelector("[data-auto-advance]");
const idleTitle = document.title;
const themeSelect = document.querySelector("[data-theme-switch]");
const alarmSelect = panel.querySelector("[data-alarm-tone]");
const alarmStorageKey = "pomofocus.countdown25.alarm";
const timerStorageKey = panel.dataset.timerStorageKey ?? (themeSelect ? "pomofocus.countdown25.timer" : null);
const timerTool = panel.dataset.timerTool;

let mode = "focus";
let remaining = focusMinutes * 60_000;
let deadline = null;
let finished = false;
let round = 1;
let analyticsRound = null;
let analyticsPlan = null;

function roundCount() {
  return Number(roundCountInput?.value ?? 1);
}

function saveTimer() {
  if (!timerStorageKey) return;
  try {
    const saved = { mode, remaining, deadline, sound: sound.checked, analyticsRound };
    if (roundCountInput) {
      Object.assign(saved, { round, roundCount: roundCount(), autoAdvance: autoAdvance.checked, analyticsPlan });
    }
    sessionStorage.setItem(timerStorageKey, JSON.stringify(saved));
  } catch {
    // The countdown still works when browser storage is blocked.
  }
}

function restoreTimer() {
  if (!timerStorageKey) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(timerStorageKey));
    if (!saved) return;
    const savedMode = saved.mode === "break" && breakMinutes ? "break" : "focus";
    if (!Number.isFinite(saved.remaining) || saved.remaining < 0 || saved.remaining > duration(savedMode)) return;
    mode = savedMode;
    remaining = saved.remaining;
    deadline = Number.isFinite(saved.deadline) && saved.deadline > 0 ? saved.deadline : null;
    finished = remaining === 0 && deadline === null;
    analyticsRound = mode === "focus" && typeof saved.analyticsRound === "string" ? saved.analyticsRound : null;
    sound.checked = saved.sound !== false;
    if (roundCountInput) {
      if (Array.from(roundCountInput.options).some((option) => Number(option.value) === saved.roundCount)) {
        roundCountInput.value = String(saved.roundCount);
      }
      if (Number.isInteger(saved.round) && saved.round >= 1 && saved.round <= roundCount()) round = saved.round;
      autoAdvance.checked = saved.autoAdvance === true;
      analyticsPlan = typeof saved.analyticsPlan === "string" ? saved.analyticsPlan : null;
    }
    if (deadline) {
      status.textContent = mode === "break" ? "Break in progress." : "Timer running.";
      tick();
    } else if (finished) {
      status.textContent = completionMessage();
    } else if (remaining < duration()) {
      status.textContent = "Paused.";
    }
  } catch {
    // Start with the default duration if saved data is unreadable.
  }
}

function enableAlarm() {
  if (sound.checked) timerAudio.enable();
}

function duration(phase = mode) {
  return (phase === "focus" ? focusMinutes : breakMinutes) * 60_000;
}

function completionMessage() {
  if (mode === "focus") return "Time is up.";
  return round > 1 ? "All " + round + " rounds complete." : "Break complete.";
}

function render() {
  window.timerWakeLock?.setDeadline(deadline);
  const seconds = Math.ceil(remaining / 1000);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  display.textContent = time;
  const phase = mode === "break" ? "Short break" : "Focus session";
  if (phaseLabel && phaseLabel.textContent !== phase) phaseLabel.textContent = phase;
  if (roundLabel) {
    const label = finished ? "Session complete" : "Round " + round + " of " + roundCount();
    if (roundLabel.textContent !== label) roundLabel.textContent = label;
    phaseLabel.hidden = finished;
    roundCountInput.disabled = !finished && (deadline !== null || mode === "break" || round > 1 || remaining < duration());
  }
  panel.style.setProperty("--remaining", remaining / duration() * 100 + "%");
  action.textContent = deadline ? "Pause" : finished ? "Start again" :
    remaining < duration() ? "Resume" : mode === "break" ? "Start " + breakMinutes + "-minute break" :
      breakMinutes ? "Start " + focusMinutes + "-minute focus" : "Start timer";
  document.title = deadline ? time + " · " + idleTitle : idleTitle;
}

function completePhase() {
  const endedAt = deadline;
  const completedRound = analyticsRound;
  analyticsRound = null;
  deadline = null;

  if (mode === "focus" && breakMinutes) {
    mode = "break";
    status.textContent = autoAdvance?.checked ? "Break in progress." : "Focus complete. Your break is ready.";
  } else if (mode === "break" && round < roundCount()) {
    round += 1;
    mode = "focus";
    status.textContent = autoAdvance?.checked ? "Timer running." : "Break complete. Your next focus round is ready.";
  } else {
    finished = true;
    status.textContent = completionMessage();
  }

  remaining = finished ? 0 : duration();
  if (autoAdvance?.checked && !finished) deadline = endedAt + remaining;
  if (completedRound) {
    window.timerAnalytics?.complete(timerTool, focusMinutes * 60_000, completedRound);
  }
}

function tick() {
  if (!deadline) return;
  const now = Date.now();
  if (deadline <= now) {
    do {
      completePhase();
    } while (deadline && deadline <= now);
    if (deadline) {
      remaining = deadline - now;
      if (mode === "focus") {
        // Track the focus phase that is running after the schedule catches up.
        const autoRound = `${analyticsPlan ?? timerTool}:${round}:${deadline}`;
        analyticsRound = window.timerAnalytics?.startAutomatic?.(timerTool, duration(), autoRound) ?? null;
      }
    }
    if (sound.checked) timerAudio.play(alarmSelect?.value ?? "single");
    saveTimer();
  } else {
    remaining = Math.min(duration(), deadline - now);
  }
  render();
}

action.addEventListener("click", () => {
  if (deadline) {
    tick();
    if (deadline) {
      deadline = null;
      status.textContent = "Paused.";
    }
  } else {
    if (finished) {
      mode = "focus";
      remaining = duration();
      finished = false;
      round = 1;
      analyticsPlan = null;
    }
    enableAlarm();
    deadline = Date.now() + remaining;
    if (mode === "focus" && remaining === duration() && !analyticsRound) {
      analyticsRound = window.timerAnalytics?.start(timerTool, duration()) ?? null;
      if (roundCountInput) analyticsPlan ??= analyticsRound;
    }
    status.textContent = mode === "break" ? "Break in progress." : "Timer running.";
  }
  saveTimer();
  render();
});

reset.addEventListener("click", () => {
  mode = "focus";
  remaining = duration();
  deadline = null;
  finished = false;
  round = 1;
  analyticsRound = null;
  analyticsPlan = null;
  status.textContent = "Timer reset.";
  saveTimer();
  render();
});

sound.addEventListener("change", () => {
  enableAlarm();
  saveTimer();
});

roundCountInput?.addEventListener("change", () => {
  saveTimer();
  render();
});
autoAdvance?.addEventListener("change", saveTimer);

if (themeSelect || roundCountInput) {
  function rearmAlarm() {
    if (deadline && !timerAudio.ready) enableAlarm();
  }
  panel.addEventListener("click", rearmAlarm);
  panel.addEventListener("keydown", rearmAlarm);
}

if (alarmSelect) {
  try {
    const savedTone = localStorage.getItem(alarmStorageKey);
    if (Array.from(alarmSelect.options).some((option) => option.value === savedTone)) alarmSelect.value = savedTone;
  } catch {
    // Use Classic when browser storage is blocked.
  }
  alarmSelect.addEventListener("change", () => {
    try {
      localStorage.setItem(alarmStorageKey, alarmSelect.value);
    } catch {
      // The selected alarm still works for this page.
    }
  });
  panel.querySelector("[data-preview-alarm]").addEventListener("click", async () => {
    const selected = alarmSelect.value;
    if (await timerAudio.enable()) timerAudio.play(selected);
    else status.textContent = "Sound preview is unavailable in this browser.";
  });
}

restoreTimer();
document.addEventListener("visibilitychange", tick);
setInterval(tick, 250);
render();
