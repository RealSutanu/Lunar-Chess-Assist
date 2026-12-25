(function (root) {
  "use strict";

  const PRESETS = ["1+0", "1+1", "2+1", "3+0", "3+2", "5+0", "5+3", "10+0", "10+5", "15+10"];
  const finite = value => typeof value === "number" && Number.isFinite(value);
  const boundedInteger = (value, fallback, min, max) =>
    finite(value) && Number.isInteger(value) && value >= min && value <= max ? value : fallback;

  function parseTimeControl(text) {
    if (typeof text !== "string") return null;
    const match = text.trim().match(/^(\d{1,4}(?:\.\d{1,2})?)\s*\+\s*(\d{1,4})$/);
    if (!match) return null;
    const baseMs = Math.round(Number(match[1]) * 60000), incrementMs = Number(match[2]) * 1000;
    if (baseMs <= 0 || baseMs > 86400000 || incrementMs > 3600000) return null;
    return { baseMs, incrementMs, label: `${Number(match[1])}+${Number(match[2])}` };
  }

  function parseClock(text) {
    if (typeof text !== "string") return null;
    const value = text.trim().replace(",", ".");
    if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d{1,3})?$/.test(value)) return null;
    const parts = value.split(":").map(Number);
    if (parts.slice(1).some(part => part >= 60)) return null;
    const ms = Math.round(parts.reduce((total, part) => total * 60 + part, 0) * 1000);
    return Number.isSafeInteger(ms) && ms <= 86400000 ? ms : null;
  }

  function normalize(config = {}) {
    const input = config && typeof config === "object" && !Array.isArray(config) ? config : {};
    const preset = parseTimeControl(input.tempoMode);
    return {
      tempoMode: input.tempoMode === "custom" ? "custom" : preset?.label || "auto",
      tempoBaseSeconds: boundedInteger(input.tempoBaseSeconds, 180, 1, 86400),
      tempoIncrementSeconds: boundedInteger(input.tempoIncrementSeconds, 0, 0, 3600),
    };
  }

  function resolve(config, observed = {}) {
    const cfg = normalize(config);
    const reading = observed && typeof observed === "object" ? observed : {};
    const remainingMs = finite(reading.remainingMs) && reading.remainingMs >= 0 ? reading.remainingMs : null;
    let baseMs = null, incrementMs = 0, label = "Auto", source = "unknown";
    const preset = parseTimeControl(cfg.tempoMode);
    if (preset || cfg.tempoMode === "custom") {
      baseMs = preset ? preset.baseMs : cfg.tempoBaseSeconds * 1000;
      incrementMs = preset ? preset.incrementMs : cfg.tempoIncrementSeconds * 1000;
      label = preset ? preset.label : `${cfg.tempoBaseSeconds}s + ${cfg.tempoIncrementSeconds}s`;
      source = preset ? "preset" : "custom";
    } else {
      if (finite(reading.baseMs) && reading.baseMs > 0 && reading.baseMs <= 86400000) baseMs = reading.baseMs;
      if (finite(reading.incrementMs) && reading.incrementMs >= 0 && reading.incrementMs <= 3600000) incrementMs = reading.incrementMs;
      source = baseMs !== null ? "detected" : remainingMs !== null ? "clock" : "unknown";
      label = baseMs !== null ? `${baseMs / 60000}+${incrementMs / 1000}` : remainingMs !== null ? "Auto · clock detected" : "Auto · clock unavailable";
    }
    return { remainingMs, incrementMs, baseMs, label, source };
  }

  function createTurn(config, observed = {}, now = Date.now()) {
    const control = resolve(config, observed);
    const startedAt = finite(now) ? now : Date.now();
    const clockKnown = control.remainingMs !== null;
    const clockSafetyMs = clockKnown ? Math.min(500, control.remainingMs * 0.1) : 0;
    const availableMs = clockKnown ? Math.max(0, control.remainingMs - clockSafetyMs) : 600;
    const allocationMs = clockKnown
      ? Math.floor(Math.min(15000, availableMs, control.remainingMs / 24 + control.incrementMs * 0.75))
      : 600;
    const inputReserveMs = Math.min(allocationMs, Math.max(40, Math.min(250, Math.floor(allocationMs * 0.2))));
    const deadline = startedAt + allocationMs;
    return { ...control, startedAt, deadline, searchDeadline: deadline - inputReserveMs,
      inputReserveMs, allocationMs, clockSafetyMs, clockKnown };
  }

  function remaining(turn, now = Date.now()) {
    return finite(turn?.deadline) && finite(now) ? Math.max(0, Math.floor(turn.deadline - now)) : 0;
  }

  function searchBudget(turn, now = Date.now()) {
    return finite(turn?.searchDeadline) && finite(now) ? Math.max(0, Math.floor(turn.searchDeadline - now)) : 0;
  }

  function delay(turn, min, max, now = Date.now()) {
    const minimum = finite(min) ? Math.max(0, min) : 0;
    const maximum = finite(max) ? Math.max(minimum, max) : minimum;
    const reserve = finite(turn?.inputReserveMs) ? Math.max(0, turn.inputReserveMs) : 0;
    const available = Math.max(0, remaining(turn, now) - reserve);
    return Math.floor(Math.min(available, minimum + Math.random() * (maximum - minimum)));
  }

  const api = Object.freeze({ PRESETS: Object.freeze(PRESETS), parseClock, parseTimeControl,
    normalize, resolve, createTurn, remaining, searchBudget, delay });
  root.OneChessTempo = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
