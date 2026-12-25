(function (root) {
  "use strict";

  const ENGINE_IDS = Object.freeze([
    "orvath",
    "zerath",
    "vaelthor",
    "eryndor",
    "drawfish",
  ]);
  const ENGINE_SET = new Set(ENGINE_IDS);
  const clamp = (value, min, max, fallback) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };

  function readConfig() {
    try {
      if (typeof config === "object" && config) return config;
    } catch (_) {}
    return root.config || {};
  }

  function sideScore(line) {
    if (line && line.sideMate !== null && line.sideMate !== undefined) {
      const mate = Number(line.sideMate);
      return Number.isFinite(mate) ? `#${mate}` : null;
    }
    if (!line || line.sideCp === null || line.sideCp === undefined) return null;
    const cp = Number(line.sideCp);
    if (!Number.isFinite(cp)) return null;
    const value = (cp / 100).toFixed(2);
    return cp >= 0 ? `+${value}` : value;
  }

  function fromUci(uci, fen, side, line = {}) {
    if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(uci)) return null;
    const move = {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      eval: sideScore(line),
      fen,
      side,
      uci,
      pv: Array.isArray(line.pv) ? line.pv.slice() : [uci],
      depth: Number.isFinite(Number(line.depth)) ? Number(line.depth) : undefined,
      cp: Number.isFinite(Number(line.sideCp)) ? Number(line.sideCp) : undefined,
      scoreType: line.sideMate !== null && line.sideMate !== undefined ? "mate" : "cp",
    };
    if (uci.length === 5) move.promotion = uci[4].toLowerCase();
    if (line.sideMate !== null && line.sideMate !== undefined) move.mate = Number(line.sideMate);
    return move;
  }

  class OvumEngineAdapter {
    constructor(engineId) {
      if (!ENGINE_SET.has(String(engineId || "").toLowerCase())) {
        throw new RangeError(`Unsupported Ovum engine: ${engineId}`);
      }
      this.engineId = String(engineId).toLowerCase();
    }

    static isSupported(engineId) {
      return ENGINE_SET.has(String(engineId || "").toLowerCase());
    }

    get options() {
      const cfg = readConfig();
      return {
        depth: clamp(cfg.depth, 1, 12, 8),
        moveTimeMs: clamp(cfg.ovumMoveTimeMs, 100, 5000, 700),
        multiPV: clamp(cfg.lines, 1, 6, 3),
        elo: clamp(cfg.elo, 600, 2400, 1650),
      };
    }

    async analyze(fen, options = {}) {
      if (!root.chrome?.runtime?.sendMessage) {
        throw new Error("Ovum engine bridge is unavailable in this browser context");
      }
      const request = {
        type: "LCA_OVUM_ANALYZE",
        engine: this.engineId,
        fen: String(fen || ""),
        options: { ...this.options, ...options },
      };
      const response = await new Promise((resolve, reject) => {
        root.chrome.runtime.sendMessage(request, (result) => {
          const runtimeError = root.chrome.runtime.lastError;
          if (runtimeError) return reject(new Error(runtimeError.message));
          resolve(result);
        });
      });
      if (!response?.ok || !response.analysis) {
        throw new Error(response?.error || "Ovum analysis did not return a result");
      }
      return response.analysis;
    }

    async getMovesByFen(fen, side) {
      const analysis = await this.analyze(fen);
      if (analysis.status !== "ok") return [];
      const lines = Array.isArray(analysis.lines) ? analysis.lines : [];
      const moves = lines
        .map((line) => fromUci(line.uci || line.pv?.[0], fen, side, line))
        .filter(Boolean);
      if (!moves.length && analysis.uci) {
        const bestLine = lines.find((line) => line.uci === analysis.uci) || {};
        const best = fromUci(analysis.uci, fen, side, bestLine);
        if (best) moves.push(best);
      }
      return moves;
    }

    async getBestMove(fen) {
      const analysis = await this.analyze(fen);
      if (analysis.status !== "ok") return null;
      const side = String(fen || "").split(/\s+/)[1] === "b" ? "black" : "white";
      const bestLine = analysis.lines?.find((line) => line.uci === analysis.uci) || {};
      return fromUci(analysis.uci, fen, side, bestLine);
    }
  }

  root.OvumEngineAdapter = OvumEngineAdapter;
})(globalThis);
