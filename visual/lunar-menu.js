// Lunar Menu: a permanent glowing moon button in the corner of chess.com.
// There is no on/off setting and no separate popup tab: clicking the moon
// opens the full Lunar Chess Assist menu inside a translucent glass sheet
// with a gradient edge glow. The sheet loads the extension's own popup page,
// so every setting stays in sync with the rest of the extension.
(function () {
  "use strict";
  if (!/(^|\.)chess\.com$/i.test(window.location.hostname)) return;
  if (window.__lcaLunarMenu) return;
  window.__lcaLunarMenu = true;

  const POPUP_BASE_URL = chrome.runtime.getURL("popup/index.html");
  const MOON_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const SANTA_HAT_SVG =
    '<svg class="hat" viewBox="0 0 24 20" aria-hidden="true"><path d="M3 14 C6 5, 13 2, 19 6 L16 14 Z" fill="#c81e1e"/><circle cx="19.5" cy="6.2" r="2.2" fill="#ffffff"/><rect x="2" y="13" width="15" height="3.6" rx="1.8" fill="#ffffff"/></svg>';
  const CLOSE_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';

  const STYLE = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      z-index: 2147483600;
      display: block;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "DM Sans", Inter, "Segoe UI", system-ui, sans-serif;
    }
    * { box-sizing: border-box; font-family: inherit; }
    .scrim, .sheet, .moon { pointer-events: auto; }

    /* ---------- soft translucent backdrop ---------- */
    .scrim {
      position: fixed; inset: 0; z-index: 0;
      background:
        radial-gradient(60% 50% at 16% 0%, rgba(99, 102, 241, .18) 0%, transparent 70%),
        radial-gradient(52% 46% at 100% 100%, rgba(34, 211, 238, .12) 0%, transparent 72%),
        rgba(3, 4, 12, .52);
      opacity: 0; visibility: hidden; pointer-events: none;
      transition: opacity .24s ease, visibility 0s linear .24s;
    }
    .scrim.open {
      opacity: 1; visibility: visible; pointer-events: auto;
      transition-delay: 0s;
    }

    /* ---------- corner moon button (always visible) ---------- */
    .moon {
      position: fixed; left: 16px; bottom: 16px; z-index: 3;
      width: 52px; height: 52px; padding: 0; border-radius: 50%;
      display: grid; place-items: center;
      color: #f5f3ff; cursor: pointer;
      border: 1px solid rgba(196, 181, 253, .45);
      background:
        radial-gradient(circle at 32% 26%, rgba(255, 255, 255, .30) 0%, rgba(255, 255, 255, .08) 38%, rgba(17, 18, 38, .62) 100%);
      -webkit-backdrop-filter: blur(16px) saturate(170%);
      backdrop-filter: blur(16px) saturate(170%);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, .35),
        inset 0 0 0 1px rgba(255, 255, 255, .06),
        0 0 0 1px rgba(99, 102, 241, .22),
        0 0 22px rgba(99, 102, 241, .55),
        0 0 46px rgba(34, 211, 238, .28),
        0 12px 30px rgba(0, 0, 0, .5);
      transition: transform .2s cubic-bezier(.2, .8, .25, 1), box-shadow .22s ease, border-color .22s ease;
      touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    }
    .moon::before {
      content: ""; position: absolute; inset: -7px; border-radius: 50%;
      border: 1px solid rgba(129, 140, 248, .38);
      box-shadow: 0 0 18px rgba(99, 102, 241, .25);
      opacity: .75; pointer-events: none;
      animation: lca-moon-pulse 3.4s ease-in-out infinite;
    }
    .moon::after {
      content: ""; position: absolute; inset: 5px; border-radius: 50%;
      background: radial-gradient(circle at 30% 25%, rgba(255, 255, 255, .18), transparent 60%);
      pointer-events: none;
    }
    .moon svg {
      position: relative; z-index: 1;
      width: 24px; height: 24px;
      filter: drop-shadow(0 0 8px rgba(165, 180, 252, .85));
    }
    .moon:hover {
      transform: translateY(-2px) scale(1.05);
      border-color: rgba(221, 214, 254, .78);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, .45),
        inset 0 0 0 1px rgba(255, 255, 255, .1),
        0 0 0 1px rgba(129, 140, 248, .35),
        0 0 30px rgba(99, 102, 241, .75),
        0 0 62px rgba(34, 211, 238, .40),
        0 16px 36px rgba(0, 0, 0, .55);
    }
    .moon:active { transform: scale(.94); }
    .moon:focus-visible { outline: 2px solid #c4b5fd; outline-offset: 4px; }
    .moon[aria-expanded="true"] {
      border-color: rgba(196, 181, 253, .85);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, .45),
        0 0 0 1px rgba(129, 140, 248, .4),
        0 0 34px rgba(129, 140, 248, .85),
        0 0 72px rgba(34, 211, 238, .45),
        0 16px 36px rgba(0, 0, 0, .55);
    }
    .moon .hat {
      position: absolute; top: -9px; right: -7px; width: 21px; height: 18px;
      display: none; pointer-events: none; transform: rotate(10deg); z-index: 2;
    }
    :host(.xmas) .moon .hat { display: block; }
    :host(.xmas) .moon { border-color: rgba(248, 113, 113, .65); }
    @keyframes lca-moon-pulse {
      0%, 100% { opacity: .22; transform: scale(.95); }
      50% { opacity: .85; transform: scale(1.07); }
    }

    /* ---------- sheet positioning ---------- */
    .sheet {
      position: fixed; z-index: 2;
      display: none; flex-direction: column;
    }
    .sheet.open { display: flex; }

    /* ---------- glass panel with gradient edge glow ---------- */
    .panel {
      position: relative; isolation: isolate;
      display: flex; flex-direction: column;
      width: 100%; height: 100%; min-height: 0;
      overflow: hidden;
      border-radius: 26px;
      border: 1px solid rgba(255, 255, 255, .12);
      background: linear-gradient(155deg,
        rgba(30, 32, 58, .72) 0%,
        rgba(15, 16, 34, .78) 46%,
        rgba(8, 9, 22, .88) 100%);
      -webkit-backdrop-filter: blur(28px) saturate(180%);
      backdrop-filter: blur(28px) saturate(180%);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, .18),
        inset 0 0 0 1px rgba(255, 255, 255, .03),
        0 0 46px rgba(99, 102, 241, .40),
        0 0 110px rgba(34, 211, 238, .20),
        0 34px 90px rgba(0, 0, 0, .62);
    }
    .panel::before {
      content: ""; position: absolute; inset: 0; z-index: 5; border-radius: inherit;
      padding: 1.5px;
      background: linear-gradient(135deg,
        rgba(34, 211, 238, .85) 0%,
        rgba(129, 140, 248, .28) 26%,
        rgba(168, 85, 247, .80) 52%,
        rgba(236, 72, 153, .45) 76%,
        rgba(34, 211, 238, .75) 100%);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      mask-composite: exclude;
      opacity: .85; pointer-events: none;
    }
    .panel::after {
      content: ""; position: absolute; z-index: 0; left: 50%; top: -32%;
      width: 86%; height: 58%; transform: translateX(-50%);
      background: radial-gradient(closest-side, rgba(129, 140, 248, .32), rgba(34, 211, 238, .10) 55%, transparent 76%);
      filter: blur(22px); pointer-events: none;
    }
    .sheet.open .panel { animation: lca-panel-in .26s cubic-bezier(.2, .8, .25, 1) both; }
    @keyframes lca-panel-in {
      from { opacity: 0; transform: translateY(10px) scale(.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    /* ---------- header bar ---------- */
    .bar {
      position: relative; z-index: 2;
      flex: 0 0 56px; height: 56px;
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 12px 0 16px;
      color: #f8fafc;
      background: linear-gradient(180deg, rgba(255, 255, 255, .08), rgba(255, 255, 255, .015));
      border-bottom: 1px solid rgba(255, 255, 255, .09);
    }
    .bar-title { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
    .bar-orb {
      width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center;
      color: #ffffff; flex: 0 0 auto;
      background: radial-gradient(circle at 32% 28%, rgba(255, 255, 255, .32), rgba(129, 140, 248, .32) 48%, rgba(30, 27, 75, .75) 100%);
      border: 1px solid rgba(196, 181, 253, .48);
      box-shadow: 0 0 16px rgba(99, 102, 241, .65), inset 0 1px 0 rgba(255, 255, 255, .35);
    }
    .bar-orb svg { width: 16px; height: 16px; filter: drop-shadow(0 0 6px rgba(165, 180, 252, .9)); }
    .bar-wordmark {
      font-size: 13px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;
      background: linear-gradient(90deg, #e0f2fe 0%, #c7d2fe 45%, #e9d5ff 100%);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      white-space: nowrap;
    }
    .bar-live {
      width: 6px; height: 6px; border-radius: 50%; flex: 0 0 auto;
      background: #22d3ee;
      box-shadow: 0 0 8px rgba(34, 211, 238, .95), 0 0 16px rgba(34, 211, 238, .55);
      animation: lca-live 2.6s ease-in-out infinite;
    }
    @keyframes lca-live { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
    .close {
      width: 34px; height: 34px; padding: 0; border-radius: 50%;
      display: grid; place-items: center; cursor: pointer;
      color: #e5e7eb;
      border: 1px solid rgba(255, 255, 255, .14);
      background: rgba(255, 255, 255, .06);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, .12);
      transition: background .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease, color .16s ease;
      touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    }
    .close:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, .14);
      border-color: rgba(255, 255, 255, .34);
      box-shadow: 0 0 18px rgba(139, 92, 246, .45), inset 0 1px 0 rgba(255, 255, 255, .2);
    }
    .close:active { transform: scale(.93); }
    .close:focus-visible { outline: 2px solid #c4b5fd; outline-offset: 2px; }
    .close svg { width: 16px; height: 16px; }

    .frame-wrap { position: relative; z-index: 1; flex: 1; min-height: 0; overflow: hidden; }
    iframe {
      position: absolute; inset: 0; width: 100%; height: 100%; border: 0;
      background: transparent; display: block; color-scheme: dark;
    }

    /* ---------- touch / phone ---------- */
    :host(.touch) .moon { left: 14px; bottom: 14px; width: 54px; height: 54px; }
    :host(.touch) .sheet { left: 8px; right: 8px; top: 8px; bottom: 78px; }
    :host(.touch) .panel { border-radius: 24px; }
    :host(.touch) .bar { flex-basis: 54px; height: 54px; padding: 0 10px 0 14px; }
    :host(.touch) .close { width: 40px; height: 40px; }
    :host(.touch) .close svg { width: 18px; height: 18px; }

    /* ---------- desktop / mouse ---------- */
    :host(.pc) .moon { left: 18px; bottom: 18px; }
    :host(.pc) .sheet {
      left: 50%; top: 28px; bottom: 82px;
      transform: translateX(-50%);
      width: min(800px, calc(100vw - 64px));
      height: auto; max-height: none;
    }
    :host(.pc) .bar { flex-basis: 58px; height: 58px; padding: 0 14px 0 20px; }
    :host(.pc) .bar-wordmark { font-size: 14px; letter-spacing: 2.6px; }
    :host(.pc) .close { width: 36px; height: 36px; }
    @media (min-height: 1020px) {
      :host(.pc) .sheet {
        top: 50%; bottom: auto;
        height: min(900px, calc(100vh - 150px));
        transform: translate(-50%, -50%);
      }
    }
    @media (max-width: 640px) {
      :host(.pc) .sheet {
        left: 12px; right: 12px; top: 12px; bottom: 82px;
        width: auto; height: auto; max-height: none; transform: none;
      }
    }
    @media (max-height: 560px) {
      :host(.pc) .sheet { top: 12px; bottom: 78px; height: auto; }
      :host(.pc) .bar { flex-basis: 48px; height: 48px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .moon, .moon::before, .bar-live, .sheet.open .panel { animation: none !important; }
      .moon, .close, .scrim { transition: none !important; }
    }
  `;

  const mqHoverFine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const mqAnyFine = window.matchMedia("(any-pointer: fine)");
  const mqCoarse = window.matchMedia("(pointer: coarse)");

  let host = null;
  let scrim = null;
  let moon = null;
  let sheet = null;
  let panel = null;
  let frameWrap = null;
  let frame = null;
  let closeBtn = null;
  let open = false;
  let xmasOn = false;
  let inputMode = "desktop";
  let lastPointer = { type: "", at: 0 };

  // ---- Embedded viewport fit ----
  // Some mobile browsers hand an embedded extension iframe a layout viewport
  // smaller than its element box (for example half its width and height),
  // which squeezes the popup into the top-left corner of the glass sheet.
  // The popup reports its real innerWidth/innerHeight; when that does not match
  // the sheet slot, enlarge the iframe element (the sheet clips the overflow)
  // until the embedded viewport fills the sheet. On regular browsers the
  // reported viewport already matches and nothing is changed.
  const frameFit = {
    mulX: 1,
    mulY: 1,
    attempts: 0,
    disabled: false,
    disabledKey: "",
    expectW: 0,
    expectH: 0,
  };
  let frameFitTimer = 0;

  function measureFrameSlot() {
    if (!frameWrap) return { w: 0, h: 0 };
    return { w: frameWrap.clientWidth, h: frameWrap.clientHeight };
  }

  function applyFrameFit() {
    if (!frame) return;
    const scaled = Math.abs(frameFit.mulX - 1) > 0.002 || Math.abs(frameFit.mulY - 1) > 0.002;
    if (!scaled) {
      frame.style.left = "";
      frame.style.top = "";
      frame.style.right = "";
      frame.style.bottom = "";
      frame.style.width = "";
      frame.style.height = "";
      return;
    }
    frame.style.left = "0";
    frame.style.top = "0";
    frame.style.right = "auto";
    frame.style.bottom = "auto";
    frame.style.width = (frameFit.mulX * 100).toFixed(3) + "%";
    frame.style.height = (frameFit.mulY * 100).toFixed(3) + "%";
  }

  function resetFrameFit() {
    frameFit.mulX = 1;
    frameFit.mulY = 1;
    frameFit.attempts = 0;
    frameFit.expectW = 0;
    frameFit.expectH = 0;
    applyFrameFit();
  }

  function requestFrameMetrics() {
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage({ source: "lca-lunar-menu", type: "REQUEST_VIEWPORT" }, "*");
    } catch (_) {}
  }

  function scheduleFrameMetrics(delay = 120) {
    clearTimeout(frameFitTimer);
    frameFitTimer = setTimeout(() => {
      frameFitTimer = 0;
      requestFrameMetrics();
    }, delay);
  }

  function fitFrameToViewport(w, h, scale) {
    if (!frame || !open) return;
    const slot = measureFrameSlot();
    if (slot.w < 2 || slot.h < 2 || !(w > 0) || !(h > 0)) return;
    if (w > 100000 || h > 100000) return;

    const slotKey = `${Math.round(slot.w)}x${Math.round(slot.h)}`;
    if (frameFit.disabled) {
      // A different sheet size (rotation, split screen, window resize) is a
      // fresh situation: allow the fit to try again.
      if (frameFit.disabledKey === slotKey) return;
      frameFit.disabled = false;
      frameFit.disabledKey = "";
      frameFit.attempts = 0;
      frameFit.mulX = 1;
      frameFit.mulY = 1;
      frameFit.expectW = 0;
      frameFit.expectH = 0;
      applyFrameFit();
    }

    // Painted size of the embedded viewport in the sheet's CSS pixels. On a
    // regular browser this equals the iframe element box, so the mismatch
    // below is zero and the fit stays a no-op.
    const paint = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const paintedW = w * paint;
    const paintedH = h * paint;

    // A previous enlargement that did not grow the embedded viewport means
    // the mismatch is not proportional to the iframe box: stop and restore.
    if (
      (frameFit.expectW && w < frameFit.expectW * 0.9) ||
      (frameFit.expectH && h < frameFit.expectH * 0.9)
    ) {
      frameFit.disabled = true;
      frameFit.disabledKey = slotKey;
      resetFrameFit();
      return;
    }
    frameFit.expectW = 0;
    frameFit.expectH = 0;

    const nextX = Math.min(4, Math.max(1, frameFit.mulX * (slot.w / paintedW)));
    const nextY = Math.min(4, Math.max(1, frameFit.mulY * (slot.h / paintedH)));
    const changeX =
      Math.abs(slot.w - paintedW) > Math.max(2, slot.w * 0.02) &&
      Math.abs(nextX - frameFit.mulX) > Math.max(0.01, frameFit.mulX * 0.01);
    const changeY =
      Math.abs(slot.h - paintedH) > Math.max(2, slot.h * 0.02) &&
      Math.abs(nextY - frameFit.mulY) > Math.max(0.01, frameFit.mulY * 0.01);
    if (!changeX && !changeY) return;
    if (frameFit.attempts >= 4) {
      frameFit.disabled = true;
      frameFit.disabledKey = slotKey;
      resetFrameFit();
      return;
    }
    frameFit.attempts += 1;
    const prevX = frameFit.mulX;
    const prevY = frameFit.mulY;
    if (changeX) frameFit.mulX = nextX;
    if (changeY) frameFit.mulY = nextY;
    frameFit.expectW = changeX ? w * (frameFit.mulX / prevX) : 0;
    frameFit.expectH = changeY ? h * (frameFit.mulY / prevY) : 0;
    applyFrameFit();
    scheduleFrameMetrics(160);
  }

  function computeInputMode() {
    const now = performance.now();
    // Recent real pointer events win: a hybrid laptop switches layout the
    // moment the user touches the screen or moves the mouse.
    if (lastPointer.type && now - lastPointer.at < 2500) {
      return lastPointer.type === "touch" ? "touch" : "desktop";
    }
    const touchPoints = Number(navigator.maxTouchPoints || 0);
    const hoverFine = mqHoverFine.matches;
    const anyFine = mqAnyFine.matches;
    const coarse = mqCoarse.matches;
    if (hoverFine) return "desktop";
    if (touchPoints > 0) {
      if (anyFine && !coarse) return "desktop";
      return "touch";
    }
    if (anyFine) return "desktop";
    return coarse ? "touch" : "desktop";
  }

  function notifyFrame() {
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage(
        { source: "lca-lunar-menu", type: "INPUT_MODE", mode: inputMode },
        "*",
      );
    } catch (_) {}
  }

  function applyInputMode(force = false) {
    const next = computeInputMode();
    if (!force && next === inputMode) return;
    inputMode = next;
    if (host) {
      host.classList.toggle("pc", inputMode === "desktop");
      host.classList.toggle("touch", inputMode === "touch");
    }
    notifyFrame();
    scheduleFrameMetrics(120);
  }

  function popupUrl() {
    return `${POPUP_BASE_URL}?surface=overlay&input=${encodeURIComponent(inputMode)}`;
  }

  function setOpen(on) {
    if (!host) return;
    open = Boolean(on);
    if (open) {
      applyInputMode(true);
      if (!frame) {
        frame = document.createElement("iframe");
        frame.src = popupUrl();
        frame.title = "Lunar Chess Assist";
        frame.setAttribute("allowtransparency", "true");
        frame.addEventListener("load", () => {
          notifyFrame();
          scheduleFrameMetrics(120);
        });
        frameWrap.append(frame);
      } else {
        notifyFrame();
      }
      scheduleFrameMetrics(150);
    }
    sheet.classList.toggle("open", open);
    scrim.classList.toggle("open", open);
    sheet.setAttribute("aria-hidden", String(!open));
    scrim.setAttribute("aria-hidden", String(!open));
    host.classList.toggle("menu-open", open);
    if (moon) moon.setAttribute("aria-expanded", String(open));
    if (open) {
      setTimeout(() => {
        if (open && closeBtn) closeBtn.focus({ preventScroll: true });
      }, 50);
    } else if (moon) {
      // Only restore focus when focus was inside the sheet or lost.
      const active = document.activeElement;
      if (!active || active === document.body || (sheet && sheet.contains(active))) {
        moon.focus({ preventScroll: true });
      }
    }
  }

  function build() {
    if (host) return;
    host = document.createElement("div");
    host.id = "lca-lunar-host";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;

    scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.setAttribute("aria-hidden", "true");
    scrim.addEventListener("click", () => setOpen(false));

    sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "false");
    sheet.setAttribute("aria-label", "Lunar Chess Assist");
    sheet.setAttribute("aria-hidden", "true");

    panel = document.createElement("div");
    panel.className = "panel";

    const bar = document.createElement("div");
    bar.className = "bar";
    const title = document.createElement("span");
    title.className = "bar-title";
    const orb = document.createElement("span");
    orb.className = "bar-orb";
    orb.innerHTML = MOON_SVG;
    const wordmark = document.createElement("span");
    wordmark.className = "bar-wordmark";
    wordmark.textContent = "Lunar";
    const live = document.createElement("span");
    live.className = "bar-live";
    live.setAttribute("aria-hidden", "true");
    title.append(orb, wordmark, live);

    closeBtn = document.createElement("button");
    closeBtn.className = "close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close Lunar menu");
    closeBtn.innerHTML = CLOSE_SVG;
    closeBtn.addEventListener("click", () => setOpen(false));
    bar.append(title, closeBtn);

    frameWrap = document.createElement("div");
    frameWrap.className = "frame-wrap";
    panel.append(bar, frameWrap);
    sheet.append(panel);

    moon = document.createElement("button");
    moon.className = "moon";
    moon.type = "button";
    moon.title = "Lunar Menu";
    moon.setAttribute("aria-label", "Open Lunar menu");
    moon.setAttribute("aria-haspopup", "dialog");
    moon.setAttribute("aria-expanded", "false");
    moon.innerHTML = MOON_SVG + SANTA_HAT_SVG;
    moon.addEventListener("click", () => setOpen(!open));

    root.append(style, scrim, sheet, moon);
    host.classList.toggle("xmas", xmasOn);
    (document.body || document.documentElement).append(host);
    applyInputMode(true);
  }

  // ---- Input detection: matchMedia + maxTouchPoints + recent pointer events ----
  function trackPointer(e) {
    const type = e.pointerType;
    if (type !== "mouse" && type !== "pen" && type !== "touch") return;
    lastPointer = { type, at: performance.now() };
    applyInputMode();
  }

  window.addEventListener("pointerdown", trackPointer, true);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!e.pointerType) return;
      const now = performance.now();
      if (e.pointerType !== lastPointer.type || now - lastPointer.at > 2500) {
        if (e.pointerType !== "mouse" || e.movementX || e.movementY) trackPointer(e);
      }
    },
    { capture: true, passive: true },
  );
  [mqHoverFine, mqAnyFine, mqCoarse].forEach((mq) => {
    mq.addEventListener?.("change", () => {
      lastPointer = { type: "", at: 0 };
      applyInputMode();
    });
  });

  // Close on a tap/click outside the sheet, or on Escape.
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!host) return;
      if (open && !e.composedPath().includes(host)) setOpen(false);
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  });

  // The iframe popup asks to close (Escape pressed inside the iframe) and
  // reports its real viewport size so the sheet can correct half-sized
  // embedded viewports.
  window.addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (!d || d.source !== "lca-popup") return;
    if (d.type === "CLOSE_MENU") setOpen(false);
    else if (d.type === "VIEWPORT_METRICS") fitFrameToViewport(Number(d.width), Number(d.height), Number(d.scale));
  });

  window.addEventListener("resize", () => scheduleFrameMetrics(220), { passive: true });
  window.addEventListener("orientationchange", () => scheduleFrameMetrics(320), { passive: true });
  if (typeof ResizeObserver === "function") {
    try {
      const slotObserver = new ResizeObserver(() => scheduleFrameMetrics(140));
      slotObserver.observe(frameWrap);
    } catch (_) {}
  }

  // ---- Christmas theme accent (the menu itself is always present) ----
  function applyTheme(on) {
    xmasOn = Boolean(on);
    if (host) host.classList.toggle("xmas", xmasOn);
  }

  build();
  try {
    chrome.storage.local.get(["chessConfig"], (r) => {
      applyTheme(r?.chessConfig?.christmasTheme);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.chessConfig) {
        applyTheme(changes.chessConfig.newValue?.christmasTheme);
      }
    });
  } catch (_) {}
})();
