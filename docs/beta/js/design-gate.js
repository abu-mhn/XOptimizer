// js/design-gate.js — which design an account sees.
//
// The site carries two designs side by side:
//   /        the X Optimizer design, for everyone;
//   /beta/   the new Rise:Up design, only for accounts tagged "Tester".
// Both use the same database, so moving between them changes nothing but
// the look.
//
// Once sign-in resolves, this checks users/{uid} for the Tester tag and, if
// the account is on the wrong design, moves it to the same page on the
// other one. The answer is remembered on the device (xopt:design), and a
// tiny snippet in each page's <head> uses it to switch before anything is
// drawn, so a Tester doesn't see the old design flash on every page.
// Signed out counts as "not a Tester".
//
// It is a redirect, not a lock: someone who types /beta/ in still gets the
// page until their sign-in is checked. Nothing in it is secret.
(function () {
  "use strict";
  var SIDE = "new";              // "old" (site root) or "new" (/beta/)
  var KEY = "xopt:design";
  // Pages that only exist in the new design go to the old start page.
  var NEW_ONLY = ["admin/", "organizer/"];

  function target(toNew) {
    var base = document.baseURI.split("#")[0].split("?")[0].replace(/[^/]*$/, "");
    var here = location.href.split("#")[0];
    var rel = here.indexOf(base) === 0 ? here.slice(base.length) : "";
    if (!toNew && NEW_ONLY.some(function (p) { return rel.indexOf(p) === 0; })) rel = "";
    return new URL((toNew ? "beta/" : "../") + rel, base).href + location.hash;
  }
  function settle(isTester) {
    // A Tester can switch the new design off in Settings (Tester mode);
    // that choice is per device, under xopt:testerMode = "off".
    try { if (isTester && localStorage.getItem("xopt:testerMode") === "off") isTester = false; } catch (e) {}
    try { localStorage.setItem(KEY, isTester ? "new" : "old"); } catch (e) {}
    if (isTester && SIDE === "old") location.replace(target(true));
    else if (!isTester && SIDE === "new") location.replace(target(false));
  }

  // No Firebase (offline, blocked) means "don't know", not "signed out":
  // onAuthChange would report null straight away and bounce a Tester.
  if (typeof window.onAuthChange !== "function") return;
  // Guest preview (a Tester viewing the app as a guest): stay on this design.
  if (typeof window.isGuestPreview === "function" && window.isGuestPreview()) return;
  if (typeof window.getFirebaseAuth !== "function" || !window.getFirebaseAuth()) return;
  window.onAuthChange(function (u) {
    if (!u || u.isAnonymous) { settle(false); return; }
    firebase.database().ref("users/" + u.uid).once("value").then(function (snap) {
      var v = snap.val() || {};
      settle(!!((v.tags && v.tags.Tester === true) || v.tag === "Tester"));
    }).catch(function () { /* unknown (offline): stay where we are */ });
  });
})();
