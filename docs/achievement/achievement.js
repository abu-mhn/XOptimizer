// docs/achievement/achievement.js — renders the Achievement tab.
//
// Reads the signed-in user's counters from /achievements/{usernameKey} and
// paints a progress card per achievement. Achievements + their definitions
// live in docs/js/achievements.js (shared with tournament.js, which writes
// the counters during match scoring).
//
// Signed-out users see a "Sign in to start tracking achievements." hint and
// no progress (matches the gating on the Achievement tab itself — only
// signed-in accounts get the tab visible in the nav).
(function () {
  const listEl = document.getElementById("achievement-list");
  const hintEl = document.getElementById("achievement-signin-hint");
  if (!listEl) return;

  // Achievement icons, rendered as CSS-masked spans so the silhouette
  // adopts the current theme's text color (no fixed black / white that
  // disappears on a matching background).
  const ICONS = {
    // (Achievements with a blade picture set `icon` in js/achievements.js.)
  };

  const defs = (window.ACHIEVEMENTS || []);

  function clampPct(n) {
    if (!isFinite(n) || n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  // Theme classes the page may be wearing, so "Use theme" can swap cleanly on
  // pages that don't load the Settings dropdown (calculator.js).
  const THEME_CLASSES = ["dark", "light", "space", "tropical", "stormy", "mono", "love", "forest",
    "revox", "gold", "silver", "bronze", "sorcerersupreme", "deepsea", "valkyrie"].map(t => t + "-mode");
  const THEME_META = { sorcerersupreme: "#111214", deepsea: "#04121f", valkyrie: "#eef2f7" };
  function currentTheme() {
    try { return localStorage.getItem("theme") || "dark"; } catch (e) { return "dark"; }
  }
  function useTheme(val) {
    if (window.themeSetting && typeof window.themeSetting.set === "function") {
      window.themeSetting.set(val);
    } else {
      try { localStorage.setItem("theme", val); } catch (e) {}
      document.body.classList.remove(...THEME_CLASSES);
      document.body.classList.add(val + "-mode");
      if (val === "valkyrie") document.body.classList.add("light-mode");
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && THEME_META[val]) meta.content = THEME_META[val];
    }
    renderAll(lastSnap);
  }

  function hasTag(tag) {
    const p = (window.getUserProfile && window.getUserProfile()) || null;
    return !!(p && Array.isArray(p.tags) && p.tags.indexOf(tag) >= 0);
  }

  // One card per achievement, in one of three states:
  //   in progress — progress bar and count;
  //   ready to claim — the target was reached (awarded) but the tag isn't
  //     held yet: red badge and a Claim button;
  //   unlocked — the tag is held: "Unlocked · X theme" and Use theme.
  function renderCard(def, snap) {
    const data = (snap && typeof snap === "object" && snap[def.id]) || {};
    const count = Math.max(0, Number(data.count) || 0);
    const target = def.target;
    const pct = clampPct(Math.round((count / target) * 100));
    const claimed = hasTag(def.tag);
    const claimable = !claimed && data.awarded === true;
    const icon = ICONS[def.id] || (def.icon ? `<img src="${def.icon}" alt="">` : "");
    let badge = "", action = "";
    if (claimed) {
      badge = `<span class="achievement-unlocked-badge" title="Theme: ${def.themeLabel}">Unlocked &middot; ${def.themeLabel} theme</span>`;
      action = def.theme && currentTheme() === def.theme
        ? `<button type="button" class="btn btn-sm achievement-action is-using" disabled>Using ${def.themeLabel} theme</button>`
        : (def.theme ? `<button type="button" class="btn btn-sm achievement-action" data-use-theme="${def.theme}">Use ${def.themeLabel} theme</button>` : "");
    } else if (claimable) {
      badge = `<span class="achievement-claim-badge">Ready to claim</span>`;
      action = `<button type="button" class="btn btn-sm achievement-action achievement-claim-btn" data-claim="${def.id}">Claim ${def.themeLabel} theme</button>`;
    }
    const shown = claimed || claimable ? target : Math.min(count, target);
    return `
      <div class="achievement-card${claimed ? " is-unlocked" : ""}${claimable ? " is-claimable" : ""}" data-ach="${def.id}">
        <div class="achievement-card-icon" aria-hidden="true">${icon}</div>
        <div class="achievement-card-body">
          <div class="achievement-card-head">
            <h3 class="achievement-card-title">${def.title}</h3>
            ${badge}
          </div>
          <p class="achievement-card-desc">${def.shortDescription}</p>
          <div class="achievement-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${shown}">
            <div class="achievement-progress-bar" style="width: ${claimed || claimable ? 100 : pct}%"></div>
          </div>
          <div class="achievement-progress-count">${shown} / ${target}</div>
          ${action}
          <p class="achievement-action-status" role="status"></p>
        </div>
      </div>
    `;
  }

  let lastSnap = null;
  function renderAll(snap) {
    lastSnap = snap;
    listEl.innerHTML = defs.map(d => renderCard(d, snap)).join("");
  }

  listEl.addEventListener("click", e => {
    const use = e.target.closest("[data-use-theme]");
    if (use) { useTheme(use.dataset.useTheme); return; }
    const claim = e.target.closest("[data-claim]");
    if (!claim || claim.disabled) return;
    const card = claim.closest(".achievement-card");
    const status = card && card.querySelector(".achievement-action-status");
    if (typeof window.claimAchievement !== "function") return;
    claim.disabled = true;
    claim.textContent = "Claiming…";
    window.claimAchievement(claim.dataset.claim).then(() => {
      renderAll(lastSnap);
      const fresh = listEl.querySelector(`.achievement-card[data-ach="${claim.dataset.claim}"]`);
      if (fresh) {
        fresh.classList.add("just-claimed");
        const st = fresh.querySelector(".achievement-action-status");
        if (st) st.textContent = "Claimed! The theme is now in Settings → Theme.";
      }
    }).catch(err => {
      claim.disabled = false;
      claim.textContent = "Try again";
      if (status) status.textContent = (err && err.message) || "Couldn't claim it. Try again.";
    });
  });
  // The tag (and so the claim state) can change from auth.js.
  window.addEventListener("achievementclaimchange", () => { if (lastSnap) renderAll(lastSnap); });

  // Empty render — used while signed out OR while waiting for the read.
  // The hint paragraph swaps in / out alongside.
  function showSignedOut() {
    listEl.innerHTML = "";
    if (hintEl) hintEl.classList.remove("hidden");
  }
  function showLoading() {
    if (hintEl) hintEl.classList.add("hidden");
    renderAll(null);
  }

  // Re-read the signed-in user's achievements node from Firebase and
  // re-paint. /achievements is keyed by Firebase Auth UID (see
  // js/achievements.js). Falls back to "signed out" view when the user
  // isn't signed in yet.
  // Active Firebase listener (ref + callback) so we can detach when the
  // signed-in user changes — otherwise a sign-out + sign-in-as-someone-else
  // would leave the previous account's listener firing into stale UI.
  let achListenerRef = null;
  let achListenerCb = null;
  function detachAchListener() {
    if (achListenerRef && achListenerCb) {
      try { achListenerRef.off("value", achListenerCb); } catch (e) {}
    }
    achListenerRef = null;
    achListenerCb = null;
  }

  function refresh() {
    const user = (window.getCurrentUser && window.getCurrentUser()) || null;
    const profile = (window.getUserProfile && window.getUserProfile()) || null;
    if (!user) {
      console.info("[achievement-page] no firebase user — auth unresolved or signed out");
      detachAchListener();
      showSignedOut();
      return;
    }
    if (!profile || !profile.username) {
      console.info("[achievement-page] user signed in but profile not loaded yet — staying in loading state", user.uid);
      showLoading();
      return;
    }
    // Use firebase.database() directly — initFirebase() is defined in
    // tournament.js, which isn't loaded on the Achievement page. Without
    // this, the read previously bailed silently (no log) because db was
    // null. Fall back to that path only if the global function does
    // happen to exist (e.g. on a page that loads tournament.js).
    let db = null;
    try {
      if (typeof initFirebase === "function") db = initFirebase();
      if (!db && typeof firebase !== "undefined" && firebase.database) db = firebase.database();
    } catch (e) { db = null; }
    if (!db) {
      console.warn("[achievement-page] no firebase.database() available — bailing");
      return;
    }
    // Replace any prior listener (sign-out + sign-in as a different user)
    // so updates only flow into the active account's cards.
    detachAchListener();
    const ref = db.ref("achievements/" + user.uid);
    console.info("[achievement-page] subscribing to /achievements/" + user.uid + " (username: " + profile.username + ")");
    achListenerRef = ref;
    achListenerCb = ref.on("value", snap => {
      const v = snap.val();
      console.info("[achievement-page] update for " + user.uid, v);
      renderAll(v || {});
    }, err => {
      console.warn("[achievement-page] subscription failed for " + user.uid, err && err.message);
      renderAll({});
    });
  }

  // Profile changes (sign-in, sign-out, tag changes) trigger a re-read so
  // the counters reflect the right account on every load.
  window.addEventListener("userprofilechange", refresh);
  if (window.onAuthChange) window.onAuthChange(refresh);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", refresh);
  } else {
    refresh();
  }
})();
