"use strict";

window.timerAnalytics = (() => {
  const completedKey = "pomofocus.analytics.completedRounds";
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

  function claimCompletion(round) {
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
          const read = store.get(completedKey);
          let claimed = false;
          read.onsuccess = () => {
            const rounds = read.result ?? [];
            if (rounds.includes(round)) return;
            claimed = true;
            store.put([...rounds.slice(-63), round], completedKey);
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

  function complete(tool, duration, round) {
    if (!round || typeof window.gtag !== "function") return;

    function sendFromFallback() {
      try {
        const saved = JSON.parse(localStorage.getItem(completedKey));
        const rounds = Array.isArray(saved) ? saved : [];
        if (rounds.includes(round)) return;
        localStorage.setItem(completedKey, JSON.stringify([...rounds.slice(-63), round]));
      } catch {
        // Analytics can still run when storage is unavailable.
      }
      sendTimer("timer_complete", tool, duration);
    }

    claimCompletion(round).then((claimed) => {
      if (claimed) sendTimer("timer_complete", tool, duration);
    }, () => {
      if (navigator.locks) navigator.locks.request(completedKey, sendFromFallback).catch(sendFromFallback);
      else sendFromFallback();
    });
  }

  return {
    start,
    complete,
    startStopwatch: () => send("stopwatch_start"),
    recordFirstLap: () => send("stopwatch_first_lap"),
    copyStopwatchLaps: () => send("stopwatch_copy_laps")
  };
})();
