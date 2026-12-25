// Keeps the GM-style choice from the popup available to the engine layer.
(function () {
  "use strict";
  const KEY = "lcaGmStyle";
  window.lcaGmStyle = "engine";
  chrome.storage.local.get([KEY], (r) => {
    window.lcaGmStyle = (r && r[KEY]) || "engine";
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) window.lcaGmStyle = changes[KEY].newValue || "engine";
  });
})();
