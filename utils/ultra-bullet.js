(function (root) {
  "use strict";

  const HARD_MAX_MS = 1000;
  const SKILL_ELOS = [
    500, 800, 1000, 1200, 1300, 1400, 1500, 1600, 1700, 1800,
    1900, 2000, 2100, 2200, 2300, 2400, 2500, 2650, 2800, 3000,
  ];

  const DEFAULTS = Object.freeze({
    enabled: false,
    engine: "patricia_auto",
    thinkMinMs: 200,
    thinkMaxMs: 600,
    skillLevel: 12,
    premoveEnabled: true,
    premoveKeybindEnabled: false,
    premoveKeybind: "q",
    premoveBehavior: 50,
    tacticalSkill: 80,
    matingSkill: 85,
    endgameSkill: 75,
    humanization: 35,
  });

  const clampInt = (v, min, max, fallback) => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const VALID_ENGINES = ["patricia_auto", "komodo_auto", "stockfish19", "torch"];

  const normalizeKeybind = (raw) => {
    // A single space is a valid binding (the Space bar key in KeyboardEvent.key).
    let key = String(raw == null ? "" : raw);
    if (key === " ") return " ";
    key = key.trim();
    if (!key) return DEFAULTS.premoveKeybind;
    if (/^space(bar)?$/i.test(key)) return " ";
    return key.slice(0, 16).toLowerCase();
  };

  function normalize(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const thinkMinMs = clampInt(src.thinkMinMs, 200, 900, DEFAULTS.thinkMinMs);
    const thinkMaxMs = Math.max(thinkMinMs, clampInt(src.thinkMaxMs, 200, 900, DEFAULTS.thinkMaxMs));
    const engine = VALID_ENGINES.includes(src.engine) ? src.engine : DEFAULTS.engine;
    return {
      enabled: Boolean(src.enabled),
      engine,
      thinkMinMs,
      thinkMaxMs,
      skillLevel: clampInt(src.skillLevel, 1, 20, DEFAULTS.skillLevel),
      premoveEnabled: src.premoveEnabled !== false,
      premoveKeybindEnabled: Boolean(src.premoveKeybindEnabled),
      premoveKeybind: normalizeKeybind(src.premoveKeybind),
      premoveBehavior: clampInt(src.premoveBehavior, 0, 100, DEFAULTS.premoveBehavior),
      tacticalSkill: clampInt(src.tacticalSkill, 0, 100, DEFAULTS.tacticalSkill),
      matingSkill: clampInt(src.matingSkill, 0, 100, DEFAULTS.matingSkill),
      endgameSkill: clampInt(src.endgameSkill, 0, 100, DEFAULTS.endgameSkill),
      humanization: clampInt(src.humanization, 0, 100, DEFAULTS.humanization),
    };
  }

  function skillTierLabel(level) {
    const lv = clampInt(level, 1, 20, 12);
    if (lv <= 3) return "Beginner";
    if (lv <= 7) return "Casual";
    if (lv <= 12) return "Intermediate";
    if (lv <= 17) return "Advanced";
    return "Maximum";
  }

  function premoveBehaviorLabel(value) {
    const v = clampInt(value, 0, 100, DEFAULTS.premoveBehavior);
    if (v < 34) return "Cautious";
    if (v <= 66) return "Balanced";
    return "Aggressive";
  }

  // Human-like, slightly rushed timing inside the configured window.
  // Never returns more than capMs and never more than the 1s hard cap.
  function pickThinkMs(cfg, capMs = HARD_MAX_MS) {
    const cap = Math.max(0, Math.min(HARD_MAX_MS, Number.isFinite(capMs) ? capMs : HARD_MAX_MS));
    const min = Math.max(0, Math.min(cfg.thinkMinMs, cap));
    const max = Math.min(cfg.thinkMaxMs, cap);
    if (max <= min) return Math.min(min, HARD_MAX_MS);
    const span = max - min;
    const h = Math.max(0, Math.min(1, (cfg.humanization || 0) / 100));
    // Min of two draws biases toward the fast side of the window.
    let t = Math.min(Math.random(), Math.random());
    // Occasionally hesitate a little longer when humanization is high.
    if (h > 0.05 && Math.random() < h * 0.15) t = 0.6 + Math.random() * 0.25;
    if (h > 0) t += (Math.random() - 0.5) * 0.12 * h;
    t = Math.max(0, Math.min(1, t));
    return Math.max(min, Math.min(HARD_MAX_MS, Math.round(min + span * t)));
  }

  function parseMove(uci) {
    if (!uci || uci === "(none)" || typeof uci !== "string" || uci.length < 4) return null;
    const out = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
    if (uci.length === 5) out.promotion = uci[4];
    return out;
  }

  function toMoveObj(m) {
    if (!m) return null;
    return { from: m.from, to: m.to, promotion: m.promotion };
  }

  function uciFromMove(m) {
    return m ? m.from + m.to + (m.promotion || "") : "";
  }

  // Tie-break score used ONLY among engine-equal moves (within a couple of centipawns).
  // It must never be able to override a meaningful engine evaluation difference.
  function scoreCandidate(fen, uci, candCp, cfg, isEndgame) {
    let bonus = 0;
    try {
      const game = new Chess(fen);
      const m = game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? uci[4] : "q",
      });
      if (!m) return -Infinity;
      if (game.in_checkmate()) return candCp + 100;

      const tac = (cfg.tacticalSkill || 0) / 100;
      const mat = (cfg.matingSkill || 0) / 100;
      const end = (cfg.endgameSkill || 0) / 100;

      if (game.in_check()) bonus += 0.18 * tac;
      if (m.captured) bonus += 0.18 * tac;
      if (isEndgame) {
        if (m.promotion) bonus += 0.25 * end;
        if (m.piece === "k") {
          const f = uci.charCodeAt(2) - 97;
          const r = Number(uci[3]) - 1;
          const centerDist = Math.abs(f - 3.5) + Math.abs(r - 3.5);
          bonus += (3.5 - Math.min(3.5, centerDist)) * 0.12 * end;
        }
      }
      if (m.san && m.san.includes("+")) bonus += 0.08 * mat;
      // Humanization adds a little variety between truly equivalent moves.
      bonus += (Math.random() - 0.5) * 0.9 * ((cfg.humanization || 0) / 100);
      bonus = Math.max(-0.9, Math.min(0.9, bonus));
    } catch (_) {
      bonus = 0;
    }
    return candCp + bonus;
  }

  function parseScore(line) {
    const sc = /\bscore (cp|mate) (-?\d+)/.exec(line);
    if (!sc) return { cp: null, mate: null, hasCp: false };
    if (sc[1] === "cp") return { cp: Number(sc[2]), mate: null, hasCp: true };
    const moves = Number(sc[2]);
    return { cp: (moves > 0 ? 1 : -1) * 10000, mate: moves, hasCp: false };
  }

  // Build a single legal premove from the engine PV (the side to move in `fen`
  // is the opponent, so PV[0] is the predicted opponent move and PV[1] our reply).
  // `premoveBehavior` controls how eager the filter is.
  function buildPremoves(fen, line, cfg) {
    try {
      const pv = Array.isArray(line.pv) ? line.pv.filter(Boolean) : [];
      let oppUci = null;
      let ourUci = null;
      if (pv.length >= 2) {
        oppUci = pv[0];
        ourUci = pv[1];
      } else if (line.bestmove && line.ponder) {
        oppUci = line.bestmove;
        ourUci = line.ponder;
      }
      if (!oppUci || !ourUci || oppUci.length < 4 || ourUci.length < 4) return [];

      const game = new Chess(fen);
      const oppMove = game.move({
        from: oppUci.slice(0, 2),
        to: oppUci.slice(2, 4),
        promotion: oppUci.length === 5 ? oppUci[4] : "q",
      });
      if (!oppMove) return [];
      const ourMove = game.move({
        from: ourUci.slice(0, 2),
        to: ourUci.slice(2, 4),
        promotion: ourUci.length === 5 ? ourUci[4] : "q",
      });
      if (!ourMove) return [];

      const behavior = cfg.premoveBehavior;
      const isRecapture = Boolean(oppMove.captured) && Boolean(ourMove.captured) && ourMove.to === oppMove.to;

      if (behavior < 34) {
        // Cautious: recaptures only.
        if (!isRecapture) return [];
      } else if (behavior <= 66) {
        // Balanced: skip clearly bad premoves (opponent mates or we drop >= 3.5 pawns).
        if (line.mate !== null && line.mate !== undefined && line.mate > 0) return [];
        if (line.cp !== null && line.cp !== undefined && -line.cp < -350) return [];
      }
      // Aggressive: any legal predicted reply is accepted, with a longer PV search.

      return [{ from: ourMove.from, to: ourMove.to, promotion: ourMove.promotion || "q" }];
    } catch (_) {
      return [];
    }
  }

  class UltraBulletRunner {
    constructor() {
      this.worker = null;
      this._pendingWorker = null;
      this.ready = null;
      this._engineId = null;
      this._readyAbort = null;
      this._lastConfigKey = "";
      this._active = null;
      this._opSeq = 0;
      this._spawnSeq = 0;
    }

    async _spawnWorker(engineId) {
      if (engineId === "stockfish19" && typeof createWorkerStockfish19 === "function") {
        return createWorkerStockfish19();
      }
      if (engineId === "torch" && typeof createWorkerTorch === "function") {
        return createWorkerTorch();
      }
      if (typeof createWorkerKomodo === "function") {
        return createWorkerKomodo();
      }
      throw new Error("No chess engine worker factory available");
    }

    _cancelPendingReady() {
      const cancelReady = this._readyAbort;
      this._readyAbort = null;
      if (cancelReady) {
        try { cancelReady(); } catch (_) {}
      }
    }

    _teardownForSwitch() {
      // Tears down the current/pending engine WITHOUT bumping _opSeq, so a
      // caller that is switching engines keeps its request token valid.
      this._spawnSeq++;
      this._cancelPendingReady();
      const active = this._active;
      this._active = null;
      if (active) {
        try { active.abort(); } catch (_) {}
      }
      const oldWorker = this.worker || this._pendingWorker;
      if (oldWorker) {
        try { oldWorker.terminate(); } catch (_) {}
      }
      this.worker = null;
      this._pendingWorker = null;
      this.ready = null;
      this._lastConfigKey = "";
    }

    ensureReady(engineId = "patricia_auto") {
      if (this.worker && this._engineId === engineId) {
        return Promise.resolve();
      }
      if (this.ready && this._engineId === engineId) {
        return this.ready;
      }
      // Engine switch (or retry after failure): tear down previous worker first.
      if (this.worker || this.ready || this._pendingWorker || this._readyAbort) {
        this._teardownForSwitch();
      }

      this._engineId = engineId;
      const spawnSeq = ++this._spawnSeq;
      const readyPromise = (async () => {
        const w = await this._spawnWorker(engineId);
        // Check BEFORE storing the reference: a superseded spawn must never
        // clobber the pending-worker slot of the newer spawn.
        if (spawnSeq !== this._spawnSeq) {
          try { w.terminate(); } catch (_) {}
          throw new Error("engine start superseded");
        }
        this._pendingWorker = w;
        try {
          await new Promise((resolve, reject) => {
            let done = false;
            let t = null;
            let abortReady = null;
            const finish = (err) => {
              if (done) return;
              done = true;
              clearTimeout(t);
              if (this._readyAbort === abortReady) this._readyAbort = null;
              w.removeEventListener("message", onMsg);
              w.removeEventListener("error", onErr);
              if (err) reject(err);
              else resolve();
            };
            abortReady = () => finish(new Error("engine start cancelled"));
            this._readyAbort = abortReady;
            // Generous start timeout: cold WASM compilation (notably Torch) can
            // take several seconds. Searches never wait this long — they race
            // readiness against the 1s response budget and warm up in the
            // background via ensureReady() on every position change.
            t = setTimeout(() => finish(new Error("engine start timeout")), 20000);
            const onErr = () => finish(new Error("engine worker error"));
            const onMsg = (e) => {
              if (e.data === "uciok") {
                try { w.postMessage("isready"); } catch (err) { finish(err); }
              } else if (e.data === "readyok") {
                finish(null);
              }
            };
            w.addEventListener("message", onMsg);
            w.addEventListener("error", onErr);
            try { w.postMessage("uci"); } catch (err) { finish(err); }
          });
        } catch (err) {
          try { w.terminate(); } catch (_) {}
          if (this._pendingWorker === w) this._pendingWorker = null;
          throw err;
        }
        if (this._pendingWorker === w) this._pendingWorker = null;
        if (spawnSeq !== this._spawnSeq) {
          try { w.terminate(); } catch (_) {}
          throw new Error("engine start superseded");
        }
        this.worker = w;
        this._lastConfigKey = "";
        try {
          w.postMessage("setoption name Ponder value false");
          w.postMessage("ucinewgame");
          w.postMessage("isready");
        } catch (_) {}
      })();

      // Mark failure but keep the promise catchable by callers; reset ready so
      // the next call can retry a fresh worker/spawn.
      this.ready = readyPromise.catch((err) => {
        if (spawnSeq === this._spawnSeq) {
          this.ready = null;
          this._engineId = null;
          this._lastConfigKey = "";
        }
        throw err;
      });
      return this.ready;
    }

    applyOptions(cfg, multiPv) {
      if (!this.worker) return;
      const elo = SKILL_ELOS[cfg.skillLevel - 1] || 2000;
      const isStockfish = cfg.engine === "stockfish19";
      const personality = cfg.engine === "patricia_auto" ? "Aggressive" : "Default";
      const contempt = cfg.engine === "patricia_auto" ? 60 : 15;
      const key = `${cfg.engine}|${cfg.skillLevel}|${personality}|${elo}|${contempt}|${multiPv}`;
      if (key === this._lastConfigKey) return;
      this._lastConfigKey = key;

      if (isStockfish) {
        // Stockfish 19 uses UCI_LimitStrength / UCI_Elo / Skill Level.
        this.worker.postMessage("setoption name UCI_LimitStrength value true");
        this.worker.postMessage(`setoption name UCI_Elo value ${Math.min(3190, Math.max(1320, elo))}`);
        this.worker.postMessage(`setoption name Skill Level value ${cfg.skillLevel}`);
        this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
      } else {
        // Komodo-based workers (Patricia Auto, Komodo Auto and Torch) use
        // "UCI LimitStrength", "UCI Elo", "Personality" and "Contempt".
        this.worker.postMessage("setoption name UCI LimitStrength value true");
        this.worker.postMessage(`setoption name Personality value ${personality}`);
        this.worker.postMessage(`setoption name UCI Elo value ${elo}`);
        this.worker.postMessage(`setoption name Contempt value ${contempt}`);
        this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
      }
    }

    _hardResetWorker(worker) {
      if (worker && this.worker !== worker) return;
      this._cancelPendingReady();
      if (worker) {
        try { worker.terminate(); } catch (_) {}
      }
      this.worker = null;
      this.ready = null;
      this._engineId = null;
      this._lastConfigKey = "";
      this._spawnSeq++;
    }

    _startSession(handlers) {
      const worker = this.worker;
      let resolveDone;
      const done = new Promise((resolve) => { resolveDone = resolve; });
      let settled = false;
      let stopSent = false;
      let cancelled = false;
      let graceTimer = null;

      const session = { done, cancel: null, abort: null };

      const finalize = (bestmove, extra = {}) => {
        if (settled) return;
        settled = true;
        clearTimeout(graceTimer);
        try { worker.removeEventListener("message", onMsg); } catch (_) {}
        if (this._active === session) this._active = null;
        resolveDone({ bestmove: bestmove || null, cancelled, ...extra });
      };

      const onMsg = (event) => {
        const line = event.data;
        if (typeof line !== "string") return;
        if (line.startsWith("info ")) {
          try { handlers.onInfo?.(line); } catch (_) {}
          return;
        }
        if (line.startsWith("bestmove")) {
          const parts = line.split(/\s+/);
          try { handlers.onBestmove?.(line, parts); } catch (_) {}
          finalize(parts[1] || null);
        }
      };

      session.cancel = () => {
        if (settled || stopSent) return;
        cancelled = true;
        stopSent = true;
        try { worker.postMessage("stop"); } catch (_) {}
        // If the engine does not answer stop quickly, kill it so a stale
        // bestmove can never leak into the next search.
        graceTimer = setTimeout(() => {
          if (settled) return;
          this._hardResetWorker(worker);
          finalize(null, { timedOut: true });
        }, 110);
      };

      session.stop = () => {
        if (settled || stopSent) return;
        stopSent = true;
        try { worker.postMessage("stop"); } catch (_) {}
        graceTimer = setTimeout(() => {
          if (settled) return;
          this._hardResetWorker(worker);
          finalize(null, { timedOut: true });
        }, 110);
      };

      session.abort = () => {
        cancelled = true;
        finalize(null, { aborted: true });
      };

      worker.addEventListener("message", onMsg);
      this._active = session;
      return session;
    }

    async _cancelActive() {
      const active = this._active;
      if (!active) return;
      this._active = null;
      try { active.cancel(); } catch (_) {}
      await Promise.race([
        active.done,
        new Promise((resolve) => setTimeout(resolve, 150)),
      ]);
    }

    _validateMove(fen, uci, legal, fallbackToFirst = true) {
      let move = parseMove(uci);
      try {
        if (move) {
          const checkGame = new Chess(fen);
          const ok = checkGame.move({
            from: move.from,
            to: move.to,
            promotion: move.promotion || "q",
          });
          if (ok) return { from: ok.from, to: ok.to, promotion: ok.promotion };
        }
      } catch (_) {}
      if (!fallbackToFirst) return null;
      return toMoveObj(legal && legal[0]);
    }

    async getBestMove(fen, rawCfg) {
      const cfg = normalize(rawCfg);
      if (typeof Chess !== "function") return null;

      let legal;
      let isEndgame = false;
      try {
        const game = new Chess(fen);
        legal = game.moves({ verbose: true });
        if (!legal || legal.length === 0) return null;
        // Only one legal move -> instant.
        if (legal.length === 1) return toMoveObj(legal[0]);
        // Always take a mate in 1 when it exists.
        const mateMove = legal.find((m) => m.san && m.san.endsWith("#"));
        if (mateMove) return toMoveObj(mateMove);

        const board = fen.split(" ")[0];
        const pieces = (board.match(/[a-z]/gi) || []).length;
        isEndgame = pieces <= 12 || !/[qQ]/.test(board);
      } catch (_) {
        return null;
      }

      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      const token = ++this._opSeq;
      await this._cancelActive();
      if (token !== this._opSeq) return null;

      // Wait for the engine only within this request's budget. If it is still
      // compiling/warming up (cold start), play a safe legal move immediately
      // while the background warm-up keeps running for the next move.
      const nowFn = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
      const elapsedBeforeReady = nowFn() - startedAt;
      const readyBudget = Math.max(0, HARD_MAX_MS - 140 - elapsedBeforeReady);
      let readyState = "timeout";
      try {
        const readyPromise = this.ensureReady(cfg.engine).then(
          () => "ready",
          () => "failed",
        );
        readyState = await Promise.race([
          readyPromise,
          new Promise((resolve) => setTimeout(() => resolve("timeout"), readyBudget)),
        ]);
      } catch (_) {
        readyState = "failed";
      }
      if (token !== this._opSeq) return null;
      if (readyState !== "ready" || !this.worker) {
        // Still warming up / failed: warm-up continues in the background.
        return toMoveObj(legal[0]);
      }

      const now = nowFn();
      const elapsed = now - startedAt;
      // Keep the entire request (including worker warm-up) under the 1s cap,
      // reserving room for stop + bestmove handling.
      const available = HARD_MAX_MS - 100 - elapsed;
      if (available <= 40) return toMoveObj(legal[0]);

      let searchMs = pickThinkMs(cfg, 900);
      searchMs = Math.max(60, Math.min(searchMs, Math.floor(available - 30)));
      const useMultiPV = searchMs >= 240 ? 3 : 1;
      this.applyOptions(cfg, useMultiPV);

      const worker = this.worker;
      const candidates = new Map();
      const hardTimerMs = Math.min(available, searchMs + 45);

      return new Promise((resolve) => {
        const onInfo = (line) => {
          if (useMultiPV <= 1) return;
          const mpv = /\bmultipv (\d+)/.exec(line);
          const sc = /\bscore (cp|mate) (-?\d+)/.exec(line);
          const pv = /\bpv (\S+)/.exec(line);
          if (!sc || !pv) return;
          const idx = mpv ? Number(mpv[1]) : 1;
          const info = parseScore(line);
          candidates.set(idx, { cp: info.cp, mate: info.mate, move: pv[1] });
        };

        const session = this._startSession({ onInfo });
        const timer = setTimeout(() => session.stop(), hardTimerMs);

        session.done.then(({ bestmove, cancelled }) => {
          clearTimeout(timer);
          if (cancelled) {
            resolve(null);
            return;
          }
          let chosen = bestmove;
          if (chosen && chosen !== "(none)") {
            if (useMultiPV > 1 && candidates.size > 1) {
              const sorted = [...candidates.values()]
                .filter((c) => c && c.move && c.move !== "(none)")
                .sort((a, b) => b.cp - a.cp);
              if (sorted.length > 1) {
                // Only consider moves practically equal to the engine's best.
                // Never deliberately pick a weaker move.
                const top = sorted[0];
                const variety = Math.max(0, Math.min(1, Number(cfg.humanization || 0) / 100));
                const toleranceCp = 2 + Math.round(variety * 10);
                const tied = sorted.filter((c) => top.cp - c.cp <= toleranceCp);
                const bestInTied = tied.some((c) => c.move === chosen);
                if (tied.length > 1 && bestInTied) {
                  const scored = tied
                    .map((c) => ({ ...c, s: scoreCandidate(fen, c.move, c.cp, cfg, isEndgame) }))
                    .sort((a, b) => b.s - a.s);
                  const bestS = scored[0].s;
                  const pool = scored.filter((c) => bestS - c.s <= 0.35 + variety * 0.35);
                  const weights = pool.map((c) => Math.exp(-(bestS - c.s) / (0.08 + variety * 0.14)));
                  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
                  let roll = Math.random() * totalWeight;
                  let pick = pool[0];
                  for (let i = 0; i < pool.length; i++) {
                    roll -= weights[i];
                    if (roll <= 0) { pick = pool[i]; break; }
                  }
                  chosen = pick.move;
                }
              }
            }
          } else if (candidates.size) {
            const sorted = [...candidates.values()]
              .filter((c) => c && c.move && c.move !== "(none)")
              .sort((a, b) => b.cp - a.cp);
            chosen = sorted[0]?.move || null;
          }
          resolve(this._validateMove(fen, chosen, legal));
        });

        try {
          worker.postMessage(`position fen ${fen}`);
          worker.postMessage(`go movetime ${searchMs}`);
        } catch (_) {
          session.abort();
          resolve(toMoveObj(legal[0]));
        }
      });
    }

    async getPremoves(fen, rawCfg) {
      const cfg = normalize(rawCfg);
      if (!cfg.premoveEnabled || typeof Chess !== "function") return [];
      try {
        const game = new Chess(fen);
        if (!game.moves().length) return [];
      } catch (_) {
        return [];
      }

      const token = ++this._opSeq;
      await this._cancelActive();
      if (token !== this._opSeq) return [];

      // Do not let a slow cold start queue premoves indefinitely: wait briefly,
      // then let the next opponent move prepare one once the engine is warm.
      let readyState = "timeout";
      try {
        readyState = await Promise.race([
          this.ensureReady(cfg.engine).then(
            () => "ready",
            () => "failed",
          ),
          new Promise((resolve) => setTimeout(() => resolve("timeout"), 1400)),
        ]);
      } catch (_) {
        readyState = "failed";
      }
      if (token !== this._opSeq) return [];
      if (readyState !== "ready" || !this.worker) return [];

      this.applyOptions(cfg, 1);
      const worker = this.worker;
      // Higher behavior spends a little longer on the PV for reliability.
      const searchMs = Math.round(45 + (cfg.premoveBehavior / 100) * 55);
      const hardTimerMs = searchMs + 60;

      return new Promise((resolve) => {
        let bestPv = [];
        let bestDepth = -1;
        let latestCp = null;
        let latestMate = null;
        let bestmove = null;
        let ponder = null;

        const session = this._startSession({
          onInfo: (line) => {
            const pvMatch = /\bpv\s+(.+)$/.exec(line);
            if (!pvMatch) return;
            const pv = pvMatch[1].trim().split(/\s+/).filter(Boolean);
            if (!pv.length) return;
            const depthMatch = /\bdepth (\d+)/.exec(line);
            const depth = depthMatch ? Number(depthMatch[1]) : 0;
            if (depth >= bestDepth || pv.length >= bestPv.length) {
              bestDepth = Math.max(bestDepth, depth);
              bestPv = pv;
              const info = parseScore(line);
              if (info.cp !== null && info.cp !== undefined) latestCp = info.cp;
              if (info.mate !== null && info.mate !== undefined) latestMate = info.mate;
            }
          },
          onBestmove: (_line, parts) => {
            bestmove = parts[1] || null;
            if (parts[2] === "ponder" && parts[3]) ponder = parts[3];
          },
        });
        const timer = setTimeout(() => session.stop(), hardTimerMs);

        session.done.then(({ bestmove: bm, cancelled }) => {
          clearTimeout(timer);
          if (cancelled) {
            resolve([]);
            return;
          }
          const result = buildPremoves(
            fen,
            {
              pv: bestPv,
              bestmove: bm || bestmove,
              ponder,
              cp: latestCp,
              mate: latestMate,
            },
            cfg,
          );
          resolve(result);
        });

        try {
          worker.postMessage(`position fen ${fen}`);
          worker.postMessage(`go movetime ${searchMs}`);
        } catch (_) {
          session.abort();
          resolve([]);
        }
      });
    }

    dispose() {
      this._spawnSeq++;
      this._opSeq++;
      this._cancelPendingReady();
      const active = this._active;
      this._active = null;
      if (active) {
        try { active.abort(); } catch (_) {}
      }
      if (this.worker) {
        try { this.worker.terminate(); } catch (_) {}
      }
      if (this._pendingWorker) {
        try { this._pendingWorker.terminate(); } catch (_) {}
      }
      this.worker = null;
      this._pendingWorker = null;
      this.ready = null;
      this._engineId = null;
      this._lastConfigKey = "";
    }
  }

  root.UltraBullet = {
    DEFAULTS,
    HARD_MAX_MS,
    SKILL_ELOS,
    normalize,
    normalizeKeybind,
    skillTierLabel,
    premoveBehaviorLabel,
    pickThinkMs,
    buildPremoves,
    UltraBulletRunner,
  };
})(typeof window !== "undefined" ? window : globalThis);
