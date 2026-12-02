"use strict";

const storageKey = "kejian.workspace.v1";
const defaults = {
  focus: 25, shortBreak: 5, longBreak: 15, interval: 4,
  autoBreak: false, autoFocus: false, sound: true, soundTone: "classic",
};
const modes = { focus: "Focus", shortBreak: "Short break", longBreak: "Long break" };
const byId = (id) => document.getElementById(id);
const icon = (name) => '<svg aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
const dateFormatter = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", weekday: "long" });
const reportRangeFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const historyFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const weekdayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const idleTitle = document.title;
const quantity = (amount, unit) => amount + " " + (amount === 1 ? unit : unit + "s");

const timerPanel = byId("timer-panel");
const timeDisplay = byId("time-display");
const toggleTimer = byId("toggle-timer");
const taskList = byId("task-list");
const settingsDialog = byId("settings-dialog");
const settingsForm = byId("settings-form");
const recordsDialog = byId("records-dialog");
const taskDialog = byId("task-dialog");
const editForm = byId("edit-task-form");

let state = loadState();
let editingTaskId = null;
let toastTimeout;
let renderedDay;

function makeTimer(mode, preferences) {
  const duration = preferences[mode] * 60_000;
  return { mode, duration, remaining: duration, deadline: null };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.timer && saved.preferences && Array.isArray(saved.tasks) && Array.isArray(saved.sessions)) return saved;
  } catch {
    // The workspace also works in memory when storage is unavailable.
  }
  return {
    preferences: { ...defaults },
    timer: makeTimer("focus", defaults),
    tasks: [],
    sessions: [],
    activeTaskId: null,
    cycle: 0,
  };
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    byId("storage-status").textContent = "This browser could not save your data. It will be lost when you close the page.";
  }
}

function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

function timeText(remaining) {
  const seconds = Math.ceil(remaining / 1000);
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

function remainingTime() {
  return state.timer.deadline === null ? state.timer.remaining : Math.max(0, state.timer.deadline - Date.now());
}

function renderTime() {
  const remaining = remainingTime();
  const display = timeText(remaining);
  timeDisplay.textContent = display;
  timeDisplay.classList.toggle("long-time", display.length > 5);
  byId("dial-progress").style.setProperty("--remaining", remaining / state.timer.duration * 100 + "%");
  document.title = state.timer.deadline ? display + " · " + modes[state.timer.mode] + " · pomofocus.top" : idleTitle;
}

function renderTimer() {
  const { mode, deadline, duration, remaining } = state.timer;
  const running = deadline !== null;
  const selectedTask = state.tasks.find((task) => task.id === state.activeTaskId);
  const round = Math.min(state.cycle + (mode === "focus" ? 1 : 0), state.preferences.interval);
  timerPanel.dataset.mode = mode;
  for (const button of document.querySelectorAll("[data-mode].mode-button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  const soundButton = byId("toggle-sound");
  soundButton.setAttribute("aria-pressed", String(state.preferences.sound));
  soundButton.title = state.preferences.sound ? "Mute timer sound" : "Unmute timer sound";
  soundButton.innerHTML = icon(state.preferences.sound ? "sound" : "muted");

  byId("round-label").textContent = mode === "focus" ? "Focus session " + round : modes[mode];
  const caption = byId("timer-caption");
  caption.textContent = selectedTask?.title ?? (mode === "focus" ? "Open focus" : quantity(duration / 60_000, "minute"));
  caption.title = selectedTask?.title ?? "";
  const taskProgress = byId("timer-task-progress");
  taskProgress.hidden = !selectedTask;
  taskProgress.textContent = selectedTask
    ? selectedTask.completed + " of " + quantity(selectedTask.estimate, "planned session") + " complete"
    : "";
  byId("cycle-label").textContent = Math.min(state.cycle, state.preferences.interval) + " of " + state.preferences.interval + " sessions this cycle";
  const dots = document.createDocumentFragment();
  for (let index = 0; index < state.preferences.interval; index += 1) {
    const dot = document.createElement("span");
    dot.classList.toggle("current", index < round);
    dots.append(dot);
  }
  byId("round-dots").replaceChildren(dots);

  const action = running ? "Pause" : remaining < duration ? "Resume" : mode === "focus" ? "Start focus" : "Start break";
  toggleTimer.innerHTML = icon(running ? "pause" : "play") + "<span>" + action + "</span>";
  renderTime();
}

function enableAudio() {
  if (state.preferences.sound) timerAudio.enable();
}

function setMode(mode) {
  state.timer = makeTimer(mode, state.preferences);
}

function nextMode() {
  if (state.timer.mode !== "focus") return "focus";
  return state.cycle >= state.preferences.interval ? "longBreak" : "shortBreak";
}

function advanceTimer(finished) {
  const { mode, deadline, duration } = state.timer;
  if (finished && mode === "focus") {
    const task = state.tasks.find((item) => item.id === state.activeTaskId);
    state.sessions.push({ endedAt: deadline, duration, taskTitle: task?.title ?? "" });
    if (task) task.completed += 1;
    state.cycle = Math.min(state.cycle + 1, state.preferences.interval);
  }
  if (mode === "longBreak") state.cycle = 0;

  const upcoming = nextMode();
  setMode(upcoming);
  const autoStart = upcoming === "focus" ? state.preferences.autoFocus : state.preferences.autoBreak;
  if (finished && autoStart) state.timer.deadline = Date.now() + state.timer.duration;
  save();
  renderAll();

  if (finished) {
    if (state.preferences.sound) timerAudio.play(state.preferences.soundTone);
    const completed = mode === "focus" ? "Focus session logged." : "Break complete.";
    const next = modes[upcoming] + (autoStart ? " started." : " is ready to start.");
    announce(completed + " " + next);
  } else {
    announce("Next up: " + modes[upcoming] + ".");
  }
}

function tick() {
  if (state.timer.deadline !== null && remainingTime() === 0) {
    advanceTimer(true);
  } else if (state.timer.deadline !== null) {
    renderTime();
  }
  if (dayKey(new Date()) !== renderedDay) renderActivity();
}

function toggleCountdown() {
  if (state.timer.deadline === null) {
    enableAudio();
    state.timer.deadline = Date.now() + state.timer.remaining;
  } else {
    const remaining = remainingTime();
    if (remaining === 0) {
      advanceTimer(true);
      return;
    }
    state.timer.remaining = remaining;
    state.timer.deadline = null;
  }
  save();
  renderTimer();
}

function resetCountdown() {
  tick();
  setMode(state.timer.mode);
  save();
  renderTimer();
  announce("Timer reset.");
}

function confirmPhaseChange() {
  if (remainingTime() >= state.timer.duration) return true;
  return window.confirm("Switch phases and lose your progress on this timer?");
}

function renderTasks() {
  const focusedButton = document.activeElement.closest(".task-item button");
  const focusId = focusedButton?.closest(".task-item").dataset.id;
  const focusAction = focusedButton?.dataset.action;
  const list = document.createDocumentFragment();
  let replacementFocus;
  for (const task of state.tasks) {
    const selected = state.activeTaskId === task.id;
    const row = document.createElement("li");
    row.className = "task-item";
    row.classList.toggle("active", selected);
    row.classList.toggle("done", task.done);
    row.dataset.id = task.id;
    row.innerHTML = '<button type="button" class="task-check" data-action="check"></button>' +
      '<button type="button" class="task-select" data-action="select"></button>' +
      '<span class="task-progress"></span>' +
      '<button type="button" class="task-edit" data-action="edit">' + icon("edit") + "</button>";
    const [check, select, progress, edit] = row.children;
    check.innerHTML = task.done ? icon("check") : "";
    check.setAttribute("aria-label", (task.done ? "Reopen " : "Complete ") + task.title);
    check.setAttribute("aria-pressed", String(task.done));
    select.textContent = task.title;
    select.setAttribute("aria-pressed", String(selected));
    select.disabled = task.done;
    progress.textContent = task.completed + " / " + task.estimate;
    progress.setAttribute("aria-label", task.completed + " completed, " + quantity(task.estimate, "estimated session"));
    edit.setAttribute("aria-label", "Edit " + task.title);
    edit.title = "Edit task";
    if (task.id === focusId) replacementFocus = row.querySelector('[data-action="' + focusAction + '"]');
    list.append(row);
  }
  taskList.replaceChildren(list);
  replacementFocus?.focus({ preventScroll: true });
  byId("empty-tasks").hidden = state.tasks.length > 0;
  const completed = state.tasks.filter((item) => item.done).length;
  byId("task-count").textContent = completed + " of " + state.tasks.length + " done";
}

function renderActivity() {
  const now = new Date();
  renderedDay = dayKey(now);
  byId("today-date").textContent = dateFormatter.format(now);
  byId("today-date").dateTime = renderedDay;

  const daily = new Map();
  for (const session of state.sessions) {
    const key = dayKey(new Date(session.endedAt));
    const stats = daily.get(key) ?? { minutes: 0, count: 0 };
    stats.minutes += session.duration / 60_000;
    stats.count += 1;
    daily.set(key, stats);
  }
  const today = daily.get(renderedDay);
  byId("today-minutes").textContent = today?.minutes ?? 0;
  byId("today-sessions").textContent = today?.count ?? 0;
  byId("minutes-label").textContent = today?.minutes === 1 ? "minute" : "minutes";
  byId("sessions-label").textContent = today?.count === 1 ? "session" : "sessions";

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index - 6);
    return { date, minutes: daily.get(dayKey(date))?.minutes ?? 0 };
  });
  const scale = Math.max(state.preferences.focus, ...week.map((day) => day.minutes));
  const weekChart = byId("week-chart");
  weekChart.setAttribute("aria-label", "Focus minutes over the last seven days. " + week.map(({ date, minutes }) => dateFormatter.format(date) + ", " + quantity(minutes, "minute")).join(". "));
  const chart = document.createDocumentFragment();
  for (const { date, minutes } of week) {
    const column = document.createElement("div");
    column.className = "chart-column";
    column.classList.toggle("current", dayKey(date) === renderedDay);
    column.title = dateFormatter.format(date) + " · " + quantity(minutes, "minute");
    column.innerHTML = '<div class="chart-track"><span class="chart-bar"></span></div><span></span>';
    column.querySelector(".chart-bar").style.height = minutes / scale * 100 + "%";
    column.lastElementChild.textContent = column.classList.contains("current") ? "Today" : weekdayFormatter.format(date);
    chart.append(column);
  }
  weekChart.replaceChildren(chart);

  if (recordsDialog.open) renderRecords();
}

function renderRecords() {
  const period = Number(byId("report-period").value);
  const now = new Date();
  const dateAt = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const firstDay = dateAt(1 - period);
  const tomorrow = dateAt(1);
  const daily = new Map();
  const groups = new Map();
  let minutes = 0;
  let count = 0;
  for (const session of state.sessions.toReversed()) {
    const date = new Date(session.endedAt);
    if (!Number.isFinite(date.getTime()) || date >= tomorrow) continue;
    const key = dayKey(date);
    const sessionMinutes = session.duration / 60_000;
    daily.set(key, (daily.get(key) ?? 0) + sessionMinutes);
    if (date < firstDay) continue;
    minutes += sessionMinutes;
    count += 1;
    const task = session.taskTitle || "";
    const group = groups.get(task) ?? { minutes: 0, sessions: [] };
    group.minutes += sessionMinutes;
    group.sessions.push(session);
    groups.set(task, group);
  }

  const days = Array.from({ length: period }, (_, index) => dateAt(index + 1 - period));
  let activeDays = 0;
  let streak = 0;
  const streakStart = daily.has(dayKey(now)) ? 0 : -1;
  while (daily.has(dayKey(dateAt(streakStart - streak)))) streak += 1;
  const chart = byId("report-chart");
  const peak = Math.max(0, ...days.map((date) => daily.get(dayKey(date)) ?? 0));
  byId("report-date-range").textContent = reportRangeFormatter.formatRange(firstDay, now);
  byId("report-peak").textContent = peak > 0 ? "Peak " + peak + " min" : "";
  const bars = document.createDocumentFragment();
  const labels = [];
  for (const [index, date] of days.entries()) {
    const total = daily.get(dayKey(date)) ?? 0;
    if (total > 0) activeDays += 1;
    const label = dateFormatter.format(date) + ": " + quantity(total, "minute");
    labels.push(label);
    const bar = document.createElement("div");
    bar.className = "report-bar";
    bar.classList.toggle("is-today", index === period - 1);
    bar.title = label;
    const fill = document.createElement("span");
    fill.style.height = peak ? total / peak * 100 + "%" : "0%";
    bar.append(fill);
    if (period === 7 || (index % 7 === 0 && index < period - 4) || index === period - 1) bar.dataset.day = date.getDate();
    bars.append(bar);
  }
  chart.style.setProperty("--report-days", period);
  chart.setAttribute("aria-label", "Daily focus minutes. " + labels.join(". "));
  chart.replaceChildren(bars);
  byId("report-summary").textContent = quantity(count, "completed session") + " in the last " + period + " days";
  byId("report-time").textContent = minutes + " min";
  byId("report-sessions").textContent = count;
  byId("report-days").textContent = activeDays;
  byId("report-streak").textContent = quantity(streak, "day");

  const tasks = byId("report-tasks");
  const expanded = new Set([...tasks.querySelectorAll("details[open]")].map((item) => item.dataset.task));
  const entries = document.createDocumentFragment();
  for (const [task, group] of [...groups].sort((a, b) => b[1].minutes - a[1].minutes)) {
    const details = document.createElement("details");
    details.dataset.task = task;
    details.open = expanded.has(task);
    const summary = document.createElement("summary");
    summary.textContent = (task || "Open focus") + " · " + quantity(group.minutes, "minute") + " · " + quantity(group.sessions.length, "session");
    const list = document.createElement("ul");
    list.className = "record-list";
    for (const session of group.sessions) {
      const row = document.createElement("li");
      const label = document.createElement("span");
      const time = document.createElement("time");
      const date = new Date(session.endedAt);
      label.textContent = quantity(session.duration / 60_000, "minute");
      time.dateTime = date.toISOString();
      time.textContent = historyFormatter.format(date);
      row.append(label, time);
      list.append(row);
    }
    details.append(summary, list);
    entries.append(details);
  }
  if (!groups.size) {
    const empty = document.createElement("p");
    empty.className = "empty-records";
    empty.textContent = "Completed focus sessions in this period will appear here.";
    entries.append(empty);
  }
  tasks.replaceChildren(entries);
}

function renderAll() {
  renderTimer();
  renderTasks();
  renderActivity();
}

function announce(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 3500);
}

byId("toggle-timer").addEventListener("click", toggleCountdown);
byId("reset-timer").addEventListener("click", resetCountdown);
byId("skip-timer").addEventListener("click", () => {
  tick();
  if (confirmPhaseChange()) advanceTimer(false);
});
byId("toggle-sound").addEventListener("click", () => {
  state.preferences.sound = !state.preferences.sound;
  enableAudio();
  save();
  renderTimer();
});
for (const button of document.querySelectorAll(".mode-button")) {
  button.addEventListener("click", () => {
    tick();
    const mode = button.dataset.mode;
    if (mode === state.timer.mode || !confirmPhaseChange()) return;
    if (mode === "focus" && state.cycle >= state.preferences.interval) state.cycle = 0;
    setMode(mode);
    save();
    renderTimer();
  });
}

byId("add-task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("new-task");
  const title = input.value.trim();
  if (!title) {
    input.value = "";
    input.reportValidity();
    return;
  }
  const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
  state.tasks.push({ id, title, estimate: 1, completed: 0, done: false });
  state.activeTaskId ??= id;
  input.value = "";
  input.focus();
  save();
  renderTasks();
  renderTimer();
});

taskList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const task = state.tasks.find((item) => item.id === button.closest(".task-item").dataset.id);
  if (!task) return;

  if (button.dataset.action === "edit") {
    editingTaskId = task.id;
    editForm.elements.taskTitle.value = task.title;
    editForm.elements.estimate.value = task.estimate;
    taskDialog.showModal();
    return;
  }
  if (button.dataset.action === "select") {
    state.activeTaskId = state.activeTaskId === task.id ? null : task.id;
  } else {
    task.done = !task.done;
    if (task.done && state.activeTaskId === task.id) state.activeTaskId = null;
  }
  save();
  renderTasks();
  renderTimer();
});

editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const task = state.tasks.find((item) => item.id === editingTaskId);
  if (!task) {
    taskDialog.close();
    return;
  }
  const title = editForm.elements.taskTitle.value.trim();
  if (!title) {
    editForm.elements.taskTitle.value = "";
    editForm.elements.taskTitle.reportValidity();
    return;
  }
  task.title = title;
  task.estimate = Number(editForm.elements.estimate.value);
  taskDialog.close();
  save();
  renderTasks();
  renderTimer();
});

byId("delete-task").addEventListener("click", () => {
  state.tasks = state.tasks.filter((item) => item.id !== editingTaskId);
  if (state.activeTaskId === editingTaskId) state.activeTaskId = null;
  taskDialog.close();
  byId("new-task").focus();
  save();
  renderTasks();
  renderTimer();
  announce("Task deleted.");
});

byId("open-settings").addEventListener("click", () => {
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = state.preferences[key] ?? defaultValue;
    const input = settingsForm.elements[key];
    if (input.type === "checkbox") input.checked = value;
    else input.value = value;
  }
  byId("alarm-preview-status").hidden = true;
  settingsDialog.showModal();
});

byId("preview-alarm").addEventListener("click", async () => {
  const feedback = byId("alarm-preview-status");
  const selected = settingsForm.elements.soundTone.value;
  const ready = await timerAudio.enable();
  feedback.hidden = ready;
  if (ready) timerAudio.play(selected);
  else feedback.textContent = "Sound preview is unavailable in this browser.";
});

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  for (const key of Object.keys(defaults)) {
    const input = settingsForm.elements[key];
    state.preferences[key] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
  }
  if (state.timer.deadline === null && state.timer.remaining === state.timer.duration) {
    setMode(state.timer.mode);
  }
  enableAudio();
  settingsDialog.close();
  save();
  renderAll();
  announce("Settings saved.");
});

function openRecords() {
  renderRecords();
  recordsDialog.showModal();
}

byId("report-period").addEventListener("change", renderRecords);
byId("open-records").addEventListener("click", openRecords);
byId("activity-records").addEventListener("click", openRecords);
for (const control of document.querySelectorAll("[data-close]")) {
  control.addEventListener("click", () => control.closest("dialog").close());
}

document.addEventListener("keydown", (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector("dialog[open]")) return;
  if (event.target.closest("a, button, input, textarea, select, [contenteditable]")) return;
  if (event.code === "Space") {
    event.preventDefault();
    toggleCountdown();
  } else if (event.key.toLowerCase() === "r") {
    resetCountdown();
  }
});

window.addEventListener("storage", (event) => {
  if (event.key !== storageKey) return;
  state = loadState();
  renderAll();
  tick();
});
document.addEventListener("visibilitychange", tick);

renderAll();
tick();
setInterval(tick, 250);
