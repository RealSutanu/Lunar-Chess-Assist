

(function (root) {
  "use strict";

  const STYLE = {
    Brilliant: { glyph: "!!", bg: "#22d3ee", fg: "#04161a", label: "Brilliant" },
    Great: { glyph: "!", bg: "#3b82f6", fg: "#ffffff", label: "Great" },
    Best: { glyph: "\u2605", bg: "#22c55e", fg: "#06210f", label: "Best" },
    Excellent: { glyph: "\u2713", bg: "#81b64c", fg: "#06210f", label: "Excellent" },
    Good: { glyph: "\u2713", bg: "#95b776", fg: "#142006", label: "Good" },
    Book: { glyph: "B", bg: "#d5a47d", fg: "#2a1608", label: "Book" },
    Forced: { glyph: "\u2192", bg: "#96af8b", fg: "#0b1a0c", label: "Forced" },
    Inaccuracy: { glyph: "?!", bg: "#facc15", fg: "#2a2100", label: "Inaccuracy" },
    Mistake: { glyph: "?", bg: "#fb923c", fg: "#2a1202", label: "Mistake" },
    Miss: { glyph: "\u2715", bg: "#ff7769", fg: "#2d0704", label: "Miss" },
    Blunder: { glyph: "??", bg: "#ef4444", fg: "#ffffff", label: "Blunder" },
  };

  function moverCp(evalText, sideIsWhite) {
    const text = String(evalText || "").trim();
    let white;
    if (text.startsWith("#")) {
      const n = Number(text.slice(1));
      if (!Number.isFinite(n) || n === 0) return 0;
      white = (n > 0 ? 1 : -1) * (10000 - Math.min(Math.abs(n), 999) * 10);
    } else {
      const v = Number(text.replace("+", ""));
      if (!Number.isFinite(v)) return 0;
      white = Math.round(v * 100);
    }
    return sideIsWhite ? white : -white;
  }

  function uciOf(fen, move) {
    const piece = new Chess(fen).get(move.from);
    const promotes = piece && piece.type === "p" && (move.to[1] === "1" || move.to[1] === "8");
    return move.from + move.to + (promotes ? move.promotion || move.uci?.[4] || "q" : "");
  }

  function classify(fen, moves, sideIsWhite) {
    const rules = root.PremoveLogic;
    if (!rules || !moves || moves.length === 0) return [];
    const lines = moves.map((m) => ({
      from: m.from,
      to: m.to,
      uci: uciOf(fen, m),
      cp: moverCp(m.eval, sideIsWhite),
      evalText: String(m.eval || ""),
    }));
    const bestCp = lines[0].cp;
    const secondCp = lines.length > 1 ? lines[1].cp : null;
    const isForced = lines.length === 1;
    return lines.map((line, index) => ({
      uci: line.uci,
      from: line.from,
      to: line.to,
      cp: line.cp,
      evalText: line.evalText,
      label: rules.classifyCandidate({
        isBest: index === 0,
        bestCp,
        secondCp,
        candCp: line.cp,
        sacrifice: rules.isSacrifice(fen, line.uci, Chess),
        isForced,
      }),
    }));
  }

  root.PreAnalyzeLogic = { STYLE, moverCp, classify, uciOf };
})(typeof window !== "undefined" ? window : globalThis);
