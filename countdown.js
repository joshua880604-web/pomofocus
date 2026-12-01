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

let mode = "focus";
let remaining = focusMinutes * 60_000;
let deadline = null;
let finished = false;
let audio;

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

function playAlert() {
  if (!sound.checked || audio?.state !== "running") return;
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.frequency.value = 660;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
  tone.connect(gain).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.66);
}

function tick() {
  if (!deadline) return;
  remaining = Math.max(0, deadline - Date.now());
  if (!remaining) {
    deadline = null;
    playAlert();
    if (mode === "focus" && breakMinutes) {
      mode = "break";
      remaining = duration();
      status.textContent = "Focus complete. Your break is ready.";
    } else {
      finished = true;
      status.textContent = mode === "break" ? "Break complete." : "Time is up.";
    }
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
    if (window.AudioContext && sound.checked) {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    }
    deadline = Date.now() + remaining;
    status.textContent = mode === "break" ? "Break in progress." : "Timer running.";
  }
  render();
});

reset.addEventListener("click", () => {
  mode = "focus";
  remaining = duration();
  deadline = null;
  finished = false;
  status.textContent = "Timer reset.";
  render();
});

sound.addEventListener("change", () => {
  if (sound.checked && window.AudioContext) {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  }
});

document.addEventListener("visibilitychange", tick);
setInterval(tick, 250);
render();

const fullscreenButton = panel.querySelector("[data-fullscreen]");
if (fullscreenButton) {
  // Keep the timer visible on browsers that do not support element fullscreen.
  const background = [
    ...document.querySelectorAll("body > header, body > footer"),
    ...[...panel.parentElement.children].filter((element) => element !== panel),
  ];
  let expanded = false;

  function updateFullscreenButton() {
    fullscreenButton.textContent = document.fullscreenElement === panel ? "Exit fullscreen" :
      expanded ? "Exit large view" : "Fullscreen";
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
