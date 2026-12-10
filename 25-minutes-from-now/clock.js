"use strict";

const clockCalculation = document.getElementById("clock-calculation");
const adjustmentMinutes = Number(clockCalculation.dataset.offsetMinutes ?? 25);
const localTime = document.getElementById("local-time");
const localDate = document.getElementById("local-date");
const resultTime = clockCalculation.querySelector("[data-clock-result-time], #future-time");
const resultDate = clockCalculation.querySelector("[data-clock-result-date], #future-date");
const localZone = document.getElementById("local-zone");
const copyResult = clockCalculation.querySelector("[data-copy-result]");

const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const minuteMs = 60_000;
let refresh;

function showTime(time, date, value) {
  time.dateTime = value.toISOString();
  time.textContent = timeFormat.format(value);
  const offsetMinutes = -value.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offsetMinutes) % 60).padStart(2, "0");
  const offset = "UTC" + (offsetMinutes < 0 ? "−" : "+") + hours + ":" + minutes;
  date.textContent = dateFormat.format(value) + " (" + offset + ")";
}

function updateTimes() {
  clearTimeout(refresh);
  const now = Date.now();
  showTime(localTime, localDate, new Date(now));
  showTime(resultTime, resultDate, new Date(now + adjustmentMinutes * minuteMs));
  refresh = setTimeout(updateTimes, minuteMs - now % minuteMs);
}

localZone.textContent = "Local time zone: " + timeFormat.resolvedOptions().timeZone.replaceAll("_", " ");
updateTimes();
clockCalculation.hidden = false;

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateTimes();
});
window.addEventListener("pageshow", updateTimes);

if (copyResult) {
  const feedback = clockCalculation.querySelector("[data-copy-feedback]");
  const copyValue = clockCalculation.querySelector("[data-copy-value]");
  copyResult.addEventListener("click", async () => {
    updateTimes();
    const result = resultTime.textContent + " " + resultDate.textContent;
    try {
      await navigator.clipboard.writeText(result);
      copyValue.hidden = true;
      feedback.textContent = "Result copied.";
    } catch {
      copyValue.value = result;
      copyValue.hidden = false;
      copyValue.focus({ preventScroll: true });
      copyValue.select();
      feedback.textContent = "Copy the selected result.";
    }
  });
}
