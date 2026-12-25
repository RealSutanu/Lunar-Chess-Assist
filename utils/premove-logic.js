

(function (root) {
  "use strict";

  const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  function classifyCandidate({ isBest, bestCp, secondCp = null, candCp, sacrifice = false, isForced = false }) {
    if (isForced) return "Forced";
    const loss = bestCp - candCp;
    if (isBest || loss <= 0) {
      const gap = secondCp === null ? 0 : bestCp - secondCp;
      if (sacrifice && gap >= 150) return "Brilliant";
      if (gap >= 150) return "Great";
      return "Best";
    }
    if (bestCp >= 350 && candCp <= 100) return "Miss";
    if (loss <= 25) return "Excellent";
    if (loss <= 65) return "Good";
    if (loss <= 130) return "Inaccuracy";
    if (loss <= 240) return "Mistake";
    return "Blunder";
  }

  function filterIgnoredGrades(moves, classified, ignoreBrilliantGreat) {
    if (!ignoreBrilliantGreat || !Array.isArray(moves) || moves.length <= 1 || !Array.isArray(classified)) {
      return moves;
    }
    const blocked = new Set(["Brilliant", "Great"]);
    const filtered = moves.filter((_, idx) => !blocked.has(classified[idx]?.label));
    return filtered.length > 0 ? filtered : moves;
  }

  function nextOpeningMoveFromFen(fen, uciLine, ChessCtor) {
    if (!fen || !uciLine || typeof ChessCtor !== "function") return null;
    const tokens = String(uciLine).trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return null;
    const targetBoard = String(fen).trim().split(" ").slice(0, 3).join(" ");
    const game = new ChessCtor();
    for (let i = 0; i < tokens.length; i++) {
      const curBoard = game.fen().split(" ").slice(0, 3).join(" ");
      if (curBoard === targetBoard) {
        const nextUci = tokens[i];
        const move = game.move({
          from: nextUci.slice(0, 2),
          to: nextUci.slice(2, 4),
          promotion: nextUci.length === 5 ? nextUci[4] : "q",
        });
        return move ? { from: move.from, to: move.to, eval: "BOOK", uci: nextUci } : null;
      }
      const uci = tokens[i];
      const step = game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? uci[4] : "q",
      });
      if (!step) break;
    }
    return null;
  }

  function extractForcedMate(evalText, sideIsWhite, userIsWhite, maxMoves = 6) {
    const text = String(evalText || "").trim();
    if (!text.startsWith("#")) return null;
    const n = Number(text.slice(1));
    if (!Number.isFinite(n) || n === 0) return null;
    const mateForUser = userIsWhite ? n : -n;
    if (mateForUser >= 1 && mateForUser <= maxMoves) {
      return { mateIn: mateForUser, myTurn: sideIsWhite === userIsWhite };
    }
    return null;
  }

  function parseInfoLine(line) {
    if (typeof line !== "string" || !line.startsWith("info ")) return null;
    const depth = /\bdepth (\d+)/.exec(line);
    const score = /\bscore (cp|mate) (-?\d+)/.exec(line);
    if (!depth || !score) return null;
    const multipv = /\bmultipv (\d+)/.exec(line);
    const pv = /\bpv (\S+)/.exec(line);
    let cp;
    if (score[1] === "cp") {
      cp = Number(score[2]);
    } else {
      const moves = Number(score[2]);
      cp = (moves > 0 ? 1 : -1) * (10000 - Math.min(Math.abs(moves), 999) * 10);
    }
    return {
      depth: Number(depth[1]),
      multipv: multipv ? Number(multipv[1]) : 1,
      cp,
      move: pv ? pv[1] : null,
    };
  }

  function handshake(worker, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      let stage = "uci";
      const timer = setTimeout(() => finish(new Error("engine did not start")), timeoutMs);
      const finish = (err) => {
        clearTimeout(timer);
        worker.removeEventListener("message", onMessage);
        err ? reject(err) : resolve();
      };
      const onMessage = (event) => {
        const msg = typeof event.data === "string" ? event.data : "";
        if (stage === "uci" && msg === "uciok") {
          stage = "ready";
          worker.postMessage("isready");
        } else if (stage === "ready" && msg === "readyok") {
          finish(null);
        }
      };
      worker.addEventListener("message", onMessage);
      worker.postMessage("uci");
    });
  }

  function runSearch(worker, fen, depth, multipv, timeoutMs = 8000) {
    return new Promise((resolve) => {
      const lines = new Map();
      let bestMove = null;
      let done = false;
      let stopTimer = null;

      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(stopTimer);
        worker.removeEventListener("message", onMessage);
        resolve({ bestMove, lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv) });
      };
      const onMessage = (event) => {
        const msg = typeof event.data === "string" ? event.data : "";
        if (msg.startsWith("info ")) {
          const info = parseInfoLine(msg);
          if (info && info.move) lines.set(info.multipv, info);
        } else if (msg.startsWith("bestmove")) {
          bestMove = msg.split(/\s+/)[1] || null;
          finish();
        }
      };

      stopTimer = setTimeout(() => {
        worker.postMessage("stop");
        setTimeout(finish, 1500);                                       
      }, timeoutMs);

      worker.addEventListener("message", onMessage);
      worker.postMessage(`setoption name MultiPV value ${multipv}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${depth}`);
    });
  }

  function fenAfter(fen, uci, Chess) {
    const game = new Chess(fen);
    const move = game.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length === 5 ? uci[4] : "q",
    });
    return move ? game.fen() : null;
  }

  function isSacrifice(fen, uci, Chess) {
    const game = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const captured = game.get(to);
    const moving = game.get(from);
    if (!moving) return false;
    const move = game.move({ from, to, promotion: uci.length === 5 ? uci[4] : "q" });
    if (!move) return false;
    const attacked = game.moves({ verbose: true }).some((m) => m.to === to && m.captured);
    if (!attacked) return false;
    const given = PIECE_VALUE[moving.type] || 0;
    const won = captured ? PIECE_VALUE[captured.type] || 0 : 0;
    return given > won;
  }

  const api = {
    PIECE_VALUE,
    classifyCandidate,
    filterIgnoredGrades,
    nextOpeningMoveFromFen,
    extractForcedMate,
    parseInfoLine,
    handshake,
    runSearch,
    fenAfter,
    isSacrifice,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PremoveLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
