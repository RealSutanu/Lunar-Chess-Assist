(function (root) {
  "use strict";
  const PRESETS = Object.freeze([
    { id: "engine", label: "Engine style", description: "Keep the selected engine's preferences." },
    { id: "carlsen", label: "Magnus Carlsen", description: "Sustained activity, structure and useful simplification." },
    { id: "nakamura", label: "Hikaru Nakamura", description: "Piece activity, checks and king pressure." },
    { id: "fischer", label: "Bobby Fischer", description: "Development, bishop activity and clear plans." },
    { id: "ding", label: "Ding Liren", description: "Pawn structure, king shelter and coordinated play." },
    { id: "tal", label: "Mikhail Tal", description: "King pressure and forcing activity." },
    { id: "kasparov", label: "Garry Kasparov", description: "Active development and dynamic pressure." },
  ].map(Object.freeze));
  const WEIGHTS = {
    carlsen: { activity: 1.1, structure: 2, endgame: 2.5, exchange: 1.4, pressure: 0.4, bishop: 0.7, development: 0.7, shelter: 0.5, check: 0.2 },
    nakamura: { activity: 1.5, structure: 0.3, endgame: 0.5, exchange: -0.2, pressure: 2.4, bishop: 0.5, development: 1, shelter: 0.3, check: 3.5 },
    fischer: { activity: 1, structure: 1.1, endgame: 1.2, exchange: 0.4, pressure: 1, bishop: 2.5, development: 1.6, shelter: 0.8, check: 1 },
    ding: { activity: 0.8, structure: 2.5, endgame: 1.1, exchange: 0.6, pressure: 0.5, bishop: 0.8, development: 0.8, shelter: 2.5, check: 0.4 },
    tal: { activity: 1, structure: 0.1, endgame: 0.3, exchange: -0.6, pressure: 3.3, bishop: 0.7, development: 0.8, shelter: 0.1, check: 4 },
    kasparov: { activity: 1.5, structure: 0.7, endgame: 0.8, exchange: -0.3, pressure: 2, bishop: 0.8, development: 1.3, shelter: 0.5, check: 2 },
  };
  const REASONS = { activity: "piece activity", structure: "pawn structure", endgame: "king activity in the endgame",
    exchange: "simplification", pressure: "king pressure", bishop: "bishop activity", development: "development",
    shelter: "king shelter", check: "a forcing check" };

  function normalize(value) { return PRESETS.some(preset => preset.id === value) ? value : "engine"; }
  function uci(move) { return move?.uci || String(move?.from || "") + String(move?.to || "") + (move?.promotion || ""); }
  function protectedMove(move) {
    return move?.humanized || move?.repertoire || move?.alienGambit || move?.book || move?.forced ||
      /book|opening|repertoire/i.test(String(move?.eval)) || /^#/.test(String(move?.eval)) ||
      (Number.isFinite(move?.mate) && move.mate !== 0) || move?.scoreType === "mate";
  }
  function centipawns(move) {
    if (!move || move.scoreBound || (move.scoreType && move.scoreType !== "cp")) return null;
    if (Number.isFinite(move.cp)) return move.cp;
    return typeof move.eval === "string" && /^[+-]?\d+(?:\.\d+)?$/.test(move.eval)
      ? Math.round(Number(move.eval) * 100) : null;
  }

  function features(board, color) {
    const pieces = [], pawns = [];
    for (let rank = 0; rank < 8; rank++) for (let file = 0; file < 8; file++) {
      const piece = board.get("abcdefgh"[file] + (rank + 1));
      if (piece) { pieces.push({ ...piece, file, rank }); if (piece.type === "p") pawns.push({ ...piece, file, rank }); }
    }
    const enemy = color === "w" ? "b" : "w", mine = pieces.filter(piece => piece.color === color);
    const enemyKing = pieces.find(piece => piece.color === enemy && piece.type === "k");
    const ownKing = mine.find(piece => piece.type === "k");
    const endgame = !pieces.some(piece => piece.type === "q") && pieces.filter(piece => !"pk".includes(piece.type)).length <= 6;
    const f = { activity: 0, structure: 0, endgame: 0, pressure: 0, bishop: 0, development: 0, shelter: 0 };
    const occupied = new Map(pieces.map(piece => [piece.file + 8 * piece.rank, piece]));
    for (const piece of mine) {
      const { file, rank, type } = piece, progress = color === "w" ? rank : 7 - rank;
      const center = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
      if ("nbrq".includes(type)) f.activity += center * 0.7 + progress * 0.3;
      if ("nb".includes(type)) f.development += progress > 0 ? 2 : -2;
      if (type === "b") f.bishop += center + progress * 0.25;
      if (type === "k" && endgame) f.endgame += center * 2;
      if (type === "p") {
        if (pawns.some(pawn => pawn.color === color && pawn.file === file && pawn.rank !== rank)) f.structure -= 2;
        if (!pawns.some(pawn => pawn.color === color && Math.abs(pawn.file - file) === 1)) f.structure -= 1;
        const passed = !pawns.some(pawn => pawn.color === enemy && Math.abs(pawn.file - file) <= 1 &&
          (color === "w" ? pawn.rank > rank : pawn.rank < rank));
        if (passed) f.structure += progress * (endgame ? 1.5 : 0.4);
        if (ownKing && Math.abs(file - ownKing.file) <= 1 && (color === "w" ? rank === ownKing.rank + 1 : rank === ownKing.rank - 1)) f.shelter++;
      }
      if (!enemyKing || type === "k") continue;
      const directions = type === "n" ? [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]] :
        type === "p" ? [[-1,color === "w" ? 1 : -1],[1,color === "w" ? 1 : -1]] :
          [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
            .filter(([df,dr]) => (type !== "b" || df && dr) && (type !== "r" || !df || !dr));
      for (const [df, dr] of directions) {
        for (let x = file + df, y = rank + dr; x >= 0 && x < 8 && y >= 0 && y < 8; x += df, y += dr) {
          if (Math.max(Math.abs(x - enemyKing.file), Math.abs(y - enemyKing.rank)) <= 1) f.pressure++;
          if (occupied.has(x + y * 8) || "pn".includes(type)) break;
        }
      }
    }
    return { values: f, endgame };
  }

  function select(fen, side, moves, cfg, Chess) {
    const copied = Array.isArray(moves) ? moves.map(move => ({ ...move })) : [];
    const style = normalize(cfg?.gmStyle), weights = WEIGHTS[style];
    if (!weights || copied.length < 2 || typeof Chess !== "function" || copied.some(protectedMove)) return copied;
    try {
      const board = new Chess();
      if (!board.load(fen)) return copied;
      const color = board.turn();
      if (!new RegExp(`^(${color}|${color === "w" ? "white" : "black"})$`, "i").test(String(side))) return copied;
      const sign = color === "w" ? 1 : -1, anchor = copied[0], anchorCp = centipawns(anchor);
      if (anchorCp === null || (anchor.depth !== undefined && !(anchor.depth > 0))) return copied;
      const legal = new Map(board.moves({ verbose: true }).map(move => [uci(move), move]));
      if (!legal.has(uci(anchor))) return copied;
      const before = features(board, color), maxLossCp = before.endgame ? 12 : 25;
      const comparable = copied.map((move, index) => ({ move, index, cp: centipawns(move) }))
        .filter(item => item.cp !== null && item.move.depth === anchor.depth && legal.has(uci(item.move)) &&
          (!item.move.fen || item.move.fen === fen));
      if (comparable.length < 2) return copied;
      const bestCp = Math.max(...comparable.map(item => item.cp * sign));
      const eligible = comparable.filter(item => bestCp - item.cp * sign <= maxLossCp &&
        !(bestCp >= 150 && item.cp * sign < 125) && !(bestCp >= 0 && item.cp * sign < -15));
      if (eligible.length < 2) return copied;
      const ranked = eligible.map(item => {
        const detail = legal.get(uci(item.move));
        board.move(detail);
        const after = features(board, color), check = board.in_check();
        board.undo();
        const values = Object.fromEntries(Object.keys(before.values).map(key => [key, after.values[key] - before.values[key]]));
        values.check = Number(check);
        values.exchange = detail.captured ? (detail.captured === "q" ? 3 : 1) : 0;
        const contributions = Object.entries(weights).map(([key, weight]) => ({ key, value: (values[key] || 0) * weight }));
        const lossCp = bestCp - item.cp * sign;
        const score = contributions.reduce((total, entry) => total + entry.value, 0) - lossCp * 0.35;
        const reasons = contributions.filter(entry => entry.value > 0).sort((a,b) => b.value - a.value).slice(0,2).map(entry => REASONS[entry.key]);
        return { ...item, score, lossCp, reason: reasons.length ? `Prefers ${reasons.join(" and ")}.` : "Keeps the strongest comparable candidate." };
      }).sort((a,b) => b.score - a.score || a.index - b.index);
      const chosen = ranked[0];
      const annotated = { ...chosen.move, styleSelected: true, gmStyle: style, styleReason: chosen.reason, styleLossCp: chosen.lossCp };
      return [annotated, ...copied.filter((_,index) => index !== chosen.index)];
    } catch (_) { return copied; }
  }

  function compare(fen, side, moves, cfg, Chess) {
    return PRESETS.map(preset => {
      const choice = select(fen, side, moves, { ...cfg, gmStyle: preset.id }, Chess)[0];
      return { id: preset.id, label: preset.label, uci: choice ? uci(choice) : "", from: choice?.from, to: choice?.to,
        eval: choice?.eval, reason: choice?.styleReason || (preset.id === "engine" ? "Selected engine's order." : "Engine order retained; comparable alternatives are unavailable."),
        applied: choice?.gmStyle === preset.id, lossCp: choice?.styleLossCp ?? 0 };
    });
  }

  const reviewCache = new Map();
  async function review(fen, side, moves, cfg, Chess, reviewer, { budgetMs = 180 } = {}) {
    const original = Array.isArray(moves) ? moves.map(move => ({ ...move })) : [];
    const selected = select(fen, side, original, cfg, Chess);
    if (normalize(cfg?.gmStyle) === "engine" || selected[0]?.gmStyle === cfg?.gmStyle ||
      original.length < 2 || original.some(move => protectedMove(move) || move.fen && move.fen !== fen) || typeof Chess !== "function" ||
      typeof reviewer !== "function" || !Number.isFinite(budgetMs) || budgetMs < 80) return selected;
    try {
      const board = new Chess();
      if (!board.load(fen)) return selected;
      const color = board.turn();
      if (!new RegExp(`^(${color}|${color === "w" ? "white" : "black"})$`, "i").test(String(side))) return selected;
      const legal = new Set(board.moves({ verbose: true }).map(uci));
      if (!legal.has(uci(original[0]))) return selected;
      if (centipawns(original[0]) !== null && (original[0].depth === undefined || original[0].depth > 0) &&
        original.filter(move => centipawns(move) !== null && move.depth === original[0].depth &&
          (!move.fen || move.fen === fen) && legal.has(uci(move))).length >= 2) return selected;
      const searchMoves = [...new Set(original.filter(move => legal.has(uci(move))).map(uci))].slice(0, 5);
      if (searchMoves.length < 2) return selected;
      const key = JSON.stringify([fen, side, cfg?.gmStyle, cfg?.engine, cfg?.elo, cfg?.depth,
        cfg?.engineHumanizers, cfg?.karenoEnabled, original]);
      if (!reviewCache.has(key)) {
        const work = (async () => {
          let timer;
          try {
            const result = await Promise.race([
              Promise.resolve().then(() => reviewer(fen, side, { searchMoves, moveTimeMs: budgetMs })),
              new Promise(resolve => { timer = setTimeout(() => resolve(null), budgetMs + 50); }),
            ]);
            if (!Array.isArray(result) || result.some(move => /^#/.test(String(move?.eval)) ||
              move?.scoreType === "mate" || Number.isFinite(move?.mate) && move.mate !== 0)) return selected;
            const exact = result.filter(move => move?.fen === fen && Number.isInteger(move.depth) && move.depth > 0 &&
              move.scoreType === "cp" && !move.scoreBound && typeof move.eval === "string" &&
              /^[+-]?\d+(?:\.\d+)?$/.test(move.eval) && searchMoves.includes(uci(move)));
            const anchor = exact.find(move => uci(move) === uci(original[0]));
            if (!anchor) return selected;
            const measured = new Map(exact.filter(move => move.depth === anchor.depth).map(move => [uci(move), move]));
            if (measured.size < 2) return selected;
            const merged = original.map(move => {
              const score = measured.get(uci(move));
              return score ? { ...move, cp: Math.round(Number(score.eval) * 100), eval: score.eval,
                depth: score.depth, scoreType: "cp", scoreBound: null, fen, gmStyleReviewed: true } : { ...move };
            });
            const ranked = select(fen, side, merged.filter(move => measured.has(uci(move))), cfg, Chess);
            const chosen = ranked[0], index = merged.findIndex(move => uci(move) === uci(chosen));
            return chosen ? [chosen, ...merged.filter((_, candidateIndex) => candidateIndex !== index)] : selected;
          } catch (_) { return selected; }
          finally { clearTimeout(timer); }
        })();
        reviewCache.set(key, work);
        while (reviewCache.size > 8) reviewCache.delete(reviewCache.keys().next().value);
      }
      return (await reviewCache.get(key)).map(move => ({ ...move }));
    } catch (_) { return selected; }
  }

  const api = Object.freeze({ PRESETS, MAX_LOSS_CP: 25, ENDGAME_MAX_LOSS_CP: 12, normalize, select, compare, review });
  root.OneChessStyle = api;
  if (typeof module !== "undefined") module.exports = api;
})(globalThis);
