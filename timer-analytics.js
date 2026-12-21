"use strict";

window.timerAnalytics = (() => {
  const eventHistoryKey = "pomofocus.analytics.completedRounds";
  const databaseName = "pomofocus.analytics";
  const storeName = "completedRounds";

  function send(event, parameters = {}) {
    if (typeof window.gtag !== "function") return false;
    try {
      window.gtag("event", event, parameters);
      return true;
    } catch {
      return false;
    }
  }

  function sendTimer(event, tool, duration) {
    return Boolean(tool) && send(event, { timer_tool: tool, timer_duration_minutes: duration / 60_000 });
  }

  function start(tool, duration) {
    if (!sendTimer("timer_start", tool, duration)) return null;
    return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function claimEvent(key) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        try {
          // A read-write transaction makes the claim atomic across tabs.
          const transaction = database.transaction(storeName, "readwrite");
          const store = transaction.objectStore(storeName);
          const read = store.get(eventHistoryKey);
          let claimed = false;
          read.onsuccess = () => {
            const eventKeys = read.result ?? [];
            if (eventKeys.includes(key)) return;
            claimed = true;
            store.put([...eventKeys.slice(-63), key], eventHistoryKey);
          };
          transaction.oncomplete = () => {
            database.close();
            resolve(claimed);
          };
          transaction.onabort = () => {
            database.close();
            reject(transaction.error);
          };
        } catch (error) {
          database.close();
          reject(error);
        }
      };
    });
  }

  function sendOnce(key, event, tool, duration) {
    function sendFromFallback() {
      try {
        const saved = JSON.parse(localStorage.getItem(eventHistoryKey));
        const eventKeys = Array.isArray(saved) ? saved : [];
        if (eventKeys.includes(key)) return;
        localStorage.setItem(eventHistoryKey, JSON.stringify([...eventKeys.slice(-63), key]));
      } catch {
        // Analytics can still run when storage is unavailable.
      }
      sendTimer(event, tool, duration);
    }

    claimEvent(key).then((claimed) => {
      if (claimed) sendTimer(event, tool, duration);
    }, () => {
      if (navigator.locks) navigator.locks.request(eventHistoryKey, sendFromFallback).catch(sendFromFallback);
      else sendFromFallback();
    });
  }

  function startAutomatic(tool, duration, round) {
    if (!tool || typeof window.gtag !== "function") return null;
    sendOnce("start:" + round, "timer_start", tool, duration);
    return round;
  }

  function complete(tool, duration, round) {
    if (!round || typeof window.gtag !== "function") return;
    sendOnce(round, "timer_complete", tool, duration);
  }

  return {
    start,
    startAutomatic,
    complete,
    startStopwatch: () => send("stopwatch_start"),
    recordFirstLap: () => send("stopwatch_first_lap"),
    copyStopwatchLaps: () => send("stopwatch_copy_laps")
  };
})();
