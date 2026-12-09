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
let analyticsRound = null;


function saveTimer() {
  if (!timerStorageKey) return;
  try {
    sessionStorage.setItem(timerStorageKey, JSON.stringify({ mode, remaining, deadline, sound: sound.checked, analyticsRound }));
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
    if (deadline) {
      status.textContent = mode === "break" ? "Break in progress." : "Timer running.";
      tick();
    } else if (finished) {
      status.textContent = mode === "break" ? "Break complete." : "Time is up.";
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

function render() {
  window.timerWakeLock?.setDeadline(deadline);
  const seconds = Math.ceil(remaining / 1000);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  display.textContent = time;
  const phase = mode === "break" ? "Short break" : "Focus session";
  if (phaseLabel && phaseLabel.textContent !== phase) phaseLabel.textContent = phase;
  panel.style.setProperty("--remaining", remaining / duration() * 100 + "%");
  action.textContent = deadline ? "Pause" : finished ? "Start again" :
    remaining < duration() ? "Resume" : mode === "break" ? "Start " + breakMinutes + "-minute break" :
      breakMinutes ? "Start " + focusMinutes + "-minute focus" : "Start timer";
  document.title = deadline ? time + " · " + idleTitle : idleTitle;
}

function tick() {
  if (!deadline) return;
  remaining = Math.min(duration(), Math.max(0, deadline - Date.now()));
  if (!remaining) {
    deadline = null;
    const completedRound = analyticsRound;
    analyticsRound = null;
    if (sound.checked) timerAudio.play(alarmSelect?.value ?? "single");
    if (mode === "focus" && breakMinutes) {
      mode = "break";
      remaining = duration();
      status.textContent = "Focus complete. Your break is ready.";
    } else {
      finished = true;
      status.textContent = mode === "break" ? "Break complete." : "Time is up.";
    }
    saveTimer();
    window.timerAnalytics?.complete(timerTool, focusMinutes * 60_000, completedRound);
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
    }
    enableAlarm();
    deadline = Date.now() + remaining;
    if (mode === "focus" && remaining === duration() && !analyticsRound) {
      analyticsRound = window.timerAnalytics?.start(timerTool, duration()) ?? null;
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
  analyticsRound = null;
  status.textContent = "Timer reset.";
  saveTimer();
  render();
});

sound.addEventListener("change", () => {
  enableAlarm();
  saveTimer();
});

if (themeSelect) {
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
