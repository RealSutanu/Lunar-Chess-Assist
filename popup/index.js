document.addEventListener("DOMContentLoaded", () => {
  chrome?.runtime?.sendMessage({ type: "popupReady" });
});

/* ================= ENGINE HELPERS ================= */
const AUTO_SKILL_ELOS = Object.freeze([
  500, 800, 1000, 1200, 1300, 1400, 1500, 1600, 1700, 1800,
  1900, 2000, 2100, 2200, 2300, 2400, 2500, 2650, 2800, 3000,
]);

function isAutoEngine(engine) {
  return engine === "auto" || engine === "komodo_auto" || engine === "patricia_auto";
}

function isPatriciaEngine(engine) {
  return engine === "patricia_auto";
}

const OVUM_ENGINE_IDS = Object.freeze(["orvath", "zerath", "vaelthor", "eryndor", "drawfish"]);
function isOvumEngine(engine) {
  return OVUM_ENGINE_IDS.includes(String(engine || "").toLowerCase());
}

function getAutoSkillLevel(elo) {
  const value = Number(elo);
  return AUTO_SKILL_ELOS.reduce((best, rating, index) =>
    Math.abs(rating - value) < Math.abs(AUTO_SKILL_ELOS[best - 1] - value)
      ? index + 1
      : best,
  1);
}

function getAutoSkillElo(level) {
  return AUTO_SKILL_ELOS[Math.max(1, Math.min(20, Math.round(Number(level)))) - 1];
}

function hideAllSetting() {
  document.getElementById("main").style.display = "none";
}

function showAllSetting() {
  document.getElementById("main").style.display = "";
}

function setLegacyAutoMoveVisibility(visible) {
  const display = visible ? "" : "none";
  ["autoMoveLegacySetting", "pctFilter", "autoMoveDelayLegacy"].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.style.display = display;
  });
}

function hideEngineSettings() {
  showAllSetting();

  // Réinitialise les blocs éventuellement cachés par le mode Komodo Auto
  Array.from(document.getElementById("main").children).forEach((child) => {
    child.style.display = "";
  });
  setLegacyAutoMoveVisibility(true);

  // ".auto-only" (Move to Go) est caché par défaut : seul Komodo Auto l'affiche
  document
    .querySelectorAll(".komodo, .maia3, .auto-only")
    .forEach((el) => {
      el.style.display = "none";
    });
}

function showKomodoSetting() {
  hideEngineSettings();
  document.querySelectorAll(".komodo").forEach((el) => {
    el.style.display = "";
  });
  setLegacyAutoMoveVisibility(false);
}

// Komodo Auto : on garde seulement ELO + Move to Go + Style + Auto Start Game
function showAutoSetting() {
  hideEngineSettings();

  const main = document.getElementById("main");

  // Cache tous les blocs de #main (depth, display, automation, ...)
  Array.from(main.children).forEach((child) => {
    child.style.display = "none";
  });

  // Réaffiche uniquement le bloc ELO et le bloc Style
  const eloBlock = document.getElementById("elo")?.closest(".komodo");
  const styleBlock = document.getElementById("style")?.closest(".komodo");
  if (eloBlock) eloBlock.style.display = "";
  if (styleBlock) styleBlock.style.display = "";

  // Réaffiche Move to Go (réservé à Komodo Auto)
  document.querySelectorAll(".auto-only").forEach((el) => {
    el.style.display = "";
  });

  // Réaffiche Auto Start Game (le toggle + son texte d'aide juste en dessous)
  const autoStartBlock = document
    .getElementById("autoStart")
    ?.closest(".setting");
  if (autoStartBlock) {
    autoStartBlock.style.display = "";
    const help = autoStartBlock.nextElementSibling;
    if (help && help.classList.contains("setting-help")) {
      help.style.display = "";
    }
  }

  const automationDivider = document.getElementById("automationDivider");
  const autoPuzzlesBlock = document.getElementById("autoPuzzlesSetting");
  if (automationDivider) automationDivider.style.display = "";
  if (autoPuzzlesBlock) autoPuzzlesBlock.style.display = "";
}

function showPatriciaSetting() {
  showAutoSetting();
  const styleBlock = document.getElementById("style")?.closest(".komodo");
  if (styleBlock) styleBlock.style.display = "none";
}

function showMaiaSetting() {
  hideEngineSettings();
  document.querySelectorAll(".maia3").forEach((el) => {
    el.style.display = "";
  });
  setLegacyAutoMoveVisibility(false);
}

/* ================= TABS ================= */
const tabBar = document.querySelector(".tabs");
const tabPill = document.createElement("span");
tabPill.className = "tab-pill";
tabBar.prepend(tabPill);
const tabElements = Array.from(document.querySelectorAll(".tab"));
const TAB_ICONS = { greetings:"M12 3v18M3 12h18", chess:"M5 20h14M7 20V9l5-5 5 5v11", config:"M4 5h16M4 12h16M4 19h16", openings:"M5 4h14v16H5zM8 8h8M8 12h8", "ultra-bullet":"M13 2 3 14h9l-1 8 10-12h-9z", visual:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18", presets:"M5 5h14v14H5zM9 9h6v6H9z", info:"M12 8v8M12 4h.01" };
tabElements.forEach((tab) => {
  const path = TAB_ICONS[tab.dataset.panel];
  if (path && !tab.querySelector(".tab-icon")) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "tab-icon"); icon.setAttribute("viewBox", "0 0 24 24"); icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    tab.prepend(icon);
  }
});
const panelElements = Array.from(document.querySelectorAll(".panel"));
const panelsById = new Map(panelElements.map((panel) => [panel.id, panel]));

// Move the active-tab indicator with a compositor-friendly transform.
function placeTabPill(tab) {
  tabPill.style.transform = `translate3d(${tab.offsetLeft}px, ${tab.offsetTop}px, 0)`;
  tabPill.style.width = tab.offsetWidth + "px";
  tabPill.style.height = tab.offsetHeight + "px";
}

function revealTabIfNeeded(tab) {
  const barRect = tabBar.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  if (tabRect.left < barRect.left || tabRect.right > barRect.right) {
    const centerShift =
      tabRect.left + tabRect.width / 2 - (barRect.left + barRect.width / 2);
    tabBar.scrollLeft += centerShift;
  }
}

function activateTab(tab, remember = true) {
  const activePanel = panelsById.get(tab.dataset.panel);
  if (!activePanel) return;

  tabElements.forEach((item) => item.classList.toggle("active", item === tab));
  panelElements.forEach((panel) =>
    panel.classList.toggle("active", panel === activePanel),
  );
  revealTabIfNeeded(tab);
  placeTabPill(tab);
  if (remember) {
    try { chrome.storage.local.set({ lcaPopupActivePanel: tab.dataset.panel }); } catch (_) {}
  }
}

tabElements.forEach((tab) => {
  tab.onclick = () => {
    activateTab(tab);
  };
});

function placeActiveTabPill() {
  const active = tabElements.find((tab) => tab.classList.contains("active"));
  if (active) {
    revealTabIfNeeded(active);
    placeTabPill(active);
  }
}
let tabLayoutFrame = 0;
function scheduleTabLayout() {
  if (tabLayoutFrame) return;
  tabLayoutFrame = requestAnimationFrame(() => {
    tabLayoutFrame = 0;
    placeActiveTabPill();
  });
}
requestAnimationFrame(placeActiveTabPill);
chrome.storage.local.get(["lcaPopupActivePanel"], (result) => {
  const savedTab = tabElements.find((tab) => tab.dataset.panel === result?.lcaPopupActivePanel);
  if (savedTab) activateTab(savedTab, false);
});
window.addEventListener("resize", scheduleTabLayout, { passive: true });
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(scheduleTabLayout);
}

/* ================= INPUT / SURFACE ADAPTATION =================
   Layout follows the real input device (mouse/trackpad vs touch),
   not just the viewport width. The in-page Lunar panel tells us its
   mode via query string + postMessage so desktop users always get a
   spacious layout, even when the panel is narrower than a browser tab. */
(function setupInputAdaptation() {
  const root = document.documentElement;
  const params = new URLSearchParams(window.location.search);
  const surface = params.get("surface") === "overlay" ? "overlay" : "page";
  root.dataset.surface = surface;

  const mqHoverFine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const mqAnyFine = window.matchMedia("(any-pointer: fine)");
  const mqCoarse = window.matchMedia("(pointer: coarse)");
  let recentPointer = { type: "", at: 0 };
  let currentMode = "";

  function computeMode() {
    const now = performance.now();
    if (recentPointer.type && now - recentPointer.at < 2500) {
      return recentPointer.type === "touch" ? "touch" : "desktop";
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

  function applyMode(mode, force = false) {
    const next = mode === "touch" ? "touch" : "desktop";
    if (!force && next === currentMode) return;
    currentMode = next;
    root.dataset.input = next;
    scheduleTabLayout();
  }

  const initial = params.get("input");
  applyMode(initial === "touch" || initial === "desktop" ? initial : computeMode(), true);

  function onPointer(e) {
    const type = e.pointerType;
    if (type !== "mouse" && type !== "pen" && type !== "touch") return;
    recentPointer = { type, at: performance.now() };
    applyMode(type === "touch" ? "touch" : "desktop");
  }
  window.addEventListener("pointerdown", onPointer, true);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!e.pointerType) return;
      const now = performance.now();
      if (e.pointerType !== recentPointer.type || now - recentPointer.at > 2500) {
        if (e.pointerType !== "mouse" || e.movementX || e.movementY) onPointer(e);
      }
    },
    { capture: true, passive: true },
  );
  [mqHoverFine, mqAnyFine, mqCoarse].forEach((mq) => {
    mq.addEventListener?.("change", () => {
      recentPointer = { type: "", at: 0 };
      applyMode(computeMode());
    });
  });

  // Some mobile browsers hand an embedded extension iframe a layout viewport
  // that is smaller than the iframe element (for example half its width and
  // height), which squeezes this panel into the top-left corner of the Lunar
  // sheet. Report the real viewport size so the sheet can grow the iframe
  // element until the panel fills it. Harmless when already correct.
  function viewportMetrics() {
    const vv = window.visualViewport;
    const scale = vv && vv.scale > 0 ? vv.scale : 1;
    return {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
      vvWidth: vv ? Math.round(vv.width) : 0,
      vvHeight: vv ? Math.round(vv.height) : 0,
      scale: scale,
      dpr: window.devicePixelRatio || 1,
      clientW: document.documentElement.clientWidth,
      clientH: document.documentElement.clientHeight,
      bodyW: document.body ? Math.round(document.body.getBoundingClientRect().width) : 0,
      bodyH: document.body ? Math.round(document.body.getBoundingClientRect().height) : 0,
      vvLeft: vv ? Math.round(vv.offsetLeft) : 0,
      vvTop: vv ? Math.round(vv.offsetTop) : 0,
      screenW: window.screen ? window.screen.width : 0,
      screenH: window.screen ? window.screen.height : 0,
    };
  }

  let viewportReportTimer = 0;
  function reportViewport(immediate) {
    if (surface !== "overlay") return;
    if (!immediate) {
      clearTimeout(viewportReportTimer);
      viewportReportTimer = setTimeout(() => reportViewport(true), 60);
      return;
    }
    clearTimeout(viewportReportTimer);
    viewportReportTimer = 0;
    const m = viewportMetrics();
    if (!(m.width > 0) || !(m.height > 0)) return;
    try {
      window.parent?.postMessage(
        Object.assign({ source: "lca-popup", type: "VIEWPORT_METRICS" }, m),
        "*",
      );
    } catch (_) {}
  }

  window.addEventListener("message", (e) => {
    if (e.data?.source !== "lca-lunar-menu") return;
    if (e.data.type === "INPUT_MODE") {
      recentPointer = { type: "", at: 0 };
      applyMode(e.data.mode === "touch" ? "touch" : "desktop");
      reportViewport(false);
      return;
    }
    if (e.data.type === "REQUEST_VIEWPORT") {
      // Answer right away and again once the new layout has settled.
      reportViewport(true);
      reportViewport(false);
    }
  });

  reportViewport(true);
  window.addEventListener("load", () => reportViewport(true), { once: true });
  window.addEventListener("resize", () => reportViewport(false), { passive: true });
  window.addEventListener("orientationchange", () => reportViewport(false), { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => reportViewport(false), { passive: true });
  }

  // Escape inside the in-page panel closes the panel instead of the page.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || surface !== "overlay") return;
    if (document.querySelector("#ubKeybindBtn.is-capturing")) return;
    if (e.defaultPrevented) return;
    try {
      window.parent?.postMessage({ source: "lca-popup", type: "CLOSE_MENU" }, "*");
    } catch (_) {}
  });
})();

/* ================= BULLET / BLITZ PRESETS ================= */
const LCA_BULLET_BLITZ_PRESETS = [
  { id: "800-1500", title: "800-1500", elo: 1120 },
  { id: "1500-2400", title: "1500-2400", elo: 1780 },
  { id: "2400-2700", title: "2400-2700", elo: 1860 },
  { id: "2700-2900", title: "2700-2900", elo: 1890 },
  { id: "3000-risk", title: "3000+ (Risk)", elo: 1980, warning: true },
  { id: "rapid-human", title: "Rapid Human", elo: 1650 },
];

function createPresetConfig(elo) {
  return {
    engine: "auto",
    elo,
    moveToGo: 20,
    coach: 999,
    hideArrow: false,
    arrowThickness: 5,
    arrowStyle: "solid",
    arrowHead: "classic",
    arrowOpacity: 92,
    arrowShowEval: true,
    christmasTheme: true,
    lines: 5,
    colors: ["#0000ff", "#00ff00", "#FFFF00", "#f97316", "#ff0000"],
    bookfile: "tal.bin",
    percentage: [100, 0, 0, 0, 0],
    depth: 10,
    depth2: 10,
    depth3: 10,
    delay0: 0,
    delay: 5000,
    style: "Active",
    autoMove: false,
    autoPuzzles: false,
    floatingBtn: false,
    special: false,
    opening: 4,
    speach: false,
    moveClassification: false,
    accuracy: false,
    autoStart: true,
    winningMove: false,
    preAnalyze: true,
    forcedMatePremoveHint: true,
    tempoMode: "auto",
    tempoBaseSeconds: 180,
    tempoIncrementSeconds: 0,
    ignoreBrilliantGreat: false,
    repertoireEnabled: false,
    repertoireWhite: "",
    repertoireBlack: "",
    showEval: false,
    preview: "None",
    review2: false,
    onlyShowEval: false,
    key: "disable",
    key2: "disable",
    hints: [],
    ultraBullet: {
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
    },
  };
}

let presetToastTimer;

function showPresetToast(message, success = true) {
  const toast = document.getElementById("presetToast");
  if (!toast) return;
  const icon = success
    ? '<svg class="preset-toast-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16.5 9"/></svg>'
    : '<svg class="preset-toast-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 22 20H2L12 3Z"/><path d="M12 9v5m0 3h.01"/></svg>';
  toast.innerHTML = `${icon}<span></span>`;
  toast.querySelector("span").textContent = message;
  toast.classList.toggle("error", !success);
  toast.classList.add("show");
  clearTimeout(presetToastTimer);
  presetToastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function loadPreset(presetId) {
  const preset = LCA_BULLET_BLITZ_PRESETS.find((item) => item.id === presetId);
  if (!preset) return;

  const previousConfig = JSON.parse(JSON.stringify(chessConfig));
  try {
    chessConfig = {
      ...defaultChessConfig,
      ...createPresetConfig(preset.elo),
      ultraBullet: JSON.parse(JSON.stringify(previousConfig.ultraBullet || defaultChessConfig.ultraBullet)),
    };
    applyRetiredFeatureOverrides(chessConfig);
    chessConfig.percentage = sanitizePercentage(chessConfig.percentage);
    applyEngineSettings(chessConfig.engine);
    updateChessUI();
    const coachContainer = document.getElementById("coach-container");
    if (coachContainer) {
      coachContainer.style.display = chessConfig.coach === 999 ? "none" : "";
    }

    if (saveConfigTimer) clearTimeout(saveConfigTimer);
    saveConfigTimer = 0;
    saveConfigDirty = false;
    chrome.storage.local.set({ chessConfig }, () => {
      if (chrome.runtime.lastError) {
        chessConfig = previousConfig;
        applyEngineSettings(chessConfig.engine);
        updateChessUI();
        showPresetToast("Preset could not be saved", false);
        return;
      }
      showPresetToast("Preset Loaded Successfully");
    });
  } catch (error) {
    chessConfig = previousConfig;
    try {
      applyEngineSettings(chessConfig.engine);
      updateChessUI();
    } catch (_) {
      // Keep the original error state isolated to the preset load attempt.
    }
    showPresetToast("Preset could not be loaded", false);
  }
}

function renderPresetCards() {
  const grid = document.getElementById("presetGrid");
  if (!grid) return;

  grid.innerHTML = LCA_BULLET_BLITZ_PRESETS.map((preset) => `
    <article class="preset-card${preset.warning ? " is-risk" : ""}">
      <div class="preset-card-top">
        <h2>
          ${preset.warning ? '<svg class="preset-warning" width="14" height="14" viewBox="0 0 24 24" role="img" aria-label="Warning"><path d="M12 3 22 20H2L12 3Z"/><path d="M12 9v5m0 3h.01"/></svg>' : ""}
          <span>${preset.title}</span>
        </h2>
        <span class="preset-elo-tag">Elo ${preset.elo}</span>
      </div>
      <button class="btn btn-small preset-load-button" type="button" data-preset-id="${preset.id}">Load Preset</button>
    </article>
  `).join("");

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-preset-id]");
    if (button) loadPreset(button.dataset.presetId);
  });
}

renderPresetCards();

function setupEloModifierValue() {
  const input = document.getElementById("eloModifierValue");
  if (!input) return;
  chrome.storage.local.get(["lcaEloModifierValue"], (result) => {
    if (!chrome.runtime.lastError && result.lcaEloModifierValue !== undefined) {
      input.value = result.lcaEloModifierValue;
    }
  });
  input.addEventListener("change", () => {
    const value = Math.round(Number(input.value));
    if (!Number.isFinite(value) || value < 0 || value > 9999) return;
    input.value = value;
    chrome.storage.local.set({ lcaEloModifierValue: value });
  });
}

// Keeps the popup in sync when a setting is changed from the in-page Lunar menu.
function renderOvumMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return;
  const firstLine = String(metadata.notice || "Ovum engine loaded.").split("\n")[0];
  const noticeNode = el("ovumNoticeFirstLine");
  const noticeDetails = el("ovumNoticeDetails");
  const sourceDetails = el("ovumSourceDetails");
  const mainSource = el("ovumMainSource");
  const discord = el("ovumDiscord");
  if (noticeNode) noticeNode.textContent = firstLine;
  if (noticeDetails) noticeDetails.textContent = metadata.notice || "";
  if (sourceDetails) sourceDetails.textContent = [metadata.source, metadata.mainSource, metadata.briefing].filter(Boolean).join("\n\n");
  if (mainSource && metadata.mainSource) mainSource.textContent = metadata.mainSource;
  if (discord && metadata.discord) {
    discord.href = metadata.discord;
    discord.textContent = metadata.discord;
  }
}
chrome.storage.local.get(["lcaOvumMetadata"], (result) => renderOvumMetadata(result?.lcaOvumMetadata));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.lcaOvumMetadata?.newValue) renderOvumMetadata(changes.lcaOvumMetadata.newValue);
  if (!changes.chessConfig?.newValue) return;
  const incoming = { ...defaultChessConfig, ...changes.chessConfig.newValue };
  if (JSON.stringify(incoming) === JSON.stringify(chessConfig)) return;
  chessConfig = incoming;
  applyRetiredFeatureOverrides(chessConfig);
  updateChessUI();
});

function setupEloModifierToggle() {
  const toggle = document.getElementById("eloModifier");
  if (!toggle) return;
  chrome.storage.local.get(["lcaEloModifier"], (result) => {
    if (!chrome.runtime.lastError) toggle.checked = Boolean(result.lcaEloModifier);
  });
  toggle.addEventListener("change", () => {
    chrome.storage.local.set({ lcaEloModifier: toggle.checked }, () => {
      if (chrome.runtime.lastError) toggle.checked = !toggle.checked;
    });
  });
}

function setupHideSeenPlayersToggle() {
  const toggle = document.getElementById("hideSeenPlayers");
  if (!toggle) return;

  toggle.disabled = true;
  chrome.storage.local.get(["lcaHideSeenPlayers"], (result) => {
    if (!chrome.runtime.lastError) {
      toggle.checked = Boolean(result.lcaHideSeenPlayers);
    }
    toggle.disabled = false;
  });

  toggle.addEventListener("change", () => {
    const enabled = toggle.checked;
    toggle.disabled = true;
    chrome.storage.local.set({ lcaHideSeenPlayers: enabled }, () => {
      if (chrome.runtime.lastError) toggle.checked = !enabled;
      toggle.disabled = false;
    });
  });
}

setupHideSeenPlayersToggle();
setupEloModifierToggle();
setupEloModifierValue();

function updateCoachAvatar(coachId) {
  const none = document.getElementById("coachAvatarNone");
  const img = document.getElementById("coachAvatarImg");
  const badge = document.getElementById("coachBadge");
  const nameEl = document.getElementById("coachDisplayName");
  const langEl = document.getElementById("coachDisplayLang");

  if (coachId === 999) {
    none.style.display = "flex";
    img.style.display = "none";
    badge.style.display = "none";
    nameEl.className = "coach-name-none";
    nameEl.textContent = "No Coach";
    langEl.textContent = "Select a coach to get started";
    return;
  }

  const name = coachNames[coachId] || "Coach";
  const lang = coachLangs[coachId] || "English";
  const data = coachData[name];

  nameEl.className = "coach-name";
  nameEl.textContent = name;
  langEl.textContent = lang;
  badge.style.display = "flex";

  if (data) {
    img.src = data.pic;
    img.alt = name;
    img.style.display = "block";
    none.style.display = "none";
    img.onerror = () => {
      img.style.display = "none";
      none.style.display = "flex";
    };
  } else {
    img.style.display = "none";
    none.style.display = "flex";
  }
}

const el = (id) => document.getElementById(id);

const engineSelect = el("engineSelect");
const engineTrigger = el("engineSelectTrigger");
const engineMenu = el("engineSelectMenu");

function syncEngineDropdown() {
  const select = el("engine");
  const selected = engineMenu.querySelector(`[data-value="${select.value}"]`);
  el("engineSelectValue").textContent = selected?.dataset.label || selected?.textContent.trim() || "None";
  engineMenu.querySelectorAll("[role=option]").forEach((option) => {
    option.setAttribute("aria-selected", String(option === selected));
  });
}

function closeEngineMenu(returnFocus = false) {
  engineMenu.hidden = true;
  engineTrigger.setAttribute("aria-expanded", "false");
  engineSelect.closest(".coach-card")?.classList.remove("dropdown-open");
  if (returnFocus) engineTrigger.focus();
}

engineTrigger.addEventListener("click", () => {
  const open = engineMenu.hidden;
  engineMenu.hidden = !open;
  engineTrigger.setAttribute("aria-expanded", String(open));
  engineSelect.closest(".coach-card")?.classList.toggle("dropdown-open", open);
});

engineMenu.addEventListener("click", (event) => {
  const option = event.target.closest("[data-value]");
  if (!option) return;
  el("engine").value = option.dataset.value;
  el("engine").dispatchEvent(new Event("change", { bubbles: true }));
  closeEngineMenu(true);
});

engineTrigger.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    engineMenu.hidden = false;
    engineTrigger.setAttribute("aria-expanded", "true");
    engineSelect.closest(".coach-card")?.classList.add("dropdown-open");
    engineMenu.querySelector('[aria-selected="true"]')?.focus();
  }
});

engineMenu.addEventListener("keydown", (event) => {
  const options = [...engineMenu.querySelectorAll("[role=option]")];
  const index = options.indexOf(document.activeElement);
  if (event.key === "Escape") {
    event.preventDefault();
    closeEngineMenu(true);
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length].focus();
  }
});

document.addEventListener("click", (event) => {
  if (!engineSelect.contains(event.target)) closeEngineMenu();
});

syncEngineDropdown();

function updateEngineAvatar(engineId) {
  const none = document.getElementById("engineAvatarNone");
  const img = document.getElementById("engineAvatarImg");
  const badge = document.getElementById("engineBadge");
  const nameEl = document.getElementById("engineDisplayName");
  const langEl = document.getElementById("engineDisplayLang");
  const patriciaNotice = document.getElementById("patriciaNotice");
  const isPatricia = isPatriciaEngine(engineId);
  patriciaNotice.hidden = !isPatricia;

  if (engineId === "None" || !engineId) {
    none.style.display = "flex";
    img.style.display = "none";
    badge.style.display = "none";
    nameEl.className = "coach-name-none";
    nameEl.textContent = "No Engine";
    langEl.textContent = "Select an engine to get started";
    return;
  }

  const isAuto = isAutoEngine(engineId);
  const data = isPatricia
    ? engineData.patricia_auto
    : isAuto
      ? engineData.komodo
      : engineData[engineId];
  if (!data) return;

  nameEl.className = "coach-name";
  nameEl.textContent = isPatricia ? "Patricia Auto" : isAuto ? "Komodo Auto" : data.label;
  langEl.textContent = data.elo;
  badge.style.display = "flex";

  img.src = data.pic;
  img.alt = nameEl.textContent;
  img.style.display = "block";
  none.style.display = "none";
  img.onerror = () => {
    img.style.display = "none";
    none.style.display = "flex";
  };
}

var chessConfig = { ...defaultChessConfig };

/* ================= AUTO MOVE FILTER (percentage) ================= */
// Garantit un tableau de 5 nombres entre 0 et 100
// (anciennes configs sauvegardées sans "percentage" -> valeurs par défaut)
function sanitizePercentage(arr) {
  const def = defaultChessConfig.percentage;
  const clean = def.map((d, i) => {
    const v = Array.isArray(arr) ? Number(arr[i]) : NaN;
    return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : d;
  });
  return capPercentage(clean, clean.length);
}

// Le total des N premières valeurs ne doit jamais dépasser 100 :
// on remplit dans l'ordre (flèche 1 d'abord) jusqu'à épuisement du budget
function capPercentage(arr, n) {
  let remaining = 100;
  for (let i = 0; i < n; i++) {
    arr[i] = Math.min(arr[i], remaining);
    remaining -= arr[i];
  }
  return arr;
}

// Reconstruit les lignes seulement si le nombre de lignes change
// (sinon le slider en cours de drag serait détruit à chaque input)
function renderPercentageUI() {
  const wrap = el("pctFilter");
  const list = el("pctList");
  if (!wrap || !list) return;

  const n = chessConfig.lines;

  // Une seule flèche = rien à pondérer
  // Komodo Auto = pas d'automatisation, donc pas de filtre
  if (
    n < 2 ||
    isAutoEngine(chessConfig.engine) ||
    ["komodo", "maia3"].includes(chessConfig.engine)
  ) {
    wrap.style.display = "none";
    return;
  }
  wrap.style.display = "";

  if (list.children.length !== n) {
    list.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const row = document.createElement("div");
      row.className = "pct-row";
      row.innerHTML = `
        <span class="pct-dot"></span>
        <span class="pct-name">Move ${i + 1}</span>
        <input type="range" class="pct-range" min="0" max="100" step="1" value="0" />
        <span class="value-badge pct-value">0%</span>
      `;
      row.querySelector("input").oninput = (e) => {
        // somme des autres flèches affichées
        const others = chessConfig.percentage
          .slice(0, chessConfig.lines)
          .reduce((acc, v, idx) => (idx === i ? acc : acc + v), 0);
        const maxAllowed = Math.max(0, 100 - others);

        // le slider s'arrête quand le total atteint 100%
        const value = Math.min(+e.target.value, maxAllowed);
        e.target.value = value;
        chessConfig.percentage[i] = value;
        updateChessUI();
        saveChessConfig();
      };
      list.appendChild(row);
    }
  }

  // si on augmente "Arrows", des valeurs cachées peuvent faire dépasser 100
  const before = chessConfig.percentage.slice(0, n).join();
  capPercentage(chessConfig.percentage, n);
  if (chessConfig.percentage.slice(0, n).join() !== before) saveChessConfig();

  let total = 0;
  list.querySelectorAll(".pct-row").forEach((row, i) => {
    const v = chessConfig.percentage[i] ?? 0;
    total += v;

    // la couleur suit la flèche : colors[0] = meilleur coup, etc.
    row.style.setProperty("--c", chessConfig.colors[i]);

    const range = row.querySelector("input");
    if (+range.value !== v) range.value = v;
    row.querySelector(".pct-value").textContent = v + "%";
  });

  const totalEl = el("pctTotal");
  totalEl.textContent = total + "%";
  totalEl.classList.toggle("ok", total === 100);
  totalEl.classList.toggle("bad", total !== 100);
}

// Répartition égale sur les N flèches affichées
el("pctEqual").onclick = () => {
  const n = chessConfig.lines;
  const base = Math.floor(100 / n);
  for (let i = 0; i < n; i++) chessConfig.percentage[i] = base;
  chessConfig.percentage[0] += 100 - base * n;
  updateChessUI();
  saveChessConfig();
};

// Ramène la somme des N flèches affichées à 100 en gardant les proportions
el("pctNormalize").onclick = () => {
  const n = chessConfig.lines;
  const sum = chessConfig.percentage.slice(0, n).reduce((a, b) => a + b, 0);

  if (sum === 0) {
    el("pctEqual").onclick();
    return;
  }

  let acc = 0;
  for (let i = 0; i < n; i++) {
    chessConfig.percentage[i] = Math.round(
      (chessConfig.percentage[i] / sum) * 100,
    );
    acc += chessConfig.percentage[i];
  }
  // corrige l'arrondi sur la première flèche
  chessConfig.percentage[0] = Math.max(
    0,
    chessConfig.percentage[0] + 100 - acc,
  );

  updateChessUI();
  saveChessConfig();
};

function applyEngineSettings(engine) {
  updateEngineAvatar(engine);

  hideAllSetting();
  el("depth").min = 1;
  el("depth").max = 15;

  if (isAutoEngine(engine)) {
    if (isPatriciaEngine(engine)) showPatriciaSetting();
    else showAutoSetting();

    const patriciaSkillMode = isPatriciaEngine(engine);
    el("elo").min = patriciaSkillMode ? 1 : 100;
    el("elo").max = patriciaSkillMode ? 20 : 3500;
    el("elo").step = patriciaSkillMode ? 1 : 10;
    const moveToGoMin = isPatriciaEngine(engine) ? 10 : 20;
    const moveToGoMax = isPatriciaEngine(engine) ? 25 : 70;
    el("moveToGo").min = moveToGoMin;
    el("moveToGo").max = moveToGoMax;
    el("moveToGo").step = 1;
    if (patriciaSkillMode) {
      chessConfig.elo = getAutoSkillElo(getAutoSkillLevel(chessConfig.elo));
    }
    chessConfig.moveToGo = Math.max(
      moveToGoMin,
      Math.min(moveToGoMax, Number(chessConfig.moveToGo) || 20),
    );
    chessConfig.lines = Math.max(chessConfig.lines, 2);

    el("lines").min = 2;
    el("lines").max = 5;
    el("lines").value = chessConfig.lines;

    updateChessUI();
    return;
  }

  if (isOvumEngine(engine)) {
    showKomodoSetting();
    el("elo").min = 600;
    el("elo").max = 2400;
    el("elo").step = 50;
    if (Number(chessConfig.elo) < 600 || Number(chessConfig.elo) > 2400) chessConfig.elo = 1650;
    el("depth").min = 1;
    el("depth").max = 12;
    chessConfig.depth = Math.max(1, Math.min(12, Number(chessConfig.depth) || 8));
    el("depth").value = chessConfig.depth;
    el("lines").min = 1;
    el("lines").max = 6;
    chessConfig.lines = Math.max(1, Math.min(6, Number(chessConfig.lines) || 3));
    el("lines").value = chessConfig.lines;
    updateChessUI();
    return;
  }

  switch (engine) {
    case "komodo":
      showKomodoSetting();

      el("elo").min = 100;
      el("elo").max = 3500;
      el("elo").step = 10;
      chessConfig.lines = Math.max(chessConfig.lines, 2);

      el("lines").min = 2;
      el("lines").max = 5;
      el("lines").value = chessConfig.lines;

      if (chessConfig.elo > 3500 || chessConfig.elo < 100) {
        chessConfig.elo = 3500;
      }
      break;

    case "maia3":
      showMaiaSetting();

      el("elo").min = 600;
      el("elo").max = 2600;
      el("elo").step = 100;
      chessConfig.lines = Math.max(chessConfig.lines, 2);

      el("lines").min = 2;
      el("lines").max = 5;
      el("lines").value = chessConfig.lines;

      if (chessConfig.elo > 2600 || chessConfig.elo < 600) {
        chessConfig.elo = 2600;
      }
      break;

    case "None":
    default:
      break;
  }

  updateChessUI();
}

function loadChessConfig(callback) {
  chrome.storage.local.get(["chessConfig"], function (result) {
    const savedConfig = result.chessConfig;

    chessConfig = savedConfig
      ? { ...defaultChessConfig, ...savedConfig }
      : { ...defaultChessConfig };
    applyRetiredFeatureOverrides(chessConfig);

    chessConfig.percentage = sanitizePercentage(chessConfig.percentage);

    el("coach-container").style.display =
      chessConfig.coach === 999 ? "none" : "";

    applyEngineSettings(chessConfig.engine);

    if (callback) callback();
  });
}

let saveConfigTimer = 0;
let saveConfigDirty = false;
function saveChessConfigNow() {
  if (saveConfigTimer) {
    clearTimeout(saveConfigTimer);
    saveConfigTimer = 0;
  }
  saveConfigDirty = false;
  try {
    chrome?.storage?.local?.set({ chessConfig });
  } catch (_) {}
}
function saveChessConfig() {
  saveConfigDirty = true;
  if (saveConfigTimer) clearTimeout(saveConfigTimer);
  // Coalesce slider drags into one storage write / one content-script update.
  saveConfigTimer = setTimeout(saveChessConfigNow, 90);
}
window.addEventListener("pagehide", () => {
  if (saveConfigDirty) saveChessConfigNow();
});
window.addEventListener("beforeunload", () => {
  if (saveConfigDirty) saveChessConfigNow();
});

function hideExtraColorInputs(lines) {
  document.querySelectorAll('input[type="color"]').forEach((input, i) => {
    input.parentElement.style.display = i >= lines ? "none" : "";
  });
}

/* ================= HINTS MULTI-SELECT ================= */
function updateHintsUI() {
  document.querySelectorAll("#hintsContainer .hint-chip").forEach((chip) => {
    const input = chip.querySelector('input[type="checkbox"]');
    const checked = chessConfig.hints.includes(input.value);
    input.checked = checked;
    chip.classList.toggle("checked", checked);
  });
}

document.querySelectorAll("#hintsContainer .hint-chip").forEach((chip) => {
  const input = chip.querySelector('input[type="checkbox"]');
  input.onchange = (e) => {
    const value = e.target.value;
    if (e.target.checked) {
      if (!chessConfig.hints.includes(value)) {
        chessConfig.hints.push(value);
      }
    } else {
      chessConfig.hints = chessConfig.hints.filter((h) => h !== value);
    }
    updateHintsUI();
    saveChessConfig();
  };
});

function updateChessUI() {
  // engines that were removed fall back to Komodo
  if (!["None", "komodo", "maia3", "auto", "patricia_auto", ...OVUM_ENGINE_IDS].includes(chessConfig.engine)) {
    chessConfig.engine = "komodo";
  }
  [
    "lines",
    "depth",
    "depth2",
    "depth3",
    "opening",
    "moveToGo",
  ].forEach((k) => (el(k).value = chessConfig[k]));
  const patriciaSkillMode = isPatriciaEngine(chessConfig.engine);
  const skillLevel = getAutoSkillLevel(chessConfig.elo);
  el("elo").value = patriciaSkillMode ? skillLevel : chessConfig.elo;
  el("eloLabel").textContent = patriciaSkillMode ? "Skill Level / Elo :" : "ELO :";
  el("style").value = chessConfig.style;
  el("bookfile").value = chessConfig.bookfile;
  el("preview").value = chessConfig.preview;
  if (!el("coach").querySelector(`option[value="${chessConfig.coach}"]`)) {
    chessConfig.coach = 999; // removed coach: fall back to None
    saveChessConfig();
  }
  el("coach").value = chessConfig.coach;
  el("engine").value = chessConfig.engine;
  syncEngineDropdown();

  // Descriptions (en vert) selon l'item sélectionné

  el("delayMin").value = chessConfig.delay0;
  el("delayMax").value = chessConfig.delay;

  [
    "autoMove",
    "autoPuzzles",
    "autoStart",
    "showEval",
    "hideArrow",
    "arrowShowEval",
    "christmasTheme",
    "moveClassification",
    "accuracy",
    "speach",
    "preAnalyze",
    "forcedMatePremoveHint",
    "ignoreBrilliantGreat",
    "repertoireEnabled",
    "zincerEnabled",
    "autoPremove",
    "autoPremoveKeybindEnabled",
    "floatingBtn",
  ].forEach((k) => {
    const node = el(k);
    if (node) node.checked = chessConfig[k] !== false && Boolean(chessConfig[k]);
  });

  if (el("arrowThickness")) {
    const t = Number(chessConfig.arrowThickness) || 8;
    el("arrowThickness").value = t;
    el("arrowThicknessValue").textContent = t;
  }
  if (el("arrowOpacity")) {
    const op = Number(chessConfig.arrowOpacity) || 92;
    el("arrowOpacity").value = op;
    el("arrowOpacityValue").textContent = `${op}%`;
  }
  if (el("arrowStyle")) el("arrowStyle").value = chessConfig.arrowStyle || "solid";
  if (el("arrowHead")) el("arrowHead").value = chessConfig.arrowHead || "classic";
  if (el("arrowShowEvalLabel")) {
    el("arrowShowEvalLabel").textContent =
      `Eval Badges (${chessConfig.arrowShowEval !== false ? "ON" : "OFF"})`;
  }
  applyVisualTheme(chessConfig.themeId || (chessConfig.christmasTheme === false ? "midnight" : "christmas"));
  if (el("humanJitterMs")) { el("humanJitterMs").value = chessConfig.humanJitterMs ?? 300; el("humanJitterMsValue").textContent = `${chessConfig.humanJitterMs ?? 300} ms`; }
  if (el("brilliancyForce")) el("brilliancyForce").checked = Boolean(chessConfig.brilliancyForce);
  if (el("alcamistProfile")) el("alcamistProfile").value = chessConfig.alcamistEnabled ? "on" : "off";
  if (el("autoPremoveKeybindBtn")) el("autoPremoveKeybindBtn").textContent = `Key: ${String(chessConfig.autoPremoveKeybind || "q").toUpperCase()}`;
  renderArrowPreview();
  updateUltraBulletUI();

  el("eloValue").textContent = patriciaSkillMode
    ? `${skillLevel} / ${chessConfig.elo}`
    : chessConfig.elo;
  el("moveToGoValue").textContent = chessConfig.moveToGo;
  el("linesValue").textContent = chessConfig.lines;
  el("openingValue").textContent = chessConfig.opening;
  el("depthValue").textContent = chessConfig.depth;
  el("depth2Value").textContent = chessConfig.depth2;
  el("depth3Value").textContent = chessConfig.depth3;

  el("delayMinValue").textContent = chessConfig.delay0;
  el("delayMaxValue").textContent = chessConfig.delay;


  el("autoMoveLabel").textContent =
    `Auto Move (${chessConfig.autoMove ? "ON" : "OFF"})`;
  el("autoPuzzlesLabel").textContent =
    `Auto Puzzles (${chessConfig.autoPuzzles ? "ON" : "OFF"})`;
  el("autoStartLabel").textContent =
    `Auto Start Game (${chessConfig.autoStart ? "ON" : "OFF"})`;
  el("moveClassificationStartLabel").textContent =
    `Move Classification (${chessConfig.moveClassification ? "ON" : "OFF"})`;

  el("accuracyLabel").textContent =
    `Accuracy + Elo (${chessConfig.accuracy ? "ON" : "OFF"})`;

  el("speachStartLabel").textContent =
    `Coach voice (${chessConfig.speach ? "ON" : "OFF"})`;
  el("showEvalLabel").textContent =
    `Show Eval Bar (${chessConfig.showEval ? "ON" : "OFF"})`;

  el("hideArrowLabel").textContent =
    `Hide Arrow (${chessConfig.hideArrow ? "ON" : "OFF"})`;

  // Update coach avatar
  if (typeof updateCoachAvatar === "function") {
    updateCoachAvatar(chessConfig.coach);
  }

  if (typeof updateEngineAvatar === "function") {
    updateEngineAvatar(chessConfig.engine);
  }

  // hideExtraColorInputs(chessConfig.lines);

  hideExtraColorInputs(chessConfig.lines);

  updateDelayTrack();

  updateHintsUI();

  // Auto Move Filter
  renderPercentageUI();
}

loadChessConfig(updateChessUI);

/* ================= INPUT HANDLERS ================= */
[
  "elo",
  "lines",
  "depth",
  "depth2",
  "depth3",
  "opening",
  "moveToGo",
].forEach((k) => {
  el(k).oninput = (e) => {
    chessConfig[k] = k === "elo" && isPatriciaEngine(chessConfig.engine)
      ? getAutoSkillElo(e.target.value)
      : +e.target.value;
    updateChessUI();
    saveChessConfig();
  };
});

/* ================= DELAY DUAL RANGE (delayMin -> delay0, delayMax -> delay) ================= */
const DELAY_MIN_GAP = 50;

function updateDelayTrack() {
  const track = el("delayTrack");
  if (!track) return;
  const minInput = el("delayMin");
  const maxInput = el("delayMax");
  const range = maxInput.max - maxInput.min;
  const leftPct = ((chessConfig.delay0 - minInput.min) / range) * 100;
  const rightPct = ((chessConfig.delay - minInput.min) / range) * 100;
  track.style.left = leftPct + "%";
  track.style.right = 100 - rightPct + "%";
}

function handleDelayInput(e) {
  let minV = +el("delayMin").value;
  let maxV = +el("delayMax").value;

  if (maxV - minV < DELAY_MIN_GAP) {
    if (e.target.id === "delayMin") {
      minV = maxV - DELAY_MIN_GAP;
    } else {
      maxV = minV + DELAY_MIN_GAP;
    }
  }

  chessConfig.delay0 = minV;
  chessConfig.delay = maxV;

  updateChessUI();
  saveChessConfig();
}

el("delayMin").oninput = handleDelayInput;
el("delayMax").oninput = handleDelayInput;

[
  "autoMove",
  "autoPuzzles",
  "autoStart",
  "showEval",
  "hideArrow",
  "arrowShowEval",
  "christmasTheme",
  "moveClassification",
  "accuracy",
  "speach",
  "preAnalyze",
  "forcedMatePremoveHint",
  "ignoreBrilliantGreat",
  "repertoireEnabled",
  "zincerEnabled",
].forEach((k) => {
  const node = el(k);
  if (!node) return;
  node.onchange = (e) => {
    chessConfig[k] = e.target.checked;
    updateChessUI();
    saveChessConfig();
  };
});

function applyChristmasTheme(enabled) {
  document.body.classList.toggle("theme-christmas", Boolean(enabled));
  const btn = el("themeQuickToggle");
  if (btn) {
    btn.classList.toggle("is-active", Boolean(enabled));
    btn.setAttribute("aria-pressed", String(Boolean(enabled)));
  }
  const globalSnow = el("xmasGlobalSnow");
  if (globalSnow && !globalSnow.hasChildNodes()) {
    for (let i = 0; i < 42; i++) {
      const f = document.createElement("i");
      f.style.setProperty("--x", (Math.random() * 100).toFixed(1) + "%");
      f.style.setProperty("--s", (2 + Math.random() * 3.5).toFixed(1) + "px");
      f.style.setProperty("--o", (0.28 + Math.random() * 0.55).toFixed(2));
      f.style.setProperty("--t", (9 + Math.random() * 11).toFixed(1) + "s");
      f.style.setProperty("--dl", (-Math.random() * 18).toFixed(1) + "s");
      f.style.setProperty("--dx", (Math.random() * 30 - 15).toFixed(0) + "px");
      globalSnow.appendChild(f);
    }
  }
}

function renderArrowPreview() {
  const svg = el("arrowPreviewSvg");
  if (!svg) return;
  const color = (chessConfig.colors && chessConfig.colors[0]) || "#ffffff";
  const thickness = Math.max(2.5, Math.min(9, (Number(chessConfig.arrowThickness) || 8) * 0.55));
  const opacity = Math.max(0.25, Math.min(1, (Number(chessConfig.arrowOpacity) || 92) / 100));
  const style = chessConfig.arrowStyle || "solid";
  const head = chessConfig.arrowHead || "classic";
  const dash =
    style === "dashed"
      ? `stroke-dasharray="${Math.round(thickness * 1.8)} ${Math.round(thickness * 1.2)}"`
      : style === "dotted"
        ? `stroke-dasharray="1 ${Math.round(thickness * 1.5)}"`
        : "";
  const headPath =
    head === "sharp"
      ? `<path d="M0,0 L4,1.25 L0,2.5 L0.95,1.25 Z" fill="${color}"/>`
      : head === "minimal"
        ? `<path d="M0.3,0.25 L3.1,1.25 L0.3,2.25" fill="none" stroke="${color}" stroke-width="0.65" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="M0,0 L3.5,1.25 L0,2.5 Z" fill="${color}"/>`;
  const glow = style === "glow" ? `style="filter:drop-shadow(0 0 4px ${color})"` : "";
  const underlay =
    style === "outline" || style === "solid" || style === "glow"
      ? `<line x1="12" y1="14" x2="118" y2="14" stroke="#000" stroke-width="${thickness + 3}" stroke-linecap="round" opacity="0.55"/>`
      : "";
  const inner =
    style === "outline"
      ? `<line x1="12" y1="14" x2="118" y2="14" stroke="#fff" stroke-width="${Math.max(1.2, thickness * 0.32)}" stroke-linecap="round" opacity="${opacity * 0.85}"/>`
      : "";
  svg.innerHTML = `<defs><marker id="prevHead" markerWidth="${head === "sharp" ? 4 : 3.5}" markerHeight="2.5" refX="${head === "sharp" ? 2.1 : 1.75}" refY="1.25" orient="auto" markerUnits="strokeWidth">${headPath}</marker></defs><g ${glow}>${underlay}<line x1="12" y1="14" x2="118" y2="14" stroke="${color}" stroke-width="${thickness}" stroke-linecap="round" ${dash} opacity="${opacity}" marker-end="url(#prevHead)"/>${inner}</g>`;
}

if (el("themeQuickToggle")) {
  el("themeQuickToggle").onclick = () => {
    chessConfig.christmasTheme = !chessConfig.christmasTheme;
    chessConfig.themeId = chessConfig.christmasTheme ? "christmas" : "midnight";
    updateChessUI();
    saveChessConfig();
  };
}

if (el("arrowThickness")) {
  el("arrowThickness").oninput = (e) => {
    chessConfig.arrowThickness = Number(e.target.value);
    updateChessUI();
    saveChessConfig();
  };
}
if (el("arrowOpacity")) {
  el("arrowOpacity").oninput = (e) => {
    chessConfig.arrowOpacity = Number(e.target.value);
    updateChessUI();
    saveChessConfig();
  };
}
if (el("arrowStyle")) {
  el("arrowStyle").onchange = (e) => {
    chessConfig.arrowStyle = e.target.value;
    updateChessUI();
    saveChessConfig();
  };
}
if (el("arrowHead")) {
  el("arrowHead").onchange = (e) => {
    chessConfig.arrowHead = e.target.value;
    updateChessUI();
    saveChessConfig();
  };
}

/* ================= ULTRA BULLET ================= */
const UB_DEFAULTS = {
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
};

function normalizeUbKeybind(raw) {
  // Space is stored as a single " " (matching KeyboardEvent.key) so the
  // content script and the popup agree on the binding.
  let key = String(raw == null ? "" : raw);
  if (key === " ") return " ";
  key = key.trim();
  if (!key) return "q";
  if (/^space(bar)?$/i.test(key)) return " ";
  return key.slice(0, 16).toLowerCase();
}

function normalizeUltraBullet(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const clamp = (v, min, max, fb) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
  };
  const thinkMinMs = clamp(s.thinkMinMs, 200, 900, UB_DEFAULTS.thinkMinMs);
  const thinkMaxMs = Math.max(thinkMinMs, clamp(s.thinkMaxMs, 200, 900, UB_DEFAULTS.thinkMaxMs));
  const VALID_UB = ["patricia_auto", "komodo_auto", "stockfish19", "torch"];
  return {
    enabled: Boolean(s.enabled),
    engine: VALID_UB.includes(s.engine) ? s.engine : "patricia_auto",
    thinkMinMs,
    thinkMaxMs,
    skillLevel: clamp(s.skillLevel, 1, 20, UB_DEFAULTS.skillLevel),
    premoveEnabled: s.premoveEnabled !== false,
    premoveKeybindEnabled: Boolean(s.premoveKeybindEnabled),
    premoveKeybind: normalizeUbKeybind(s.premoveKeybind),
    premoveBehavior: clamp(s.premoveBehavior, 0, 100, UB_DEFAULTS.premoveBehavior),
    tacticalSkill: clamp(s.tacticalSkill, 0, 100, UB_DEFAULTS.tacticalSkill),
    matingSkill: clamp(s.matingSkill, 0, 100, UB_DEFAULTS.matingSkill),
    endgameSkill: clamp(s.endgameSkill, 0, 100, UB_DEFAULTS.endgameSkill),
    humanization: clamp(s.humanization, 0, 100, UB_DEFAULTS.humanization),
  };
}

function ubSkillLabel(lv) {
  if (lv <= 3) return "Beginner";
  if (lv <= 7) return "Casual";
  if (lv <= 12) return "Intermediate";
  if (lv <= 17) return "Advanced";
  return "Maximum";
}

function ubBehaviorInfo(value) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  if (v < 34) {
    return {
      value: v,
      label: "Cautious",
      desc: "Cautious: only recaptures are queued as premoves.",
    };
  }
  if (v <= 66) {
    return {
      value: v,
      label: "Balanced",
      desc: "Balanced: filters dubious premoves using the engine score.",
    };
  }
  return {
    value: v,
    label: "Aggressive",
    desc: "Aggressive: queues any legal predicted reply with a slightly longer premove search.",
  };
}

function ubKeyLabel(key) {
  const k = String(key == null ? "" : key);
  return k === " " ? "SPACE" : k.toUpperCase();
}

const UB_ENGINE_LABELS = {
  patricia_auto: "Patricia Auto",
  komodo_auto: "Komodo Auto",
  stockfish19: "Stockfish 19",
  torch: "Torch",
};

function setStandardEngineLocked(locked) {
  const regions = [el("standardEngineDivider"), el("engineSelect"), el("main")].filter(Boolean);
  regions.forEach((region) => {
    region.classList.toggle("ultra-locked-settings", Boolean(locked));
    region.setAttribute("aria-disabled", String(Boolean(locked)));
    region.querySelectorAll("button, input, select, textarea").forEach((control) => {
      if (locked) {
        if (!Object.prototype.hasOwnProperty.call(control.dataset, "ubWasDisabled")) {
          control.dataset.ubWasDisabled = String(Boolean(control.disabled));
        }
        control.disabled = true;
      } else if (Object.prototype.hasOwnProperty.call(control.dataset, "ubWasDisabled")) {
        control.disabled = control.dataset.ubWasDisabled === "true";
        delete control.dataset.ubWasDisabled;
      }
    });
  });
  if (locked && typeof closeEngineMenu === "function") closeEngineMenu();
}

function updateUltraBulletUI() {
  const ub = normalizeUltraBullet(chessConfig.ultraBullet);
  chessConfig.ultraBullet = ub;
  if (!el("ubEnabled")) return;

  const setText = (id, text) => {
    const node = el(id);
    if (node) node.textContent = text;
  };
  const setValue = (id, value) => {
    const node = el(id);
    if (node) node.value = value;
  };
  const setChecked = (id, value) => {
    const node = el(id);
    if (node) node.checked = value;
  };

  setChecked("ubEnabled", ub.enabled);
  setText("ubEnabledLabel", `Ultra Bullet Mode (${ub.enabled ? "ON" : "OFF"})`);
  setValue("ubEngine", ub.engine);
  setValue("ubThinkMin", ub.thinkMinMs);
  setValue("ubThinkMax", ub.thinkMaxMs);
  setText(
    "ubThinkRangeValue",
    `${(ub.thinkMinMs / 1000).toFixed(2).replace(/0$/, "")}s – ${(ub.thinkMaxMs / 1000).toFixed(2).replace(/0$/, "")}s`,
  );
  setValue("ubSkillLevel", ub.skillLevel);
  setText("ubSkillValue", `${ub.skillLevel} · ${ubSkillLabel(ub.skillLevel)}`);
  setChecked("ubPremoveEnabled", ub.premoveEnabled);
  setText("ubPremoveLabel", `Fast Premove (${ub.premoveEnabled ? "ON" : "OFF"})`);
  setChecked("ubPremoveKeybindEnabled", ub.premoveKeybindEnabled);
  setText("ubKeybindToggleLabel", `Premove Keybind (${ub.premoveKeybindEnabled ? "ON" : "OFF"})`);
  setText("ubKeybindBtn", `Key: ${ubKeyLabel(ub.premoveKeybind)}`);
  const behavior = ubBehaviorInfo(ub.premoveBehavior);
  setValue("ubPremoveBehavior", behavior.value);
  setText("ubPremoveBehaviorValue", `${behavior.value}% · ${behavior.label}`);
  setText("ubPremoveBehaviorHelp", behavior.desc);
  setValue("ubTacticalSkill", ub.tacticalSkill);
  setText("ubTacticalValue", `${ub.tacticalSkill}%`);
  setValue("ubMatingSkill", ub.matingSkill);
  setText("ubMatingValue", `${ub.matingSkill}%`);
  setValue("ubEndgameSkill", ub.endgameSkill);
  setText("ubEndgameValue", `${ub.endgameSkill}%`);
  setValue("ubHumanization", ub.humanization);
  setText("ubHumanizationValue", `${ub.humanization}%`);

  const premoveSummary = !ub.premoveEnabled
    ? "OFF"
    : ub.premoveKeybindEnabled
      ? `${behavior.label} · Key ${ubKeyLabel(ub.premoveKeybind)}`
      : behavior.label;
  setText(
    "ubSummary",
    `${ub.enabled ? "Active" : "Standby"} · ${UB_ENGINE_LABELS[ub.engine] || ub.engine} · ${(ub.thinkMinMs / 1000).toFixed(2)}–${(ub.thinkMaxMs / 1000).toFixed(2)}s · Skill ${ub.skillLevel} · Premove ${premoveSummary}`,
  );
  setStandardEngineLocked(ub.enabled);
}

(function bindUltraBulletControls() {
  if (!el("ubEnabled")) return;
  const sync = (patch) => {
    chessConfig.ultraBullet = normalizeUltraBullet({ ...chessConfig.ultraBullet, ...patch });
    updateUltraBulletUI();
    saveChessConfig();
  };

  el("ubEnabled").onchange = (e) => sync({ enabled: e.target.checked });
  el("ubEngine").onchange = (e) => sync({ engine: e.target.value });
  el("ubThinkMin").oninput = (e) => {
    const v = Number(e.target.value);
    const maxV = Math.max(v, Number(chessConfig.ultraBullet?.thinkMaxMs || 600));
    sync({ thinkMinMs: v, thinkMaxMs: maxV });
  };
  el("ubThinkMax").oninput = (e) => {
    const v = Number(e.target.value);
    const minV = Math.min(v, Number(chessConfig.ultraBullet?.thinkMinMs || 200));
    sync({ thinkMinMs: minV, thinkMaxMs: v });
  };
  el("ubSkillLevel").oninput = (e) => sync({ skillLevel: Number(e.target.value) });
  el("ubPremoveEnabled").onchange = (e) => sync({ premoveEnabled: e.target.checked });
  el("ubPremoveKeybindEnabled").onchange = (e) => sync({ premoveKeybindEnabled: e.target.checked });
  if (el("ubPremoveBehavior")) {
    el("ubPremoveBehavior").oninput = (e) => sync({ premoveBehavior: Number(e.target.value) });
  }
  el("ubTacticalSkill").oninput = (e) => sync({ tacticalSkill: Number(e.target.value) });
  el("ubMatingSkill").oninput = (e) => sync({ matingSkill: Number(e.target.value) });
  el("ubEndgameSkill").oninput = (e) => sync({ endgameSkill: Number(e.target.value) });
  el("ubHumanization").oninput = (e) => sync({ humanization: Number(e.target.value) });

  const MODIFIER_KEYS = new Set([
    "Shift",
    "Control",
    "Alt",
    "Meta",
    "AltGraph",
    "CapsLock",
    "Tab",
    "Dead",
    "Process",
    "Unidentified",
  ]);
  let capturingKey = false;
  let captureListener = null;
  const stopCapture = () => {
    if (captureListener) {
      window.removeEventListener("keydown", captureListener, true);
      captureListener = null;
    }
    capturingKey = false;
    el("ubKeybindBtn").classList.remove("is-capturing");
  };
  el("ubKeybindBtn").onclick = () => {
    if (capturingKey) {
      stopCapture();
      updateUltraBulletUI();
      return;
    }
    capturingKey = true;
    el("ubKeybindBtn").textContent = "Press key... (Esc to cancel)";
    el("ubKeybindBtn").classList.add("is-capturing");
    const onKey = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      // Wait for a real key, ignore bare modifiers.
      if (MODIFIER_KEYS.has(ev.key)) return;
      stopCapture();
      if (ev.key === "Escape") {
        updateUltraBulletUI();
        return;
      }
      const rawKey = ev.key === " " || ev.code === "Space" ? " " : String(ev.key || "");
      if (!rawKey) {
        updateUltraBulletUI();
        return;
      }
      sync({ premoveKeybind: rawKey, premoveKeybindEnabled: true });
    };
    captureListener = onKey;
    window.addEventListener("keydown", onKey, true);
  };

  el("ubResetBtn").onclick = () => {
    stopCapture();
    chessConfig.ultraBullet = { ...UB_DEFAULTS };
    updateUltraBulletUI();
    saveChessConfig();
  };
})();

el("style").onchange = (e) => {
  chessConfig.style = e.target.value;
  updateChessUI();
  saveChessConfig();
};
el("bookfile").onchange = (e) => {
  chessConfig.bookfile = e.target.value;
  updateChessUI();
  saveChessConfig();
};
el("preview").onchange = (e) => {
  chessConfig.preview = e.target.value;
  updateChessUI();
  saveChessConfig();
};

el("coach").onchange = (e) => {
  chessConfig.coach = parseInt(e.target.value);

  if (chessConfig.coach === 999) {
    el("coach-container").style.display = "none";
  } else {
    el("coach-container").style.display = "";
  }
  updateChessUI();
  saveChessConfig();
};

el("engine").onchange = (e) => {
  chessConfig.engine = e.target.value;

  applyEngineSettings(chessConfig.engine);

  saveChessConfig();
};


document.querySelectorAll('input[type="color"]').forEach((input, index) => {
  input.addEventListener("input", (e) => {
    chessConfig.colors[index] = e.target.value;
    updateChessUI();
    saveChessConfig();
  });
});

/* ================= LOAD ================= */
el("loadBtn").onclick = () => {
  const raw = el("loadInput").value.trim();
  const feedback = el("loadFeedback");
  if (!raw) {
    feedback.textContent = "Paste a JSON config first.";
    feedback.className = "load-feedback error";
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    chessConfig = { ...defaultChessConfig, ...parsed };
    chessConfig.percentage = sanitizePercentage(chessConfig.percentage);
    saveChessConfig();
    updateChessUI();
    feedback.textContent = "Config loaded successfully.";
    feedback.className = "load-feedback success";
    el("loadInput").value = "";
  } catch (e) {
    feedback.textContent = "Invalid JSON. Please check your config.";
    feedback.className = "load-feedback error";
  }
};

// Le reset vide tout le storage, mais on conserve les réglages
// du générateur de username (sinon il faut tout reconfigurer à chaque fois)
el("reset").onclick = async () => {
  // Cancel any queued save so it cannot re-write config after the clear.
  if (saveConfigTimer) {
    clearTimeout(saveConfigTimer);
    saveConfigTimer = 0;
  }
  saveConfigDirty = false;
  await chrome?.storage?.local?.clear();
  location.reload();
};

/* ================= EXPORT ================= */
el("exportBtn").onclick = () => {
  el("exportOutput").textContent = JSON.stringify(chessConfig, null, 2);
  el("exportOutput").style.display = "block";
  el("copyBtn").style.display = "inline-block";
};

el("copyBtn").onclick = () => {
  navigator.clipboard.writeText(el("exportOutput").textContent).then(() => {
    const btn = el("copyBtn");
    const original = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = original), 1500);
  });
};

/* ================= GREETINGS SNOW ================= */
(function buildSnow() {
  const box = document.querySelector("#greetings .snow");
  if (!box) return;
  for (let n = 0; n < 34; n++) {
    const flake = document.createElement("i");
    flake.style.setProperty("--x", (Math.random() * 100).toFixed(1) + "%");
    flake.style.setProperty("--s", (1.5 + Math.random() * 3.5).toFixed(1) + "px");
    flake.style.setProperty("--o", (0.35 + Math.random() * 0.6).toFixed(2));
    flake.style.setProperty("--t", (8 + Math.random() * 9).toFixed(1) + "s");
    flake.style.setProperty("--dl", (-Math.random() * 16).toFixed(1) + "s");
    flake.style.setProperty("--dx", Math.round(Math.random() * 40 - 20) + "px");
    box.appendChild(flake);
  }
})();




/* ================= THEMES, BIRTHDAY, AND OPENING SEARCH ================= */
function applyVisualTheme(themeId) {
  const id = ["christmas", "midnight", "aurora", "mono", "optimised", "optimized"].includes(themeId) ? (themeId === "optimized" ? "optimised" : themeId) : "christmas";
  document.body.classList.remove("theme-christmas", "theme-midnight", "theme-aurora", "theme-mono", "theme-optimised", "theme-optimized");
  document.body.classList.add(`theme-${id}`);
  const christmas = id === "christmas";
  const btn = el("themeQuickToggle");
  if (btn) { btn.classList.toggle("is-active", christmas); btn.setAttribute("aria-pressed", String(christmas)); }
  const select = el("themePreset"); if (select) select.value = id;
}
function renderBirthdayNotice() {
  const node = el("birthdayNotice"); if (!node) return;
  const now = new Date();
  node.hidden = !(now.getMonth() === 11 && now.getDate() === 28);
}
renderBirthdayNotice();
setInterval(renderBirthdayNotice, 60 * 60 * 1000);
const themePreset = el("themePreset");
if (themePreset) themePreset.onchange = (e) => { chessConfig.themeId = e.target.value; chessConfig.christmasTheme = e.target.value === "christmas"; applyVisualTheme(e.target.value); saveChessConfig(); };
const zincer = el("zincerEnabled");
if (zincer) zincer.onchange = (e) => { chessConfig.zincerEnabled = e.target.checked; updateChessUI(); saveChessConfig(); };
const brilliancy = el("brilliancyForce");
if (brilliancy) brilliancy.onchange = (e) => { chessConfig.brilliancyForce = e.target.checked; saveChessConfig(); };
const jitter = el("humanJitterMs");
if (jitter) jitter.oninput = (e) => { chessConfig.humanJitterMs = Number(e.target.value); updateChessUI(); saveChessConfig(); };
const openingSearch = el("openingSearch");
if (openingSearch) openingSearch.addEventListener("input", () => {
  const q = openingSearch.value.trim().toLowerCase();
  document.querySelectorAll("#bookfile option").forEach((option) => { option.hidden = q && !option.textContent.toLowerCase().includes(q); });
});




(function setupStandardAutoPremove() {
  const profile = el("alcamistProfile");
  if (profile) profile.onchange = (e) => { chessConfig.alcamistEnabled = e.target.value === "on"; saveChessConfig(); };
  const btn = el("autoPremoveKeybindBtn");
  if (!btn) return;
  let capturing = false;
  btn.onclick = () => {
    if (capturing) return;
    capturing = true; btn.textContent = "Press key… (Esc cancels)";
    const listener = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (["Shift","Control","Alt","Meta","CapsLock","Tab"].includes(ev.key)) return;
      capturing = false; window.removeEventListener("keydown", listener, true);
      if (ev.key === "Escape") { updateChessUI(); return; }
      chessConfig.autoPremoveKeybind = ev.key === " " ? " " : String(ev.key).slice(0, 16).toLowerCase();
      chessConfig.autoPremoveKeybindEnabled = true; updateChessUI(); saveChessConfig();
    };
    window.addEventListener("keydown", listener, true);
  };
})();

/* ---- Fake Title (Visual tab) ---- */
(function setupFakeTitle() {
  const select = document.getElementById("fakeTitle");
  if (!select) return;
  chrome.storage.local.get(["lcaFakeTitle"], (r) => {
    if (!chrome.runtime.lastError) select.value = r.lcaFakeTitle || "none";
  });
  select.addEventListener("change", () =>
    chrome.storage.local.set({ lcaFakeTitle: select.value })
  );
})();

/* ---- Repertoire (Openings tab) ---- */
(function setupRepertoire() {
  const fields = { repertoireWhite: "repertoireWhiteText", repertoireBlack: "repertoireBlackText" };
  const status = document.getElementById("repertoireStatus");
  if (!status) return;
  const say = (msg, ok) => { status.textContent = msg; status.className = "repertoire-status " + (ok ? "ok" : "err"); };

  function check(key) {
    const area = document.getElementById(fields[key]);
    try {
      const text = OneChessRepertoire.validate(area.value, Chess);
      const conflicts = area.value.trim() ? OneChessRepertoire.conflicts(area.value, Chess) : [];
      if (conflicts.length) { say(`${key === "repertoireWhite" ? "White" : "Black"}: ${conflicts.length} conflict(s) — first listed line is used.`, true); }
      else say(`${key === "repertoireWhite" ? "White" : "Black"} repertoire is valid.`, true);
      return text;
    } catch (e) {
      say(`${key === "repertoireWhite" ? "White" : "Black"}: ${e.message || e}`, false);
      return null;
    }
  }

  loadChessConfig(() => {
    for (const key in fields) document.getElementById(fields[key]).value = chessConfig[key] || "";
  });

  for (const key in fields) {
    document.getElementById(fields[key] + "Validate").onclick = () => check(key);
    document.getElementById(fields[key] + "Save").onclick = () => {
      const text = check(key);
      if (text === null) return;
      chessConfig[key] = text;
      document.getElementById(fields[key]).value = text;
      saveChessConfig();
      say("Saved.", true);
    };
  }
})();

/* ---- Playstyle (GM-inspired style) ---- */
(function setupPlaystyle() {
  const select = document.getElementById("cfgGmStyle");
  if (!select) return;
  chrome.storage.local.get(["lcaGmStyle"], (r) => {
    if (!chrome.runtime.lastError) select.value = r.lcaGmStyle || "engine";
  });
  select.addEventListener("change", () =>
    chrome.storage.local.set({ lcaGmStyle: select.value })
  );
})();


/* ---- Tempo ---- */
(function setupTempo() {
  const mode = document.getElementById("cfgTempo");
  if (!mode) return;
  const base = document.getElementById("cfgTempoBase");
  const inc = document.getElementById("cfgTempoIncrement");
  const custom = document.getElementById("tempoCustomFields");
  const status = document.getElementById("tempoStatus");

  function render() {
    custom.hidden = mode.value !== "custom";
    const cfg = {
      tempoMode: mode.value,
      tempoBaseSeconds: parseInt(base.value, 10),
      tempoIncrementSeconds: parseInt(inc.value, 10),
    };
    if (mode.value === "auto") {
      return;
    }
    const c = OneChessTempo.resolve(cfg, {});
    const turn = OneChessTempo.createTurn(cfg, { remainingMs: c.baseMs });
  }
  function save() {
    chessConfig.tempoMode = mode.value;
    chessConfig.tempoBaseSeconds = Math.min(86400, Math.max(15, parseInt(base.value, 10) || 180));
    chessConfig.tempoIncrementSeconds = Math.min(600, Math.max(0, parseInt(inc.value, 10) || 0));
    saveChessConfig();
    render();
  }
  loadChessConfig(() => {
    mode.value = chessConfig.tempoMode || "auto";
    base.value = chessConfig.tempoBaseSeconds ?? 180;
    inc.value = chessConfig.tempoIncrementSeconds ?? 0;
    render();
  });
  [mode, base, inc].forEach((el) => el.addEventListener("change", save));
})();
