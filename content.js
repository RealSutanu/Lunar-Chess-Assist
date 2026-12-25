(function initLocalPlayerPrivacy() {
  "use strict";

  if (!/(^|\.)chess\.com$/i.test(window.location.hostname)) return;

  const storageKey = "lcaHideSeenPlayers";
  const styleId = "lca-hide-seen-players-style";
  const blurStyles = `
    [data-test-element="user-tagline-username"],
    h1.profile-card-username,
    h2.sidebar-link-text,
    .game-start-message-component.moves-tab-rating-info-ratingInfo,
    a.home-username-link {
      filter: blur(6px) !important;
      user-select: none !important;
    }
    img[data-cy="avatar"],
    .profile-header-avatar-component img,
    .cc-avatar-component img.cc-avatar-img {
      filter: blur(6px) !important;
    }
  `;

  function applyPlayerBlur(enabled) {
    const current = document.getElementById(styleId);
    if (enabled && !current) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = blurStyles;
      (document.head || document.documentElement).appendChild(style);
    } else if (!enabled && current) {
      current.remove();
    }
  }

  chrome.storage.local.get([storageKey], (result) => {
    applyPlayerBlur(Boolean(result[storageKey]));
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[storageKey]) {
      applyPlayerBlur(Boolean(changes[storageKey].newValue));
    }
  });
})();

let squareTo = "";

let isMobile = false;

const audioLichess = new Audio();
let userName = null;
let lastClassification = null;
let isGameOverFlag = true;
const chessComAudio = new Audio();
let lastUrl = window.location.pathname;
let debugEngine = false;
let url = window.location.href;
let startY = 0;

const chess2 = new Chess();
// Inject a.js

preInjection();

const interval = 100;
window.__lcaGetFen = () => (typeof fen_ === "string" ? fen_ : "");

let ultraRunner = null;
let lastUltraPremoveFen = "";
let preparedUltraPremoves = [];
let preparedUltraPremoveFen = "";
let lastUltraMoveFen = "";
let ultraPremoveGen = 0;
let ultraPremoveSentKey = "";
let preparedAutoPremoves = [];
let preparedAutoPremoveFen = "";
function clearPreparedUltraPremoves() {
  preparedUltraPremoves = [];
  preparedUltraPremoveFen = "";
}
function getUltraRunner() {
  if (!ultraRunner && window.UltraBullet?.UltraBulletRunner) {
    ultraRunner = new window.UltraBullet.UltraBulletRunner();
  }
  return ultraRunner;
}
// Start loading/compiling the WASM engine ahead of our turn so the first
// real search does not pay the multi-second cold start inside the 1s budget.
function warmUltraEngine(rawCfg) {
  if (!rawCfg?.enabled) return;
  const runner = getUltraRunner();
  if (!runner || typeof runner.ensureReady !== "function") return;
  const cfg = window.UltraBullet?.normalize ? window.UltraBullet.normalize(rawCfg) : rawCfg;
  try {
    const p = runner.ensureReady(cfg?.engine || "patricia_auto");
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (_) {}
}
function disposeUltraRunner() {
  if (ultraRunner) {
    ultraRunner.dispose();
    ultraRunner = null;
  }
  lastUltraPremoveFen = "";
  lastUltraMoveFen = "";
  ultraPremoveSentKey = "";
  ultraPremoveGen++;
  clearPreparedUltraPremoves();
}
window.addEventListener("pagehide", disposeUltraRunner, { passive: true });

document.addEventListener("keydown", (e) => {
  const auto = Boolean(config?.autoPremove);
  const ubRaw = config?.ultraBullet;
  const isUltra = Boolean(ubRaw?.enabled && ubRaw.premoveEnabled && ubRaw.premoveKeybindEnabled);
  const isStandard = Boolean(auto && config?.autoPremoveKeybindEnabled);
  if (!isUltra && !isStandard) return;
  // Never hijack typing, shortcuts, auto-repeat or IME composition.
  if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  const target = e.target;
  const tag = target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
  if (window.location.host !== "www.chess.com") return;

  const ub = window.UltraBullet?.normalize ? window.UltraBullet.normalize(ubRaw) : ubRaw;
  const bound = isUltra ? String(ub.premoveKeybind || "q").toLowerCase() : String(config?.autoPremoveKeybind || "q").toLowerCase();
  const pressed = String(e.key || "").toLowerCase();
  if (!bound || pressed !== bound) return;
  const prepared = isUltra ? preparedUltraPremoves : preparedAutoPremoves;
  const preparedFen = isUltra ? preparedUltraPremoveFen : preparedAutoPremoveFen;
  if (!prepared.length) return;

  const currentFen = typeof fen_ === "string" ? fen_ : "";
  if (preparedFen && currentFen && currentFen !== preparedFen) {
    // Position moved on since the premove was prepared: drop the stale entry.
    if (isUltra) clearPreparedUltraPremoves(); else { preparedAutoPremoves = []; preparedAutoPremoveFen = ""; }
    return;
  }

  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  // One premove at a time (Chess.com only holds a single premove slot).
  const queuedFen = preparedFen || currentFen;
  const list = prepared.slice(0, 1);
  if (isUltra) clearPreparedUltraPremoves(); else { preparedAutoPremoves = []; preparedAutoPremoveFen = ""; }
  lastUltraPremoveFen = currentFen || queuedFen;
  list.forEach((pm, idx) => {
    setTimeout(() => {
      if (typeof fen_ === "string" && queuedFen && fen_ !== queuedFen) return;
      if (isUltra ? (!config?.ultraBullet?.enabled || !config.ultraBullet.premoveEnabled) : (!config?.autoPremove)) return;
      window.postMessage(
        {
          type: "PREMOVE",
          from: pm.from,
          to: pm.to,
          promotion: pm.promotion || "q",
          fen: queuedFen,
        },
        "*",
      );
    }, idx * 25);
  });
});

function syncAutoPuzzlesSetting(enabled) {
  window.postMessage(
    {
      source: "lca-chess-extension",
      type: "AUTO_PUZZLES_SETTING",
      enabled: Boolean(enabled),
    },
    window.location.origin,
  );
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (
    event.data?.source === "lca-puzzle-page" &&
    event.data?.type === "READY"
  ) {
    syncAutoPuzzlesSetting(config?.autoPuzzles);
  }
});

chrome.storage.local.get(["chessConfig"], (result) => {
  // console.log("config storage ", result.chessConfig);
  config = {
    themeId: "christmas", brilliancyForce: false, humanJitterMs: 300, zincerEnabled: false, zincerAccuracyCap: 88, alcamistEnabled: false, autoPremove: false, autoPremoveKeybindEnabled: false, autoPremoveKeybind: "q",
    ...(result.chessConfig || {
    engine: "komodo",

    elo: 3500,
    moveToGo: 20,
    coach: 999,
    hideArrow: false,
    arrowThickness: 5,
    arrowStyle: "solid",
    arrowHead: "classic",
    arrowOpacity: 92,
    arrowShowEval: true,
    themeId: "christmas",
    brilliancyForce: false,
    humanJitterMs: 300,
    zincerEnabled: false,
    zincerAccuracyCap: 88,
    alcamistEnabled: false,
    lines: 5,
    colors: ["#0000ff", "#00ff00", "#FFFF00", "#f97316", "#ff0000"],
    bookfile: "komodo.bin",
    percentage: [100, 0, 0, 0, 0],
    depth: 10,
    depth2: 10,
    depth3: 10,
    delay0: 0,
    delay: 5000,
    style: "Default",
    autoMove: false,
    autoPuzzles: false,
    floatingBtn: false,
    special: false,
    opening: 0,
    speach: false,
    moveClassification: false,
    accuracy: false,
    autoStart: false,
    winningMove: false,
    showEval: false,
    preview: "None",
    review2: false,
    onlyShowEval: false,
    key: "a",
    key2: "z",
    hints: [],
  })
  };
  applyRetiredFeatureOverrides(config);

  // engines that were removed fall back to Komodo
  const isAutoEngine = (engineId) => engineId === "auto" || engineId === "patricia_auto";
  const OVUM_ENGINE_IDS = ["orvath", "zerath", "vaelthor", "eryndor", "drawfish"];
  if (!["None", "komodo", "maia3", "auto", "patricia_auto", ...OVUM_ENGINE_IDS].includes(config.engine)) {
    config.engine = "komodo";
  }

  syncAutoPuzzlesSetting(config.autoPuzzles);
  const shouldAutoMove = () =>
    Boolean(config.autoMove) && !["komodo", "maia3"].includes(config.engine);

  let engine = null;
  const LCADelay = () => {
    const base = window.LCATempo
      ? window.LCATempo.delay(config)
      : randomIntBetween(config.delay0, config.delay);
    const jitter = (isAutoEngine(config.engine) && Number(config.humanJitterMs))
      ? randomIntBetween(0, Math.max(0, Math.min(900, Number(config.humanJitterMs))))
      : 0;
    return base + jitter;
  };
  let st19 = null;

  let _bookBufferPromise = null;
  function loadBookBuffer() {
    if (!_bookBufferPromise) {
      const url = chrome.runtime.getURL(`book/${config.bookfile}`);
      // alert("url")
      _bookBufferPromise = fetch(url).then((r) => {
        if (!r.ok) throw new Error("book.bin introuvable: " + r.status);
        return r.arrayBuffer();
      });
    }
    return _bookBufferPromise;
  }

  async function getBookMoves(fen, side) {
    const buf = await loadBookBuffer();
    const view = new DataView(buf);
    const entryCount = buf.byteLength / 16;
    const targetKey = polyglotKey(fen);

    const readKey = (i) => {
      const hi = view.getUint32(i * 16, false);
      const lo = view.getUint32(i * 16 + 4, false);
      return (BigInt(hi) << 32n) | BigInt(lo);
    };

    let lo = 0,
      hi = entryCount - 1,
      first = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const k = readKey(mid);
      if (k === targetKey) {
        first = mid;
        hi = mid - 1;
      } else if (k < targetKey) lo = mid + 1;
      else hi = mid - 1;
    }

    const moves = [];
    if (first !== -1) {
      for (let i = first; i < entryCount; i++) {
        if (readKey(i) !== targetKey) break;

        const moveBits = view.getUint16(i * 16 + 8, false);
        if (moveBits === 0) continue;

        const { from, to } = decodeMove(moveBits);

        const rank = moves.length;
        const evalLabel =
          rank === 0 ? "Opening Main Line" : `Opening Variation ${rank + 1}`;

        moves.push({ from, to, eval: evalLabel, fen, side });

        if (moves.length >= config.opening) break;
      }
    }
    return moves;
  }

  (() => {
    if (config.showEval) {
      st19 = new Stockfish19();
    }

    if (window.OvumEngineAdapter?.isSupported(config.engine)) {
      engine = new window.OvumEngineAdapter(config.engine);
    }
    if (config.engine === "komodo") {
      engine = new komodo({
        elo: config.elo,
        depth: config.depth,
        multipv: config.lines,
        threads: 2,
        hash: 128,
        personality: config.style,
      });
    }
    if (config.engine === "maia3") {
      engine = new Maia3();
    }
    if (isAutoEngine(config.engine)) {
      engine = new Komodo_Auto({
        personality: config.engine === "patricia_auto" ? "Aggressive" : config.alcamistEnabled ? "Human" : config.brilliancyForce ? "Aggressive" : null,
        patriciaMode: config.engine === "patricia_auto",
      });
    }
    if (config.engine === "None") {
      engine = null;
    }
    if (engine && window.LCAWrapEngine) {
      engine = window.LCAWrapEngine(engine, () => config);
    }
    // variable for key press Move
    let keyMove = [
      {
        from: "e2",
        to: "e4",
        eval: "+2.83",
        fen: "2rqr1k1/pp4pp/2n1bp2/8/3P4/P4NPP/1B2B1P1/2RQ1RK1 b - - 0 19",
        side: "white",
      },
      {
        from: "e2",
        to: "e3",
        eval: "+3.11",
        fen: "2rqr1k1/pp4pp/2n1bp2/8/3P4/P4NPP/1B2B1P1/2RQ1RK1 b - - 0 19",
        side: "white",
      },
      {
        from: "d2",
        to: "d4",
        eval: "+3.12",
        fen: "2rqr1k1/pp4pp/2n1bp2/8/3P4/P4NPP/1B2B1P1/2RQ1RK1 b - - 0 19",
        side: "white",
      },
      {
        from: "d2",
        to: "d3",
        eval: "+3.14",
        fen: "2rqr1k1/pp4pp/2n1bp2/8/3P4/P4NPP/1B2B1P1/2RQ1RK1 b - - 0 19",
        side: "white",
      },
      {
        from: "c2",
        to: "c4",
        eval: "+3.30",
        fen: "2rqr1k1/pp4pp/2n1bp2/8/3P4/P4NPP/1B2B1P1/2RQ1RK1 b - - 0 19",
        side: "white",
      },
    ];
    // based on torch
    let coach = null;
    if (config.coach < 988) {
      coach = new CoachEngine();
    }
    function onCoachChanged(newCoach) {
      location.reload(true);
    }
    const start = () => {
      if (window.location.host === "www.chess.com") {
        if (window.location.href.includes("analysis/game/live")) {
          return;
        }

        if (window.location.href === "https://www.chess.com/home") {
          // testing();
        }

        lastFEN = "";
        uciHistory = "";
        fen_ = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        side_index = 1;
        evalObj = null;
        chessComFenHistory = [];
        statObj = null;

        function getElo(side) {
          const players = document.querySelectorAll(".player-playerContent");
          if (players.length < 2) return null;

          const extractElo = (text) => {
            const match = text.match(/\((\d+)\)/);
            return match ? parseInt(match[1], 10) : null;
          };

          const topElo = extractElo(players[0].innerText);
          const bottomElo = extractElo(players[1].innerText);

          if (side.toLowerCase() === "white") {
            return { white: bottomElo, black: topElo };
          } else if (side.toLowerCase() === "black") {
            return { white: topElo, black: bottomElo };
          } else {
            return null;
          }
        }

        function inject() {
          window.addEventListener("message", (event) => {
            if (event.source !== window) return;
            if (event.data && event.data.type === "FEN_RESPONSE") {
              fen_ = event.data.fen;
              uciHistory = event.data.uciHistory;
              side_index = event.data.side_;
              userName = event.data.username;
              chessComFenHistory = event.data.fenHistory;
              const isGameOver = event.data.isGameOver;
              isGameOverFlag = event.data.isGameOver;
            }
          });
        }
        inject();

        function requestFen() {
          window.postMessage({ type: "GET_FEN" }, "*");
        }
        function requestMove(from, to, promotion = "q", key = false) {
          clearHighlightSquares();
          key
            ? (moveDelay = 0)
            : (moveDelay = LCADelay());
          window.postMessage(
            {
              type: "MOVE",
              from,
              to,
              promotion,
              moveDelay,
            },
            "*",
          );

          keyMove = [];
        }

        function requestPremove(from, to, promotion = "q", fen = "") {
          if (!/^[a-h][1-8]$/.test(from || "") || !/^[a-h][1-8]$/.test(to || "") || from === to) return;
          const promo = /^[qrbn]$/i.test(promotion || "") ? String(promotion).toLowerCase() : "q";
          window.postMessage({ type: "PREMOVE", from, to, promotion: promo, fen }, "*");
        }

        function squareToIndex(square) {
          const file = square.charCodeAt(0) - 96; // a=1 ... h=8
          const rank = parseInt(square[1], 10); // 1..8
          return file * 10 + rank;
        }

        function getSide() {
          return side_index === 1 ? "white" : "black";
        }

        // game review

        const ANALYSIS_SELECTOR = [
          "a.game-accuracy-accuracy-link",
          "a.game-accuracy-review-button",
          "a.game-over-primary-cta-game-over-primary-cta.cc-button-component.cc-button-primary.cc-button-x-large.cc-bg-primary",
          "a.cc-button-component.cc-button-primary.cc-button-xx-large.cc-bg-primary.cc-button-full",
        ].join(", ");

        document.addEventListener(
          "click",
          (e) => {
            if (config.review2) {
              const link = e.target.closest(ANALYSIS_SELECTOR);
              if (!link) return;

              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              chrome.runtime.sendMessage({ type: "analysis", url: link.href });
            }
          },
          true,
        );

        // key press
        window.onkeyup = (e) => {
          if (e.key === config.key) {
            requestMove(keyMove[0].from, keyMove[0].to, "q", true);
          }
          if (e.key === config.key2) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            requestMove(balancedMove.from, balancedMove.to, "q", true);
          }
        };

        document.addEventListener("touchstart", (e) => {
          startY = e.touches[0].clientY;
        });

        document.addEventListener("touchend", (e) => {
          const endY = e.changedTouches[0].clientY;
          const distance = startY - endY;
          if (distance > 50 && config.special) {
            requestMove(keyMove[0].from, keyMove[0].to, "q", true);
          } else if (distance < -50 && config.special) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            requestMove(balancedMove.from, balancedMove.to, "q", true);
          }
        });

        async function checkAndSendMoves() {
          BOARD_WIDTH = getBoardWidth();
          // fix refresh page

          // Floating Button for Android
          if (config.floatingBtn) {
            if (!document.getElementById("rederic-float-wrap")) {
              const wrap = document.createElement("div");
              wrap.id = "rederic-float-wrap";

              Object.assign(wrap.style, {
                position: "fixed",
                right: "18px",
                bottom: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                zIndex: "999999",
              });

              const makeBtn = (label, variant) => {
                const btn = document.createElement("button");
                btn.textContent = label;

                const isBest = variant === "best";
                Object.assign(btn.style, {
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: "700",
                  letterSpacing: "1.5px",
                  textTransform: "uppercase",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                  backdropFilter: "blur(4px)",
                  background: isBest
                    ? "rgba(74,124,31,0.15)"
                    : "rgba(0,0,0,0.05)",
                  border: isBest
                    ? "1px solid #4a7c1f"
                    : "1px solid rgba(74,124,31,0.3)",
                  color: isBest ? "#4a7c1f" : "#7a7060",
                });

                btn.onmouseenter = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(-2px)",
                    boxShadow: "0 6px 18px rgba(0,0,0,0.15)",
                  });
                btn.onmouseleave = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(0)",
                    boxShadow: "none",
                  });

                return btn;
              };

              const playBest = makeBtn("Play Best", "best");
              const playBalanced = makeBtn("Play Balanced", "balanced");

              playBest.onclick = () => {
                // console.log("playBest clicked");
                requestMove(keyMove[0].from, keyMove[0].to, "q", true);
              };

              playBalanced.onclick = () => {
                const { from, to } = extractNormalMove(keyMove, getSide());
                requestMove(from, to, "q", true);
              };

              wrap.append(playBest, playBalanced);
              document.body.appendChild(wrap);
            }
          } else {
            document.getElementById("rederic-float-wrap")?.remove();
          }

          if (lastUrl !== window.location.pathname) {
            lastUrl = window.location.pathname;

            // isGameOverFlag = true;
          }

          // auto start game
          if (config.autoStart) {
            const startBtn =
              document.querySelector(".new-game-buttons-buttons") ||
              document.querySelector(
                ".game-over-secondary-actions-row-component",
              ) ||
              document.querySelector(".game-over-arena-button-component") ||
              document.querySelector(".arena-footer-component") ||
              null;

            if (startBtn) {
              if (startBtn.children[0].innerText.length > 0) {
                startBtn.children[0].click();
              }
            }
          }

          requestFen();

          if (!config.showEval) {
            document.querySelector("#customEval")?.remove();
            evalObj = null;
          }

          if (config.onlyShowEval) {
            document.querySelector("#customEval")?.remove();
            evalObj = null;
          }

          if (
            !document.querySelector("#customEval") &&
            config.showEval &&
            !config.onlyShowEval
          ) {
            const boardContainer = document.querySelector(".board");
            if (boardContainer) {
              evalObj = CreateEvalBar("0.0", getSide());
            }
          }

          if (config.coach < 998 && !document.querySelector("#acc-widget")) {
            statObj = createSimpleAccuracyDisplay(
              100,
              1500,
              100,
              1500,
              getSide(),
            );
          }

          if (
            (config.coach === 999 && document.querySelector("#acc-widget")) ||
            (config.onlyShowEval && document.querySelector("#acc-widget")) ||
            (!config.accuracy && document.querySelector("#acc-widget"))
          ) {
            statObj = null;
            document.querySelector("#acc-widget")?.remove();
          }

          if (
            lastFEN !== fen_ &&
            (window.location.href.includes("https://www.chess.com/game/") ||
              window.location.href.includes("play/computer"))
          ) {
            //accuracy

            chrome.runtime.sendMessage({
              type: "FEN_UPDATE",
              colors: config.colors,
            });

            clearHint();
            lastFEN = fen_;

            chessComAudio.pause();
            if (uciHistory) {
              const whiteElo = getElo(getSide())?.white || 3200;
              const blackElo = getElo(getSide())?.black || 3200;

              if (coach) {
                // console.clear()
                // console.log(uciHistory)
                coach
                  .getChat(uciHistory, getSide(), whiteElo, blackElo)
                  .then((result) => {
                    if (lastFEN === result.fen) {
                      clearHighlighthints();
                      clearPreviewPV();

                      const classification_ = result.classificationName;
                      const svg = classificationSVG[classification_];

                      if (
                        result.res_data.show &&
                        config.hints.includes(result.classificationName)
                      ) {
                        if (config.preview !== "None") {
                          if (config.preview === "All") {
                            if (result.res_data.info.tags.length > 0) {
                              previewPV(
                                getSide()[0],
                                result.res_data.fen,
                                result.res_data.info.pv,
                              );
                              if (config.onlyShowEval) {
                                chrome.runtime.sendMessage({
                                  type: "PV",
                                  side: getSide()[0],
                                  fen: result.res_data.fen,
                                  pv: result.res_data.info.pv,
                                });
                              }
                            }
                          } else {
                            const flag = result.res_data.info.tags.includes(
                              config.preview,
                            );
                            if (flag) {
                              previewPV(
                                getSide()[0],
                                result.res_data.fen,
                                result.res_data.info.pv,
                              );
                              if (config.onlyShowEval) {
                                chrome.runtime.sendMessage({
                                  type: "PV",
                                  side: getSide()[0],
                                  fen: result.res_data.fen,
                                  pv: result.res_data.info.pv,
                                });
                              }
                            }
                          }
                        }

                        if (!config.onlyShowEval) {
                          HintGlobal(
                            result.res_data.from,
                            result.res_data.to,
                            getSide()[0],
                            result.res_data.info.tags,
                            result.res_data.info.mateIn,
                          );

                          placeSVGOnBoard(
                            getSide(),
                            result.moveLan.slice(2),
                            svg,
                          );
                        } else {
                          chrome.runtime.sendMessage({
                            type: "SVG",
                            side: getSide(),
                            square: result.moveLan.slice(2),
                            moveClassification: result.classificationName,
                          });

                          chrome.runtime.sendMessage({
                            type: "HINT",
                            from: result.res_data.from,
                            to: result.res_data.to,
                            side: getSide()[0],
                            tags: result.res_data.info.tags,
                            mateIn: result.res_data.info.mateIn,
                          });
                        }

                        // logo
                      }

                      if (config.speach) {
                        chessComAudio.src = result.urlAudio;
                        chessComAudio.play();
                      }

                      if (config.onlyShowEval && config.accuracy) {
                        chrome.runtime.sendMessage({
                          type: "ACC",
                          whiteAcc: result.whiteAccuracy,
                          blackAcc: result.blackAccuracy,

                          whiteElo: result.whiteElo,
                          blackElo: result.blackElo,
                        });
                      }

                      if (statObj) {
                        statObj.update({
                          side: getSide(),
                          whiteAcc: result.whiteAccuracy,
                          blackAcc: result.blackAccuracy,

                          whiteElo: result.whiteElo,
                          blackElo: result.blackElo,

                          statW: stat_0_white,
                          statB: stat_0_black,
                          displayMode: 2,
                        });
                      }

                      if (config.moveClassification) {
                        const classification_ = result.classificationName;
                        const svg = classificationSVG[classification_];

                        if (config.onlyShowEval) {
                          chrome.runtime.sendMessage({
                            type: "SVG",
                            side: getSide(),
                            square: result.moveLan.slice(2),
                            moveClassification: result.classificationName,
                          });
                        } else {
                          placeSVGOnBoard(
                            getSide(),
                            result.moveLan.slice(2),
                            svg,
                          );
                        }
                      }
                    }
                  });
              }
            }
            const whiteElo = getElo(getSide())?.white || null;
            const blackElo = getElo(getSide())?.black || null;

            // fen
            clearHighlightSquares();
            clearHighlighthints();
            clearPreviewPV();

            if (st19) {
              st19.getEval(fen_).then((e) => {
                if (config.onlyShowEval) {
                  chrome.runtime.sendMessage({
                    type: "eval",
                    eval: e,
                    side: getSide(),
                  });
                }
                if (evalObj) {
                  evalObj.update(e, getSide());
                }
              });
            }

            if (config?.ultraBullet?.enabled && window.UltraBullet && !isGameOverFlag) {
              // Warm the engine on every new position (including opponent's turn).
              warmUltraEngine(config.ultraBullet);
            }

            if (
              (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
              if (config?.ultraBullet?.enabled && window.UltraBullet) {
                if (isGameOverFlag) {
                  // Never start a search after checkmate/resignation.
                } else {
                  const runner = getUltraRunner();
                  if (runner) {
                    const fenAtCall = fen_;
                    // Our turn: any stored premove is stale now.
                    ultraPremoveGen++;
                    clearPreparedUltraPremoves();
                    lastUltraPremoveFen = "";
                    ultraPremoveSentKey = "";
                    if (lastUltraMoveFen !== fenAtCall) {
                      lastUltraMoveFen = fenAtCall;
                      runner
                        .getBestMove(fenAtCall, config.ultraBullet)
                        .then((move) => {
                          if (!move?.from || !move?.to) {
                            if (lastUltraMoveFen === fenAtCall) lastUltraMoveFen = "";
                            return;
                          }
                          if (fen_ !== fenAtCall || isGameOverFlag) return;
                          if (!config?.ultraBullet?.enabled) return;
                          requestMove(move.from, move.to, move.promotion || "q", true);
                          // Safety net: if the move did not land shortly after being
                          // requested, allow the next tick to re-evaluate and retry.
                          setTimeout(() => {
                            if (lastUltraMoveFen === fenAtCall && fen_ === fenAtCall && !isGameOverFlag) {
                              lastUltraMoveFen = "";
                            }
                          }, 450);
                        })
                        .catch(() => {
                          if (lastUltraMoveFen === fenAtCall) lastUltraMoveFen = "";
                        });
                    }
                  }
                }
              } else if (isAutoEngine(config.engine)) {
                const time_ =
                  document.querySelector(".clock-bottom .clock-time-monospace")?.innerText ||
                  document.querySelectorAll("div.clock-component")[1]?.innerText ||
                  "";

                const fenAtCall = fen_;
                engine.getBestMove(fenAtCall, time_).then((move) => {
                  if (move?.from && move?.to && fen_ === fenAtCall) {
                    requestMove(move.from, move.to, move.promotion || "q");
                  }
                });
              } else {
                if (
                  fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                  pageFlag !== window.location.href
                ) {
                  skip = false;

                  if (pageFlag !== window.location.href) {
                    pageFlag = window.location.href;
                  }
                }

                if (config.opening > 0 && !skip) {
                  getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                    const resultBook = booksMove.slice(0, config.opening);

                    if (resultBook.length) {
                      keyMove = booksMove;
                      highlightMovesOnBoard(booksMove, getSide()[0]);
                      if (shouldAutoMove()) {
                        if (config.autoMoveBalanced) {
                          const moveBalanced = extractNormalMove(
                            moves,
                            getSide(),
                          );
                          requestMove(moveBalanced.from, moveBalanced.to);
                        } else {
                          requestMove(booksMove[0].from, booksMove[0].to);
                        }
                      }

                      if (config.onlyShowEval) {
                        chrome.runtime.sendMessage({
                          type: "STREAM",
                          moves: booksMove,
                          side: getSide(),
                        });
                      }
                    } else {
                      skip = true;
                      if (
                        (config.engine !== "None" && skip) ||
                        (config.opening === 0 && config.engine !== "None")
                      ) {
                        engine.getMovesByFen(fen_, getSide()).then((moves) => {
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "STREAM",
                              moves: moves,
                              side: getSide(),
                            });
                          }

                          keyMove = moves;

                          if (shouldAutoMove()) {
                            if (config.autoMoveBalanced) {
                              const moveBalanced = extractNormalMove(
                                moves,
                                getSide(),
                              );
                              requestMove(moveBalanced.from, moveBalanced.to);
                            } else {
                              const move_temp = weightedRandom(
                                moves,
                                config.percentage.slice(0, config.lines),
                              );
                              requestMove(move_temp.from, move_temp.to);
                            }
                          }

                          highlightMovesOnBoard(moves, getSide()[0]);
                        });
                      }
                    }
                  });
                }

                if (
                  (config.engine !== "None" && skip) ||
                  (config.opening === 0 && config.engine !== "None")
                ) {
                  engine.getMovesByFen(fen_, getSide()).then((moves) => {
                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "STREAM",
                        moves: moves,
                        side: getSide(),
                      });
                    }

                    keyMove = moves;

                    if (shouldAutoMove()) {
                      if (config.autoMoveBalanced) {
                        const moveBalanced = extractNormalMove(
                          moves,
                          getSide(),
                        );
                        requestMove(moveBalanced.from, moveBalanced.to);
                      } else {
                        const move_temp = weightedRandom(
                          moves,
                          config.percentage.slice(0, config.lines),
                        );
                        requestMove(move_temp.from, move_temp.to);
                      }
                    }

                    highlightMovesOnBoard(moves, getSide()[0]);
                  });
                }
              }
            } else if (
              config?.ultraBullet?.enabled &&
              config.ultraBullet.premoveEnabled &&
              !isGameOverFlag &&
              window.UltraBullet
            ) {
              const runner = getUltraRunner();
              if (runner && lastUltraPremoveFen !== fen_) {
                lastUltraPremoveFen = fen_;
                const fenAtCall = fen_;
                const gen = ++ultraPremoveGen;
                const ubCfg = config.ultraBullet;
                runner
                  .getPremoves(fenAtCall, ubCfg)
                  .then((list) => {
                    if (gen !== ultraPremoveGen || fen_ !== fenAtCall || isGameOverFlag) return;
                    if (!config?.ultraBullet?.enabled || !config.ultraBullet.premoveEnabled) return;
                    const pms = (Array.isArray(list) ? list : [])
                      .slice(0, 1)
                      .filter(
                        (pm) =>
                          pm &&
                          /^[a-h][1-8]$/.test(pm.from || "") &&
                          /^[a-h][1-8]$/.test(pm.to || "") &&
                          pm.from !== pm.to,
                      );
                    if (!pms.length) {
                      if (preparedUltraPremoveFen === fenAtCall) clearPreparedUltraPremoves();
                      return;
                    }
                    if (config.ultraBullet.premoveKeybindEnabled) {
                      preparedUltraPremoves = pms;
                      preparedUltraPremoveFen = fenAtCall;
                      return;
                    }
                    // Auto premove: dedupe per FEN + move and drop stale requests.
                    clearPreparedUltraPremoves();
                    const pm = pms[0];
                    const promo = pm.promotion || "q";
                    const sentKey = `${fenAtCall}|${pm.from}${pm.to}${promo}`;
                    if (ultraPremoveSentKey === sentKey) return;
                    ultraPremoveSentKey = sentKey;
                    setTimeout(() => {
                      if (fen_ !== fenAtCall || isGameOverFlag) return;
                      if (!config?.ultraBullet?.enabled || !config.ultraBullet.premoveEnabled) return;
                      requestPremove(pm.from, pm.to, promo, fenAtCall);
                    }, 0);
                  })
                  .catch(() => {});
              }
            } else if (
              !config?.ultraBullet?.enabled &&
              isAutoEngine(config.engine) &&
              config?.autoPremove &&
              !isGameOverFlag &&
              typeof engine?.getPremove === "function"
            ) {
              const time_ =
                document.querySelector(".clock-bottom .clock-time-monospace")?.innerText ||
                document.querySelectorAll("div.clock-component")[1]?.innerText ||
                "";
              const remMs = engine.timeToMs(time_);
              if (Number.isFinite(remMs) && remMs > 0 && remMs <= 15000) {
                const fenAtCall = fen_;
                engine.getPremove(fenAtCall, time_).then((pm) => {
                  if (pm && fen_ === fenAtCall && (pm.isRecapture || remMs <= 8000)) {
                    const clean = { from: pm.from, to: pm.to, promotion: pm.promotion || "q" };
                    if (config.autoPremoveKeybindEnabled) {
                      preparedAutoPremoves = [clean]; preparedAutoPremoveFen = fenAtCall;
                    } else {
                      requestPremove(clean.from, clean.to, clean.promotion, fenAtCall);
                    }
                  }
                });
              }
            }
          }
        }

        setInterval(checkAndSendMoves, interval);

        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local" && changes.chessConfig) {
            const oldConfig = changes.chessConfig.oldValue;
            const newConfig = changes.chessConfig.newValue;

            if (!oldConfig || oldConfig.coach !== newConfig.coach) {
              onCoachChanged(newConfig.coach);
            }

            if (!oldConfig || oldConfig.engine !== newConfig.engine) {
              location.reload(true);
            }
            if (!oldConfig || oldConfig.bookfile !== newConfig.bookfile) {
              location.reload(true);
            }
            if (!oldConfig || oldConfig.showEval !== newConfig.showEval) {
              if (newConfig.showEval && !st19) st19 = new Stockfish19();
            }

            config = newConfig;

            // ---- Ultra Bullet live config updates (no reload needed) ----
            const oldUb = oldConfig?.ultraBullet || {};
            const newUb = newConfig?.ultraBullet || {};
            const ubChanged = JSON.stringify(oldUb) !== JSON.stringify(newUb);
            const ubWasEnabled = Boolean(oldConfig?.ultraBullet?.enabled);
            const ubNowEnabled = Boolean(newUb.enabled);
            if (!ubNowEnabled) {
              disposeUltraRunner();
            } else {
              const premoveStateChanged =
                !newUb.premoveEnabled ||
                oldUb.premoveEnabled !== newUb.premoveEnabled ||
                oldUb.premoveKeybindEnabled !== newUb.premoveKeybindEnabled ||
                oldUb.premoveKeybind !== newUb.premoveKeybind ||
                oldUb.premoveBehavior !== newUb.premoveBehavior;
              if (premoveStateChanged) {
                ultraPremoveGen++;
                clearPreparedUltraPremoves();
                lastUltraPremoveFen = "";
                ultraPremoveSentKey = "";
              }
              if (ubChanged && (!ubWasEnabled || oldUb.engine !== newUb.engine)) {
                // Engine/on-off switch mid-game: cancel stale work and re-evaluate now.
                lastUltraMoveFen = "";
                if (typeof lastFEN !== "undefined") lastFEN = "";
              }
            }
            if (ubChanged && ubWasEnabled !== ubNowEnabled) {
              lastUltraMoveFen = "";
              if (typeof lastFEN !== "undefined") lastFEN = "";
            }
            if (ubNowEnabled) {
              // Pre-load the engine as soon as Ultra Bullet is enabled/switched.
              warmUltraEngine(newUb);
            }
            syncAutoPuzzlesSetting(config.autoPuzzles);

            // Skip the heavy highlight/engine refresh when only Ultra Bullet settings changed.
            let nonUbChanged = !oldConfig;
            if (oldConfig) {
              const keys = new Set([...Object.keys(oldConfig), ...Object.keys(newConfig)]);
              keys.delete("ultraBullet");
              for (const k of keys) {
                if (JSON.stringify(oldConfig[k]) !== JSON.stringify(newConfig[k])) {
                  nonUbChanged = true;
                  break;
                }
              }
            }
            if (!nonUbChanged) return;

            clearHighlightSquares();
            clearHighlighthints();
            clearPreviewPV();

            if (
              (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
              if (
                fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                pageFlag !== window.location.href
              ) {
                skip = false;

                if (pageFlag !== window.location.href) {
                  pageFlag = window.location.href;
                }
              }

              if (config.opening > 0 && !skip) {
                getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                  const resultBook = booksMove.slice(0, config.opening);

                  if (resultBook.length) {
                    keyMove = booksMove;

                    highlightMovesOnBoard(booksMove, getSide()[0]);
                    if (shouldAutoMove()) {
                      if (config.autoMoveBalanced) {
                        const moveBalanced = extractNormalMove(
                          moves,
                          getSide(),
                        );
                        requestMove(moveBalanced.from, moveBalanced.to);
                      } else {
                        requestMove(booksMove[0].from, booksMove[0].to);
                      }
                    }
                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "STREAM",
                        moves: booksMove,
                        side: getSide(),
                      });
                    }
                  } else {
                    skip = true;
                    if (
                      (config.engine !== "None" && skip) ||
                      (config.opening === 0 && config.engine !== "None")
                    ) {
                      engine.getMovesByFen(fen_, getSide()).then((moves) => {
                        keyMove = moves;

                        if (shouldAutoMove()) {
                          if (config.autoMoveBalanced) {
                            const moveBalanced = extractNormalMove(
                              moves,
                              getSide(),
                            );
                            requestMove(moveBalanced.from, moveBalanced.to);
                          } else {
                            const move_temp = weightedRandom(
                              moves,
                              config.percentage.slice(0, config.lines),
                            );
                            requestMove(move_temp.from, move_temp.to);
                          }
                        }

                        highlightMovesOnBoard(moves, getSide()[0]);
                      });
                    }
                  }
                });
              }

              if (
                (config.engine !== "None" && skip) ||
                (config.opening === 0 && config.engine !== "None")
              ) {
                engine.getMovesByFen(fen_, getSide()).then((moves) => {
                  keyMove = moves;

                  if (shouldAutoMove()) {
                    if (config.autoMoveBalanced) {
                      const moveBalanced = extractNormalMove(moves, getSide());
                      requestMove(moveBalanced.from, moveBalanced.to);
                    } else {
                      const move_temp = weightedRandom(
                        moves,
                        config.percentage.slice(0, config.lines),
                      );
                      requestMove(move_temp.from, move_temp.to);
                    }
                  }

                  highlightMovesOnBoard(moves, getSide()[0]);
                });
              }
            }
          }
        });
      }

      if (window.location.host === "lichess.org") {
        chrome.runtime.sendMessage({ type: "ATTACH_DEBUGGER" }, (res) => {
          if (res?.success) {
            let ok = true;
          }
        });

        function getElo(side) {
          const ratings = document.querySelectorAll("rating");
          if (ratings.length < 2) return null;

          const topElo = parseInt(ratings[0].innerText, 10);
          const bottomElo = parseInt(ratings[1].innerText, 10);

          if (side.toLowerCase() === "white") {
            return { white: bottomElo, black: topElo };
          } else if (side.toLowerCase() === "black") {
            return { white: topElo, black: bottomElo };
          } else {
            return null;
          }
        }

        function getSide() {
          const board = document.querySelector(".cg-wrap");
          if (!board) return "white"; // si le plateau n'est pas trouvé

          if (board.classList.contains("orientation-black")) {
            return "black";
          } else if (board.classList.contains("orientation-white")) {
            return "white";
          } else {
            return "white";
          }
        }

        function requestFen() {
          window.postMessage({ type: "FEN" }, "*");
        }

        async function movePiece(from, to, delay) {
          const fromSquare = from;
          const toSquare = to;
          const moveDelay = delay;

          const board = document.querySelector("cg-board");
          const rect = board.getBoundingClientRect();

          const boardInfo = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };

          chrome.runtime.sendMessage({ type: "BOARD_INFO", boardInfo });

          const coordFrom = squareToPixels(fromSquare, boardInfo, getSide());
          const coordTo = squareToPixels(toSquare, boardInfo, getSide());

          await sleep(moveDelay);

          chrome.runtime.sendMessage({
            type: "DRAG_MOVE",
            fromX: coordFrom.x,
            fromY: coordFrom.y,
            toX: coordTo.x,
            toY: coordTo.y,
          });
        }

        window.onkeyup = async (e) => {
          if (e.key === config.key) {
            await movePiece(keyMove[0].from, keyMove[0].to, 0);
          }
          if (e.key === config.key2) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            await movePiece(balancedMove.from, balancedMove.to, 0);
          }
        };

        document.addEventListener("touchstart", (e) => {
          startY = e.touches[0].clientY;
        });

        document.addEventListener("touchend", async (e) => {
          const endY = e.changedTouches[0].clientY;
          const distance = startY - endY;
          if (distance > 50 && config.special) {
            await movePiece(keyMove[0].from, keyMove[0].to, 0);
          } else if (distance < -50 && config.special) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            await movePiece(balancedMove.from, balancedMove.to, 0);
          }
        });

        /////////////////////////////////////////////   calculation /////////////////////////////////////////////
        function inject() {
          window.addEventListener("message", (event) => {
            if (config.coach < 998 && !document.querySelector("#acc-widget")) {
              statObj = createSimpleAccuracyDisplay(
                100,
                1500,
                100,
                1500,
                getSide(),
              );
            }

            if (
              (config.coach === 999 && document.querySelector("#acc-widget")) ||
              (config.onlyShowEval && document.querySelector("#acc-widget")) ||
              (!config.accuracy && document.querySelector("#acc-widget"))
            ) {
              statObj = null;
              document.querySelector("#acc-widget").remove();
            }

            if (lichessFenHistory.length > 0) {
              let fenTemp = lichessFenHistory.at(-1);

              if (fenTemp !== fen_) {
                fen_ = fenTemp;

                chrome.runtime.sendMessage({
                  type: "FEN_UPDATE",
                  colors: config.colors,
                });

                clearHighlightSquares();
                clearHighlighthints();
                clearPreviewPV();
                if (st19) {
                  st19.getEval(fen_).then((e) => {
                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "eval",
                        eval: e,
                        side: getSide(),
                      });
                    }
                    if (evalObj) {
                      evalObj.update(e, getSide());
                    }
                  });
                }
                if (
                  (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
                  if (config?.ultraBullet?.enabled && window.UltraBullet) {
                    const runner = getUltraRunner();
                    if (runner) {
                      const fenAtCall = fen_;
                      runner.getBestMove(fenAtCall, config.ultraBullet).then(async (move) => {
                        if (move?.from && move?.to && fen_ === fenAtCall) {
                          clearHighlightSquares();
                          await movePiece(move.from, move.to, 0);
                        }
                      });
                    }
                  } else if (isAutoEngine(config.engine)) {
                    const time_ = (
                      document.querySelector(".rclock-bottom .time")?.innerText ||
                      document.querySelectorAll("div.time")[1]?.innerText ||
                      ""
                    )
                      .replace(/\s+/g, "")
                      .slice(0, 8);

                    const fenAtCall = fen_;
                    engine.getBestMove(fenAtCall, time_).then(async (move) => {
                      if (move?.from && move?.to && fen_ === fenAtCall) {
                        clearHighlightSquares();
                        await movePiece(move.from, move.to, LCADelay());
                      }
                    });
                  } else {
                    if (
                      fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                      pageFlag !== window.location.href
                    ) {
                      skip = false;

                      if (pageFlag !== window.location.href) {
                        pageFlag = window.location.href;
                      }
                    }

                    if (config.opening > 0 && !skip) {
                      getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                        const resultBook = booksMove.slice(0, config.opening);

                        if (resultBook.length) {
                          keyMove = booksMove;
                          highlightMovesOnBoard(booksMove, getSide()[0]);
                          if (shouldAutoMove()) {
                            if (config.autoMoveBalanced) {
                              const moveBalanced = extractNormalMove(
                                moves,
                                getSide(),
                              );
                              (async () => {
                                await movePiece(
                                  moveBalanced.from,
                                  moveBalanced.to,
                                  LCADelay(),
                                );
                              })();
                            } else {
                              (async () => {
                                await movePiece(
                                  booksMove[0].from,
                                  booksMove[0].to,
                                  LCADelay(),
                                );
                              })();
                            }
                          }
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "STREAM",
                              moves: booksMove,
                              side: getSide(),
                            });
                          }
                        } else {
                          skip = true;
                          if (
                            (config.engine !== "None" && skip) ||
                            (config.opening === 0 && config.engine !== "None")
                          ) {
                            engine
                              .getMovesByFen(fen_, getSide())
                              .then(async (moves) => {
                                if (config.onlyShowEval) {
                                  chrome.runtime.sendMessage({
                                    type: "STREAM",
                                    moves: moves,
                                    side: getSide(),
                                  });
                                }

                                highlightMovesOnBoard(moves, getSide()[0]);
                                keyMove = moves;

                                if (moves.length > 0 && shouldAutoMove()) {
                                  if (config.autoMoveBalanced) {
                                    const balancedMove = extractNormalMove(
                                      moves,
                                      getSide(),
                                    );
                                    await movePiece(
                                      balancedMove.from,
                                      balancedMove.to,
                                      LCADelay(),
                                    );
                                  } else {
                                    const move_temp = weightedRandom(
                                      moves,
                                      config.percentage.slice(0, config.lines),
                                    );

                                    await movePiece(
                                      move_temp.from,
                                      move_temp.to,
                                      LCADelay(),
                                    );
                                  }
                                }
                              });
                          }
                        }
                      });
                    }

                    if (
                      (config.engine !== "None" && skip) ||
                      (config.opening === 0 && config.engine !== "None")
                    ) {
                      engine
                        .getMovesByFen(fen_, getSide())
                        .then(async (moves) => {
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "STREAM",
                              moves: moves,
                              side: getSide(),
                            });
                          }

                          highlightMovesOnBoard(moves, getSide()[0]);
                          keyMove = moves;

                          if (moves.length > 0 && shouldAutoMove()) {
                            if (config.autoMoveBalanced) {
                              const balancedMove = extractNormalMove(
                                moves,
                                getSide(),
                              );
                              await movePiece(
                                balancedMove.from,
                                balancedMove.to,
                                LCADelay(),
                              );
                            } else {
                              const move_temp = weightedRandom(
                                moves,
                                config.percentage.slice(0, config.lines),
                              );

                              await movePiece(
                                move_temp.from,
                                move_temp.to,
                                LCADelay(),
                              );
                            }
                          }
                        });
                    }
                  }
                }
              }
            } else if (
              config?.ultraBullet?.enabled &&
              config.ultraBullet.premoveEnabled &&
              window.UltraBullet
            ) {
              const runner = getUltraRunner();
              if (runner && lastUltraPremoveFen !== fen_) {
                lastUltraPremoveFen = fen_;
                const fenAtCall = fen_;
                runner.getPremoves(fenAtCall, config.ultraBullet).then(async (list) => {
                  if (fen_ !== fenAtCall || !Array.isArray(list) || !list.length) return;
                  preparedUltraPremoves = list;
                  if (!config.ultraBullet.premoveKeybindEnabled) {
                    for (const pm of list) {
                      if (fen_ !== fenAtCall) break;
                      await movePiece(pm.from, pm.to, 0);
                    }
                  }
                });
              }
            } else if (
              !config?.ultraBullet?.enabled &&
              isAutoEngine(config.engine) &&
              config?.autoPremove &&
              typeof engine?.getPremove === "function"
            ) {
              const time_ = (
                document.querySelector(".rclock-bottom .time")?.innerText ||
                document.querySelectorAll("div.time")[1]?.innerText ||
                ""
              )
                .replace(/\s+/g, "")
                .slice(0, 8);
              const remMs = engine.timeToMs(time_);
              if (Number.isFinite(remMs) && remMs > 0 && remMs <= 15000) {
                const fenAtCall = fen_;
                engine.getPremove(fenAtCall, time_).then((pm) => {
                  if (!pm || fen_ !== fenAtCall || !(pm.isRecapture || remMs <= 8000)) return;
                  const clean = { from: pm.from, to: pm.to, promotion: pm.promotion || "q" };
                  if (config.autoPremoveKeybindEnabled) {
                    preparedAutoPremoves = [clean];
                    preparedAutoPremoveFen = fenAtCall;
                  } else {
                    requestPremove(clean.from, clean.to, clean.promotion, fenAtCall);
                  }
                });
              }
            }
          });
        }

        inject();

        setInterval(() => {
          BOARD_WIDTH = getBoardWidth();

          if (document.querySelector("#user_tag")) {
            userName = document.querySelector("#user_tag").innerText;
          }

          if (!config.showEval) {
            document.querySelector("#customEval")?.remove();
            // customEval = null;
            evalObj = null;
          }

          if (config.onlyShowEval) {
            document.querySelector("#customEval")?.remove();
            evalObj = null;
          }

          if (
            !document.querySelector("#customEval") &&
            config.showEval &&
            !config.onlyShowEval
          ) {
            const boardContainer = document.querySelector("cg-container");
            if (boardContainer) {
              evalObj = CreateEvalBar("0.0", getSide());
              // customEval = document.querySelector("#customEval");
            }
          }

          if (config.autoStart) {
            const startNewGameBtn =
              document.querySelector(".fbt.new-opponent") || null;
            if (startNewGameBtn) {
              startNewGameBtn.click();
              startNewGameBtn.remove();
            }
          }

          if (config.floatingBtn) {
            if (!document.getElementById("rederic-float-wrap")) {
              const wrap = document.createElement("div");
              wrap.id = "rederic-float-wrap";

              Object.assign(wrap.style, {
                position: "fixed",
                right: "18px",
                bottom: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                zIndex: "999999",
              });

              const makeBtn = (label, variant) => {
                const btn = document.createElement("button");
                btn.textContent = label;

                const isBest = variant === "best";
                Object.assign(btn.style, {
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: "700",
                  letterSpacing: "1.5px",
                  textTransform: "uppercase",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                  backdropFilter: "blur(4px)",
                  background: isBest
                    ? "rgba(74,124,31,0.15)"
                    : "rgba(0,0,0,0.05)",
                  border: isBest
                    ? "1px solid #4a7c1f"
                    : "1px solid rgba(74,124,31,0.3)",
                  color: isBest ? "#4a7c1f" : "#7a7060",
                });

                btn.onmouseenter = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(-2px)",
                    boxShadow: "0 6px 18px rgba(0,0,0,0.15)",
                  });
                btn.onmouseleave = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(0)",
                    boxShadow: "none",
                  });

                return btn;
              };

              const playBest = makeBtn("Play Best", "best");
              const playBalanced = makeBtn("Play Balanced", "balanced");

              playBest.onclick = () => {
                console.log("playBest clicked");
                movePiece(keyMove[0].from, keyMove[0].to, 0);
              };

              playBalanced.onclick = () => {
                const balancedMove = extractNormalMove(keyMove, getSide());
                movePiece(balancedMove.from, balancedMove.to, 0);
              };

              wrap.append(playBest, playBalanced);
              document.body.appendChild(wrap);
            }
          } else {
            document.getElementById("rederic-float-wrap")?.remove();
          }

          requestFen();
        }, interval);

        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local" && changes.chessConfig) {
            const oldConfig = changes.chessConfig.oldValue;
            const newConfig = changes.chessConfig.newValue;

            if (!oldConfig || oldConfig.coach !== newConfig.coach) {
              onCoachChanged(newConfig.coach);
            }

            if (!oldConfig || oldConfig.engine !== newConfig.engine) {
              // onCoachChanged(newConfig.coach);
              location.reload(true);
            }
            if (!oldConfig || oldConfig.bookfile !== newConfig.bookfile) {
              location.reload(true);
            }
            if (!oldConfig || oldConfig.showEval !== newConfig.showEval) {
              if (newConfig.showEval && !st19) st19 = new Stockfish19();
            }

            config = newConfig;

            clearHighlightSquares();
            clearHighlighthints();
            clearPreviewPV();

            // if (config.showEval) {
            //   st19.getEval(fen_).then((e) => {
            //     if (evalObj) {
            //       evalObj.update(e, getSide());
            //     }
            //   });
            // }

            if (
              (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
              if (
                fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                pageFlag !== window.location.href
              ) {
                skip = false;

                if (pageFlag !== window.location.href) {
                  pageFlag = window.location.href;
                }
              }

              if (config.opening > 0 && !skip) {
                getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                  const resultBook = booksMove.slice(0, config.opening);

                  if (resultBook.length) {
                    keyMove = booksMove;
                    highlightMovesOnBoard(booksMove, getSide()[0]);
                    if (shouldAutoMove()) {
                      if (config.autoMoveBalanced) {
                        const moveBalanced = extractNormalMove(
                          moves,
                          getSide(),
                        );
                        (async () => {
                          await movePiece(
                            moveBalanced.from,
                            moveBalanced.to,
                            LCADelay(),
                          );
                        })();
                      } else {
                        (async () => {
                          await movePiece(
                            booksMove[0].from,
                            booksMove[0].to,
                            LCADelay(),
                          );
                        })();
                      }
                    }
                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "STREAM",
                        moves: booksMove,
                        side: getSide(),
                      });
                    }
                  } else {
                    skip = true;
                    if (
                      (config.engine !== "None" && skip) ||
                      (config.opening === 0 && config.engine !== "None")
                    ) {
                      engine
                        .getMovesByFen(fen_, getSide())
                        .then(async (moves) => {
                          highlightMovesOnBoard(moves, getSide()[0]);
                          keyMove = moves;

                          if (moves.length > 0 && shouldAutoMove()) {
                            if (config.autoMoveBalanced) {
                              const balancedMove = extractNormalMove(
                                moves,
                                getSide(),
                              );
                              await movePiece(
                                balancedMove.from,
                                balancedMove.to,
                                LCADelay(),
                              );
                            } else {
                              const move_temp = weightedRandom(
                                moves,
                                config.percentage.slice(0, config.lines),
                              );

                              await movePiece(
                                move_temp.from,
                                move_temp.to,
                                LCADelay(),
                              );
                            }
                          }
                        });
                    }
                  }
                });
              }
              if (
                (config.engine !== "None" && skip) ||
                (config.opening === 0 && config.engine !== "None")
              ) {
                engine.getMovesByFen(fen_, getSide()).then(async (moves) => {
                  highlightMovesOnBoard(moves, getSide()[0]);
                  keyMove = moves;

                  if (moves.length > 0 && shouldAutoMove()) {
                    if (config.autoMoveBalanced) {
                      const balancedMove = extractNormalMove(moves, getSide());
                      await movePiece(
                        balancedMove.from,
                        balancedMove.to,
                        LCADelay(),
                      );
                    } else {
                      const move_temp = weightedRandom(
                        moves,
                        config.percentage.slice(0, config.lines),
                      );

                      await movePiece(
                        move_temp.from,
                        move_temp.to,
                        LCADelay(),
                      );
                    }
                  }
                });
              }
            }
          }
        });

        chrome.runtime.onMessage.addListener(async (message, sender) => {
          if (message.type === "history") {
            lichessFenHistory = message.data;
            let uciH_ = message.uci;
            let last = message.last;

            clearHint();

            const whiteElo_ = getElo(getSide())?.white || 3200;
            const blackElo_ = getElo(getSide())?.black || 3200;

            if (coach) {
              coach
                .getChat(uciH_, getSide(), whiteElo_, blackElo_)
                .then((result) => {
                  const urlAudio_ = result.urlAudio;

                  if (config.onlyShowEval && config.accuracy) {
                    chrome.runtime.sendMessage({
                      type: "ACC",
                      whiteAcc: result.whiteAccuracy,
                      blackAcc: result.blackAccuracy,

                      whiteElo: result.whiteElo,
                      blackElo: result.blackElo,
                    });
                  }

                  clearHighlighthints();
                  clearPreviewPV();
                  const classification_ = result.classificationName;
                  const svg = classificationSVG[classification_];

                  if (
                    result.res_data.show &&
                    config.hints.includes(result.classificationName)
                  ) {
                    if (config.preview !== "None") {
                      if (config.preview === "All") {
                        if (result.res_data.info.tags.length > 0) {
                          previewPV(
                            getSide()[0],
                            result.res_data.fen,
                            result.res_data.info.pv,
                          );

                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "PV",
                              side: getSide()[0],
                              fen: result.res_data.fen,
                              pv: result.res_data.info.pv,
                            });
                          }
                        }
                      } else {
                        const flag = result.res_data.info.tags.includes(
                          config.preview,
                        );
                        if (flag) {
                          previewPV(
                            getSide()[0],
                            result.res_data.fen,
                            result.res_data.info.pv,
                          );
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "PV",
                              side: getSide()[0],
                              fen: result.res_data.fen,
                              pv: result.res_data.info.pv,
                            });
                          }
                        }
                      }
                    }

                    if (!config.onlyShowEval) {
                      HintGlobal(
                        result.res_data.from,
                        result.res_data.to,
                        getSide()[0],
                        result.res_data.info.tags,
                        result.res_data.info.mateIn,
                      );

                      placeSVGOnBoard(getSide(), result.moveLan.slice(2), svg);
                    } else {
                      chrome.runtime.sendMessage({
                        type: "SVG",
                        side: getSide(),
                        square: result.moveLan.slice(2),
                        moveClassification: result.classificationName,
                      });

                      chrome.runtime.sendMessage({
                        type: "HINT",
                        from: result.res_data.from,
                        to: result.res_data.to,
                        side: getSide()[0],
                        tags: result.res_data.info.tags,
                        mateIn: result.res_data.info.mateIn,
                      });
                    }
                  }

                  if (config.speach) {
                    playAudio(result.urlAudio);
                  }

                  if (statObj) {
                    statObj.update({
                      side: getSide(),
                      whiteAcc: result.whiteAccuracy,
                      blackAcc: result.blackAccuracy,

                      whiteElo: result.whiteElo,
                      blackElo: result.blackElo,

                      statW: stat_0_white,
                      statB: stat_0_black,
                      displayMode: 2,
                    });
                  }

                  if (config.moveClassification) {
                    const classification_ = result.classificationName;

                    const svg = classificationSVG[classification_];

                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "SVG",
                        side: getSide(),
                        square: result.moveLan.slice(2),
                        moveClassification: result.classificationName,
                      });
                    } else {
                      placeSVGOnBoard(getSide(), result.moveLan.slice(2), svg);
                    }
                  }
                });
            }
          }
        });
      }

      if (window.location.host === "worldchess.com") {
        chrome.runtime.sendMessage({ type: "ATTACH_DEBUGGER" }, (res) => {
          if (res?.success) {
            let ok = true;
          }
        });

        function getElo(side) {
          const allPlayerInfo = document.querySelectorAll(
            '[data-component="GamePlayerInfo"]',
          );
          if (allPlayerInfo.length < 2) return null;

          const extractElo = (text) => {
            const match = text.match(/\n(\d+)$/);
            return match ? parseInt(match[1], 10) : null;
          };

          const topElo = extractElo(allPlayerInfo[0].innerText);
          const bottomElo = extractElo(allPlayerInfo[1].innerText);

          if (side.toLowerCase() === "white") {
            return { white: bottomElo, black: topElo };
          } else if (side.toLowerCase() === "black") {
            return { white: topElo, black: bottomElo };
          } else {
            return null;
          }
        }

        function getSide() {
          const cgBoard = document.querySelector("cg-board");
          let side = "white";

          if (cgBoard) {
            const indicator = cgBoard.style.transform; // "rotate(180)"
            if (indicator === "rotate(180deg)") {
              side = "black";
            }
            if (indicator === "rotate(0deg)") {
              side = "white";
            }
          }

          return side;
        }

        async function movePiece(from, to, delay) {
          const fromSquare = from;
          const toSquare = to;
          const moveDelay = delay;

          const board = document.querySelector("div.cg-board");
          const rect = board.getBoundingClientRect();

          const boardInfo = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          };

          chrome.runtime.sendMessage({ type: "BOARD_INFO", boardInfo });

          const coordFrom = squareToPixels(fromSquare, boardInfo, getSide());
          const coordTo = squareToPixels(toSquare, boardInfo, getSide());

          await sleep(moveDelay);

          chrome.runtime.sendMessage({
            type: "DRAG_MOVE",
            fromX: coordFrom.x,
            fromY: coordFrom.y,
            toX: coordTo.x,
            toY: coordTo.y,
          });
        }

        window.onkeyup = async (e) => {
          if (e.key === config.key) {
            movePiece(keyMove[0].from, keyMove[0].to, 0);
          }
          if (e.key === config.key2) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            movePiece(balancedMove.from, balancedMove.to, 0);
          }
        };

        document.addEventListener("touchstart", (e) => {
          startY = e.touches[0].clientY;
        });

        document.addEventListener("touchend", async (e) => {
          const endY = e.changedTouches[0].clientY;
          const distance = startY - endY;
          if (distance > 50 && config.special) {
            movePiece(keyMove[0].from, keyMove[0].to, 0);
          } else if (distance < -50 && config.special) {
            const balancedMove = extractNormalMove(keyMove, getSide());
            movePiece(balancedMove.from, balancedMove.to, 0);
          }
        });

        setInterval(async () => {
          BOARD_WIDTH = getBoardWidth();

          if (!config.showEval) {
            document.querySelector("#customEval")?.remove();
            evalObj = null;
          }
          if (config.onlyShowEval) {
            document.querySelector("#customEval")?.remove();
            evalObj = null;
          }

          if (config.floatingBtn) {
            if (!document.getElementById("rederic-float-wrap")) {
              const wrap = document.createElement("div");
              wrap.id = "rederic-float-wrap";

              Object.assign(wrap.style, {
                position: "fixed",
                right: "18px",
                bottom: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                zIndex: "999999",
              });

              const makeBtn = (label, variant) => {
                const btn = document.createElement("button");
                btn.textContent = label;

                const isBest = variant === "best";
                Object.assign(btn.style, {
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  fontWeight: "700",
                  letterSpacing: "1.5px",
                  textTransform: "uppercase",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                  backdropFilter: "blur(4px)",
                  background: isBest
                    ? "rgba(74,124,31,0.15)"
                    : "rgba(0,0,0,0.05)",
                  border: isBest
                    ? "1px solid #4a7c1f"
                    : "1px solid rgba(74,124,31,0.3)",
                  color: isBest ? "#4a7c1f" : "#7a7060",
                });

                btn.onmouseenter = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(-2px)",
                    boxShadow: "0 6px 18px rgba(0,0,0,0.15)",
                  });
                btn.onmouseleave = () =>
                  Object.assign(btn.style, {
                    transform: "translateY(0)",
                    boxShadow: "none",
                  });

                return btn;
              };

              const playBest = makeBtn("Play Best", "best");
              const playBalanced = makeBtn("Play Balanced", "balanced");

              playBest.onclick = () => {
                // console.log("playBest clicked");
                movePiece(keyMove[0].from, keyMove[0].to, 0);
              };

              playBalanced.onclick = () => {
                const balancedMove = extractNormalMove(keyMove, getSide());
                movePiece(balancedMove.from, balancedMove.to, 0);
              };

              wrap.append(playBest, playBalanced);
              document.body.appendChild(wrap);
            }
          } else {
            document.getElementById("rederic-float-wrap")?.remove();
          }

          if (config.coach < 998 && !document.querySelector("#acc-widget")) {
            statObj = createSimpleAccuracyDisplay(
              100,
              1500,
              100,
              1500,
              getSide(),
            );
          }

          if (
            (config.coach === 999 && document.querySelector("#acc-widget")) ||
            (config.onlyShowEval && document.querySelector("#acc-widget")) ||
            (!config.accuracy && document.querySelector("#acc-widget"))
          ) {
            statObj = null;
            document.querySelector("#acc-widget").remove();
          }

          if (
            !document.querySelector("#customEval") &&
            config.showEval &&
            !config.onlyShowEval
          ) {
            const boardContainer = document.querySelector("cg-board");
            if (boardContainer) {
              evalObj = CreateEvalBar("0.0", getSide());
            }
          }

          if (config.autoStart) {
            const startBtn = document.querySelector("#newGame");
            if (startBtn && startBtn.children[0]) {
              if (startBtn.children[0].innerText.length >= 1) {
                startBtn.click();
              }
            }
          }

          if (fen_ && fen_ !== currentFen) {
            currentFen = fen_;

            chrome.runtime.sendMessage({
              type: "FEN_UPDATE",
              colors: config.colors,
            });

            clearHighlightSquares();
            clearPreviewPV();
            clearHighlightSquares();

            if (st19) {
              st19.getEval(fen_).then((e) => {
                if (config.onlyShowEval) {
                  chrome.runtime.sendMessage({
                    type: "eval",
                    eval: e,
                    side: getSide(),
                  });
                }

                if (evalObj) {
                  evalObj.update(e, getSide());
                }
              });
            }

            if (
              (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
              if (config?.ultraBullet?.enabled && window.UltraBullet) {
                const runner = getUltraRunner();
                if (runner) {
                  const fenAtCall = fen_;
                  runner.getBestMove(fenAtCall, config.ultraBullet).then((move) => {
                    if (move?.from && move?.to && fen_ === fenAtCall) {
                      requestMove(move.from, move.to, move.promotion || "q", true);
                    }
                  });
                }
              } else if (isAutoEngine(config.engine)) {
                const text = document
                  .querySelectorAll('div[data-component="GamePlayerTimer"]')[1]
                  .innerText.replace(/\s+/g, "");

                const seconds = parseFloat(
                  text.includes(":") ? text.split(":")[1] : text,
                );
                const minutes = text.includes(":")
                  ? parseInt(text.split(":")[0])
                  : 0;

                const time_ = `${String(minutes).padStart(2, "0")}:${String(Math.floor(seconds)).padStart(2, "0")}`;

                const fenAtCall = fen_;
                engine.getBestMove(fenAtCall, time_).then(async (move) => {
                  if (move?.from && move?.to && fen_ === fenAtCall) {
                    await movePiece(move.from, move.to, LCADelay());
                  }
                });
              } else {
                if (
                  fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                  pageFlag !== window.location.href
                ) {
                  skip = false;

                  if (pageFlag !== window.location.href) {
                    pageFlag = window.location.href;
                  }
                }

                if (config.opening > 0 && !skip) {
                  getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                    const resultBook = booksMove.slice(0, config.opening);

                    if (resultBook.length) {
                      keyMove = booksMove;
                      highlightMovesOnBoard(booksMove, getSide()[0]);
                      if (shouldAutoMove()) {
                        if (config.autoMoveBalanced) {
                          const moveBalanced = extractNormalMove(
                            moves,
                            getSide(),
                          );
                          movePiece(
                            moveBalanced.from,
                            moveBalanced.to,
                            LCADelay(),
                          );
                        } else {
                          movePiece(
                            booksMove[0].from,
                            booksMove[0].to,
                            LCADelay(),
                          );
                        }
                      }
                      if (config.onlyShowEval) {
                        chrome.runtime.sendMessage({
                          type: "STREAM",
                          moves: booksMove,
                          side: getSide(),
                        });
                      }
                    } else {
                      skip = true;
                      if (
                        (config.engine !== "None" && skip) ||
                        (config.opening === 0 && config.engine !== "None")
                      ) {
                        engine.getMovesByFen(fen_, getSide()).then((moves) => {
                          keyMove = moves;

                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "STREAM",
                              moves: moves,
                              side: getSide(),
                            });
                          }

                          highlightMovesOnBoard(moves, getSide()[0]);

                          if (moves.length > 0 && shouldAutoMove()) {
                            if (config.autoMoveBalanced) {
                              const balancedMove = extractNormalMove(
                                moves,
                                getSide(),
                              );
                              movePiece(
                                balancedMove.from,
                                balancedMove.to,
                                LCADelay(),
                              );
                            } else {
                              const move_temp = weightedRandom(
                                moves,
                                config.percentage.slice(0, config.lines),
                              );

                              movePiece(
                                move_temp.from,
                                move_temp.to,
                                LCADelay(),
                              );
                            }
                          }
                        });
                      }
                    }
                  });
                }

                if (
                  (config.engine !== "None" && skip) ||
                  (config.opening === 0 && config.engine !== "None")
                ) {
                  engine.getMovesByFen(fen_, getSide()).then((moves) => {
                    keyMove = moves;

                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "STREAM",
                        moves: moves,
                        side: getSide(),
                      });
                    }

                    highlightMovesOnBoard(moves, getSide()[0]);

                    if (moves.length > 0 && shouldAutoMove()) {
                      if (config.autoMoveBalanced) {
                        const balancedMove = extractNormalMove(
                          moves,
                          getSide(),
                        );
                        movePiece(
                          balancedMove.from,
                          balancedMove.to,
                          LCADelay(),
                        );
                      } else {
                        const move_temp = weightedRandom(
                          moves,
                          config.percentage.slice(0, config.lines),
                        );

                        movePiece(
                          move_temp.from,
                          move_temp.to,
                          LCADelay(),
                        );
                      }
                    }
                  });
                }
              }
            }
          }
        }, interval);

        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === "local" && changes.chessConfig) {
            const oldConfig = changes.chessConfig.oldValue;
            const newConfig = changes.chessConfig.newValue;

            if (!oldConfig || oldConfig.coach !== newConfig.coach) {
              onCoachChanged(newConfig.coach);
            }

            if (!oldConfig || oldConfig.engine !== newConfig.engine) {
              // onCoachChanged(newConfig.coach);
              location.reload(true);
            }
            if (!oldConfig || oldConfig.bookfile !== newConfig.bookfile) {
              location.reload(true);
            }
            if (!oldConfig || oldConfig.showEval !== newConfig.showEval) {
              if (newConfig.showEval && !st19) st19 = new Stockfish19();
            }

            config = newConfig;

            clearHighlightSquares();
            clearPreviewPV();
            clearHighlighthints();

            // if (config.showEval) {
            //   st19.getEval(fen_).then((e) => {
            //     if (evalObj) {
            //       evalObj.update(e, getSide());
            //     }
            //   });
            // }

            if (
              (getSide()[0] === "w" && fen_.split(" ")[1] === "w") ||
              (getSide()[0] === "b" && fen_.split(" ")[1] === "b")
            ) {
              if (
                fen_.includes("/pppppppp/8/8/8/8/PPPPPPPP/") ||
                pageFlag !== window.location.href
              ) {
                skip = false;

                if (pageFlag !== window.location.href) {
                  pageFlag = window.location.href;
                }
              }

              if (config.opening > 0 && !skip) {
                getBookMoves(fen_, getSide()[0]).then((booksMove) => {
                  const resultBook = booksMove.slice(0, config.opening);

                  if (resultBook.length) {
                    keyMove = booksMove;
                    highlightMovesOnBoard(booksMove, getSide()[0]);
                    if (shouldAutoMove()) {
                      if (config.autoMoveBalanced) {
                        const moveBalanced = extractNormalMove(
                          moves,
                          getSide(),
                        );
                        movePiece(
                          moveBalanced.from,
                          moveBalanced.to,
                          LCADelay(),
                        );
                      } else {
                        movePiece(
                          booksMove[0].from,
                          booksMove[0].to,
                          LCADelay(),
                        );
                      }
                    }
                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "STREAM",
                        moves: booksMove,
                        side: getSide(),
                      });
                    }
                  } else {
                    skip = true;
                    if (
                      (config.engine !== "None" && skip) ||
                      (config.opening === 0 && config.engine !== "None")
                    ) {
                      engine.getMovesByFen(fen_, getSide()).then((moves) => {
                        keyMove = moves;

                        highlightMovesOnBoard(moves, getSide()[0]);

                        if (moves.length > 0 && shouldAutoMove()) {
                          if (config.autoMoveBalanced) {
                            const balancedMove = extractNormalMove(
                              moves,
                              getSide(),
                            );
                            movePiece(
                              balancedMove.from,
                              balancedMove.to,
                              LCADelay(),
                            );
                          } else {
                            const move_temp = weightedRandom(
                              moves,
                              config.percentage.slice(0, config.lines),
                            );

                            movePiece(
                              move_temp.from,
                              move_temp.to,
                              LCADelay(),
                            );
                          }
                        }
                      });
                    }
                  }
                });
              }

              if (
                (config.engine !== "None" && skip) ||
                (config.opening === 0 && config.engine !== "None")
              ) {
                engine.getMovesByFen(fen_, getSide()).then((moves) => {
                  keyMove = moves;

                  highlightMovesOnBoard(moves, getSide()[0]);

                  if (moves.length > 0 && shouldAutoMove()) {
                    if (config.autoMoveBalanced) {
                      const balancedMove = extractNormalMove(moves, getSide());
                      movePiece(
                        balancedMove.from,
                        balancedMove.to,
                        LCADelay(),
                      );
                    } else {
                      const move_temp = weightedRandom(
                        moves,
                        config.percentage.slice(0, config.lines),
                      );

                      movePiece(
                        move_temp.from,
                        move_temp.to,
                        LCADelay(),
                      );
                    }
                  }
                });
              }
            }
          }
        });

        chrome.runtime.onMessage.addListener(async (message, sender) => {
          if (message.type === "history") {
            clearHint();
            const whiteElo = getElo(getSide())?.white || null;
            const blackElo = getElo(getSide())?.black || null;

            const whiteElo_ = getElo(getSide())?.white || 3200;
            const blackElo_ = getElo(getSide())?.black || 3200;

            const uci__ = message.uci;

            if (coach) {
              coach
                .getChat(uci__, getSide(), whiteElo, blackElo)
                .then((result) => {
                  if (config.speach) {
                    chessComAudio.src = result.urlAudio;
                    chessComAudio.play();
                  }

                  if (config.onlyShowEval && config.accuracy) {
                    chrome.runtime.sendMessage({
                      type: "ACC",
                      whiteAcc: result.whiteAccuracy,
                      blackAcc: result.blackAccuracy,

                      whiteElo: result.whiteElo,
                      blackElo: result.blackElo,
                    });
                  }

                  clearHighlighthints();
                  clearPreviewPV();

                  const classification_ = result.classificationName;
                  const svg = classificationSVG[classification_];
                  if (
                    result.res_data.show &&
                    config.hints.includes(result.classificationName)
                  ) {
                    if (config.preview !== "None") {
                      if (config.preview === "All") {
                        if (result.res_data.info.tags.length > 0) {
                          previewPV(
                            getSide()[0],
                            result.res_data.fen,
                            result.res_data.info.pv,
                          );
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "PV",
                              side: getSide()[0],
                              fen: result.res_data.fen,
                              pv: result.res_data.info.pv,
                            });
                          }
                        }
                      } else {
                        const flag = result.res_data.info.tags.includes(
                          config.preview,
                        );
                        if (flag) {
                          previewPV(
                            getSide()[0],
                            result.res_data.fen,
                            result.res_data.info.pv,
                          );
                          if (config.onlyShowEval) {
                            chrome.runtime.sendMessage({
                              type: "PV",
                              side: getSide()[0],
                              fen: result.res_data.fen,
                              pv: result.res_data.info.pv,
                            });
                          }
                        }
                      }
                    }

                    if (!config.onlyShowEval) {
                      HintGlobal(
                        result.res_data.from,
                        result.res_data.to,
                        getSide()[0],
                        result.res_data.info.tags,
                        result.res_data.info.mateIn,
                      );

                      placeSVGOnBoard(getSide(), result.moveLan.slice(2), svg);
                    } else {
                      chrome.runtime.sendMessage({
                        type: "SVG",
                        side: getSide(),
                        square: result.moveLan.slice(2),
                        moveClassification: result.classificationName,
                      });

                      chrome.runtime.sendMessage({
                        type: "HINT",
                        from: result.res_data.from,
                        to: result.res_data.to,
                        side: getSide()[0],
                        tags: result.res_data.info.tags,
                        mateIn: result.res_data.info.mateIn,
                      });
                    }
                  }

                  if (statObj) {
                    statObj.update({
                      side: getSide(),
                      whiteAcc: result.whiteAccuracy,
                      blackAcc: result.blackAccuracy,

                      whiteElo: result.whiteElo,
                      blackElo: result.blackElo,

                      statW: stat_0_white,
                      statB: stat_0_black,
                      displayMode: 2,
                    });
                  }

                  if (config.moveClassification) {
                    const classification_ = result.classificationName;
                    const svg = classificationSVG[classification_];

                    if (config.onlyShowEval) {
                      chrome.runtime.sendMessage({
                        type: "SVG",
                        side: getSide(),
                        square: result.moveLan.slice(2),
                        moveClassification: result.classificationName,
                      });
                    } else {
                      placeSVGOnBoard(getSide(), result.moveLan.slice(2), svg);
                    }
                  }
                });
            }

            let fenHistory = message.data;
            if (fenHistory.length > 0) {
              fen_ = fenHistory.at(-1);
            }
          }
        });
      }
    };

    start();
  })();
});
