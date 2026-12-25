// Tempo: keeps auto-move delays inside the per-move time budget.
// LCATempo.delay(config) -> milliseconds (replaces randomIntBetween(delay0, delay)).
(function () {
  "use strict";

  const SELECTORS = [
    ".clock-bottom .clock-time-monospace",
    '.clock-bottom [data-cy="clock-time"]',
    ".clock-bottom",
    ".rclock-bottom .time",
    ".rclock-bottom",
  ];

  function readClockMs() {
    for (const selector of SELECTORS) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const match = (el.textContent || "").replace(/\s+/g, "").match(/\d+(?::\d{1,2}){1,2}(?:[.,]\d+)?|\d+[.,]\d+/);
      if (!match) continue;
      const ms = OneChessTempo.parseClock(match[0]);
      if (ms !== null) return ms;
    }
    return null;
  }

  function plainDelay(min, max) {
    return typeof randomIntBetween === "function"
      ? randomIntBetween(min, max)
      : Math.floor(min + Math.random() * (max - min));
  }

  function delay(config) {
    const min = Number(config?.delay0) || 0;
    const max = Math.max(min, Number(config?.delay) || 0);
    if (!window.OneChessTempo) return plainDelay(min, max);
    try {
      const clock = readClockMs();
      const control = OneChessTempo.resolve(config, clock === null ? {} : { remainingMs: clock });
      // Auto mode without a readable clock: leave the user's delay untouched.
      let remainingMs = control.remainingMs;
      if (remainingMs === null && control.baseMs) remainingMs = control.baseMs; // preset/custom fallback
      if (remainingMs === null) return plainDelay(min, max);
      const turn = OneChessTempo.createTurn(config, {
        remainingMs,
        baseMs: control.baseMs,
        incrementMs: control.incrementMs,
      });
      return OneChessTempo.delay(turn, min, max);
    } catch (_) {
      return plainDelay(min, max);
    }
  }

  window.LCATempo = { delay, readClockMs };
})();
