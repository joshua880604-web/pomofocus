"use strict";

const storageKey = "kejian.workspace.v1";
const backupFormat = "pomofocus-workspace";
const defaults = {
  focus: 25, shortBreak: 5, longBreak: 15, interval: 4,
  autoBreak: false, autoFocus: false, sound: true, soundTone: "classic",
};
const modes = { focus: "Focus", shortBreak: "Short break", longBreak: "Long break" };
const byId = (id) => document.getElementById(id);
const icon = (name) => '<svg aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
const dateFormatter = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", weekday: "long" });
const reportRangeFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const reportFullRangeFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const reportMonthFormatter = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });
const historyFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const finishTimeFormatter = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const weekdayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const idleTitle = document.title;
const quantity = (amount, unit) => amount + " " + (amount === 1 ? unit : unit + "s");

const timerPanel = byId("timer-panel");
const timeDisplay = byId("time-display");
const toggleTimer = byId("toggle-timer");
const taskList = byId("task-list");
const templateList = byId("template-list");
const settingsDialog = byId("settings-dialog");
const settingsForm = byId("settings-form");
const recordsDialog = byId("records-dialog");
const taskDialog = byId("task-dialog");
const editForm = byId("edit-task-form");

let state = loadState();
let editingTaskId = null;
let toastTimeout;
let renderedDay;
let renderedPlanMinute;

function makeTimer(mode, preferences) {
  const duration = preferences[mode] * 60_000;
  return { mode, duration, remaining: duration, deadline: null };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.timer && saved.preferences && Array.isArray(saved.tasks) && Array.isArray(saved.sessions)) {
      if (!Array.isArray(saved.templates)) saved.templates = [];
      return saved;
    }
  } catch {
    // The workspace also works in memory when storage is unavailable.
  }
  return {
    preferences: { ...defaults },
    timer: makeTimer("focus", defaults),
    tasks: [],
    templates: [],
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

function remainingTime(now = Date.now()) {
  return state.timer.deadline === null ? state.timer.remaining : Math.max(0, state.timer.deadline - now);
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
  window.timerWakeLock?.setDeadline(deadline);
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
  renderTaskPlan();
}

function enableAudio() {
  if (state.preferences.sound) timerAudio.enable();
}

function setMode(mode) {
  state.timer = makeTimer(mode, state.preferences);
}

function startCountdown() {
  const timer = state.timer;
  timer.deadline = Date.now() + timer.remaining;
  if (timer.mode === "focus" && timer.remaining === timer.duration && !timer.analyticsRound) {
    timer.analyticsRound = window.timerAnalytics?.start("workspace", timer.duration);
  }
}

function breakAfterFocus(cycle) {
  return cycle >= state.preferences.interval ? "longBreak" : "shortBreak";
}

function nextMode() {
  return state.timer.mode === "focus" ? breakAfterFocus(state.cycle) : "focus";
}

function plannedDuration(now, sessions, hasPlannedTask) {
  const { timer, preferences } = state;
  let cycle = state.cycle;
  let elapsed = remainingTime(now);

  if (timer.mode === "focus") {
    const isFresh = timer.deadline === null && timer.remaining === timer.duration;
    if (isFresh || hasPlannedTask) sessions -= 1;
    if (sessions === 0) return elapsed;
    cycle += 1;
    const breakMode = breakAfterFocus(cycle);
    elapsed += preferences[breakMode] * 60_000;
    if (breakMode === "longBreak") cycle = 0;
  } else if (timer.mode === "longBreak") {
    cycle = 0;
  }

  // Schedule breaks between the remaining sessions, with no break after the last one.
  const breaks = sessions - 1;
  const longBreaks = Math.floor((Math.min(cycle, preferences.interval - 1) + breaks) / preferences.interval);
  const minutes = sessions * preferences.focus + (breaks - longBreaks) * preferences.shortBreak + longBreaks * preferences.longBreak;
  return elapsed + minutes * 60_000;
}

function renderTaskPlan(now = Date.now()) {
  renderedPlanMinute = Math.floor(now / 60_000);
  let sessions = 0;
  let hasPlannedTask = false;
  for (const task of state.tasks) {
    if (task.done || task.completed >= task.estimate) continue;
    sessions += task.estimate - task.completed;
    if (task.id === state.activeTaskId) hasPlannedTask = true;
  }

  byId("task-plan").hidden = sessions === 0;
  if (sessions === 0) return;
  const finish = new Date(Math.ceil((now + plannedDuration(now, sessions, hasPlannedTask)) / 60_000) * 60_000);
  const format = dayKey(finish) === dayKey(new Date(now)) ? finishTimeFormatter : historyFormatter;
  const time = byId("planned-finish");
  byId("planned-sessions").textContent = sessions;
  time.dateTime = finish.toISOString();
  time.textContent = format.format(finish);
}

function advanceTimer(finished) {
  const { mode, deadline, duration, analyticsRound } = state.timer;
  if (finished && mode === "focus") {
    const task = state.tasks.find((item) => item.id === state.activeTaskId);
    state.sessions.push({ endedAt: deadline, duration, taskTitle: task?.title ?? "", project: task?.project ?? "" });
    if (task) task.completed += 1;
    state.cycle = Math.min(state.cycle + 1, state.preferences.interval);
  }
  if (mode === "longBreak") state.cycle = 0;

  const upcoming = nextMode();
  setMode(upcoming);
  const autoStart = upcoming === "focus" ? state.preferences.autoFocus : state.preferences.autoBreak;
  if (finished && autoStart) startCountdown();
  save();
  if (finished && mode === "focus") window.timerAnalytics?.complete("workspace", duration, analyticsRound);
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
  const now = Date.now();
  if (state.timer.deadline !== null && remainingTime(now) === 0) {
    advanceTimer(true);
  } else if (state.timer.deadline !== null) {
    renderTime();
  }
  if (Math.floor(now / 60_000) !== renderedPlanMinute) renderTaskPlan(now);
  if (dayKey(new Date(now)) !== renderedDay) renderActivity();
}

function toggleCountdown() {
  if (state.timer.deadline === null) {
    enableAudio();
    startCountdown();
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
    if (task.project) {
      const project = document.createElement("small");
      project.className = "task-project";
      project.textContent = task.project;
      select.append(project);
      select.setAttribute("aria-label", task.title);
      select.setAttribute("aria-description", "Project " + task.project);
    }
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

function renderTemplates() {
  const focused = document.activeElement;
  let replacementFocus;
  const rows = document.createDocumentFragment();
  for (const template of state.templates) {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const estimate = document.createElement("small");
    const add = document.createElement("button");
    const remove = document.createElement("button");
    row.dataset.title = template.title;
    name.textContent = template.title;
    estimate.textContent = quantity(template.estimate, "planned session");
    if (template.project) estimate.textContent += " · " + template.project;
    name.append(estimate);
    for (const [button, action, label] of [[add, "add", "Add"], [remove, "remove", "Remove"]]) {
      button.type = "button";
      button.dataset.templateAction = action;
      button.className = "outline-button";
      button.textContent = label;
      button.setAttribute("aria-label", action === "add" ? "Add task from " + template.title + " template" : "Remove template for " + template.title);
      if (focused?.dataset.templateAction === action && focused.closest("li")?.dataset.title === template.title) {
        replacementFocus = button;
      }
    }
    row.append(name, add, remove);
    rows.append(row);
  }
  const wasInList = templateList.contains(focused);
  templateList.replaceChildren(rows);
  byId("empty-templates").hidden = state.templates.length > 0;
  if (wasInList) (replacementFocus ?? templateList.closest("details").querySelector("summary")).focus({ preventScroll: true });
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

function reportWindow() {
  const selected = byId("report-period").value;
  const period = selected === "all" ? null : Number(selected);
  const now = new Date();
  const dateAt = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return { period, now, dateAt, firstDay: period === null ? null : dateAt(1 - period), tomorrow: dateAt(1) };
}

function renderReportChart(buckets, monthly) {
  const chart = byId("report-chart");
  const peak = buckets.reduce((max, item) => Math.max(max, item.minutes), 0);
  byId("report-chart-title").textContent = monthly ? "Monthly focus" : "Daily focus";
  byId("report-peak").textContent = peak > 0 ? "Peak " + peak + " min" : "";
  byId("report-chart-empty").hidden = buckets.length > 0;
  chart.hidden = buckets.length === 0;
  chart.tabIndex = monthly ? 0 : -1;
  chart.classList.toggle("is-monthly", monthly);
  chart.style.setProperty("--report-days", Math.max(1, buckets.length));
  const bars = document.createDocumentFragment();
  const labels = [];
  for (const { label, shortLabel, minutes, current } of buckets) {
    const description = label + ": " + quantity(minutes, "minute");
    labels.push(description);
    const bar = document.createElement("div");
    bar.className = "report-bar";
    bar.classList.toggle("is-today", current);
    bar.title = description;
    const fill = document.createElement("span");
    fill.style.height = peak ? minutes / peak * 100 + "%" : "0%";
    bar.append(fill);
    if (shortLabel) bar.dataset.day = shortLabel;
    bars.append(bar);
  }
  chart.setAttribute("aria-label", (monthly ? "Focus minutes by active month. " : "Daily focus minutes. ") + labels.join(". "));
  chart.replaceChildren(bars);
}

function renderRecords() {
  const { period, now, dateAt, firstDay, tomorrow } = reportWindow();
  const monthly = period === null;
  const daily = new Map();
  const months = new Map();
  const groups = new Map();
  const projects = new Map();
  let earliest;
  let minutes = 0;
  let count = 0;
  for (const session of state.sessions.toReversed()) {
    const date = new Date(session.endedAt);
    if (!Number.isFinite(date.getTime()) || date >= tomorrow) continue;
    const key = dayKey(date);
    const sessionMinutes = session.duration / 60_000;
    daily.set(key, (daily.get(key) ?? 0) + sessionMinutes);
    if (firstDay && date < firstDay) continue;
    if (monthly) {
      if (!earliest || date < earliest) earliest = date;
      const month = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
      months.set(month, (months.get(month) ?? 0) + sessionMinutes);
    }
    minutes += sessionMinutes;
    count += 1;
    const task = session.taskTitle || "";
    const group = groups.get(task) ?? { minutes: 0, sessions: [] };
    group.minutes += sessionMinutes;
    group.sessions.push(session);
    groups.set(task, group);
    const project = session.project || "";
    const projectTotal = projects.get(project) ?? { minutes: 0, sessions: 0 };
    projectTotal.minutes += sessionMinutes;
    projectTotal.sessions += 1;
    projects.set(project, projectTotal);
  }

  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const buckets = monthly
    ? [...months.entries()].sort(([a], [b]) => a - b).map(([month, minutes]) => {
      const label = reportMonthFormatter.format(month);
      return { label, shortLabel: label, minutes, current: month === currentMonth };
    })
    : Array.from({ length: period }, (_, index) => {
      const date = dateAt(index + 1 - period);
      const current = index === period - 1;
      const showDay = period === 7 || (index % 7 === 0 && index < period - 4) || current;
      return { label: dateFormatter.format(date), shortLabel: showDay ? date.getDate() : "", minutes: daily.get(dayKey(date)) ?? 0, current };
    });
  const activeDays = monthly ? daily.size : buckets.filter(({ minutes }) => minutes > 0).length;
  let streak = 0;
  const streakStart = daily.has(dayKey(now)) ? 0 : -1;
  while (daily.has(dayKey(dateAt(streakStart - streak)))) streak += 1;
  const earliestDay = earliest && new Date(earliest.getFullYear(), earliest.getMonth(), earliest.getDate());
  byId("report-date-range").textContent = monthly
    ? (earliestDay ? reportFullRangeFormatter.formatRange(earliestDay, now) : "All time")
    : reportRangeFormatter.formatRange(firstDay, now);
  renderReportChart(buckets, monthly);
  byId("report-summary").textContent = quantity(count, "completed session") + (monthly ? " overall" : " in the last " + period + " days");
  byId("report-time").textContent = minutes + " min";
  byId("report-sessions").textContent = count;
  byId("download-report").disabled = count === 0;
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
  renderReportProjects(projects);
}

function renderReportProjects(projects) {
  const section = byId("report-projects");
  section.hidden = ![...projects.keys()].some(Boolean);
  const rows = document.createDocumentFragment();
  if (!section.hidden) {
    for (const [project, { minutes, sessions }] of [...projects].sort((a, b) => b[1].minutes - a[1].minutes)) {
      const row = document.createElement("li");
      const name = document.createElement("span");
      const total = document.createElement("span");
      name.textContent = project || "No project";
      total.textContent = quantity(minutes, "minute") + " · " + quantity(sessions, "session");
      row.append(name, total);
      rows.append(row);
    }
  }
  byId("report-project-list").replaceChildren(rows);
}

function csvText(value) {
  // Spreadsheet apps can interpret text fields as formulas.
  if (/^[\t\r\n]|^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(value)) value = "'" + value;
  return '"' + value.replaceAll('"', '""') + '"';
}

function downloadReport() {
  const { period, now, firstDay, tomorrow } = reportWindow();
  const rows = ["Completed at (UTC),Local date,Focus minutes,Task,Project"];
  for (const session of state.sessions.toReversed()) {
    const date = new Date(session.endedAt);
    if (!(date < tomorrow) || (firstDay && date < firstDay)) continue;
    rows.push([date.toISOString(), dayKey(date), session.duration / 60_000, csvText(session.taskTitle || "Open focus"), csvText(session.project || "")].join(","));
  }
  if (rows.length === 1) return;

  const scope = period === null ? "all-time" : period + "-days";
  downloadFile("pomofocus-" + scope + "-" + dayKey(now) + ".csv", "text/csv", ["\uFEFF", rows.join("\r\n"), "\r\n"]);
}

function downloadFile(filename, mimeType, parts) {
  const url = URL.createObjectURL(new Blob(parts, { type: mimeType + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBackup() {
  const data = {
    format: backupFormat,
    version: 1,
    tasks: state.tasks,
    templates: state.templates,
    sessions: state.sessions,
    preferences: { ...defaults, ...state.preferences },
  };
  downloadFile("pomofocus-backup-" + dayKey(new Date()) + ".json", "application/json", [JSON.stringify(data, null, 2), "\n"]);
}

function validateBackup(data) {
  if (data?.format !== backupFormat || data.version !== 1) return null;
  const { tasks, templates, sessions, preferences: savedPreferences } = data;
  if (![tasks, templates, sessions].every(Array.isArray) || !savedPreferences) return null;

  const inRange = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const validTitle = (title) => typeof title === "string" && title.length <= 100 && title.trim().length > 0;
  const validProject = (project) => project === undefined || project === "" || validTitle(project);
  const validPlan = (item) => validTitle(item?.title) && inRange(item.estimate, 1, 99) && validProject(item.project);
  const taskIds = new Set();
  for (const task of tasks) {
    if (!validPlan(task) || typeof task.id !== "string" || !task.id || taskIds.has(task.id) ||
        !inRange(task.completed, 0, Number.MAX_SAFE_INTEGER) || typeof task.done !== "boolean") return null;
    taskIds.add(task.id);
  }
  if (!templates.every(validPlan) || new Set(templates.map(({ title }) => title)).size !== templates.length) return null;
  for (const session of sessions) {
    if (!inRange(session?.endedAt, 0, 8_640_000_000_000_000) || typeof session.duration !== "number" ||
        !inRange(session.duration / 60_000, 1, 180) || !(session.taskTitle === "" || validTitle(session.taskTitle)) ||
        !validProject(session.project)) return null;
  }

  const preferences = {};
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = savedPreferences[key];
    if (typeof defaultValue === "boolean") {
      if (typeof value !== "boolean") return null;
    } else if (typeof defaultValue === "number") {
      if (!inRange(value, 1, key === "interval" ? 12 : 180)) return null;
    } else if (!["classic", "soft", "bell"].includes(value)) {
      return null;
    }
    preferences[key] = value;
  }
  return { tasks, templates, sessions, preferences, timer: makeTimer("focus", preferences), activeTaskId: null, cycle: 0 };
}

async function restoreBackup(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = "";
  if (!file) return;

  const status = byId("backup-status");
  let restored;
  try {
    restored = validateBackup(JSON.parse(await file.text()));
  } catch {
    // An unreadable or malformed file is handled like an invalid backup.
  }
  if (!settingsDialog.open) return;
  status.hidden = false;
  if (!restored) {
    status.textContent = "Choose a valid pomofocus.top workspace backup.";
    return;
  }
  if (!window.confirm("Replace your tasks, templates, focus records, and timer settings with this backup? The current timer will reset.")) {
    status.textContent = "Restore canceled.";
    return;
  }

  try {
    localStorage.setItem(storageKey, JSON.stringify(restored));
  } catch {
    status.textContent = "Your browser could not save this backup. Your current workspace is unchanged.";
    return;
  }
  state = restored;
  settingsDialog.close();
  renderAll();
  announce("Workspace restored.");
}

function renderAll() {
  renderTimer();
  renderTasks();
  renderTemplates();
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

function addTask(title, estimate, project = "") {
  const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
  state.tasks.push({ id, title, estimate, project, completed: 0, done: false });
  state.activeTaskId ??= id;
  save();
  renderTasks();
  renderTimer();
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
  addTask(title, 1);
  input.value = "";
  input.focus();
});

templateList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-template-action]");
  if (!button) return;
  const title = button.closest("li").dataset.title;
  const template = state.templates.find((item) => item.title === title);
  if (!template) return;
  if (button.dataset.templateAction === "add") {
    addTask(template.title, template.estimate, template.project);
    announce("Task added from template.");
  } else {
    state.templates = state.templates.filter((item) => item !== template);
    save();
    renderTemplates();
    announce("Template removed.");
  }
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
    editForm.elements.project.value = task.project ?? "";
    const projects = new Set();
    for (const entries of [state.tasks, state.templates, state.sessions]) {
      for (const { project } of entries) if (project) projects.add(project);
    }
    const options = [...projects].sort((a, b) => a.localeCompare(b)).map((project) => new Option(project, project));
    byId("project-names").replaceChildren(...options);
    byId("template-feedback").textContent = "";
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

function readTaskDraft() {
  const title = editForm.elements.taskTitle.value.trim();
  if (!title) editForm.elements.taskTitle.value = "";
  if (!editForm.reportValidity()) return null;
  return { title, estimate: Number(editForm.elements.estimate.value), project: editForm.elements.project.value.trim() };
}

byId("save-template").addEventListener("click", () => {
  const draft = readTaskDraft();
  if (!draft) return;
  const existing = state.templates.find((item) => item.title === draft.title);
  if (existing) Object.assign(existing, draft);
  else state.templates.push(draft);
  save();
  renderTemplates();
  byId("template-feedback").textContent = "Template saved.";
});

editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const task = state.tasks.find((item) => item.id === editingTaskId);
  if (!task) {
    taskDialog.close();
    return;
  }
  const draft = readTaskDraft();
  if (!draft) return;
  Object.assign(task, draft);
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
  byId("backup-status").hidden = true;
  window.timerWakeLock?.syncControl();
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
byId("download-report").addEventListener("click", downloadReport);
byId("download-backup").addEventListener("click", downloadBackup);
byId("choose-backup").addEventListener("click", () => byId("backup-file").click());
byId("backup-file").addEventListener("change", restoreBackup);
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
