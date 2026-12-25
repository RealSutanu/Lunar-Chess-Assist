// Retired features: these controls were removed from the popup UI.
// Force them off so stale saved values (for example the hotkey "a")
// can never trigger them again. Safe to call on any config object.
function applyRetiredFeatureOverrides(cfg) {
  if (!cfg || typeof cfg !== "object") return cfg;
  cfg.key = "disable";
  cfg.key2 = "disable";
  cfg.floatingBtn = false;
  cfg.special = false;
  cfg.winningMove = false;
  return cfg;
}
