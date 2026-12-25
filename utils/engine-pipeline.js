// Wraps the active engine so every candidate list goes through:
// repertoire -> legality -> ignore !!/! -> playstyle -> pre-analysis overlay.
(function () {
  "use strict";

  const colorOf = (fen) => String(fen || "").split(" ")[1] || "w";

  function legalOnly(fen, moves) {
    if (typeof Chess !== "function" || !Array.isArray(moves)) return Array.isArray(moves) ? moves : [];
    let legal;
    try { legal = new Chess(fen).moves({ verbose: true }); } catch (_) { return moves; }
    return moves.filter((m) => {
      if (!m || !m.from || !m.to) return false;
      const promo = m.promotion || (m.uci && m.uci[4]) || undefined;
      return legal.some((c) => c.from === m.from && c.to === m.to && (!c.promotion || !promo || c.promotion === promo));
    });
  }

  function hasRepertoire(cfg, side) {
    const line = String(side)[0].toLowerCase() === "b" ? cfg.repertoireBlack : cfg.repertoireWhite;
    return cfg.repertoireEnabled === true && typeof line === "string" && line.trim().length > 0;
  }

  function repertoireMove(cfg, fen, side) {
    if (!hasRepertoire(cfg, side) || !window.OneChessRepertoire) return null;
    try { return OneChessRepertoire.next(fen, side, cfg, Chess); } catch (_) { return null; }
  }

  function process(cfg, fen, side, raw) {
    let moves = legalOnly(fen, Array.isArray(raw) ? raw : []);
    const userWhite = String(side).toLowerCase() === "white";

    if (cfg.ignoreBrilliantGreat && moves.length > 1 && window.PreAnalyzeLogic && window.PremoveLogic) {
      try {
        const classified = PreAnalyzeLogic.classify(fen, moves, userWhite);
        moves = PremoveLogic.filterIgnoredGrades(moves, classified, true);
      } catch (_) {}
    }
    if (window.OneChessStyle) {
      try { moves = OneChessStyle.select(fen, side, moves, { gmStyle: window.lcaGmStyle || "engine" }, Chess); } catch (_) {}
    }
    if (window.LCAPreAnalyze) {
      try { window.LCAPreAnalyze.publish(fen, side, moves); } catch (_) {}
    }
    return moves;
  }

  window.LCAWrapEngine = function (inst, getCfg) {
    if (!inst || typeof inst !== "object") return inst;
    return new Proxy(inst, {
      get(target, prop) {
        if (prop === "getMovesByFen") {
          return async (fen, side, ...rest) => {
            const cfg = getCfg() || {};
            const rep = repertoireMove(cfg, fen, side);
            if (rep) {
              if (window.LCAPreAnalyze) { try { window.LCAPreAnalyze.publish(fen, side, [rep]); } catch (_) {} }
              return [rep];
            }
            const raw = await target.getMovesByFen(fen, side, ...rest);
            return process(cfg, fen, side, raw);
          };
        }
        if (prop === "getBestMove") {
          return async (fen, ...rest) => {
            const cfg = getCfg() || {};
            const side = colorOf(fen) === "w" ? "white" : "black";
            const rep = repertoireMove(cfg, fen, side);
            if (rep) return rep;
            return target.getBestMove(fen, ...rest);
          };
        }
        const v = target[prop];
        return typeof v === "function" ? v.bind(target) : v;
      },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  };
})();
