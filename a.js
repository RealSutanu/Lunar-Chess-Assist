let lastFEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function exportUciWithFen(history) {
  if (!history || history.length === 0) return "";
  const startFen = history[0].beforeFen;
  const moves = history
    .map((m) => m.from + m.to + (m.promotion || ""))
    .join(" ");

  return `position fen ${startFen} moves ${moves}`;
}

window.isGameOver = false;
function getStartFEN(fen) {
  const board = fen.split(" ")[0];
  const rows = board.split("/");

  const blackBackRank = rows[0];
  const whiteBackRank = blackBackRank.toUpperCase();

  return `${blackBackRank}/pppppppp/8/8/8/8/PPPPPPPP/${whiteBackRank} w KQkq - 0 1`;
}

if (window.location.host === "www.chess.com") {
  (function () {
    "use strict";

    const START_FEN =
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const SQ_RE = /^[a-h][1-8]$/;

    function getGameObject() {
      if (window.game) return window.game;
      const board = document.querySelector(".board");
      if (board && board.game) {
        return board.game;
      }
      return null;
    }

    function safeFen(game) {
      try {
        return game?.getFEN?.() || "";
      } catch (_) {
        return "";
      }
    }

    function safeGameOver(game) {
      try {
        return Boolean(game?.isGameOver?.());
      } catch (_) {
        return false;
      }
    }

    function isOurTurn(game) {
      try {
        const turn = game?.getTurn?.();
        const playingAs = game?.getPlayingAs?.();
        if (turn === undefined || turn === null || playingAs === undefined || playingAs === null) {
          return false;
        }
        return turn === playingAs;
      } catch (_) {
        return false;
      }
    }

    // True only when the piece on `from` is a pawn stepping onto its last rank.
    function isPawnPromotion(fen, from, to) {
      try {
        const rows = String(fen || "").split(" ")[0].split("/");
        const file = from.charCodeAt(0) - 97;
        const rank = Number(from[1]);
        if (!rows || rows.length !== 8 || rank < 1 || rank > 8) return false;
        const row = rows[8 - rank];
        let f = 0;
        let piece = "";
        for (const ch of row) {
          if (ch >= "1" && ch <= "8") {
            f += Number(ch);
          } else {
            if (f === file) {
              piece = ch;
              break;
            }
            f++;
          }
        }
        return (piece === "P" && to[1] === "8") || (piece === "p" && to[1] === "1");
      } catch (_) {
        return false;
      }
    }

    const defaultMoveDelay = 10;
    let pendingMoveKey = "";
    let lastMoveApplied = { game: null, fen: "" };
    let premoveClickTimer = null;
    let lastPremoveKey = "";
    let lastPremoveAt = 0;

    function clearPremoveClickTimer() {
      if (premoveClickTimer) {
        clearTimeout(premoveClickTimer);
        premoveClickTimer = null;
      }
    }

    function movePiece(
      from,
      to,
      promotion = "q",
      moveDelay = defaultMoveDelay,
    ) {
      if (!SQ_RE.test(String(from || "")) || !SQ_RE.test(String(to || "")) || from === to) {
        return false;
      }
      const game = getGameObject();
      if (!game) return false;
      if (safeGameOver(game) || !isOurTurn(game)) return false;

      let legal;
      try {
        legal = game.getLegalMoves() || [];
      } catch (_) {
        return false;
      }
      const move = legal.find((m) => m && m.from === from && m.to === to);
      if (!move) return false;

      const promo = /^[qrbn]$/i.test(String(promotion || ""))
        ? String(promotion).toLowerCase()
        : "q";
      const fenBefore = safeFen(game);
      const promoMove =
        Boolean(move.promotionTypes || move.promotion || move.promotionType || move.isPromotion) ||
        isPawnPromotion(fenBefore, from, to);
      // Build a clean payload: extra fields from getLegalMoves() (promotionTypes,
      // flags, ...) can confuse the site's move parser.
      const payload = { from, to, animate: true, userGenerated: true };
      if (promoMove) payload.promotion = promo;

      const moveKey = `${fenBefore}|${from}${to}${promoMove ? promo : ""}`;
      // Ignore rapid duplicate send of the same move on the same position.
      if (pendingMoveKey === moveKey) return false;
      pendingMoveKey = moveKey;

      const delay = Math.max(0, Number.isFinite(Number(moveDelay)) ? Number(moveDelay) : defaultMoveDelay);
      setTimeout(() => {
        if (pendingMoveKey === moveKey) pendingMoveKey = "";
        const liveGame = getGameObject();
        if (!liveGame || liveGame !== game) return;
        if (safeGameOver(liveGame) || !isOurTurn(liveGame)) return;
        // Position changed while waiting: the move is stale.
        if (fenBefore && safeFen(liveGame) !== fenBefore) return;
        // A move for this exact position was already applied on this game
        // (guards against a slow FEN refresh causing a duplicate move).
        if (liveGame === lastMoveApplied.game && fenBefore && lastMoveApplied.fen === fenBefore) return;
        try {
          liveGame.move(payload);
          lastMoveApplied = { game: liveGame, fen: fenBefore };
        } catch (_) {}
      }, delay);
      return true;
    }

    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "GET_FEN") {
        const game = getGameObject();
        let fenHistory = [];
        let uciHistory = null;
        let fen = START_FEN;
        let side_ = 1;
        let isGameOver = false;
        if (game) {
          try {
            const history = typeof game.getHistoryFENs === "function" ? game.getHistoryFENs(1) : null;
            if (Array.isArray(history) && history.length > 0) {
              const fenInit = history[0];
              try {
                const startFen = getStartFEN(fenInit);
                fenHistory = history.slice();
                fenHistory.unshift(startFen);
              } catch (_) {
                fenHistory = history.slice();
              }
            }
            if (typeof game.getCurrentFullLine === "function") {
              uciHistory = exportUciWithFen(game.getCurrentFullLine());
            }
            fen = safeFen(game) || START_FEN;
            side_ = game.getPlayingAs?.() || 1;
            isGameOver = safeGameOver(game);
          } catch (_) {}
        }
        const username = window?.context?.user?.username || null;
        window.postMessage(
          {
            type: "FEN_RESPONSE",
            fen,
            side_,
            isGameOver,
            fenHistory,
            username,
            uciHistory,
          },
          "*",
        );
        return;
      }

      if (data.type === "MOVE") {
        const { from, to, promotion, moveDelay } = data;
        movePiece(from, to, promotion, moveDelay);
        return;
      }

      if (data.type === "PREMOVE") {
        const from = String(data.from || "");
        const to = String(data.to || "");
        const promotion = /^[qrbn]$/i.test(String(data.promotion || ""))
          ? String(data.promotion).toLowerCase()
          : "q";
        if (!SQ_RE.test(from) || !SQ_RE.test(to) || from === to) return;
        const game = getGameObject();
        if (!game || safeGameOver(game)) return;

        // Already our turn: play the move normally if it is legal.
        if (isOurTurn(game)) {
          movePiece(from, to, promotion, 0);
          return;
        }

        const fenNow = safeFen(game);
        const key = `${fenNow}|${from}${to}${promotion}`;
        const now = Date.now();
        // Deduplicate rapid repeat premove requests for the same position.
        if (key === lastPremoveKey && now - lastPremoveAt < 400) return;
        lastPremoveKey = key;
        lastPremoveAt = now;
        clearPremoveClickTimer();

        // 1. Try Chess.com native game premove APIs first.
        try {
          if (typeof game.premoves?.add === "function") {
            game.premoves.add({ from, to, promotion });
            return;
          }
          if (typeof game.setPremove === "function") {
            game.setPremove({ from, to, promotion });
            return;
          }
        } catch (_) {}

        // 2. Fallback: native click-from -> click-to on wc-chess-board
        // (triggers Chess.com's real red premove indicator).
        const board =
          document.querySelector("wc-chess-board") ||
          document.querySelector("chess-board") ||
          document.querySelector(".board");
        if (!board) return;
        const rect = board.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const playingAs = game.getPlayingAs?.();
        const isBlack = playingAs === 2;
        const sqCenter = (sq) => {
          const f = sq.charCodeAt(0) - 97;
          const r = Number(sq[1]) - 1;
          const col = isBlack ? 7 - f : f;
          const row = isBlack ? r : 7 - r;
          const sz = rect.width / 8;
          return { x: rect.left + (col + 0.5) * sz, y: rect.top + (row + 0.5) * sz };
        };
        const p1 = sqCenter(from);
        const p2 = sqCenter(to);
        const clickAt = (pt) => {
          const target = document.elementFromPoint(pt.x, pt.y) || board;
          if (target && (target.id === "lca-lunar-host" || target.closest?.("#lca-lunar-host"))) {
            return;
          }
          const downOpts = {
            bubbles: true,
            cancelable: true,
            clientX: pt.x,
            clientY: pt.y,
            button: 0,
            buttons: 1,
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
          };
          const upOpts = { ...downOpts, buttons: 0 };
          if (typeof PointerEvent === "function") {
            target.dispatchEvent(new PointerEvent("pointerdown", downOpts));
            target.dispatchEvent(new MouseEvent("mousedown", downOpts));
            target.dispatchEvent(new PointerEvent("pointerup", upOpts));
            target.dispatchEvent(new MouseEvent("mouseup", upOpts));
          } else {
            target.dispatchEvent(new MouseEvent("mousedown", downOpts));
            target.dispatchEvent(new MouseEvent("mouseup", upOpts));
          }
        };
        clickAt(p1);
        premoveClickTimer = setTimeout(() => {
          premoveClickTimer = null;
          const liveGame = getGameObject();
          if (!liveGame || safeGameOver(liveGame)) return;
          if (safeFen(liveGame) !== fenNow) return;
          // If it became our turn meanwhile, the normal mover handles it.
          if (isOurTurn(liveGame)) return;
          clickAt(p2);
        }, 20);
      }
    });
  })();
}
