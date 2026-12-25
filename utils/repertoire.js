(function (root) {
  "use strict";
  const cache = new Map();

  function positionKey(fen, ChessCtor = typeof Chess === "function" ? Chess : root.Chess) {
    const fields = String(fen || "").trim().split(/\s+/);
    if (fields.length < 4 || !/^[wb]$/.test(fields[1])) return "";
    if (fields[3] !== "-" && typeof ChessCtor === "function") {
      try {
        const board = new ChessCtor();
        if (!board.load(fields.slice(0, 4).join(" ") + " 0 1")) return "";
        if (!board.moves({ verbose: true }).some(move => String(move.flags).includes("e"))) fields[3] = "-";
      } catch (_) { return ""; }
    }
    return fields.slice(0, 4).join(" ");
  }

  function fromPgn(text, Chess) {
    if (typeof text !== "string") throw new Error("A PGN import must contain chess game text.");
    if (text.length > 32768) throw new Error("A PGN import must be at most 32,768 characters.");
    if (typeof Chess !== "function") throw new Error("The chess rules engine is unavailable.");
    const initial = new Chess().fen(), branches = [], stack = [];
    let board = new Chess(), line = [], previous = null, offset = 0, game = 0;
    const save = () => {
      if (!line.length) return;
      const branch = line.join(" ");
      const found = branches.find(item => item.text === branch);
      if (!found) branches.push({ text: branch, game, variation: stack.length ? 1 : 0, order: branches.length });
      else if (!stack.length) found.variation = 0;
      if (branches.length > 128) throw new Error("Use at most 128 repertoire branches.");
    };
    const reset = () => { board = new Chess(); line = []; previous = null; game++; };
    const invalid = message => { throw new Error(`Invalid PGN: ${message}`); };
    while (offset < text.length) {
      const rest = text.slice(offset), char = rest[0];
      if (/\s/.test(char)) { offset++; continue; }
      if (char === "{") {
        const end = text.indexOf("}", offset + 1);
        if (end < 0) invalid("unclosed comment.");
        offset = end + 1; continue;
      }
      if (char === ";" || char === "%" && (offset === 0 || /[\r\n]/.test(text[offset - 1]))) {
        const end = text.indexOf("\n", offset + 1);
        offset = end < 0 ? text.length : end + 1; continue;
      }
      if (char === "[") {
        const tag = rest.match(/^\[\s*([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\s*\]/);
        if (!tag) invalid("malformed game header.");
        if (stack.length) invalid("game header inside a variation.");
        if (line.length) { save(); reset(); }
        if (tag[1].toLowerCase() === "fen" && tag[2] !== initial) {
          invalid("repertoires must start from the initial chess position.");
        }
        if (tag[1].toLowerCase() === "variant" && !/^(standard|chess|normal)$/i.test(tag[2])) {
          invalid("only standard chess is supported.");
        }
        offset += tag[0].length; continue;
      }
      if (char === "(") {
        if (!previous) invalid("a variation must follow a move.");
        if (stack.length >= 32) invalid("variations may nest at most 32 levels.");
        stack.push({ board, line, previous });
        board = new Chess(previous.fen); line = previous.line.slice(); previous = null;
        offset++; continue;
      }
      if (char === ")") {
        if (!stack.length) invalid("unmatched closing variation.");
        if (!previous) invalid("empty variation.");
        save();
        ({ board, line, previous } = stack.pop());
        offset++; continue;
      }
      const token = rest.match(/^[^\s(){}\[\];]+/);
      if (!token) invalid(`unexpected character at ${offset + 1}.`);
      offset += token[0].length;
      let san = token[0].replace(/^\d+\.(?:\.\.)?/, "").replace(/^\.\.\./, "");
      if (!san || /^\$\d+$/.test(san) || /^[!?]+$/.test(san)) continue;
      san = san.replace(/\$\d+$/, "").replace(/[!?]+$/, "");
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) {
        if (stack.length) invalid("a game result cannot terminate a variation.");
        save(); reset(); continue;
      }
      if (line.length >= 256) invalid("a branch exceeds 256 plies.");
      const before = { fen: board.fen(), line: line.slice() };
      let detail;
      try { detail = board.move(san.replace(/^0-0-0/, "O-O-O").replace(/^0-0/, "O-O")); }
      catch (_) { detail = null; }
      if (!detail) invalid(`illegal move ${san} at ply ${line.length + 1}.`);
      previous = before;
      line.push(detail.from + detail.to + (detail.promotion || ""));
    }
    if (stack.length) invalid("unclosed variation.");
    save();
    if (!branches.length) invalid("no legal moves found.");
    branches.sort((a, b) => a.game - b.game || a.variation - b.variation || a.order - b.order);
    return validate(branches.map(branch => branch.text).join("\n"), Chess);
  }

  function compile(text, Chess) {
    if (typeof text !== "string") throw new Error("A repertoire must contain UCI move lines.");
    if (text.length > 32768) throw new Error("A repertoire must be at most 32,768 characters.");
    if (typeof Chess !== "function") throw new Error("The chess rules engine is unavailable.");
    const normalized = [...new Set(text.replace(/\r/g, "").split("\n")
      .map(line => line.trim().toLowerCase().replace(/\s+/g, " ")).filter(Boolean))];
    if (normalized.length > 128) throw new Error("Use at most 128 repertoire branches.");
    const key = normalized.join("\n");
    const existing = cache.get(key);
    if (existing?.Chess === Chess) return existing;
    const positions = new Map();
    for (const [lineIndex, line] of normalized.entries()) {
      const tokens = line.split(" "), board = new Chess();
      if (tokens.length > 256) throw new Error(`Branch ${lineIndex + 1} exceeds 256 plies.`);
      for (const [ply, uci] of tokens.entries()) {
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          throw new Error(`Branch ${lineIndex + 1}, ply ${ply + 1}: use UCI moves such as e2e4.`);
        }
        const fen = board.fen(), position = positionKey(fen, Chess);
        let detail;
        try { detail = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" }); }
        catch (_) { detail = null; }
        if (!detail || (detail.promotion || "") !== (uci[4] || "")) {
          throw new Error(`Branch ${lineIndex + 1}, ply ${ply + 1}: ${uci} is illegal.`);
        }
        if (!positions.has(position)) positions.set(position, { fen, turn: fen.split(" ")[1], choices: new Map() });
        const entry = positions.get(position);
        if (!entry.choices.has(uci)) entry.choices.set(uci, { from: detail.from, to: detail.to,
          ...(detail.promotion ? { promotion: detail.promotion } : {}), uci, lines: [] });
        entry.choices.get(uci).lines.push(lineIndex + 1);
      }
    }
    const result = { Chess, text: key, positions };
    cache.set(key, result);
    while (cache.size > 12) cache.delete(cache.keys().next().value);
    return result;
  }

  function validate(text, Chess) { return compile(text, Chess).text; }

  function conflicts(text, Chess) {
    return [...compile(text, Chess).positions.entries()].filter(([, entry]) => entry.choices.size > 1)
      .map(([position, entry]) => ({ position, fen: entry.fen, turn: entry.turn,
        moves: [...entry.choices.keys()], lines: [...new Set([...entry.choices.values()].flatMap(move => move.lines))] }));
  }

  function next(fen, side, cfg, Chess) {
    if (cfg?.repertoireEnabled !== true || typeof Chess !== "function") return null;
    const color = /^(w|white)$/i.test(String(side)) ? "w" : /^(b|black)$/i.test(String(side)) ? "b" : "";
    if (!color || String(fen).trim().split(/\s+/)[1] !== color) return null;
    const text = color === "w" ? cfg.repertoireWhite : cfg.repertoireBlack;
    if (!text) return null;
    try {
      const entry = compile(text, Chess).positions.get(positionKey(fen, Chess));
      const choice = entry?.choices.values().next().value;
      if (!choice) return null;
      const board = new Chess();
      if (!board.load(fen)) return null;
      const detail = board.move({ from: choice.from, to: choice.to, promotion: choice.promotion || "q" });
      return detail ? { from: detail.from, to: detail.to, ...(detail.promotion ? { promotion: detail.promotion } : {}),
        uci: choice.uci, fen, side: color === "w" ? "white" : "black", repertoire: true,
        eval: color === "w" ? "White repertoire" : "Black repertoire", repertoireConflict: entry.choices.size > 1 } : null;
    } catch (_) { return null; }
  }

  const api = Object.freeze({ positionKey, fromPgn, validate, conflicts, next });
  root.OneChessRepertoire = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
