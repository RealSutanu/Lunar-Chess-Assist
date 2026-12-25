/*
 * FAKE TITLE — shows a chess title (GM, IM, FM, WGM, WIM, WFM) next to the
 * user's name on chess.com. The change is visual only (DOM), so only you see it.
 *
 * Extracted from Ashina js/loader.js -> applyFakeTitle(titleVal).
 * Selectors and placement rules are the original ones (board, user popover,
 * own profile, own game archive).
 *
 * Fixes compared with the original:
 *   1. Reset/change restores chess.com's own title text instead of deleting
 *      the element (the original removed it, so the real title was lost until reload).
 *   2. Archive blocks are no longer locked out after a change (the original
 *      kept a marker class that prevented re-applying the new title).
 *
 * No dependencies. Exposes:
 *   window.VisualFeatures.fakeTitle.apply("GM")    // show a title
 *   window.VisualFeatures.fakeTitle.apply("none")  // remove and restore originals
 */
(function () {
  "use strict";

  var NS = (window.VisualFeatures = window.VisualFeatures || {});

  var BADGE_CLASS = "vf-fake-title";   // on every element this feature touched
  var DEBOUNCE_MS = 150;

  var observer = null;
  var debounceTimer = null;
  var activeTitle = null;              // null = feature off

  function makeDivBadge(text) {
    var badge = document.createElement("div");
    badge.className = "cc-user-title-component cc-text-x-small-bold " + BADGE_CLASS;
    badge.dataset.vfOwned = "1";       // created by us -> remove on reset
    badge.textContent = text;
    return badge;
  }

  function prependDivBadge(container, text) {
    container.prepend(makeDivBadge(text));
  }

  // Put titleVal into `container`. If chess.com already renders a title element
  // there, swap its text (original text is remembered); otherwise create a badge.
  function placeTitle(container, titleVal, existingSelector, createBadge) {
    if (!container || container.querySelector("." + BADGE_CLASS)) return;
    var existing = container.querySelector(existingSelector);
    if (existing) {
      existing.dataset.vfOriginal = existing.textContent;
      existing.classList.add(BADGE_CLASS);
      existing.textContent = titleVal;
    } else {
      createBadge(container, titleVal);
    }
  }

  function injectAll(titleVal) {
    // 1) Board — bottom player (always the local user)
    placeTitle(
      document.querySelector("#board-layout-player-bottom .cc-user-block-component"),
      titleVal, ".cc-user-title-component", prependDivBadge
    );

    // 2) User popover — card that opens when you click a username
    placeTitle(
      document.querySelector(".user-popover-tagline.cc-user-block-component"),
      titleVal, ".cc-user-title-component", prependDivBadge
    );

    // 3) Own profile page only (data-can-edit-flair="1")
    var isOwnProfile = document.querySelector('[data-can-edit-flair="1"]');
    var profileBlock = document.querySelector(".profile-card-user-block");
    if (isOwnProfile && profileBlock) {
      placeTitle(profileBlock, titleVal, ".profile-card-chesstitle", function (c, t) {
        var h1 = c.querySelector("h1.profile-card-username");
        if (!h1) return;
        var badge = document.createElement("a");
        badge.className = "profile-card-chesstitle " + BADGE_CLASS;
        badge.dataset.vfOwned = "1";
        badge.textContent = t;
        c.insertBefore(badge, h1);
      });
    }

    // 4) Own game archive — URL is /member/<username>; mark matching blocks
    var urlMatch = window.location.pathname.match(/\/member\/([^\/]+)/i);
    if (urlMatch && isOwnProfile) {
      document.querySelectorAll(".cc-user-block-component").forEach(function (block) {
        var usernameEl = block.querySelector("[data-test-element='user-tagline-username']");
        if (!usernameEl) return;
        if (usernameEl.textContent.trim().toLowerCase() !== urlMatch[1].toLowerCase()) return;
        placeTitle(block, titleVal, ".cc-user-title-component", prependDivBadge);
      });
    }
  }

  // Undo everything this feature did.
  function clear() {
    document.querySelectorAll("." + BADGE_CLASS).forEach(function (el) {
      if (el.dataset.vfOwned === "1") {
        el.remove();
        return;
      }
      if (el.dataset.vfOriginal !== undefined) el.textContent = el.dataset.vfOriginal;
      delete el.dataset.vfOriginal;
      el.classList.remove(BADGE_CLASS);
    });
  }

  function apply(titleVal) {
    activeTitle = (!titleVal || titleVal === "none") ? null : titleVal;

    clearTimeout(debounceTimer);
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    clear();
    if (!activeTitle) return;

    function run() {
      if (activeTitle) injectAll(activeTitle);
    }
    run();

    // Re-apply when chess.com re-renders (navigation, popovers, archive pages).
    var obs = new MutationObserver(function () {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(run, DEBOUNCE_MS);
    });
    observer = obs;

    function start() {
      obs.observe(document.body, { childList: true, subtree: true });
    }
    if (document.body) {
      start();
    } else {
      document.addEventListener("DOMContentLoaded", function () {
        if (observer === obs) {
          start();
          run();
        }
      }, { once: true });
    }
  }

  NS.fakeTitle = { apply: apply };
})();
