"use strict";

const clockCalculation = document.getElementById("clock-calculation");
const localTime = document.getElementById("local-time");
const localDate = document.getElementById("local-date");
const futureTime = document.getElementById("future-time");
const futureDate = document.getElementById("future-date");
const localZone = document.getElementById("local-zone");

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
  showTime(futureTime, futureDate, new Date(now + 25 * minuteMs));
  refresh = setTimeout(updateTimes, minuteMs - now % minuteMs);
}

localZone.textContent = "Local time zone: " + timeFormat.resolvedOptions().timeZone.replaceAll("_", " ");
updateTimes();
clockCalculation.hidden = false;

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateTimes();
});
window.addEventListener("pageshow", updateTimes);
