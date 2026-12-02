"use strict";

const panel = document.querySelector("[data-countdown]");
const focusMinutes = Number(panel.dataset.countdown);
const breakMinutes = Number(panel.dataset.break || 0);
const display = panel.querySelector("[role=timer]");
const action = panel.querySelector("[data-toggle]");
const reset = panel.querySelector("[data-reset]");
const sound = panel.querySelector("[data-sound]");
const status = panel.querySelector("[role=status]");
const idleTitle = document.title;
const themeSelect = document.querySelector("select[data-countdown-theme]");
const themeControl = themeSelect?.closest("label");
const alarmSelect = panel.querySelector("[data-alarm-tone]");
const alarmStorageKey = "pomofocus.countdown25.alarm";
const timerStorageKey = "pomofocus.countdown25.timer";
const themeStorageKey = "pomofocus.countdown25.theme";

let mode = "focus";
let remaining = focusMinutes * 60_000;
let deadline = null;
let finished = false;


function saveTimer() {
  if (!themeSelect) return;
  try {
    sessionStorage.setItem(timerStorageKey, JSON.stringify({ remaining, deadline, sound: sound.checked }));
  } catch {
    // The countdown still works when browser storage is blocked.
  }
}

function restoreTimer() {
  if (!themeSelect) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(timerStorageKey));
    if (!saved || !Number.isFinite(saved.remaining) || saved.remaining < 0 || saved.remaining > duration()) return;
    remaining = saved.remaining;
    deadline = Number.isFinite(saved.deadline) && saved.deadline > 0 ? saved.deadline : null;
    finished = remaining === 0 && deadline === null;
    sound.checked = saved.sound !== false;
    if (deadline) {
      status.textContent = "Timer running.";
      tick();
    } else if (finished) {
      status.textContent = "Time is up.";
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

function duration() {
  return (mode === "focus" ? focusMinutes : breakMinutes) * 60_000;
}

function render() {
  const seconds = Math.ceil(remaining / 1000);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  display.textContent = time;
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
  status.textContent = "Timer reset.";
  saveTimer();
  render();
});

sound.addEventListener("change", () => {
  enableAlarm();
  saveTimer();
});

if (themeSelect) {
  const themeColor = document.querySelector('meta[name="theme-color"]');
  function applyTheme(theme) {
    document.documentElement.dataset.countdownTheme = theme;
    themeColor.content = theme === "night" ? "#080808" : "#f0f3ec";
  }

  let theme = "day";
  try {
    const savedTheme = localStorage.getItem(themeStorageKey);
    if (savedTheme === "night" || savedTheme === "forest") theme = "night";
  } catch {
    // Use Day when browser storage is blocked.
  }
  themeSelect.value = theme;
  applyTheme(theme);

  themeSelect.addEventListener("change", () => {
    applyTheme(themeSelect.value);
    try {
      localStorage.setItem(themeStorageKey, themeSelect.value);
    } catch {
      // The theme remains active for this page.
    }
  });
  themeControl.hidden = false;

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

const fullscreenButton = panel.querySelector("[data-fullscreen]");
if (fullscreenButton) {
  const themeHome = themeControl?.parentElement;
  const fullscreenOptions = panel.querySelector(".timer-options");
  // Keep the timer visible on browsers that do not support element fullscreen.
  const background = [
    ...document.querySelectorAll("body > header, body > footer"),
    ...[...panel.parentElement.children].filter((element) => element !== panel),
  ];
  let expanded = false;

  function updateFullscreenButton() {
    const isFullscreen = document.fullscreenElement === panel;
    fullscreenButton.textContent = isFullscreen ? "Exit fullscreen" :
      expanded ? "Exit large view" : "Fullscreen";
    if (themeControl) {
      const destination = isFullscreen || expanded ? fullscreenOptions : themeHome;
      if (themeControl.parentElement !== destination) {
        const wasFocused = document.activeElement === themeSelect;
        destination.append(themeControl);
        if (wasFocused) themeSelect.focus({ preventScroll: true });
      }
    }
  }

  function setExpanded(value) {
    expanded = value;
    panel.classList.toggle("clock-expanded", value);
    document.body.classList.toggle("countdown-expanded", value);
    for (const element of background) element.inert = value;
    updateFullscreenButton();
    fullscreenButton.focus({ preventScroll: true });
  }

  fullscreenButton.hidden = false;
  fullscreenButton.addEventListener("click", async () => {
    if (document.fullscreenElement === panel) {
      await document.exitFullscreen();
    } else if (expanded) {
      setExpanded(false);
    } else if (document.fullscreenEnabled && panel.requestFullscreen) {
      try {
        await panel.requestFullscreen();
      } catch {
        setExpanded(true);
      }
    } else {
      setExpanded(true);
    }
  });

  document.addEventListener("fullscreenchange", updateFullscreenButton);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && expanded) setExpanded(false);
  });
}

const shareButton = panel.querySelector("[data-share-timer]");
if (shareButton) {
  const shareLink = panel.querySelector("[data-share-link]");
  const url = document.querySelector('link[rel="canonical"]').href;
  shareButton.hidden = false;
  shareButton.addEventListener("click", async () => {
    shareLink.parentElement.hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({ title: idleTitle, url });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "Link copied.";
    } catch {
      shareLink.value = url;
      shareLink.parentElement.hidden = false;
      shareLink.select();
      status.textContent = "Copy the timer link to share it.";
    }
  });
}
