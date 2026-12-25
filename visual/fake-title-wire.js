// Wires the Fake Title feature to chess.com pages and to the popup setting.
(function () {
  "use strict";
  if (!/(^|\.)chess\.com$/i.test(window.location.hostname)) return;
  const KEY = "lcaFakeTitle";
  const apply = (v) => window.VisualFeatures && window.VisualFeatures.fakeTitle.apply(v || "none");
  chrome.storage.local.get([KEY], (r) => apply(r[KEY]));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue);
  });
})();
