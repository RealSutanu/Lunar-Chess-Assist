// Elo Modifier: when enabled in the popup, visually changes the rating shown
// for players on chess.com and shows a small red "LARP" tag in the bottom-right
// corner. Visual only, and only the user sees it.
(function () {
  "use strict";
  if (!/(^|\.)chess\.com$/i.test(window.location.hostname)) return;
  const KEY = "lcaEloModifier";
  const TAG_ID = "lca-elo-larp";
  const VALUE_KEY = "lcaEloModifierValue";
  const DEFAULT_VALUE = 2000;
  let targetValue = DEFAULT_VALUE;
  const CONTAINERS = [
    "#board-layout-player-top",
    "#board-layout-player-bottom",
    ".user-popover-tagline",
    ".profile-card-user-block",
  ];
  const RATING_RE = /^(\(?)(\d{1,4})(\)?)$/;
  let observer = null;
  let timer = null;

  function modifyRatings(on) {
    const nodes = document.querySelectorAll(
      CONTAINERS.map((c) => `${c} [class*="rating"]`).join(",")
    );
    nodes.forEach((el) => {
      if (el.children.length) return;
      if (on && el.dataset.lcaOrig === undefined) {
        const m = el.textContent.trim().match(RATING_RE);
        if (!m) return;
        el.dataset.lcaOrig = el.textContent;
        el.textContent = `${m[1]}${targetValue}${m[3]}`;
      } else if (!on && el.dataset.lcaOrig !== undefined) {
        el.textContent = el.dataset.lcaOrig;
        delete el.dataset.lcaOrig;
      }
    });
  }

  function scheduleRefresh() {
    clearTimeout(timer);
    timer = setTimeout(() => modifyRatings(true), 150);
  }

  function setTag(on) {
    const existing = document.getElementById(TAG_ID);
    if (!on) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const tag = document.createElement("div");
    tag.id = TAG_ID;
    tag.textContent = "LARP";
    tag.setAttribute("aria-hidden", "true");
    tag.style.cssText =
      "position:fixed;bottom:8px;right:10px;z-index:2147483647;" +
      "color:#ff0000;font:700 14px/1 system-ui,sans-serif;letter-spacing:1px;" +
      "pointer-events:none;text-shadow:0 0 4px rgba(0,0,0,.6);";
    (document.body || document.documentElement).appendChild(tag);
  }

  function apply(on) {
    setTag(on);
    if (on) {
      if (!observer) {
        observer = new MutationObserver(scheduleRefresh);
        observer.observe(document.body || document.documentElement, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
      modifyRatings(true);
    } else {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      modifyRatings(false);
    }
  }

  let enabled = false;
  function refresh() {
    if (!enabled) return;
    modifyRatings(false);
    modifyRatings(true);
  }

  chrome.storage.local.get([KEY, VALUE_KEY], (r) => {
    if (typeof r[VALUE_KEY] === "number") targetValue = r[VALUE_KEY];
    enabled = Boolean(r[KEY]);
    apply(enabled);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[VALUE_KEY] && typeof changes[VALUE_KEY].newValue === "number") {
      targetValue = changes[VALUE_KEY].newValue;
      refresh();
    }
    if (changes[KEY]) {
      enabled = Boolean(changes[KEY].newValue);
      apply(enabled);
    }
  });
})();
