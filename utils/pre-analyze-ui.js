

(() => {
  if (globalThis.OneChessMobileLite) return;
  if (window.top !== window || window.__lcaPreAnalyzeUI) return;
  window.__lcaPreAnalyzeUI = true;

  const ICONS = window.PreAnalyzeIcons || {};
  const ICON_FOR = {
    Brilliant: "brilliant",
    Great: "great",
    Best: "best",
    Excellent: "good",
    Good: "good",
    Forced: "best",
    Inaccuracy: "inaccuracy",
    Mistake: "mistake",
    Miss: "blunder",
    Blunder: "blunder",
    Book: "book",
  };

  const state = { on: false, mateHint: true, candidates: [], fen: null, userWhite: true, bookFile: "komodo.bin", sig: null, hidden: false };

  // Piece layout of the board. Only changes when a piece actually moves squares.
  function boardSignature() {
    const board = boardEl();
    if (!board) return "";
    const pieces = board.querySelectorAll("piece:not(.ghost), .piece:not(.ghost)");
    const tokens = [];
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const cls = String(p.className || "");
      // Chess.com: extract piece code (wp, bk, etc.) and square-XX
      const ccPiece = cls.match(/\b([wb][pnbrqk])\b/);
      const ccSq = cls.match(/\bsquare-(\d\d)\b/);
      if (ccPiece && ccSq) {
        tokens.push(`${ccPiece[1]}@${ccSq[1]}`);
        continue;
      }
      // Lichess / worldchess: keep color+role and rounded transform
      const cleanCls = cls
        .replace(/\b(dragging|anim|fading|ghost|last-move|selected|premove)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const tr = (p.style.transform || "").replace(/(\d+)\.\d+/g, "$1");
      tokens.push(`${cleanCls}@${tr}`);
    }
    return tokens.sort().join("|");
  }
  const bookCache = new Map();                       

  const host = document.createElement("div");
  host.id = "lca-pre-analyze";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      svg { position: fixed; left: 0; top: 0; width: 100vw; height: 100vh;
            pointer-events: none; z-index: 2147483500; overflow: visible; }
      .mate-pill {
        position: fixed;
        top: 14px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2147483501;
        pointer-events: none;
        padding: 7px 14px;
        border-radius: 999px;
        background: rgba(28, 28, 32, 0.86);
        backdrop-filter: saturate(180%) blur(20px);
        -webkit-backdrop-filter: saturate(180%) blur(20px);
        border: 0.5px solid rgba(255, 69, 58, 0.65);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36);
        color: #f5f5f7;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif;
        font-size: 12.5px;
        font-weight: 600;
        display: none;
      }
      .mate-pill.is-shown { display: inline-flex; align-items: center; gap: 6px; }
      .mate-dot { width: 8px; height: 8px; border-radius: 50%; background: #ff453a; }
    </style>
    <div class="mate-pill" id="matePill"><span class="mate-dot"></span><span id="mateText"></span></div>
    <svg></svg>`;
  const svg = shadow.querySelector("svg");
  const matePill = shadow.getElementById("matePill");
  const mateText = shadow.getElementById("mateText");

  function boardEl() {
    return (
      document.querySelector("cg-board") ||
      document.querySelector("wc-chess-board") ||
      document.querySelector("chess-board")
    );
  }

  function ensureHost() {
    if (!host.isConnected) document.body.append(host);
  }

  function clear() {
    svg.replaceChildren();
  }

  function squareCenter(rect, size, square, userWhite) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const col = userWhite ? file : 7 - file;
    const row = userWhite ? 7 - rank : rank;
    return { x: rect.left + (col + 0.5) * size, y: rect.top + (row + 0.5) * size };
  }

  function loadBook(file) {
    if (bookCache.has(file)) return Promise.resolve(bookCache.get(file));
    return fetch(chrome.runtime.getURL("book/" + file))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        if (buf) bookCache.set(file, buf);
        return buf;
      })
      .catch(() => null);
  }

  function bookMovesFor(buf, fen) {
    if (!buf || typeof polyglotKey !== "function" || typeof decodeMove !== "function") return [];
    const view = new DataView(buf);
    const count = buf.byteLength / 16;
    const target = polyglotKey(fen);
    const keyAt = (i) => (BigInt(view.getUint32(i * 16, false)) << 32n) | BigInt(view.getUint32(i * 16 + 4, false));
    let lo = 0;
    let hi = count - 1;
    let first = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const k = keyAt(mid);
      if (k === target) { first = mid; hi = mid - 1; }
      else if (k < target) lo = mid + 1;
      else hi = mid - 1;
    }
    const moves = [];
    if (first === -1) return moves;
    for (let i = first; i < count; i++) {
      if (keyAt(i) !== target) break;
      const bits = view.getUint16(i * 16 + 8, false);
      if (bits === 0) continue;
      const m = decodeMove(bits);
      if (m && m.from && m.to) moves.push({ from: m.from, to: m.to });
    }
    return moves;
  }

  let frame = 0;
  function scheduleRender() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  }

  function render() {
    if (!state.on || state.hidden) {
      if (matePill) matePill.classList.remove("is-shown");
      return clear();
    }
    const board = boardEl();
    if (!board) return clear();
    const rect = board.getBoundingClientRect();
    if (!rect.width) return clear();
    ensureHost();

    const size = rect.width / 8;
    const NS = "http://www.w3.org/2000/svg";
    const frag = document.createDocumentFragment();
    const diameter = size * 0.6;

    const bookKeys = new Set(state.bookMoves.map((m) => m.from + m.to));
    const styles = window.PreAnalyzeLogic?.STYLE || {};
    const items = [
      ...state.bookMoves.map((m) => ({ from: m.from, to: m.to, icon: "book", label: "Book" })),
      ...state.candidates
        .filter((c) => !bookKeys.has(c.from + c.to) && ICON_FOR[c.label])
        .map((c) => ({ from: c.from, to: c.to, icon: ICON_FOR[c.label], label: c.label })),
    ];

    items.forEach((item) => {
      const href = ICONS[item.icon];
      const to = squareCenter(rect, size, item.to, state.userWhite);
      if (href) {
        // top-right corner of the target square
        const x = to.x + size / 2 - diameter * 0.6;
        const y = to.y - size / 2 - diameter * 0.4;
        const image = document.createElementNS(NS, "image");
        image.setAttribute("href", href);
        image.setAttribute("x", x);
        image.setAttribute("y", y);
        image.setAttribute("width", diameter);
        image.setAttribute("height", diameter);
        frag.append(image);
      }
    });

    const top = state.candidates[0];
    const sideIsWhite = state.fen ? state.fen.split(" ")[1] === "w" : state.userWhite;
    const mateInfo = state.mateHint && top && window.PremoveLogic?.extractForcedMate
      ? window.PremoveLogic.extractForcedMate(top.evalText, sideIsWhite, state.userWhite, 6)
      : null;
    if (mateInfo && matePill && mateText) {
      mateText.textContent = `Forced Mate in M${mateInfo.mateIn} · Premove ${top.from.toUpperCase()}→${top.to.toUpperCase()}`;
      matePill.classList.add("is-shown");
      const fromC = squareCenter(rect, size, top.from, state.userWhite);
      const toC = squareCenter(rect, size, top.to, state.userWhite);
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", fromC.x);
      line.setAttribute("y1", fromC.y);
      line.setAttribute("x2", toC.x);
      line.setAttribute("y2", toC.y);
      line.setAttribute("stroke", "#ff453a");
      line.setAttribute("stroke-width", Math.max(4, size * 0.08));
      line.setAttribute("stroke-dasharray", "8 6");
      line.setAttribute("stroke-linecap", "round");
      frag.append(line);
    } else if (matePill) {
      matePill.classList.remove("is-shown");
    }

    svg.replaceChildren(frag);
  }

  window.addEventListener("resize", scheduleRender, { passive: true });

  let observedBoard = null;
  let clearTimer = 0;
  function clearOverlays() {
    state.hidden = true;
    state.candidates = [];
    state.bookMoves = [];
    if (matePill) matePill.classList.remove("is-shown");
    clear();
    document.querySelectorAll(".bye_detection").forEach((el) => el.remove());
  }
  const boardObserver = new MutationObserver(() => {
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      if (state.hidden || !state.sig) return scheduleRender();
      // If we have a live FEN reader and the FEN has not changed, keep arrows intact
      if (typeof window.__lcaGetFen === "function" && state.fen) {
        const curFen = window.__lcaGetFen();
        if (curFen && curFen === state.fen) {
          return scheduleRender();
        }
      }
      // Only clear once the normalized piece positions actually change
      if (boardSignature() !== state.sig) {
        clearOverlays();
      } else {
        scheduleRender();
      }
    }, 35);
  });
  function observeBoard() {
    const board = boardEl();
    if (board === observedBoard) return;
    boardObserver.disconnect();
    observedBoard = board;
    if (board) boardObserver.observe(board, { subtree: true, childList: true, attributes: true });
  }
  observeBoard();
  const boardFinder = new MutationObserver(observeBoard);
  boardFinder.observe(document.documentElement, { childList: true, subtree: true });

  window.LCAPreAnalyze = {
    clear: clearOverlays,
    publish(fen, side, moves) {
      if (typeof window.__lcaGetFen === "function") {
        const currentFen = window.__lcaGetFen();
        if (currentFen && currentFen !== fen) return;
      }
      if (!state.on || !fen || !Array.isArray(moves) || moves.length === 0 || !window.PreAnalyzeLogic) {
        state.candidates = [];
        state.bookMoves = [];
        return scheduleRender();
      }
      const userWhite = String(side).toLowerCase() === "white";
      state.fen = fen;
      state.userWhite = userWhite;
      state.sig = boardSignature();
      state.hidden = false;
      try {
        state.candidates = window.PreAnalyzeLogic.classify(fen, moves, userWhite);
      } catch (_) {
        state.candidates = [];
      }

      loadBook(state.bookFile).then((buf) => {
        if (state.fen !== fen) return;                                  
        state.bookMoves = bookMovesFor(buf, fen);
        scheduleRender();
      });
      scheduleRender();
    },
  };

  state.bookMoves = [];

  function apply(config) {
    config = window.KarenoGuard?.effective(config || {}) || config;
    state.on = config?.preAnalyze !== false;
    state.mateHint = config?.forcedMatePremoveHint !== false;
    state.bookFile = config?.bookfile || "komodo.bin";
    if (!state.on) {
      state.candidates = [];
      state.bookMoves = [];
      if (matePill) matePill.classList.remove("is-shown");
    }
    scheduleRender();
  }
  chrome.storage.local.get(["chessConfig"], (result) => apply(result.chessConfig));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.chessConfig) apply(changes.chessConfig.newValue);
  });
})();
