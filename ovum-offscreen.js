import {
  OvumEnginePack,
  OVUM_DISCORD,
  OVUM_MAIN_SOURCE,
  OVUM_NOTICE,
  OVUM_PACK_BRIEFING,
  OVUM_SOURCE,
} from "./ovum/ovum-gen2-engines.mjs";

const pack = new OvumEnginePack();
const IDLE_CLOSE_MS = 5 * 60 * 1000;
let idleTimer = 0;

function scheduleIdleClose() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    try { pack.close(); } catch (_) {}
    chrome.runtime.sendMessage({ type: "LCA_OVUM_CLOSE_IDLE" }).catch(() => {});
  }, IDLE_CLOSE_MS);
}

chrome.runtime.sendMessage({
  type: "LCA_OVUM_METADATA",
  metadata: {
    notice: OVUM_NOTICE,
    discord: OVUM_DISCORD,
    source: OVUM_SOURCE,
    mainSource: OVUM_MAIN_SOURCE,
    briefing: OVUM_PACK_BRIEFING,
  },
}).catch(() => {});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LCA_OVUM_PING") {
    sendResponse({ ready: true });
    return false;
  }
  if (message?.type !== "LCA_OVUM_OFFSCREEN_ANALYZE") return false;
  clearTimeout(idleTimer);

  const engine = String(message.engine || "").toLowerCase();
  const fen = String(message.fen || "");
  const options = message.options && typeof message.options === "object"
    ? message.options
    : {};

  pack.analyze(engine, fen, options).then(
    (analysis) => sendResponse({ ok: true, analysis }),
    (error) => sendResponse({ ok: false, error: error?.message || String(error) }),
  ).finally(scheduleIdleClose);
  return true;
});

scheduleIdleClose();
