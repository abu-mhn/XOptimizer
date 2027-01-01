// docs/js/auth.js — Firebase Auth helpers + UI wiring.
//
// We gate "Create Tournament" on a signed-in user (email + password). The
// Settings tab carries the Account section; every page can open the
// sign-in popup since the popup HTML lives in every subfolder.
//
// Firebase Auth persists the session in localStorage automatically, so
// signing in once on /settings/ carries through to /tournament/ etc.
(function () {
  let authReady = false;
  let lastUser = null;

  // Lazy auth handle — re-uses the already-initialised firebase.app() from
  // the existing initFirebase() in tournament.js. Returns the auth
  // instance or null if Firebase isn't configured.
  window.getFirebaseAuth = function getFirebaseAuth() {
    if (typeof firebase === "undefined" || !firebase.auth) return null;
    try {
      if (!firebase.apps.length) {
        const cfg = window.FIREBASE_CONFIG;
        if (!cfg || !cfg.apiKey) return null;
        firebase.initializeApp(cfg);
      }
      return firebase.auth();
    } catch (e) {
      console.warn("Auth init failed:", e);
      return null;
    }
  };

  // ===== Guest Tester Mode (guest preview) =====
  // A Tester can see the app the way a guest does without signing out
  // (Settings -> Guest Tester Mode). While it's on, the app is told nobody is
  // signed in: getCurrentUser() is null and onAuthChange reports null, so
  // every page draws its guest view. The real sign-in stays underneath, so
  // turning it off (the bar at the top of every page) needs no password.
  // Device-only, and only changes what is shown.
  const GUEST_PREVIEW_KEY = "xopt:guestPreview";
  function guestPreviewOn() {
    try { return localStorage.getItem(GUEST_PREVIEW_KEY) === "1"; } catch (e) { return false; }
  }
  window.isGuestPreview = guestPreviewOn;
  window.setGuestPreview = function setGuestPreview(on) {
    try {
      if (on) localStorage.setItem(GUEST_PREVIEW_KEY, "1");
      else localStorage.removeItem(GUEST_PREVIEW_KEY);
    } catch (e) {}
  };
  function paintGuestPreviewBar() {
    if (!guestPreviewOn() || document.getElementById("guest-preview-bar")) return;
    const bar = document.createElement("div");
    bar.id = "guest-preview-bar";
    bar.className = "guest-preview-bar";
    bar.setAttribute("role", "status");
    bar.innerHTML = '<span>Guest preview</span><button type="button">Exit</button>';
    bar.querySelector("button").addEventListener("click", () => {
      window.setGuestPreview(false);
      location.reload();
    });
    document.body.appendChild(bar);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paintGuestPreviewBar);
  else paintGuestPreviewBar();

  window.getCurrentUser = function getCurrentUser() {
    if (guestPreviewOn()) return null;
    const a = window.getFirebaseAuth();
    return a ? a.currentUser : null;
  };

  // Subscribe to auth state changes. Callback fires immediately with the
  // current user (or null) and again on every sign-in / sign-out.
  window.onAuthChange = function onAuthChange(cb) {
    const a = window.getFirebaseAuth();
    if (!a) { cb(null); return () => {}; }
    return a.onAuthStateChanged(u => { lastUser = u; cb(guestPreviewOn() ? null : u); });
  };

  window.signInWithEmail = function signInWithEmail(email, password) {
    const a = window.getFirebaseAuth();
    if (!a) return Promise.reject(new Error("Auth not configured."));
    return a.signInWithEmailAndPassword(email, password);
  };

  window.signUpWithEmail = function signUpWithEmail(email, password) {
    const a = window.getFirebaseAuth();
    if (!a) return Promise.reject(new Error("Auth not configured."));
    return a.createUserWithEmailAndPassword(email, password);
  };

  window.sendPasswordResetEmail = function sendPasswordResetEmail(email) {
    const a = window.getFirebaseAuth();
    if (!a) return Promise.reject(new Error("Auth not configured."));
    return a.sendPasswordResetEmail(email);
  };

  // Signing out lands back on the start page (Guest / Login / Register), and
  // forgets what this device remembered for quick display of the account —
  // its photo, the Revox pending count, the More tiles — so the next person
  // on a shared phone doesn't see them flash up.
  window.signOutCurrentUser = function signOutCurrentUser() {
    const a = window.getFirebaseAuth();
    if (!a) return Promise.resolve();
    window.setGuestPreview(false);
    return a.signOut().then(() => {
      ["xopt:navAvatar", "xopt:navAvatarPos", "xopt:revoxPending", "xopt:moreItems"].forEach(k => {
        try { localStorage.removeItem(k); } catch (e) {}
      });
      location.href = "./";
    });
  };

  // Maps Firebase error codes to user-friendly messages.
  window.describeAuthError = function describeAuthError(err) {
    const code = err && err.code ? err.code : "";
    switch (code) {
      case "auth/invalid-email":           return "That doesn't look like a valid email.";
      case "auth/user-not-found":          return "No account with that email. Create one below.";
      case "auth/wrong-password":          return "Wrong password.";
      case "auth/invalid-credential":      return "Wrong email or password.";
      case "auth/email-already-in-use":    return "An account with that email already exists. Sign in instead.";
      case "auth/weak-password":           return "Password is too weak — use at least 6 characters.";
      case "auth/network-request-failed":  return "Network problem — check your connection.";
      case "auth/too-many-requests":       return "Too many attempts. Wait a moment and try again.";
      default: return (err && err.message) || "Something went wrong.";
    }
  };

  // Opens the sign-in popup. Resolves with the signed-in user on success
  // or rejects if the user cancels. Optional onSignedIn callback fires
  // after a successful sign in / sign up (e.g. resume the gated action).
  window.showSignInPopup = function showSignInPopup(options = {}) {
    // Guest preview: the account is still signed in underneath, so "signing
    // in" just means leaving the preview.
    if (guestPreviewOn()) {
      if (confirm("You're in Guest preview. Exit it and go back to your account?")) {
        window.setGuestPreview(false);
        location.reload();
      }
      return Promise.reject(new Error("Guest preview"));
    }
    return new Promise((resolve, reject) => {
      const popup = document.getElementById("signin-popup");
      if (!popup) { reject(new Error("Sign-in popup missing.")); return; }
      const titleEl = popup.querySelector("#signin-title");
      const subtitleEl = popup.querySelector("#signin-subtitle");
      const emailInput = popup.querySelector("#signin-email");
      const emailLabel = popup.querySelector('label[for="signin-email"]');
      const passwordInput = popup.querySelector("#signin-password");
      const submitBtn = popup.querySelector("#signin-submit");
      const toggleBtn = popup.querySelector("#signin-toggle");
      const cancelBtn = popup.querySelector("#signin-cancel");
      const resetBtn = popup.querySelector("#signin-reset");
      const statusEl = popup.querySelector("#signin-status");
      // Sign-up-only fields (username + confirm password). The rows are
      // toggled by renderMode so they only appear when creating an account.
      const usernameRow = popup.querySelector("#signin-username-row");
      const usernameInput = popup.querySelector("#signin-username");
      const password2Row = popup.querySelector("#signin-password2-row");
      const password2Input = popup.querySelector("#signin-password2");

      // options.mode: "signup" opens straight on Create account (the start
      // page's Register button); anything else opens on Sign in.
      let mode = options.mode === "signup" ? "signup" : "signin";

      const setStatus = (msg, kind) => {
        if (!statusEl) return;
        statusEl.textContent = msg || "";
        statusEl.classList.remove("is-ok", "is-err", "is-pending");
        if (kind) statusEl.classList.add(`is-${kind}`);
      };

      const renderMode = () => {
        const signup = mode === "signup";
        if (usernameRow) usernameRow.classList.toggle("hidden", !signup);
        if (password2Row) password2Row.classList.toggle("hidden", !signup);
        // Nothing to reset while creating an account, so the link only shows
        // on Sign in.
        if (resetBtn) resetBtn.classList.toggle("hidden", signup);
        // options.fixedMode: the caller already offers Login and Register as
        // separate buttons (the start page), so the switch link is hidden.
        if (toggleBtn) toggleBtn.classList.toggle("hidden", !!options.fixedMode);
        if (mode === "signup") {
          if (titleEl) titleEl.textContent = "Create account";
          if (subtitleEl) subtitleEl.textContent = options.subtitle || "Sign up with your email to host tournaments.";
          if (submitBtn) submitBtn.textContent = "Sign up";
          if (toggleBtn) toggleBtn.textContent = "Already have an account? Sign in";
          if (emailLabel) emailLabel.textContent = "Email";
          if (emailInput) emailInput.placeholder = "you@example.com";
        } else {
          if (titleEl) titleEl.textContent = "Sign in";
          if (subtitleEl) subtitleEl.textContent = options.subtitle || "Sign in with your username or email.";
          if (submitBtn) submitBtn.textContent = "Sign in";
          if (toggleBtn) toggleBtn.textContent = "No account yet? Sign up";
          if (emailLabel) emailLabel.textContent = "Username or email";
          if (emailInput) emailInput.placeholder = "Username or you@example.com";
        }
      };

      if (emailInput) emailInput.value = options.email || "";
      if (passwordInput) passwordInput.value = "";
      if (usernameInput) usernameInput.value = "";
      if (password2Input) password2Input.value = "";
      setStatus("");
      renderMode();

      const close = (result, error) => {
        popup.classList.add("hidden");
        submitBtn.onclick = null;
        toggleBtn.onclick = null;
        cancelBtn.onclick = null;
        if (resetBtn) resetBtn.onclick = null;
        if (emailInput) emailInput.onkeydown = null;
        if (passwordInput) passwordInput.onkeydown = null;
        if (usernameInput) usernameInput.onkeydown = null;
        if (password2Input) password2Input.onkeydown = null;
        if (error) reject(error);
        else resolve(result);
      };

      const submit = async () => {
        const identifier = (emailInput?.value || "").trim();
        const password = passwordInput?.value || "";
        if (!identifier) {
          setStatus(mode === "signup" ? "Enter your email." : "Enter your username or email.", "err");
          emailInput?.focus();
          return;
        }
        if (!password) { setStatus("Enter your password.", "err"); passwordInput?.focus(); return; }
        let username = "";
        if (mode === "signup") {
          username = (usernameInput?.value || "").trim();
          const password2 = password2Input?.value || "";
          if (!username) { setStatus("Choose a username.", "err"); usernameInput?.focus(); return; }
          if (password !== password2) {
            setStatus("Passwords don't match — re-type it to confirm.", "err");
            password2Input?.focus();
            return;
          }
          if (identifier.indexOf("@") < 0) {
            setStatus("Sign-up needs a real email address.", "err");
            emailInput?.focus();
            return;
          }
        }
        try {
          setStatus(mode === "signup" ? "Creating account…" : "Signing in…", "pending");
          if (submitBtn) submitBtn.disabled = true;
          let cred;
          if (mode === "signup") {
            // Reject a taken username before the account is created.
            const free = await window.isUsernameAvailable(username);
            if (!free) {
              setStatus("That username is already taken — pick another.", "err");
              if (submitBtn) submitBtn.disabled = false;
              usernameInput?.focus();
              return;
            }
            cred = await window.signUpWithEmail(identifier, password);
            // Claim the username + save the profile. Non-fatal on failure —
            // the account exists; the username can still be set later.
            if (typeof window.saveUserProfile === "function") {
              try { await window.saveUserProfile({ username, photo: "" }); } catch (e) { /* non-fatal */ }
            }
          } else {
            // Sign in by email or username — a value without "@" is treated
            // as a username and resolved to its account email first.
            let email = identifier;
            if (identifier.indexOf("@") < 0) {
              email = await window.lookupUsernameEmail(identifier);
              if (!email) {
                setStatus("No account found with that username.", "err");
                if (submitBtn) submitBtn.disabled = false;
                emailInput?.focus();
                return;
              }
            }
            cred = await window.signInWithEmail(email, password);
          }
          setStatus(mode === "signup" ? "Account created ✓" : "Signed in ✓", "ok");
          if (typeof options.onSignedIn === "function") options.onSignedIn(cred.user);
          setTimeout(() => close(cred.user), 600);
        } catch (e) {
          setStatus(window.describeAuthError(e), "err");
          if (submitBtn) submitBtn.disabled = false;
        }
      };

      const toggle = () => {
        mode = mode === "signin" ? "signup" : "signin";
        setStatus("");
        renderMode();
        passwordInput?.focus();
      };

      const resetPassword = async () => {
        const email = (emailInput?.value || "").trim();
        if (!email) { setStatus("Enter your email first, then tap Reset password.", "err"); emailInput?.focus(); return; }
        try {
          setStatus("Sending reset email…", "pending");
          await window.sendPasswordResetEmail(email);
          setStatus("Reset email sent. Check your inbox.", "ok");
        } catch (e) {
          setStatus(window.describeAuthError(e), "err");
        }
      };

      submitBtn.onclick = submit;
      toggleBtn.onclick = toggle;
      cancelBtn.onclick = () => close(null, new Error("cancelled"));
      if (resetBtn) resetBtn.onclick = resetPassword;
      const keyHandler = (e) => {
        if (e.key === "Enter") { e.preventDefault(); submit(); }
        else if (e.key === "Escape") { e.preventDefault(); close(null, new Error("cancelled")); }
      };
      if (emailInput) emailInput.onkeydown = keyHandler;
      if (passwordInput) passwordInput.onkeydown = keyHandler;
      if (usernameInput) usernameInput.onkeydown = keyHandler;
      if (password2Input) password2Input.onkeydown = keyHandler;

      popup.classList.remove("hidden");
      setTimeout(() => (options.email ? passwordInput : emailInput)?.focus(), 0);
    });
  };

  // Lightweight "require sign-in then continue" helper. Resolves with the
  // current user if already signed in; otherwise pops the sign-in modal
  // and resolves once they finish. Rejects if cancelled.
  window.requireSignIn = async function requireSignIn(options = {}) {
    const a = window.getFirebaseAuth();
    if (!a) return Promise.reject(new Error("Auth not configured."));
    if (guestPreviewOn()) return window.showSignInPopup(options);
    if (a.currentUser) return a.currentUser;
    // Wait briefly for any pending auth restore from localStorage before
    // popping the modal — Firebase fires onAuthStateChanged once at boot.
    if (!authReady) {
      await new Promise(resolve => {
        const unsub = a.onAuthStateChanged(u => { authReady = true; lastUser = u; resolve(); unsub && unsub(); });
      });
      if (a.currentUser) return a.currentUser;
    }
    return window.showSignInPopup(options);
  };

  // ===== User profile (username + photo) — stored at users/{uid} in the
  // Realtime Database. The photo is a downscaled JPEG data-URL (no Firebase
  // Storage needed). Cached in `currentProfile` so synchronous callers (e.g.
  // the tournament room badge) can read it without a round-trip. =====
  let currentProfile = null;

  window.getUserProfile = function getUserProfile() { return currentProfile; };

  function profileDbRef(uid) {
    try {
      if (typeof firebase === "undefined" || !firebase.database || !uid) return null;
      return firebase.database().ref("users/" + uid);
    } catch (e) { return null; }
  }

  // ===== Username index — usernames/{key} → { uid, email }. Powers
  // username-or-email sign-in and username uniqueness. The key is the
  // username lowercased with Firebase-illegal chars swapped to "_". =====
  function usernameKey(name) {
    return String(name || "").trim().toLowerCase().replace(/[.#$/\[\]]/g, "_");
  }
  // Exposed so other tabs can derive the same key without re-encoding it.
  window.usernameKey = usernameKey;

  // Map of "user tag" → "public Firebase index node" that other tabs
  // read without needing access to the whole users tree:
  //   Judge          → judges/{usernameKey}: username
  //   Guest Judge    → judges/{usernameKey}: username
  //   Revox Member   → revoxAccounts/{uid}: username
  //   Revox Admin    → revoxAccounts/{uid}: username
  // (see PUBLIC_INDEX_KEY_MODES below for why the two nodes key differently)
  //
  // Two tags can target the same node (Revox Member / Admin both feed the
  // Revox tab's Add-Result dropdown; Judge / Guest Judge both feed the
  // sub-host typeahead), so the helpers below collapse duplicates and only
  // clear an index entry when the user no longer carries ANY tag pointing
  // at it. A Guest Judge appears in the typeahead so a host can invite them
  // as a sub-host, but — unlike a Judge — they can't create a tournament
  // (that gate is the "Judge" tag via isJudge(), checked below).
  // "Keeper" also feeds the judges/sub-host index so a host can invite a fee
  // keeper as a co-host (which is the access they need to mark payments).
  const PUBLIC_TAG_INDEXES = {
    "Judge":        "judges",
    "Head Judge":   "judges",
    "Guest Judge":  "judges",
    "Keeper":       "judges",
    "Revox Member": "revoxAccounts",
    "Revox Admin":  "revoxAccounts"
  };
  // How each public index node is keyed.
  //   revoxAccounts → account uid. The key is then immutable, so a rename
  //     can't orphan an entry — only the stored display name changes. Both
  //     readers (the Revox auto-award gate and the Add-Result dropdown) use
  //     Object.values, so the key is theirs to choose.
  //   judges → usernameKey. Battle Royale's judge picker resolves these keys
  //     through usernames/{key}/uid and profiles/{key}/tags/Judge
  //     (battleroyale.js fetchAllJudges), so re-keying would break it.
  // Anything not listed defaults to usernameKey.
  const PUBLIC_INDEX_KEY_MODES = {
    revoxAccounts: "uid"
  };
  function publicIndexKeyFor(node, uid, username) {
    return PUBLIC_INDEX_KEY_MODES[node] === "uid"
      ? String(uid || "")
      : usernameKey(username || "");
  }
  function publicIndexIsUidKeyed(node) {
    return PUBLIC_INDEX_KEY_MODES[node] === "uid";
  }
  function publicIndexesForTag(tag) {
    const node = PUBLIC_TAG_INDEXES[tag];
    return node ? [node] : [];
  }
  function publicIndexesForTagList(tagList) {
    const set = new Set();
    (tagList || []).forEach(t => {
      const node = PUBLIC_TAG_INDEXES[t];
      if (node) set.add(node);
    });
    return Array.from(set);
  }
  function allPublicIndexNodes() {
    return Array.from(new Set(Object.values(PUBLIC_TAG_INDEXES)));
  }
  // Exposed so other tabs (e.g. the Revox tab's Add-Result dropdown) can
  // read the public index node names without re-encoding them.
  window.PUBLIC_TAG_INDEX_NODES = Object.freeze({ ...PUBLIC_TAG_INDEXES });
  function usernamesDbRef() {
    try {
      if (typeof firebase === "undefined" || !firebase.database) return null;
      return firebase.database().ref("usernames");
    } catch (e) { return null; }
  }

  // Resolve a username to the account email behind it (or null if unknown).
  window.lookupUsernameEmail = function lookupUsernameEmail(username) {
    const ref = usernamesDbRef();
    const key = usernameKey(username);
    if (!ref || !key) return Promise.resolve(null);
    return ref.child(key).once("value")
      .then(snap => { const v = snap.val(); return (v && v.email) || null; })
      .catch(() => null);
  };

  // Is `username` free to take? Resolves true if available. A key already
  // owned by `selfUid` counts as available (re-saving your own name is fine).
  window.isUsernameAvailable = function isUsernameAvailable(username, selfUid) {
    const ref = usernamesDbRef();
    const key = usernameKey(username);
    if (!ref || !key) return Promise.resolve(true); // no DB → can't check, allow
    return ref.child(key).once("value")
      .then(snap => {
        const v = snap.val();
        return !v || (!!selfUid && v.uid === selfUid);
      })
      .catch(() => true);
  };

  // Write the signed-in user's username index entry and free their old key.
  function claimUsername(uid, email, username, prevUsername) {
    const ref = usernamesDbRef();
    const key = usernameKey(username);
    if (!ref || !uid || !key) return Promise.resolve();
    const updates = {};
    // Store the cased username too so the Developer user list can show it.
    updates[key] = { uid, email: email || "", username: String(username || "").trim().slice(0, 30) };
    const prevKey = usernameKey(prevUsername);
    if (prevKey && prevKey !== key) updates[prevKey] = null;
    return ref.update(updates).catch(e => console.warn("Username claim failed:", e));
  }

  // Fetch the signed-in user's profile into the cache. Resolves with the
  // profile object (or null when signed out / sync unavailable).
  window.loadUserProfile = function loadUserProfile() {
    const u = window.getCurrentUser();
    if (!u) { currentProfile = null; return Promise.resolve(null); }
    const ref = profileDbRef(u.uid);
    if (!ref) return Promise.resolve(null);
    return ref.once("value")
      .then(snap => {
        const v = snap.val() || {};
        // Tags (e.g. "Developer") are admin-assigned badges. Stored as a map
        // users/{uid}/tags = { TagName: true }; a legacy single `tag` string
        // is still honoured so older entries keep working.
        const tagsMap = v.tags || {};
        const tags = Object.keys(tagsMap).filter(k => tagsMap[k]);
        if (v.tag && tags.indexOf(v.tag) < 0) tags.push(v.tag);
        currentProfile = {
          username: v.username || "", photo: v.photo || "",
          banner: v.banner || "", bio: v.bio || "",
          // photoPos / bannerPos are carried so a later saveUserProfile that
          // omits them (a username-only edit) doesn't reset the user's crop
          // back to centre.
          photoPos: v.photoPos || "", bannerPos: v.bannerPos || "",
          thumb: v.thumb || "", smallBanner: v.smallBanner || "",
          tags: tags,
          frame: typeof v.frame === "string" ? v.frame : ""
        };
        primeOwnAvatarCache(currentProfile);
        window.dispatchEvent(new Event("userprofilechange"));
        // Profiles saved before thumbnails existed have no `thumb` /
        // `smallBanner`, so every list row still pays for their full-size
        // images. Rebuild them here — the owner is the only account the rules
        // let write this node, so their next sign-in is the one chance to
        // heal it.
        backfillProfileThumbs(u, currentProfile);
        // Publish the ring this player wears (their pick, or the first one
        // their tags unlock) to the public profile, so every device draws it
        // even for players who never opened the picker. Allowed to fail.
        try {
          const fk = usernameKey(currentProfile.username);
          if (fk && window.AvatarFrame) {
            const want = currentProfile.frame === "none" ? "none" : window.AvatarFrame.slug(currentProfile);
            firebase.database().ref("profiles/" + fk + "/frame").set(want || null).catch(() => {});
          }
        } catch (e) {}
        // Watch /achievements/{uid} for earned-but-unclaimed achievements:
        // they put a red count on the Achievement tab until the player
        // claims them there (which adds the tag that unlocks the theme).
        watchAchievementClaims(u, currentProfile);
        return currentProfile;
      })
      .catch(() => null);
  };

  // Earned achievements are claimed by hand. The scoring device sets
  // `awarded: true` on /achievements/{uid}/{id} (keyed by Firebase Auth UID —
  // see js/achievements.js); until the player holds the matching tag, that
  // achievement is "claimable": a red count shows on the Achievement tab
  // (and so on More), and the Achievement page offers a Claim button.
  // Claiming writes users/{uid}/tags/{tag}, which the rules only allow once
  // the awarded flag is set, and the tag unlocks the theme.
  let achClaimRef = null, achClaimCb = null, achSnap = {}, achClaimable = [];
  function stopAchievementClaims() {
    if (achClaimRef && achClaimCb) { try { achClaimRef.off("value", achClaimCb); } catch (e) {} }
    achClaimRef = null; achClaimCb = null; achSnap = {};
    recomputeAchievementClaims();
  }
  function watchAchievementClaims(user, profile) {
    if (!user || !profile || !profile.username || !window.ACHIEVEMENTS) return;
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return;
    if (achClaimRef && achClaimRef.key === user.uid) { recomputeAchievementClaims(); return; }
    stopAchievementClaims();
    achClaimRef = db.ref("achievements/" + user.uid);
    achClaimCb = achClaimRef.on("value", snap => {
      achSnap = snap.val() || {};
      recomputeAchievementClaims();
    }, () => { /* read denied / offline — no badge, try again next sign-in */ });
  }
  function recomputeAchievementClaims() {
    const tags = (currentProfile && Array.isArray(currentProfile.tags)) ? currentProfile.tags : [];
    const next = (window.ACHIEVEMENTS || []).filter(d => {
      const n = achSnap && achSnap[d.id];
      return currentProfile && n && n.awarded === true && tags.indexOf(d.tag) < 0;
    }).map(d => d.id);
    const changed = next.join() !== achClaimable.join();
    achClaimable = next;
    paintAchievementClaimBadge();
    if (changed) window.dispatchEvent(new Event("achievementclaimchange"));
  }
  function paintAchievementClaimBadge() {
    const n = achClaimable.length;
    document.querySelectorAll('a.tab[data-mode="achievement"]').forEach(item => {
      let cnt = item.querySelector(".tab-count");
      if (n > 0) {
        if (!cnt) { cnt = document.createElement("span"); cnt.className = "tab-count"; item.appendChild(cnt); }
        cnt.textContent = String(n);
        cnt.setAttribute("aria-label", n + " achievement" + (n === 1 ? "" : "s") + " to claim");
        cnt.title = "Ready to claim";
      } else if (cnt) {
        cnt.remove();
      }
    });
    if (window.refreshMoreTabAlert) window.refreshMoreTabAlert();
  }
  window.getClaimableAchievements = () => achClaimable.slice();
  window.claimAchievement = function claimAchievement(id) {
    const user = window.getCurrentUser && window.getCurrentUser();
    const def = (window.ACHIEVEMENTS || []).find(d => d.id === id);
    if (!user || !def || achClaimable.indexOf(id) < 0) return Promise.reject(new Error("Nothing to claim."));
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return Promise.reject(new Error("Not connected."));
    return db.ref("users/" + user.uid + "/tags/" + def.tag).set(true).then(() => {
      // Update the local copy so the theme gate, profile card and this
      // badge all see the new tag without a second profile read.
      const tags = (currentProfile && Array.isArray(currentProfile.tags)) ? currentProfile.tags.slice() : [];
      if (tags.indexOf(def.tag) < 0) tags.push(def.tag);
      currentProfile = Object.assign({}, currentProfile, { tags });
      recomputeAchievementClaims();
      window.dispatchEvent(new Event("userprofilechange"));
    });
  };
  // Tags can change (claimed elsewhere, granted by a Developer), and a
  // sign-out must clear the badge.
  window.addEventListener("userprofilechange", () => {
    if (!currentProfile) stopAchievementClaims(); else recomputeAchievementClaims();
  });

  // The Revox leaderboard is keyed by uid and carries the username only as a
  // display label, so a rename has to re-label the row. Left stale, the row
  // keeps the old name until that member's next result — and its avatar and
  // banner disappear with it, since both resolve through
  // profiles/{usernameKey(name)} and the old key is deleted on rename.
  // Only ever updates a row that already exists: writing blind would add a
  // phantom 0-point member to the leaderboard.
  function refreshRevoxDisplayName(db, uid, username) {
    if (!db || !uid || !username) return Promise.resolve();
    return db.ref("revoxRanking/" + uid).once("value").then(snap => {
      if (!snap.exists()) return null;
      return db.ref("revoxRanking/" + uid + "/name")
        .set(String(username).trim().slice(0, 30));
    }).catch(() => { /* not a Revox member, or write blocked — harmless */ });
  }

  // A uid-keyed public index (revoxAccounts) stores the username as its
  // VALUE, so a rename has to refresh it — otherwise the Revox Add-Result
  // dropdown and the auto-award gate keep offering the old name until a
  // Developer next opens the Users tab. Only ever updates an entry that
  // already exists, so this can't be used to add yourself to an index; the
  // rules enforce the same thing independently.
  function refreshPublicIndexNames(db, uid, username) {
    if (!db || !uid || !username) return Promise.resolve();
    const name = String(username).trim().slice(0, 30);
    return Promise.all(allPublicIndexNodes().filter(publicIndexIsUidKeyed).map(node =>
      db.ref(node + "/" + uid).once("value").then(snap => {
        if (!snap.exists()) return null; // not in this index — nothing to do
        return db.ref(node + "/" + uid).set(name);
      }).catch(() => { /* not tagged, or write blocked — harmless */ })
    ));
  }

  // One-off migration: re-key /revoxAccounts from usernameKey to account uid.
  // Run from the browser console signed in as a Developer:
  //
  //   await migrateRevoxAccountsToUidKeys()                        // dry run
  //   await migrateRevoxAccountsToUidKeys({ apply: true })
  //   await migrateRevoxAccountsToUidKeys({ apply: true, pruneOrphans: true })
  //
  // Keys that are already uids have their stored display name refreshed if it
  // drifted. Keys belonging to no live account — usernames abandoned by a
  // rename — are reported as orphans, and deleted only with pruneOrphans.
  // The whole thing lands as one atomic update, so no entry ever disappears
  // mid-flight.
  function migrateRevoxAccountsToUidKeys(opts) {
    const o = opts || {};
    const apply = o.apply === true;
    const pruneOrphans = o.pruneOrphans === true;
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return Promise.reject(new Error("firebase not configured"));
    const node = "revoxAccounts";
    return Promise.all([
      db.ref(node).once("value").then(s => s.val() || {}),
      db.ref("usernames").once("value").then(s => s.val() || {})
    ]).then(pair => {
      const index = pair[0], names = pair[1];
      const byKey = {}, nameByUid = {}, uidSet = {};
      Object.keys(names).forEach(k => {
        const rec = names[k] || {};
        if (!rec.uid) return;
        byKey[k] = { uid: rec.uid, username: rec.username || k };
        uidSet[rec.uid] = true;
        nameByUid[rec.uid] = rec.username || k;
      });
      const patch = {};
      const report = { apply, total: Object.keys(index).length, moves: [], refreshed: [], orphans: [] };
      Object.keys(index).forEach(k => {
        if (uidSet[k]) { // already uid-keyed — just keep the name honest
          const current = nameByUid[k];
          if (current && index[k] !== current) {
            patch[k] = current;
            report.refreshed.push({ key: k, from: index[k], to: current });
          }
          return;
        }
        const hit = byKey[k];
        if (hit) {
          patch[hit.uid] = hit.username;
          patch[k] = null;
          report.moves.push({ from: k, to: hit.uid, name: hit.username });
        } else {
          report.orphans.push({ key: k, value: index[k] });
          if (pruneOrphans) patch[k] = null;
        }
      });
      if (!apply) {
        console.info("[revoxAccounts migration] DRY RUN — nothing written.");
        console.table(report.moves);
        if (report.refreshed.length) console.table(report.refreshed);
        if (report.orphans.length) console.table(report.orphans);
        return report;
      }
      if (!Object.keys(patch).length) { console.info("[revoxAccounts migration] nothing to do."); return report; }
      return db.ref(node).update(patch).then(() => {
        console.info("[revoxAccounts migration] done.",
          report.moves.length, "moved,", report.refreshed.length, "renamed,",
          report.orphans.length, "orphan(s)" + (pruneOrphans ? " deleted." : " left in place."));
        return report;
      });
    });
  }
  window.migrateRevoxAccountsToUidKeys = migrateRevoxAccountsToUidKeys;

  // Row-sized derivatives of a profile's images. List rows (tournament
  // ranking, friends, battle royale) read these instead of the full-size
  // originals, which is what keeps a 100-row leaderboard from costing tens of
  // megabytes of Realtime Database download per view — see js/profile-cache.js.
  //
  // Never rejects. A failed shrink yields "", and readers fall back to the
  // full-size original, so the worst case is the old (expensive) behaviour
  // rather than a broken avatar.
  const THUMB_MAX_CHARS = 60000;
  const SMALL_BANNER_MAX_CHARS = 200000;   // matches the database rule
  function deriveProfileThumbs(photo, banner) {
    const pc = window.ProfileCache;
    if (!pc) return Promise.resolve({ thumb: "", smallBanner: "" });
    const cap = (s, max) => (typeof s === "string" && s.length <= max ? s : "");
    return Promise.all([
      photo ? pc.makeThumb(photo) : Promise.resolve(""),
      banner ? pc.makeSmallBanner(banner) : Promise.resolve("")
    ]).then(v => ({
      thumb: cap(v[0], THUMB_MAX_CHARS),
      smallBanner: cap(v[1], SMALL_BANNER_MAX_CHARS)
    })).catch(() => ({ thumb: "", smallBanner: "" }));
  }

  // Write the derived images to both the private record and the public mirror.
  // Deliberately a SEPARATE, failure-tolerant write: if the `thumb` rule
  // hasn't been deployed yet, the profile save itself must still succeed and
  // simply skip the optimisation.
  function writeProfileThumbs(db, uid, key, derived) {
    if (!derived || (!derived.thumb && !derived.smallBanner)) return Promise.resolve();
    const patch = { thumb: derived.thumb, smallBanner: derived.smallBanner };
    const jobs = [];
    const ref = profileDbRef(uid);
    if (ref) jobs.push(ref.update(patch).catch(() => {}));
    if (db && key) jobs.push(db.ref("profiles/" + key).update(patch).catch(() => {}));
    return Promise.all(jobs).then(() => {});
  }

  // Seed the shared avatar cache with the signed-in user's own images so
  // their rows in any list render without a database read.
  function primeOwnAvatarCache(profile) {
    if (!window.ProfileCache || !profile || !profile.username) return;
    const key = usernameKey(profile.username);
    if (!key) return;
    const thumb = profile.thumb || "";
    const small = profile.smallBanner || "";
    window.ProfileCache.prime(key, {
      photo: thumb || profile.photo || "",
      banner: small || profile.banner || "",
      photoPos: profile.photoPos || "",
      bannerPos: profile.bannerPos || "",
      // Without derivatives these are the full-size originals — too big to
      // persist, so mark them so the cache keeps them in memory only.
      legacy: !thumb && !small
    });
  }

  // One-time repair for profiles saved before thumbnails existed: derive the
  // missing `thumb` / `smallBanner` and write them. No-op once both are
  // present, or when there are no images to shrink.
  function backfillProfileThumbs(user, profile) {
    if (!user || !profile || !profile.username || !window.ProfileCache) return;
    const needThumb = !!profile.photo && !profile.thumb;
    const needBanner = !!profile.banner && !profile.smallBanner;
    if (!needThumb && !needBanner) return;
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    const key = usernameKey(profile.username);
    deriveProfileThumbs(needThumb ? profile.photo : "", needBanner ? profile.banner : "")
      .then(derived => {
        // Keep whatever already existed for the half that didn't need work.
        const patch = {
          thumb: needThumb ? derived.thumb : (profile.thumb || ""),
          smallBanner: needBanner ? derived.smallBanner : (profile.smallBanner || "")
        };
        if (!patch.thumb && !patch.smallBanner) return;
        return writeProfileThumbs(db, user.uid, key, patch).then(() => {
          currentProfile = Object.assign({}, currentProfile, patch);
          primeOwnAvatarCache(currentProfile);
        });
      })
      .catch(() => { /* non-fatal — readers fall back to the originals */ });
  }

  // Persist the signed-in user's profile. `username` is trimmed/capped and
  // must be unique across accounts; `photo` is a (downscaled) data-URL or "".
  // Rejects if the username is already taken by someone else.
  window.saveUserProfile = function saveUserProfile(profile) {
    const u = window.getCurrentUser();
    if (!u) return Promise.reject(new Error("Not signed in."));
    const ref = profileDbRef(u.uid);
    if (!ref) return Promise.reject(new Error("Live sync isn't configured on this build."));
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    // A caller that omits photo/banner keeps the existing one (avoids wiping
    // a field when only the username is being changed). photoPos / bannerPos
    // are CSS object-position strings like "50% 30%" — they let the user
    // pick what part of the uploaded image stays in the visible crop.
    const clean = {
      username: String((profile && profile.username) || "").trim().slice(0, 30),
      photo: (profile && typeof profile.photo === "string")
        ? profile.photo : ((currentProfile && currentProfile.photo) || ""),
      banner: (profile && typeof profile.banner === "string")
        ? profile.banner : ((currentProfile && currentProfile.banner) || ""),
      photoPos: (profile && typeof profile.photoPos === "string")
        ? profile.photoPos.slice(0, 16)
        : ((currentProfile && currentProfile.photoPos) || ""),
      bannerPos: (profile && typeof profile.bannerPos === "string")
        ? profile.bannerPos.slice(0, 16)
        : ((currentProfile && currentProfile.bannerPos) || ""),
      bio: (profile && typeof profile.bio === "string")
        ? profile.bio.slice(0, 300) : ((currentProfile && currentProfile.bio) || "")
    };
    const prevUsername = (currentProfile && currentProfile.username) || "";
    return window.isUsernameAvailable(clean.username, u.uid).then(ok => {
      if (!ok) throw new Error("That username is already taken — pick another.");
      // .update (not .set) so admin-set fields like `tag` aren't wiped.
      return ref.update(clean);
    }).then(() => {
      // If the username changed, drop the stale public-profile mirror for
      // the OLD key first — the profiles write rule keys off
      // usernames/<key>/uid, and claimUsername is about to clear that
      // mapping for the old key (making the delete impossible afterwards).
      const newKey = usernameKey(clean.username);
      const oldKey = usernameKey(prevUsername);
      if (db && oldKey && oldKey !== newKey) {
        return db.ref("profiles/" + oldKey).set(null).catch(() => {})
          // Re-label the uid-keyed Revox row so the leaderboard shows the new
          // name (and keeps its avatar) without waiting for the next result.
          .then(() => refreshRevoxDisplayName(db, u.uid, clean.username))
          // Same for the uid-keyed public tag indexes, whose stored value is
          // the display name.
          .then(() => refreshPublicIndexNames(db, u.uid, clean.username));
      }
    }).then(() => {
      return claimUsername(u.uid, u.email || "", clean.username, prevUsername);
    }).then(() => {
      // Mirror the profile into the public `profiles/{usernameKey}` index
      // so other tabs (tournament registrant avatars, profile hover
      // cards) can show photo / banner / bio without read access to the
      // private users tree. .update — not .set — so the Developer-set
      // `tags` child stays intact.
      const key = usernameKey(clean.username);
      if (db && key) {
        return db.ref("profiles/" + key).update({
          username: clean.username,
          photo: clean.photo,
          banner: clean.banner,
          photoPos: clean.photoPos,
          bannerPos: clean.bannerPos,
          bio: clean.bio
        }).catch(() => {});
      }
    }).then(() => {
      // Regenerate the row-sized thumbnails from whatever was just saved.
      // Best-effort: a failure here leaves readers on the full-size fallback.
      return deriveProfileThumbs(clean.photo, clean.banner)
        .then(derived => writeProfileThumbs(db, u.uid, usernameKey(clean.username), derived)
          .then(() => derived))
        .catch(() => ({ thumb: "", smallBanner: "" }));
    }).then(derived => {
      // The avatar ring, written on its own and allowed to fail: if the rule
      // for `frame` isn't deployed yet, the rest of the profile still saves.
      const frameIn = profile && typeof profile.frame === "string" ? profile.frame : null;
      // A refused write is reported (frameError) instead of looking saved.
      const frameJob = (frameIn !== null && db)
        ? Promise.all([
            ref.child("frame").set(frameIn || null).then(() => true, () => false),
            db.ref("profiles/" + usernameKey(clean.username) + "/frame").set(frameIn || null).then(() => true, () => false)
          ])
        : Promise.resolve([true, true]);
      return frameJob.then(r => { derived.frameError = !(r[0] && r[1]); return derived; });
    }).then(derived => {
      const frameIn = (!derived.frameError && profile && typeof profile.frame === "string") ? profile.frame : undefined;
      currentProfile = Object.assign({}, currentProfile, clean, {
        thumb: derived.thumb, smallBanner: derived.smallBanner
      }, frameIn !== undefined ? { frame: frameIn } : {});
      // Seed the shared avatar cache so this user's own rows render without a
      // read, and drop the stale entry left behind by a rename.
      if (window.ProfileCache) {
        const oldKey = usernameKey(prevUsername);
        const newKey = usernameKey(clean.username);
        if (oldKey && oldKey !== newKey) window.ProfileCache.invalidate(oldKey);
        if (newKey) {
          window.ProfileCache.invalidate(newKey);
          window.ProfileCache.prime(newKey, {
            photo: derived.thumb || clean.photo,
            banner: derived.smallBanner || clean.banner,
            photoPos: clean.photoPos,
            bannerPos: clean.bannerPos,
            legacy: !derived.thumb && !derived.smallBanner
          });
        }
      }
      window.dispatchEvent(new Event("userprofilechange"));
      return derived.frameError ? Object.assign({}, currentProfile, { frameError: true }) : currentProfile;
    });
  };

  // Keep the cached profile in step with auth state.
  window.onAuthChange(u => {
    if (u) window.loadUserProfile();
    else { currentProfile = null; window.dispatchEvent(new Event("userprofilechange")); }
  });

  // ===== Account tab icon — mirror the profile photo onto the nav tab on
  // every page. Falls back to a neutral silhouette when there's no photo. =====
  const ACCOUNT_TAB_PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%2321262d'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%23484f58'/%3E%3Cpath d='M11 57c0-12 10-20 21-20s21 8 21 20z' fill='%23484f58'/%3E%3C/svg%3E";
  // The photo only arrives after the saved sign-in is restored and the
  // profile is read — on every page load, since this site is multi-page — so
  // the avatar used to pop in late on each tab change. The small thumbnail
  // (a few KB; the full photo can be far bigger) is remembered on the device
  // and shown at once, until the account is confirmed. The mobile bottom
  // nav (core.js) mirrors this img and reads the same key.
  const NAV_AVATAR_KEY = "xopt:navAvatar";
  let avatarAuthKnown = false;
  function rememberedAvatar() {
    try { return localStorage.getItem(NAV_AVATAR_KEY) || ""; } catch (e) { return ""; }
  }
  function paintAccountTabAvatar() {
    const img = document.getElementById("account-tab-avatar");
    const user = window.getCurrentUser();
    // Not known yet: the saved sign-in hasn't been checked, or it has and the
    // profile is still loading. Show the remembered photo meanwhile.
    if (!avatarAuthKnown || (user && !currentProfile)) {
      const saved = rememberedAvatar();
      if (img && saved) {
        img.src = saved;
        try { img.style.objectPosition = localStorage.getItem(NAV_AVATAR_KEY + "Pos") || ""; } catch (e) {}
      }
      return;
    }
    // Only show the photo while actually signed in — a signed-out session
    // always falls back to the blank silhouette, even if a stale profile is
    // still cached.
    const photo = user && currentProfile && currentProfile.photo;
    // The photo is stored uncropped; photoPos is the crop the owner chose,
    // applied as object-position wherever the photo is shown.
    const pos = (photo && currentProfile.photoPos) || "";
    if (img) {
      img.src = photo || ACCOUNT_TAB_PLACEHOLDER;
      img.style.objectPosition = pos;
    }
    const small = user && currentProfile && (currentProfile.thumb || currentProfile.photo);
    try {
      if (small && small.length < 150000) {
        localStorage.setItem(NAV_AVATAR_KEY, small);
        localStorage.setItem(NAV_AVATAR_KEY + "Pos", pos);
      } else {
        localStorage.removeItem(NAV_AVATAR_KEY);
        localStorage.removeItem(NAV_AVATAR_KEY + "Pos");
      }
    } catch (e) {}
  }
  window.addEventListener("userprofilechange", paintAccountTabAvatar);
  // Repaint on every auth change too, so signing out reverts the icon to the
  // blank silhouette immediately — not reliant on the profile-change event.
  window.onAuthChange(() => { avatarAuthKnown = true; paintAccountTabAvatar(); });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", paintAccountTabAvatar);
  } else {
    paintAccountTabAvatar();
  }

  // True when the current account carries the given admin-assigned tag.
  function hasTag(name) {
    return !!(currentProfile && currentProfile.tags &&
      currentProfile.tags.indexOf(name) >= 0);
  }

  // Badge class for a tag name, colouring it by family (Revox tags in the
  // Revox colour, Developer black-and-blue, medals in gold/silver/bronze).
  // Lives here rather than in settings.js because settings.js only loads on
  // the Account and Settings pages, while the profile card in the sidebar
  // renders on every page and needs the same colours.
  // What a tag is called on screen. The stored tag keeps its original name
  // (the database rules and everyone who already earned it depend on it);
  // only the text people see changes.
  window.profileTagLabel = function profileTagLabel(tag) {
    return String(tag || "") === "Sorcerer Supreme" ? "The Sorcerer" : String(tag || "");
  };

  window.profileTagBadgeClass = function profileTagBadgeClass(tag) {
    const lower = String(tag || "").toLowerCase();
    if (lower.indexOf("revox") >= 0) {
      return " account-tag-revox" + (lower === "revox admin" ? " account-tag-revox-admin" : "");
    }
    if (lower === "developer") return " account-tag-developer";
    if (lower === "tester") return " account-tag-tester";
    if (lower === "guest judge") return " account-tag-guest-judge";
    if (lower === "keeper") return " account-tag-keeper";
    if (lower === "head judge") return " account-tag-head-judge";
    if (lower === "judge") return " account-tag-judge";
    if (lower === "gold player") return " account-tag-gold";
    if (lower === "silver player") return " account-tag-silver";
    if (lower === "bronze player") return " account-tag-bronze";
    if (lower === "sorcerer supreme") return " account-tag-sorcerersupreme";
    if (lower === "deep sea") return " account-tag-deepsea";
    if (lower === "the valkyrie") return " account-tag-valkyrie";
    return "";
  };

  // Exposed so other scripts (e.g. the Revox ranking) can gate writes on the
  // "Revox Admin" tag instead of a separate password login.
  window.isRevoxAdmin = function isRevoxAdmin() { return hasTag("Revox Admin"); };

  // A "Revox Member" (admins count as members too) can submit their own
  // tournament result to the Revox ranking, pending Revox-Admin approval.
  window.isRevoxMember = function isRevoxMember() {
    return hasTag("Revox Member") || hasTag("Revox Admin");
  };

  // Exposed so the Tournament tab can hide the "Test" button (which bulk-adds
  // synthetic participants) from accounts that aren't on the QA team.
  window.isTester = function isTester() { return hasTag("Tester"); };

  // Exposed so the Tournament tab can gate "Create Tournament" — hosting
  // requires the "Judge" tag (set by a developer).
  // A Head Judge sits above a Judge on the same ladder, so everything gated on
  // isJudge() — Create Tournament, picking yourself to oversee a Battle Royale
  // battle — is open to them too, without needing both tags on the account.
  window.isJudge = function isJudge() {
    return hasTag("Judge") || hasTag("Head Judge");
  };

  // A "Head Judge" reviews the applications of people who have passed the
  // judge test and signs them off. Developer-assigned (Users tab on the
  // Developer page), and a Developer counts as one — so a build with no Head
  // Judge yet is not a build where nobody can be approved.
  window.isHeadJudge = function isHeadJudge() {
    return hasTag("Head Judge") || hasTag("Developer");
  };

  // A "Guest Judge" can be invited to co-host a tournament (they show up in
  // the sub-host typeahead via the shared judges index) but can NOT create
  // one — isJudge() above stays false for them.
  window.isGuestJudge = function isGuestJudge() { return hasTag("Guest Judge"); };

  // A "Keeper" handles participation fees — once invited to a tournament as a
  // co-host, they (and the host) can mark which registrants have paid.
  window.isKeeper = function isKeeper() { return hasTag("Keeper"); };

  // The signed-in account's username ("" when signed out / no profile yet).
  // Used by the tournament sub-host list to match designated co-hosts.
  window.getCurrentUsername = function getCurrentUsername() {
    return (currentProfile && currentProfile.username) || "";
  };

  // The signed-in account's profile photo data-URL ("" when none). Lets
  // other tabs paint the current user's own avatar straight from the
  // in-memory profile, with no dependency on the public profiles mirror.
  window.getCurrentUserPhoto = function getCurrentUserPhoto() {
    return (window.getCurrentUser() && currentProfile && currentProfile.photo) || "";
  };

  // A shallow copy of the signed-in account's cached profile (username,
  // photo, banner, bio, tags[]) or null. Lets other tabs render the
  // current user's own profile card without a Firebase round-trip — and
  // without depending on the public `profiles` mirror / its read rule.
  window.getCurrentProfile = function getCurrentProfile() {
    if (!window.getCurrentUser() || !currentProfile) return null;
    return {
      username: currentProfile.username || "",
      photo: currentProfile.photo || "",
      banner: currentProfile.banner || "",
      bio: currentProfile.bio || "",
      tags: Array.isArray(currentProfile.tags) ? currentProfile.tags.slice() : [],
      frame: currentProfile.frame || ""
    };
  };

  // ===== Developer area — a tab + page visible only to accounts whose
  // profile carries the "Developer" tag. Lets a developer browse every
  // registered user, search them, and assign tags. =====
  function isDeveloper() {
    return hasTag("Developer");
  }
  // Exposed so other tabs (e.g. Battle Royale) can grant Developer-tagged
  // accounts elevated abilities, the same way isJudge() gates the Judge tag.
  window.isDeveloper = isDeveloper;

  // Show / hide the Developer tab on every page based on the current account.
  // The current page's own tab (`.active`) is never hidden — hiding it would
  // make the tab you're standing on blink out while the profile loads.
  // The Developer tools are reached only through the start screen's
  // "Enter as → Admin" (Admin dashboard → Developer tools), so the menu entry
  // stays hidden everywhere — Player mode never links to it.
  function paintDeveloperTab() {
    document.querySelectorAll('.tab[data-mode="developer"]').forEach(tab => {
      tab.classList.add("hidden");
    });
  }

  // After a conditional tab (Revox / Developer) is shown or hidden, the tab
  // bar's width changes — which can scroll the *current* page's tab out of
  // view. Nudge it back so the active tab always stays visible.
  function ensureActiveTabVisible() {
    const bar = document.querySelector(".mode-tabs");
    const active = bar && bar.querySelector(".tab.active");
    if (!bar || !active) return;
    const barRect = bar.getBoundingClientRect();
    const tabRect = active.getBoundingClientRect();
    if (tabRect.left < barRect.left) {
      bar.scrollLeft -= (barRect.left - tabRect.left) + 8;
    } else if (tabRect.right > barRect.right) {
      bar.scrollLeft += (tabRect.right - barRect.right) + 8;
    }
  }

  // The Revox tab is shown to "Revox Admin" (full edit) and "Revox Member"
  // (view only) accounts. As with the Developer tab, the current page's own
  // tab is never hidden. Write access stays gated separately on "Revox Admin".
  function paintRevoxTab() {
    const show = hasTag("Revox Admin") || hasTag("Revox Member");
    document.querySelectorAll('.tab[data-mode="revox"]').forEach(tab => {
      tab.classList.toggle("hidden", !show && !tab.classList.contains("active"));
    });
  }

  // The Judge tab holds the test that GRANTS the Judge tag, so gating it on
  // holding that tag would mean only judges could become judges. It is open to
  // any signed-in account, like Achievement. The page itself still tells a
  // non-judge what they are looking at, and the tag is only ever granted by
  // passing the test.
  //
  // Same "current page's own tab is never hidden" rule as the others, so
  // someone sitting on the page while signing out does not watch it vanish
  // under them.
  // ===== "An application is waiting" =====
  //
  // A Head Judge should not have to open the tab to find out somebody is
  // waiting on them. Same shape as the Revox pending badge: a count on the
  // Judge item in the More menu, rolled into the More button's own alert so
  // the two do not overwrite each other.
  //
  // auth.js loads on every page, so the badge is app-wide — which is the
  // whole point. judge.js only loads on the Judge page and could never do it.
  let judgeQueueRef = null;

  // The nav badge AND the Judge page's own Approvals sub-tab both need this
  // number, and the page has no way to get it before that tab is first opened.
  // One writer, one event, so the two can never disagree.
  window.judgePendingCount = 0;
  function publishJudgePending(count) {
    const n = Number(count) || 0;
    const changed = window.judgePendingCount !== n;
    window.judgePendingCount = n;
    updateJudgeNavBadge(n);
    if (changed) window.dispatchEvent(new Event("judgequeuechange"));
  }

  function updateJudgeNavBadge(count) {
    document.querySelectorAll('a.tab-more-item[data-mode="judge"]').forEach(item => {
      let cnt = item.querySelector(".tab-count");
      if (count > 0) {
        if (!cnt) {
          cnt = document.createElement("span");
          cnt.className = "tab-count";
          item.appendChild(cnt);
        }
        cnt.textContent = count > 99 ? "99+" : String(count);
        cnt.setAttribute("aria-label", `${count} judge application${count === 1 ? "" : "s"} awaiting approval`);
      } else if (cnt) {
        cnt.remove();
      }
    });
    if (window.refreshMoreTabAlert) window.refreshMoreTabAlert();
  }

  // Attached only for an account that may actually read the queue — the rules
  // refuse everyone else, and an attached listener that errors would just log
  // noise on every page for every ordinary user. Re-evaluated whenever the
  // profile changes, because the tag arrives after sign-in.
  function watchJudgeApplications() {
    let db = null;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return;
    const canReview = hasTag("Head Judge") || hasTag("Developer");
    if (!canReview) {
      if (judgeQueueRef) { judgeQueueRef.off(); judgeQueueRef = null; }
      updateJudgeNavBadge(0);
      return;
    }
    if (judgeQueueRef) return;        // already listening
    judgeQueueRef = db.ref("judgeApplications");
    judgeQueueRef.on("value",
      snap => {
        const all = snap.val() || {};
        const waiting = Object.keys(all)
          .filter(k => all[k] && all[k].status === "pending").length;
        publishJudgePending(waiting);
      },
      () => publishJudgePending(0));
  }

  // ===== Month-end: which parts are meta =====
  //
  // "Meta" means a part sat in S or A on the usage tier list for the month.
  // That list is cut from play counts in bestParts/{YYYY-MM}, which only the
  // database knows — so this is the only place the answer can be worked out,
  // and data.js is a static file that ships with the site, so applying it is
  // a human edit. This tool produces exactly that edit and nothing else.
  //
  // It reuses buildTierRows rather than reimplementing the cut. The tier
  // boundaries have a rule about ties that is easy to get subtly wrong, and
  // a second copy would drift from the card people actually look at.
  const META_TIERS = ["S", "A"];

  function metaMonthKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
  }

  // Every part DATA knows about, flattened, with the array it came from so a
  // name can be reported alongside its category.
  function metaAllParts() {
    const out = [];
    if (typeof DATA === "undefined" || !DATA) return out;
    Object.keys(DATA).forEach(key => {
      const arr = DATA[key];
      if (!Array.isArray(arr)) return;
      arr.forEach(part => {
        if (part && typeof part.name === "string" && part.name) {
          out.push({ list: key, name: part.name, meta: part.meta === true });
        }
      });
    });
    return out;
  }

  function computeMetaChanges(monthKey) {
    let db = null;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return Promise.reject(new Error("Live sync isn't configured on this build."));
    if (typeof buildTierRows !== "function") {
      return Promise.reject(new Error("The tier builder isn't loaded on this page."));
    }
    return db.ref("bestParts/" + monthKey).once("value").then(snap => {
      const val = snap.val();
      if (!val) throw new Error("No play data for " + monthKey + ".");

      // S and A, per field, cut the same way the Tier List card cuts them.
      const promoted = new Set();
      const perField = [];
      Object.keys(val).forEach(field => {
        const bucket = val[field] || {};
        const ranked = Object.keys(bucket)
          .map(k => bucket[k])
          .filter(r => r && r.name)
          .map(r => ({ name: r.name, score: Number(r.count) || 0 }))
          .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
        if (!ranked.length) return;
        const rows = buildTierRows(ranked);
        const top = [];
        rows.forEach(row => {
          if (META_TIERS.indexOf(row.tier) === -1) return;
          row.parts.forEach(pt => { promoted.add(pt.name); top.push(pt.name); });
        });
        perField.push({ field, played: ranked.length, top });
      });

      // A part nobody brought all month is not in the list at all, which is
      // below F — so it is not meta either. That falls out of the rule rather
      // than being a separate decision, but it is the case that moves the
      // most flags, so it is worth saying out loud in the output.
      const parts = metaAllParts();
      const on = parts.filter(x => promoted.has(x.name) && !x.meta);
      const off = parts.filter(x => !promoted.has(x.name) && x.meta);
      const unseen = parts.filter(x => !promoted.has(x.name) && x.meta &&
        !Object.keys(val).some(f => Object.keys(val[f] || {})
          .some(k => (val[f][k] || {}).name === x.name)));
      return { monthKey, perField, on, off, unseen, total: parts.length, promoted };
    });
  }

  function renderMetaChanges(r) {
    const out = document.getElementById("developer-meta-out");
    if (!out) return;
    const changes = r.on.length + r.off.length;

    // One row per part: the array it lives in, then its name. The array is
    // what you search data.js for, so it leads.
    const rows = (items, kind) => items.length
      ? `<ul class="dm-list">${items.map(x =>
          `<li class="dm-row"><span class="dm-where">${escapeHtml(x.list)}</span>` +
          `<span class="dm-name">${escapeHtml(x.name)}</span></li>`).join("")}</ul>`
      : `<p class="dm-empty">Nothing to ${kind}.</p>`;

    out.innerHTML = `
      <div class="dm-head">
        <div class="dm-head-left">
          <span class="dm-month">${escapeHtml(r.monthKey)}</span>
          <span class="dm-sub">${r.total} parts checked · ${changes} to change</span>
        </div>
        ${changes ? `<button type="button" class="dm-copy" id="developer-meta-copy">Copy</button>` : ""}
      </div>

      <div class="dm-fields">
        ${r.perField.map(f => `<span class="dm-field" title="${escapeHtml(f.field)}: ${f.top.length} of ${f.played} played are S or A">
          <span class="dm-field-name">${escapeHtml(f.field)}</span>
          <span class="dm-field-n">${f.top.length}/${f.played}</span>
        </span>`).join("")}
      </div>

      <div class="dm-cols">
        <section class="dm-col is-on">
          <h4 class="dm-col-h">Turn on <span class="dm-count">${r.on.length}</span></h4>
          ${rows(r.on, "add")}
        </section>
        <section class="dm-col is-off">
          <h4 class="dm-col-h">Turn off <span class="dm-count">${r.off.length}</span></h4>
          ${rows(r.off, "remove")}
        </section>
      </div>

      ${r.unseen.length ? `<p class="dm-note">${r.unseen.length} of those to turn off were not brought at all
        this month — below F rather than in B—D.</p>` : ""}
      ${changes ? `<div class="dm-how">
        <strong>Where this goes:</strong> <code>docs/data.js</code> &mdash; each part is one object in the
        array named on the left, with a <code>meta:</code> flag on it. Use the box below to make that edit
        for you: it hands back the whole file with these ${changes} flags changed and nothing else touched,
        which you commit in place of the current one. Copy gives you the two lists as plain text if you
        would rather edit by hand &mdash; if you do, note that eight parts are written across several
        lines with a <code>modes:</code> array, and theirs sits on a line of its own after it.
      </div>` : `<p class="dm-note">Every flag already matches. Nothing to do.</p>`}`;

    // The button is rebuilt with the result, so it is wired here rather than
    // once at startup.
    const copyBtn = document.getElementById("developer-meta-copy");
    if (!copyBtn) return;
    const text =
      "meta: true" + String.fromCharCode(10) +
      (r.on.map(x => "  " + x.list + " / " + x.name).join(String.fromCharCode(10)) || "  (none)") +
      String.fromCharCode(10, 10) + "meta: false" + String.fromCharCode(10) +
      (r.off.map(x => "  " + x.list + " / " + x.name).join(String.fromCharCode(10)) || "  (none)");
    // Fill the apply box too, so the copy/paste round-trip is optional.
    const pasteBox = document.getElementById("developer-meta-paste");
    if (pasteBox && !pasteBox.value.trim()) pasteBox.value = text;

    copyBtn.addEventListener("click", () => {
      if (!navigator.clipboard || !navigator.clipboard.writeText) return;
      navigator.clipboard.writeText(text).then(() => {
        copyBtn.textContent = "Copied";
        copyBtn.classList.add("is-done");
        setTimeout(() => {
          copyBtn.textContent = "Copy";
          copyBtn.classList.remove("is-done");
        }, 1500);
      }).catch(() => {});
    });
  }

  // ===== Turning the list into an updated data.js =====
  //
  // The browser cannot write a file that ships with the site, so the next
  // best thing is to do the edit here and hand the result over. The page
  // fetches its OWN data.js and patches the text, rather than re-serialising
  // the parsed DATA object: that would throw away the comments, the key
  // order and the formatting, and turn a 50-line diff into a whole-file one.
  //
  // Two traps, both of which bit a hand-written pass at this:
  //
  //   * names repeat across arrays. "Wolf" is a lock chip while "Silver
  //     Wolf" is a blade; "Flat" is a bit and so is "Low Flat". Every lookup
  //     is scoped to its own array and must match exactly once.
  //   * eight parts are written across several lines around a nested
  //     `modes: [...]`, with their meta on a line of its own after it. So
  //     this matches braces and edits whole objects, never lines.
  //
  // Anything it cannot place with certainty is REPORTED, never skipped.

  // "  lockChips / Wolf" under a "meta: true" heading.
  function parseMetaList(text) {
    const want = [];          // { list, name, meta }
    const bad = [];
    let flag = null;
    String(text || "").split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line) return;
      const head = /^meta:\s*(true|false)$/i.exec(line);
      if (head) { flag = head[1].toLowerCase() === "true"; return; }
      if (/^\(none\)$/i.test(line)) return;
      const row = /^([A-Za-z]+)\s*\/\s*(.+)$/.exec(line);
      if (!row || flag === null) { bad.push("line " + (i + 1) + ": " + line); return; }
      want.push({ list: row[1], name: row[2].trim(), meta: flag });
    });
    return { want, bad };
  }

  // The { ... } for one part inside one array, braces matched so a nested
  // modes array cannot end it early.
  function metaObjectSpan(src, arr, name) {
    const head = new RegExp("^  " + arr + ": \\[", "m").exec(src);
    if (!head) return { error: "no array called " + arr };
    const nextArr = /^  [A-Za-z]+: \[/m.exec(src.slice(head.index + head[0].length));
    const end = nextArr ? head.index + head[0].length + nextArr.index : src.length;

    const needle = 'name: "' + name + '"';
    const hits = [];
    let from = head.index;
    for (;;) {
      const at = src.indexOf(needle, from);
      if (at === -1 || at >= end) break;
      // `codename: "..."` ends with `name: "..."`, and so does `modeName`
      // once case is ignored. Only count a hit that starts the key.
      if (!/[A-Za-z]/.test(src[at - 1] || "")) hits.push(at);
      from = at + needle.length;
    }
    if (hits.length !== 1) {
      return { error: arr + " / " + name + ": matched " + hits.length + " entries" };
    }

    let depth = 0, i = hits[0];
    for (; i >= 0; i--) {
      const c = src[i];
      if (c === "}") depth++;
      else if (c === "{") { if (!depth) break; depth--; }
    }
    if (i < 0) return { error: arr + " / " + name + ": no opening brace" };
    depth = 0;
    let j = i;
    for (; j < end; j++) {
      const c = src[j];
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (!depth) break; }
    }
    if (depth !== 0) return { error: arr + " / " + name + ": unbalanced braces" };
    return { start: i, end: j + 1 };
  }

  function applyMetaToSource(src, want) {
    const errors = [];
    const edits = [];
    const seen = [];
    want.forEach(w => {
      const span = metaObjectSpan(src, w.list, w.name);
      if (span.error) { errors.push(span.error); return; }
      seen.push(span);
      const obj = src.slice(span.start, span.end);
      const target = w.meta ? "meta: true" : "meta: false";
      const other = w.meta ? "meta: false" : "meta: true";
      let next;
      if (obj.indexOf(target) !== -1) {
        next = obj;                                   // already right
      } else if (obj.indexOf(other) !== -1) {
        next = obj.replace(other, target);
      } else {
        // The file's convention: meta follows codename.
        const cn = /codename: "[^"]*"/.exec(obj);
        if (!cn) { errors.push(w.list + " / " + w.name + ": no codename to anchor on"); return; }
        next = obj.slice(0, cn.index + cn[0].length) + ", " + target + obj.slice(cn.index + cn[0].length);
      }
      if (next !== obj) edits.push({ start: span.start, end: span.end, text: next });
    });

    // Two entries landing on the same object means the list contradicts
    // itself; applying either would be a guess. This checks every part that
    // RESOLVED, not every part that produced an edit: if the flag already
    // matches one of the two entries, only the other becomes an edit, and a
    // check over the edits alone would see nothing wrong and take it.
    const order = seen.slice().sort((a, b) => a.start - b.start);
    for (let k = 1; k < order.length; k++) {
      if (order[k].start < order[k - 1].end) {
        errors.push("two entries name the same part");
        break;
      }
    }
    const sorted = edits.slice().sort((a, b) => a.start - b.start);
    let out = src;
    sorted.slice().reverse().forEach(e => {
      out = out.slice(0, e.start) + e.text + out.slice(e.end);
    });
    return { out, changed: edits.length, errors };
  }

  function initDeveloperMetaApply() {
    const box = document.getElementById("developer-meta-paste");
    const btn = document.getElementById("developer-meta-build");
    const status = document.getElementById("developer-meta-status");
    if (!box || !btn) return;
    const say = (msg, kind) => {
      if (!status) return;
      status.textContent = msg;
      status.className = "dm-apply-status" + (kind ? " is-" + kind : "");
    };
    btn.addEventListener("click", () => {
      const parsed = parseMetaList(box.value);
      if (parsed.bad.length) {
        say("Could not read: " + parsed.bad[0], "err");
        return;
      }
      if (!parsed.want.length) { say("Nothing to apply.", "err"); return; }
      say("Reading data.js\u2026");
      // Cache-busted: a stale copy would be patched and handed back as if it
      // were current, quietly reverting whatever changed since.
      fetch("data.js?meta=" + Date.now())
        .then(res => { if (!res.ok) throw new Error("data.js came back " + res.status); return res.text(); })
        .then(src => {
          const r = applyMetaToSource(src, parsed.want);
          if (r.errors.length) {
            say(r.errors.length + " could not be placed: " + r.errors[0], "err");
            return;
          }
          const blob = new Blob([r.out], { type: "text/javascript" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "data.js";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          const same = parsed.want.length - r.changed;
          say(r.changed + " changed" + (same ? ", " + same + " already correct" : "") +
              " \u2014 data.js downloaded.", "ok");
        })
        .catch(e => say((e && e.message) || String(e), "err"));
    });
  }

  function initDeveloperMetaTool() {
    const runBtn = document.getElementById("developer-meta-run");
    const monthEl = document.getElementById("developer-meta-month");
    const out = document.getElementById("developer-meta-out");
    if (!runBtn || !monthEl) return;
    // Defaults to the month just gone, since this is a month-END job and is
    // most often run once the new one has started.
    const now = new Date();
    monthEl.value = metaMonthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    runBtn.addEventListener("click", () => {
      const key = monthEl.value || metaMonthKey();
      if (out) out.innerHTML = `<p class="dm-note">Reading ${escapeHtml(key)}\u2026</p>`;
      computeMetaChanges(key)
        .then(renderMetaChanges)
        .catch(e => {
          if (out) out.innerHTML = `<p class="dm-error">${escapeHtml((e && e.message) || String(e))}</p>`;
        });
    });
  }

  function paintJudgeTab() {
    watchJudgeApplications();
    initDeveloperMetaTool();
    initDeveloperMetaApply();
    const show = !!currentProfile;
    document.querySelectorAll('.tab[data-mode="judge"]').forEach(tab => {
      tab.classList.toggle("hidden", !show && !tab.classList.contains("active"));
    });
  }

  // The Organizer page (the players who have joined your tournaments) is for
  // the accounts that can run one: Judge, Head Judge, and Developer.
  // It is entered only from the start screen's "Enter as → Organizer", so its
  // menu entry stays hidden everywhere (Player mode never links to it).
  function paintOrganizerTab() {
    document.querySelectorAll('.tab[data-mode="organizer"]').forEach(tab => {
      tab.classList.add("hidden");
    });
  }

  // The Achievement tab is visible to any signed-in account (no tag gate —
  // anyone with a profile can see their own achievements). Same "current
  // page's own tab is never hidden" rule applies so a signed-out user
  // already on the page doesn't watch the tab blink out.
  function paintAchievementTab() {
    const show = !!currentProfile;
    document.querySelectorAll('.tab[data-mode="achievement"]').forEach(tab => {
      tab.classList.toggle("hidden", !show && !tab.classList.contains("active"));
    });
  }

  // The Battle Royale tab is for signed-in accounts only — guests have no
  // points balance and can't be challenged or register, so the tab is hidden
  // for them. Same "current page's own tab is never hidden" rule applies.
  function paintBattleRoyaleTab() {
    const show = !!currentProfile;
    document.querySelectorAll('.tab[data-mode="battleroyale"]').forEach(tab => {
      tab.classList.toggle("hidden", !show && !tab.classList.contains("active"));
    });
  }

  // The Friends tab (add friends + DM) is signed-in only, same as Battle Royale.
  function paintFriendsTab() {
    const show = !!currentProfile;
    document.querySelectorAll('.tab[data-mode="friends"]').forEach(tab => {
      tab.classList.toggle("hidden", !show && !tab.classList.contains("active"));
    });
  }

  // ===== Sidebar profile card =====
  // The summary card parked in the empty gutter left of the page column on
  // wide desktop. Read-only by design — editing still happens on the Account
  // page. CSS keeps it out of the layout entirely below its breakpoint, so
  // narrow screens never pay for it.
  const SIDE_BANNER_PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110'%3E%3Crect width='400' height='110' fill='%2321262d'/%3E%3C/svg%3E";

  // Mirrors loadAccountWinRate in settings.js: /winRates/{usernameKey} keyed
  // by sanitised lowercase username, hidden entirely when there's no record.
  function paintSideProfileWinRate(username) {
    const el = document.getElementById("side-profile-winrate");
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
    if (!username) return;
    const fb = (typeof firebase !== "undefined" && firebase.database) ? firebase.database() : null;
    if (!fb) return;
    const key = String(username).trim().toLowerCase().replace(/[.#$/\[\]]/g, "_");
    if (!key) return;
    fb.ref("winRates/" + key).once("value").then(snap => {
      const v = snap.val();
      const wins = (v && v.wins) || 0;
      const losses = (v && v.losses) || 0;
      const ties = (v && v.ties) || 0;
      const total = wins + losses + ties;
      if (total === 0) return;                    // never scored → stay hidden
      const pct = Math.round((wins / total) * 100);
      const tieBit = ties > 0 ? ` · ${ties}T` : "";
      // Same line, same source as the Profile tab — the two cards show the
      // same person and would look broken disagreeing.
      const chip = (typeof window.brTierChipHtml === "function")
        ? window.brTierChipHtml(v) : "";
      el.innerHTML =
        `Win rate ${pct}% — ${wins}W / ${losses}L${tieBit}` + (chip ? " " + chip : "");
      el.classList.remove("hidden");
    }).catch(() => { /* read failed → stay hidden */ });
  }

  function paintSideProfile() {
    const card = document.getElementById("side-profile");
    if (!card) return;
    // Only trust the cached profile while actually signed in, matching
    // paintAccountTabAvatar — a stale profile must not survive a sign-out.
    const signedIn = !!(window.getCurrentUser() && currentProfile);
    const p = signedIn ? currentProfile : null;

    card.classList.toggle("side-profile-guest", !signedIn);
    const identity = document.getElementById("side-profile-identity");
    const guest = document.getElementById("side-profile-signedout");
    if (identity) identity.classList.toggle("hidden", !signedIn);
    if (guest) guest.classList.toggle("hidden", signedIn);

    const photo = document.getElementById("side-profile-photo");
    if (photo) {
      photo.src = (p && p.photo) || ACCOUNT_TAB_PLACEHOLDER;
      if (window.AvatarFrame) window.AvatarFrame.apply(photo, window.AvatarFrame.slug(window.getCurrentProfile && window.getCurrentProfile()));
      photo.style.objectPosition = (p && p.photoPos) || "50% 50%";
    }
    const banner = document.getElementById("side-profile-banner");
    if (banner) {
      banner.src = (p && p.banner) || SIDE_BANNER_PLACEHOLDER;
      banner.style.objectPosition = (p && p.bannerPos) || "50% 50%";
    }

    const name = document.getElementById("side-profile-name");
    if (name) name.textContent = (p && p.username) || "";

    const bio = document.getElementById("side-profile-bio");
    if (bio) {
      const text = (p && p.bio) || "";
      bio.textContent = text;
      bio.classList.toggle("hidden", !text);
    }

    const tagsEl = document.getElementById("side-profile-tags");
    if (tagsEl) {
      const tags = ((p && p.tags) || []).slice();
      // Lead with the live medal tag when this account is in the ranking's
      // top 3, same order the Account page uses.
      const medal = (typeof window.medalTagForName === "function")
        ? window.medalTagForName((p && p.username) || "")
        : "";
      const all = medal ? [medal].concat(tags) : tags;
      tagsEl.textContent = "";
      all.forEach(t => {
        const s = document.createElement("span");
        s.className = "account-tag" + (window.profileTagBadgeClass ? window.profileTagBadgeClass(t) : "");
        s.textContent = window.profileTagLabel ? window.profileTagLabel(t) : t;
        tagsEl.appendChild(s);
      });
      tagsEl.classList.toggle("hidden", !all.length);
    }

    paintSideProfileWinRate(p && p.username);
  }

  function initSideProfile() {
    const btn = document.getElementById("side-profile-signin");
    if (btn) {
      btn.addEventListener("click", () => {
        // Every page carries the sign-in modal except Achievement — fall back
        // to the Account page there rather than failing silently. `base href`
        // is "../", so this resolves from any page.
        if (document.getElementById("signin-popup") && typeof window.showSignInPopup === "function") {
          window.showSignInPopup({}).catch(() => {});
        } else {
          window.location.href = "account/";
        }
      });
    }
    paintSideProfile();
  }

  window.addEventListener("userprofilechange", paintSideProfile);
  window.onAuthChange(() => paintSideProfile());
  // The medal cache resolves separately from the profile, so refresh once it
  // lands or a top-3 account's medal badge would never appear.
  window.addEventListener("rankingmedalschange", paintSideProfile);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSideProfile);
  } else {
    initSideProfile();
  }

  // Achievement theme — Sorcerer Supreme, gated on the matching achievement
  // tag (awarded at 100 wins, see tournament.js + js/achievements.js). The
  // theme-menu entry is shown only while the tag is held; if the account
  // loses the tag while the theme is active, it falls back to Dark.
  const ACHIEVEMENT_THEME_TAGS = {
    sorcerersupreme: "Sorcerer Supreme", // the stored tag name (shown as "The Sorcerer")
    deepsea: "Deep Sea",
    valkyrie: "The Valkyrie"
  };
  // Becomes true after Firebase reports the first auth state — lets the
  // achievement gate tell a confirmed "signed out" from "auth not resolved
  // yet". Without this, the gate would fire on DOMContentLoaded with
  // currentProfile still null and wrongly demote any active achievement
  // theme to Dark before the user's tags have actually been read.
  let achievementGateAuthReady = false;
  function applyAchievementThemeGate() {
    // Developer override — accounts tagged "Developer" can preview any
    // theme without holding the matching achievement tag. Every gated
    // option is shown and the demote-on-revoke path is skipped.
    const devOverride = isDeveloper();
    const unlocked = {};
    Object.keys(ACHIEVEMENT_THEME_TAGS).forEach(v => {
      unlocked[v] = devOverride || hasTag(ACHIEVEMENT_THEME_TAGS[v]);
      document.querySelectorAll(
        '#setting-theme .setting-dropdown-option[data-value="' + v + '"]'
      ).forEach(opt => opt.classList.toggle("hidden", !unlocked[v]));
    });
    if (devOverride) return;
    // Demoting an active achievement theme is only safe once we KNOW the
    // user's tags. Three things must be settled — otherwise a fresh page
    // load would wrongly demote a legitimate achievement theme before the
    // profile has loaded from Firebase:
    //   1. Firebase has reported the initial auth state (achievementGateAuthReady),
    //   2. if signed in, the profile (username + tags) has actually loaded.
    if (!achievementGateAuthReady) return;
    const signedIn = !!(window.getCurrentUser && window.getCurrentUser());
    if (signedIn && (!currentProfile || !currentProfile.username)) return;

    let stored = null;
    try { stored = localStorage.getItem("theme"); } catch (e) {}
    if (stored && Object.prototype.hasOwnProperty.call(unlocked, stored) && !unlocked[stored]) {
      const theme = window.themeSetting;
      if (theme && theme.set) theme.set("dark");
      else {
        document.body.classList.remove(stored + "-mode");
        try { localStorage.setItem("theme", "dark"); } catch (e) {}
      }
    }
  }

  // The Revox theme is for Revox club accounts — "Revox Admin" and "Revox
  // Member". It's applied automatically the FIRST time an account gains
  // Revox access (club-identity default), after which the user is free to
  // pick any other theme and have it stick. For non-Revox accounts the
  // "Revox" entry in the Settings theme menu is hidden and any lingering
  // "revox" selection falls back to Dark.
  function applyRevoxThemeGate() {
    // Developer override — Developers can preview the Revox theme without
    // holding a Revox Admin / Member tag. The option stays visible and the
    // demote-to-Dark path is skipped. Seeding (the one-time "first sign-in
    // → Revox theme" default) is intentionally NOT triggered for Developers
    // since they don't have a Revox identity.
    const devOverride = isDeveloper();
    const isRevoxUser = hasTag("Revox Admin") || hasTag("Revox Member");

    // Show / hide the Revox entry in the theme menu on every page.
    document.querySelectorAll(
      '#setting-theme .setting-dropdown-option[data-value="revox"]'
    ).forEach(opt => opt.classList.toggle("hidden", !(isRevoxUser || devOverride)));

    if (devOverride) return;

    const theme = window.themeSetting;
    let stored = null, seeded = null;
    try {
      stored = localStorage.getItem("theme");
      seeded = localStorage.getItem("revoxThemeSeeded");
    } catch (e) {}

    if (isRevoxUser) {
      // Seed the Revox theme just once per device. After this the gate
      // never forces it again, so switching to another theme sticks.
      if (!seeded) {
        if (stored !== "revox" && theme && theme.set) theme.set("revox");
        try { localStorage.setItem("revoxThemeSeeded", "1"); } catch (e) {}
      }
    } else {
      // Not a Revox account (any more) — clear the seed flag so a future
      // re-grant re-seeds, and drop the restricted theme if it's active.
      try { localStorage.removeItem("revoxThemeSeeded"); } catch (e) {}
      if (stored === "revox") {
        if (theme && theme.set) theme.set("dark");
        else {
          document.body.classList.remove("revox-mode");
          try { localStorage.setItem("theme", "dark"); } catch (e) {}
        }
      }
    }
  }

  // True once Firebase has reported the initial auth state — lets the
  // medal gate tell a confirmed "signed out" from "auth not resolved yet".
  let medalGateAuthReady = false;

  // Medal themes — "gold" / "silver" / "bronze" — are reward themes unlocked
  // while the account holds the matching ranking medal tag (Gold / Silver /
  // Bronze Player). The matching theme-menu entry is shown only while the
  // medal is held; if the account loses the medal (drops out of the
  // ranking's top 3) and its medal theme is active, it falls back to Dark.
  // The medal status comes from tournament.js's live ranking cache.
  function applyMedalThemeGate() {
    // Developer override — Developers see all three medal options in the
    // menu and never get demoted off one, regardless of ranking standing.
    const devOverride = isDeveloper();
    const uname = (window.getCurrentUsername && window.getCurrentUsername()) || "";
    const medal = (typeof window.medalTagForName === "function")
      ? window.medalTagForName(uname) : "";
    const unlocked = medal === "Gold Player" ? "gold"
      : medal === "Silver Player" ? "silver"
      : medal === "Bronze Player" ? "bronze" : "";

    // Show only the unlocked medal theme in the menu; hide the others.
    // (Developer override shows all three.)
    ["gold", "silver", "bronze"].forEach(v => {
      document.querySelectorAll(
        '#setting-theme .setting-dropdown-option[data-value="' + v + '"]'
      ).forEach(opt => opt.classList.toggle("hidden", !devOverride && v !== unlocked));
    });

    if (devOverride) return;

    // Revoking an active medal theme is only safe once we KNOW the real
    // medal status. That needs three things settled — otherwise a slow
    // profile load on a fresh page would wrongly demote a legitimate
    // medal theme before the standing is known:
    //   1. the ranking has loaded (rankingMedalsReady),
    //   2. Firebase has reported the initial auth state (medalGateAuthReady),
    //   3. if signed in, the profile (username) has actually loaded.
    if (window.rankingMedalsReady !== true) return;
    if (!medalGateAuthReady) return;
    const signedIn = !!(window.getCurrentUser && window.getCurrentUser());
    if (signedIn && !uname) return; // profile still loading — medal unknown

    let stored = null;
    try { stored = localStorage.getItem("theme"); } catch (e) {}
    if ((stored === "gold" || stored === "silver" || stored === "bronze") && stored !== unlocked) {
      const theme = window.themeSetting;
      if (theme && theme.set) theme.set("dark");
      else {
        document.body.classList.remove("gold-mode", "silver-mode", "bronze-mode");
        try { localStorage.setItem("theme", "dark"); } catch (e) {}
      }
    }
  }
  // The ranking cache loads / changes asynchronously — re-run the gate when
  // it does, so a medal won/lost flips the theme menu (and revokes a stale
  // medal theme) without needing a reload.
  window.addEventListener("rankingmedalschange", applyMedalThemeGate);
  // Mark auth resolved on the first auth callback, then re-run the gate so
  // a confirmed sign-out (or completed sign-in) is acted on.
  window.onAuthChange(() => {
    medalGateAuthReady = true;
    achievementGateAuthReady = true;
    applyMedalThemeGate();
    applyAchievementThemeGate();
  });

  function devEscHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let developerUsers = [];

  // Backfill `thumb` / `smallBanner` for every account that has images but no
  // derivatives yet. A Developer is the only role the rules let write another
  // account's record, so this tab is the only place a dormant account — one
  // whose owner hasn't signed in since thumbnails were introduced — can be
  // healed. Until it is, every list row showing that member still pays for
  // their full-size photo and banner.
  //
  // Sequential on purpose: a canvas resize per account, run all at once across
  // a large member list, would lock the page up.
  function sweepMissingThumbs(db, users, setStatus) {
    if (!db || !window.ProfileCache || !Array.isArray(users)) return Promise.resolve(0);
    const todo = users.filter(u =>
      u && u.uid && ((u._photo && !u._thumb) || (u._banner && !u._smallBanner)));
    if (!todo.length) return Promise.resolve(0);
    let done = 0;
    const step = (i) => {
      if (i >= todo.length) {
        if (setStatus) setStatus(done ? ("Generated thumbnails for " + done + " account(s).") : "");
        return Promise.resolve(done);
      }
      const u = todo[i];
      if (setStatus) setStatus("Generating thumbnails… " + (i + 1) + "/" + todo.length);
      const needThumb = !!u._photo && !u._thumb;
      const needBanner = !!u._banner && !u._smallBanner;
      return deriveProfileThumbs(needThumb ? u._photo : "", needBanner ? u._banner : "")
        .then(derived => {
          const patch = {
            thumb: needThumb ? derived.thumb : (u._thumb || ""),
            smallBanner: needBanner ? derived.smallBanner : (u._smallBanner || "")
          };
          if (!patch.thumb && !patch.smallBanner) return null;
          // Mutated in place so the profiles backfill in the same pass, and
          // any later re-render, see the new values.
          u._thumb = patch.thumb;
          u._smallBanner = patch.smallBanner;
          done++;
          if (window.ProfileCache) window.ProfileCache.invalidate(usernameKey(u.username));
          return writeProfileThumbs(db, u.uid, usernameKey(u.username), patch);
        })
        .catch(() => null)
        .then(() => step(i + 1));
    };
    return step(0);
  }

  // Load every registered user from the usernames index, plus each user's
  // current tags, into developerUsers.
  function loadDeveloperUsers() {
    const listEl = document.getElementById("developer-user-list");
    const countEl = document.getElementById("developer-count");
    const statusEl = document.getElementById("developer-status");
    if (!listEl) return;
    const setStatus = (m) => { if (statusEl) statusEl.textContent = m || ""; };
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) { setStatus("Live sync isn't configured on this build."); return; }
    setStatus("Loading users…");
    db.ref("usernames").once("value").then(snap => {
      const val = snap.val() || {};
      developerUsers = Object.keys(val).map(k => ({
        uid: (val[k] && val[k].uid) || "",
        email: (val[k] && val[k].email) || "",
        username: (val[k] && val[k].username) || k,
        tags: []
      })).filter(u => u.uid);
      developerUsers.sort((a, b) => a.username.localeCompare(b.username));
      if (countEl) countEl.textContent = "Registered users: " + developerUsers.length;
      // Pull each user's full record (the Developer read rule covers users/*).
      // This is the single most expensive read in the app — every account's
      // photo AND banner — but it's Developer-only, manual, and it's what lets
      // the thumbnail backfill below heal accounts whose owners haven't signed
      // in since thumbnails were introduced. One sweep makes every public list
      // cheap for everyone.
      return Promise.all(developerUsers.map(u =>
        db.ref("users/" + u.uid).once("value")
          .then(s => s.val() || {})
          .catch(() => ({}))
      ));
    }).then(userRecords => {
      (developerUsers || []).forEach((u, i) => {
        const rec = (userRecords && userRecords[i]) || {};
        const m = rec.tags || {};
        u.tags = Object.keys(m).filter(t => m[t]);
        u._photo = (typeof rec.photo === "string") ? rec.photo : "";
        u._banner = (typeof rec.banner === "string") ? rec.banner : "";
        u._bio = (typeof rec.bio === "string") ? rec.bio : "";
        u._thumb = (typeof rec.thumb === "string") ? rec.thumb : "";
        u._smallBanner = (typeof rec.smallBanner === "string") ? rec.smallBanner : "";
      });
      // Generate the missing row-sized thumbnails for every account that has
      // images but no derivatives yet. Runs one at a time so a large member
      // list doesn't lock up the page on canvas work, and reports progress.
      sweepMissingThumbs(db, developerUsers, setStatus);
      // Sync every public tag-index node (judges, revoxAccounts, …) with
      // whatever the users tree says — each visit by a Developer brings
      // the indexes back in line (covers users whose tags predate any
      // particular index's introduction). Firebase only writes the diff.
      const indexPatches = {};
      allPublicIndexNodes().forEach(node => { indexPatches[node] = {}; });
      (developerUsers || []).forEach(u => {
        if (!u.username) return;
        const coveredIndexes = new Set(publicIndexesForTagList(u.tags));
        Object.keys(indexPatches).forEach(node => {
          // Each node is keyed its own way — uid for revoxAccounts,
          // usernameKey for the rest.
          const key = publicIndexKeyFor(node, u.uid, u.username);
          if (!key) return;
          indexPatches[node][key] = coveredIndexes.has(node) ? u.username : null;
        });
      });
      // `developerUsers` comes from the full `usernames` node, so any index
      // key it doesn't account for belongs to no live account — a username
      // key abandoned by a rename, which nothing else ever clears. Prune
      // those. Guarded on a non-empty user list: pruning against a failed or
      // partial read would wipe the whole index.
      if ((developerUsers || []).length) {
        Object.keys(indexPatches).forEach(node => {
          const patch = indexPatches[node];
          db.ref(node).once("value").then(snap => {
            Object.keys(snap.val() || {}).forEach(k => {
              if (!Object.prototype.hasOwnProperty.call(patch, k)) patch[k] = null;
            });
          }).catch(() => { /* couldn't read — patch without pruning */ })
            .then(() => {
              if (Object.keys(patch).length) db.ref(node).update(patch).catch(() => {});
            });
        });
      }
      // Backfill the public `profiles` index with each user's username,
      // tag set, photo, banner and bio — so hover cards, registrant
      // avatars and ranking-row banners resolve for accounts that predate
      // the profiles index, without every member having to re-save.
      (developerUsers || []).forEach(u => {
        if (!u.username) return;
        const key = usernameKey(u.username);
        if (!key) return;
        const tagMap = {};
        (u.tags || []).forEach(t => { if (t) tagMap[t] = true; });
        const patch = {
          username: u.username,
          photo: u._photo || "",
          banner: u._banner || "",
          bio: u._bio || "",
          tags: Object.keys(tagMap).length ? tagMap : null
        };
        // Only publish derivatives that actually exist. Writing "" here would
        // race sweepMissingThumbs (running concurrently) and could blank a
        // thumbnail it had just generated.
        if (u._thumb) patch.thumb = u._thumb;
        if (u._smallBanner) patch.smallBanner = u._smallBanner;
        db.ref("profiles/" + key).update(patch).catch(() => {});
      });
      setStatus("");
      const search = document.getElementById("developer-search");
      renderDeveloperList(search ? search.value : "");
    }).catch(() => {
      setStatus("Couldn't load users — make sure the Developer read rule is published.");
    });
  }

  // Render the (optionally filtered) user list — each row shows the user's
  // current tags (each removable) plus an Add tag button.
  function renderDeveloperList(filter) {
    const listEl = document.getElementById("developer-user-list");
    if (!listEl) return;
    const q = String(filter || "").trim().toLowerCase();
    const rows = developerUsers.filter(u =>
      !q || u.username.toLowerCase().indexOf(q) >= 0 || u.email.toLowerCase().indexOf(q) >= 0
    );
    if (!rows.length) {
      listEl.innerHTML = '<p class="swiss-rooms-empty">' +
        (developerUsers.length ? "No users match that search." : "No registered users yet.") +
        '</p>';
      return;
    }
    listEl.innerHTML = rows.map(u => {
      const tagsHtml = (u.tags || []).map(t =>
        '<span class="developer-tag-chip">' + devEscHtml(t) +
          '<button type="button" class="developer-tag-remove" data-tag="' + devEscHtml(t) +
          '" title="Remove tag" aria-label="Remove ' + devEscHtml(t) + ' tag">&times;</button>' +
        '</span>'
      ).join("");
      return '<div class="developer-user-row" data-uid="' + devEscHtml(u.uid) +
          '" data-username="' + devEscHtml(u.username) + '">' +
          '<div class="developer-user-info">' +
            '<span class="developer-user-name developer-name-link">' + devEscHtml(u.username) + '</span>' +
            '<span class="developer-user-email">' + devEscHtml(u.email) + '</span>' +
            (tagsHtml ? '<div class="developer-user-tags">' + tagsHtml + '</div>' : '') +
          '</div>' +
          '<button type="button" class="btn btn-sm developer-tag-btn">Add tag</button>' +
        '</div>';
    }).join("");
    listEl.querySelectorAll(".developer-tag-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const row = btn.closest(".developer-user-row");
        if (row) addDeveloperTag(row.dataset.uid, row.dataset.username);
      });
    });
    listEl.querySelectorAll(".developer-tag-remove").forEach(btn => {
      btn.addEventListener("click", () => {
        const row = btn.closest(".developer-user-row");
        if (row) removeDeveloperTag(row.dataset.uid, btn.dataset.tag, row.dataset.username);
      });
    });
    // Hover or click a username to open that account's profile. The profile
    // dropdown + helpers live in tournament.js (loaded on every page).
    listEl.querySelectorAll(".developer-user-row").forEach(row => {
      const nameEl = row.querySelector(".developer-user-name");
      const uname = row.dataset.username || "";
      if (!nameEl || !uname) return;
      const show = () => {
        if (typeof window.showProfileByUsername === "function") {
          window.showProfileByUsername(uname, nameEl);
        }
      };
      nameEl.addEventListener("click", show);
      nameEl.addEventListener("mouseenter", show);
      nameEl.addEventListener("mouseleave", () => {
        if (typeof window.scheduleProfileDropdownHide === "function") {
          window.scheduleProfileDropdownHide();
        }
      });
    });
  }

  // Add a tag to one user — appends to their users/{uid}/tags map without
  // disturbing the tags they already have. For tags in PUBLIC_TAG_INDEXES
  // we also mirror the assignment into the corresponding public index node
  // (e.g. Judge → `judges/{usernameKey}`, Revox Member / Admin →
  // `revoxAccounts/{uid}`) so other tabs can list those users without
  // needing read access to the whole users tree. publicIndexKeyFor picks
  // the right key shape per node.
  function addDeveloperTag(uid, username) {
    if (!uid) return;
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return;
    const userRef = db.ref("users/" + uid);
    userRef.once("value").then(snap => {
      const v = snap.val() || {};
      const existing = Object.keys(v.tags || {}).filter(k => (v.tags || {})[k]);
      if (v.tag && existing.indexOf(v.tag) < 0) existing.push(v.tag); // legacy
      const have = existing.length ? "Current tags: " + existing.join(", ") + "\n\n" : "";
      const next = prompt(have + 'Add a tag for "' + username + '":', "");
      if (next === null) return null; // cancelled
      const tag = String(next).trim().replace(/[.#$/\[\]]/g, "").slice(0, 30);
      if (!tag) return null;
      return userRef.child("tags").child(tag).set(true).then(() => tag);
    }).then(tag => {
      if (!tag) return;
      publicIndexesForTag(tag).forEach(node => {
        const key = publicIndexKeyFor(node, uid, username);
        if (!key) return;
        db.ref(node + "/" + key).set(username || "").catch(() => {});
      });
      alert('Added the "' + tag + '" tag to ' + username + '.');
      loadDeveloperUsers();
    }).catch(e => {
      alert("Couldn't add the tag: " + ((e && e.message) || e));
    });
  }

  // Remove a tag from one user — clears it from the users/{uid}/tags map and,
  // if it matches the legacy single `tag` string, clears that too. For tags
  // in PUBLIC_TAG_INDEXES, we also clear the corresponding public index
  // entry — but only when the user no longer carries any OTHER tag that
  // maps to the same node (so removing "Revox Member" from a user who's
  // still "Revox Admin" keeps them in the revoxAccounts index).
  function removeDeveloperTag(uid, tag, username) {
    if (!uid || !tag) return;
    if (!confirm('Remove the "' + tag + '" tag from ' + (username || "this user") + '?')) return;
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) return;
    const userRef = db.ref("users/" + uid);
    const key = String(tag).replace(/[.#$/[\]]/g, "");
    const updates = {};
    if (key) updates["tags/" + key] = null;
    let remainingTags = [];
    userRef.child("tag").once("value").then(snap => {
      if (snap.val() === tag) updates["tag"] = null;
      return userRef.child("tags").once("value");
    }).then(snap => {
      const m = snap.val() || {};
      remainingTags = Object.keys(m).filter(t => m[t] && t !== tag);
      return userRef.update(updates);
    }).then(() => {
      const removedIndexes = publicIndexesForTag(tag);
      if (removedIndexes.length) {
        const stillCoveredIndexes = new Set(publicIndexesForTagList(remainingTags));
        removedIndexes.forEach(node => {
          if (stillCoveredIndexes.has(node)) return;
          const key = publicIndexKeyFor(node, uid, username);
          if (!key) return;
          db.ref(node + "/" + key).set(null).catch(() => {});
        });
      }
      loadDeveloperUsers();
    }).catch(e => {
      alert("Couldn't remove the tag: " + ((e && e.message) || e));
    });
  }

  // Show the right pane on the Developer page (locked vs. the dev tools).
  function renderDeveloperPage() {
    const locked = document.getElementById("developer-locked");
    const main = document.getElementById("developer-main");
    if (!locked && !main) return; // not the Developer page
    const dev = isDeveloper();
    if (locked) locked.classList.toggle("hidden", dev);
    if (main) main.classList.toggle("hidden", !dev);
    if (dev) loadDeveloperUsers();
  }

  function initDeveloperPageControls() {
    const search = document.getElementById("developer-search");
    const searchBtn = document.getElementById("developer-search-btn");
    if (search) search.addEventListener("input", () => renderDeveloperList(search.value));
    if (searchBtn && search) searchBtn.addEventListener("click", () => renderDeveloperList(search.value));

    // Users / Database sub-tab switcher. Database panel is built lazily
    // on its first activation — no point fetching tables before the
    // user clicks over.
    const tabs = document.querySelectorAll(".developer-sub-tab");
    const panels = document.querySelectorAll(".developer-sub-panel");
    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        const view = tab.dataset.developerView;
        tabs.forEach(t => {
          const on = t === tab;
          t.classList.toggle("active", on);
          t.setAttribute("aria-selected", on ? "true" : "false");
        });
        panels.forEach(p => p.classList.toggle("hidden", p.id !== "developer-panel-" + view));
        if (view === "database") buildDeveloperDatabasePanel();
      });
    });

    renderDeveloperPage();
  }

  // ---------------- Developer → Database panel ----------------
  // Browses the top-level Firebase nodes in table form. Each preset
  // defines a column list; falls back to deriving columns from the first
  // entry's keys for unknown nodes. Long strings (data URLs) get
  // summarized to "[N KB]" so a profile photo blob doesn't trash the
  // viewport. Refresh re-pulls the live node. userDecks / userTournaments
  // aren't listed — those are per-user-private and the Developer's read
  // would be rejected anyway by the per-uid .read rule.
  const DB_NODES = [
    "swissRooms",
    "openTournaments",
    "pastTournaments",
    "users",
    "usernames",
    "profiles",
    "ranking",
    "revoxRanking",
    "winRates",
    "achievements",
    "judges",
    "revoxAccounts",
    "swissViewCodes",
    "presence",
    "battleRoyale/players",
    "battleRoyale/challenges",
    "battleRoyale/meta"
  ];

  const DB_COLUMN_PRESETS = {
    swissRooms:      ["tournamentName", "mode", "phase", "hostName", "hostUid", "topN", "createdAt"],
    openTournaments: ["name", "mode", "phase", "registrantCount", "groupCount", "roundCount", "hostUid", "createdAt"],
    pastTournaments: ["tournamentName", "mode", "pairing", "topN", "hostUid", "createdAt", "archivedAt"],
    users:           ["username", "tag", "tags", "bio", "photo", "banner"],
    usernames:       ["uid", "username", "email"],
    profiles:        ["username", "bio", "tags", "photo", "banner"],
    ranking:         ["points"],
    // Keys are UIDs (legacy rows are keyed by username until migrated —
    // see migrateRevoxToUidKeys in tournament.js).
    revoxRanking:    ["name", "uid", "points", "results"],
    winRates:        ["username", "wins", "losses", "ties", "updatedAt"],
    // Keys are UIDs. Each cell shows the nested {count, awarded, ...} object
    // for that achievement (the generic renderer summarizes it as
    // "{4} count, awarded, awardedAt, updatedAt").
    achievements:    ["sorcererSupreme", "sharkScale", "gloryValkyrie"],
    judges:          [],  // value is a plain string
    // Keys are UIDs; the value is the member's display name. `judges` is
    // still keyed by usernameKey — see PUBLIC_INDEX_KEY_MODES.
    revoxAccounts:   [],
    swissViewCodes:  [],
    // Keys are UIDs. `connections` is a set of live-connection ids ({N} …);
    // `lastSeen` is a server-timestamp (ms) of when the last one dropped.
    presence:        ["connections", "lastSeen"],
    // Battle Royale: keys are UIDs (players) / challenge IDs (challenges).
    "battleRoyale/players":    ["username", "points", "isJudge", "updatedAt"],
    "battleRoyale/challenges": ["challengerName", "opponentName", "judgeName", "wager", "status", "winnerUid", "createdAt"],
    // Single key: lastRolloverMonth ("YYYY-MM"). Delete/edit it to re-run the
    // monthly ranking→BR settlement (the rollover claims/advances this marker).
    "battleRoyale/meta":       []
  };

  function buildDeveloperDatabasePanel() {
    const panel = document.getElementById("developer-panel-database");
    if (!panel) return;
    if (panel.dataset.dbInit) return;
    panel.dataset.dbInit = "1";

    // One tab per node — replaces the earlier dropdown so every node is
    // visible at a glance. The row scrolls horizontally on narrow viewports
    // (touch-friendly) rather than wrapping into a tall block.
    const tabsHtml = DB_NODES.map((n, i) =>
      `<button type="button" class="developer-db-tab${i === 0 ? " active" : ""}" data-db-node="${n}">${n}</button>`
    ).join("");
    panel.innerHTML = `
      <div class="developer-db-tabs" role="tablist">${tabsHtml}</div>
      <div class="developer-db-toolbar">
        <button type="button" id="developer-db-add" class="btn btn-sm">+ Add entry</button>
        <button type="button" id="developer-db-refresh" class="btn btn-sm">Refresh</button>
        <input type="search" id="developer-db-search" class="developer-db-search"
               placeholder="Search this table…" autocomplete="off" spellcheck="false">
        <div class="developer-db-sortgroup">
          <label class="developer-db-sortlabel" for="developer-db-sort">Sort</label>
          <select id="developer-db-sort" class="developer-db-sort" title="Order the cards by any field"><option value=" key">Key</option></select>
          <button type="button" id="developer-db-sortdir" class="developer-db-sortdir"
                  data-dir="asc" title="Ascending — tap to reverse" aria-label="Toggle sort direction">&#8593;</button>
        </div>
      </div>
      <p class="swiss-join-status" id="developer-db-status"></p>
      <div class="developer-db-table-wrap"><div id="developer-db-table"></div></div>
    `;
    const tabs = panel.querySelectorAll(".developer-db-tab");
    // Desktop mice can't drag the (hidden) scrollbar and the wheel scrolls
    // vertically, so let a vertical wheel scroll this horizontal row sideways.
    if (typeof enableHorizontalWheelScroll === "function") {
      enableHorizontalWheelScroll(panel.querySelector(".developer-db-tabs"));
    }
    const refresh = panel.querySelector("#developer-db-refresh");
    const addBtn = panel.querySelector("#developer-db-add");
    const tableEl = panel.querySelector("#developer-db-table");
    let activeNode = DB_NODES[0];
    let lastEntries = [];
    const load = () => renderDatabaseNode(activeNode, (entries) => {
      lastEntries = entries || [];
    });
    const searchInput = panel.querySelector("#developer-db-search");
    searchInput?.addEventListener("input", applyDbSearch);
    // Sort is a display-only change — re-render from the entries we already
    // hold rather than re-reading the node, and re-apply the search.
    const reRender = () => {
      if (!lastEntries.length) { load(); return; }
      tableEl.innerHTML = renderDbTableHtml(activeNode, lastEntries);
      applyDbSearch();
    };
    panel.querySelector("#developer-db-sort")?.addEventListener("change", reRender);
    const sortDirBtn = panel.querySelector("#developer-db-sortdir");
    sortDirBtn?.addEventListener("click", () => {
      const desc = sortDirBtn.dataset.dir === "desc";
      sortDirBtn.dataset.dir = desc ? "asc" : "desc";
      sortDirBtn.innerHTML = desc ? "&#8593;" : "&#8595;";
      sortDirBtn.title = desc ? "Ascending — tap to reverse" : "Descending — tap to reverse";
      reRender();
    });
    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        activeNode = tab.dataset.dbNode;
        tabs.forEach(t => t.classList.toggle("active", t === tab));
        // A search typed for one node rarely means anything in the next, and
        // a table that opens already filtered reads as an empty node.
        if (searchInput) searchInput.value = "";
        load();
      });
    });
    refresh.addEventListener("click", load);
    addBtn.addEventListener("click", () => {
      openDbEditJsonPopup({
        nodeKey: activeNode,
        keyName: "",
        value: null,
        isNew: true,
        onSaved: load
      });
    });
    // Per-row action buttons — delegate so the handler survives re-renders.
    tableEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".developer-db-act");
      if (!btn) return;
      const act = btn.dataset.act;
      const key = btn.dataset.key;
      const entry = lastEntries.find(([k]) => k === key);
      const value = entry ? entry[1] : null;
      if (act === "delete") {
        confirmDeleteDbEntry(activeNode, key, load);
      } else if (act === "edit-fields") {
        openDbEditFieldsPopup({ nodeKey: activeNode, keyName: key, value, onSaved: load });
      } else if (act === "edit-json") {
        openDbEditJsonPopup({ nodeKey: activeNode, keyName: key, value, isNew: false, onSaved: load });
      }
    });
    load();
  }

  // Refill the Sort dropdown for the node just loaded. Keeps the current
  // choice when that field also exists on the new node (switching between
  // users / profiles keeps a "username" sort), otherwise falls back to Key.
  function populateDbSortOptions(nodeKey, entries) {
    const sel = document.getElementById("developer-db-sort");
    if (!sel) return;
    const previous = sel.value;
    const { firstIsScalar, cols } = dbColumnsFor(nodeKey, entries);
    const opts = [{ v: DB_SORT_KEY, label: "Key" }];
    if (firstIsScalar) opts.push({ v: DB_SORT_VALUE, label: "Value" });
    else cols.forEach(c => opts.push({ v: c, label: c }));
    sel.innerHTML = opts.map(o =>
      `<option value="${String(o.v).replace(/"/g, "&quot;")}">${
        String(o.label).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      }</option>`).join("");
    sel.value = opts.some(o => o.v === previous) ? previous : DB_SORT_KEY;
  }

  // Filter the already-rendered rows in place — no re-read, no re-render, so
  // typing never loses focus or costs a round trip. Matches the row's whole
  // text (key + every cell), case-insensitively, so you can search by key,
  // username, tournament name, uid — whatever's on screen.
  function applyDbSearch() {
    const tableEl = document.getElementById("developer-db-table");
    const statusEl = document.getElementById("developer-db-status");
    const input = document.getElementById("developer-db-search");
    if (!tableEl) return;
    const q = ((input && input.value) || "").trim().toLowerCase();
    const rows = tableEl.querySelectorAll("tbody tr");
    if (!rows.length) return;
    let shown = 0;
    rows.forEach(tr => {
      // data-search covers every field including hidden columns; textContent
      // is the fallback for any row rendered before that attribute existed.
      const hay = tr.dataset && tr.dataset.search
        ? tr.dataset.search
        : (tr.textContent || "").toLowerCase();
      const hit = !q || hay.indexOf(q) >= 0;
      tr.classList.toggle("developer-db-row-hidden", !hit);
      if (hit) shown++;
    });
    if (statusEl) {
      statusEl.textContent = q
        ? (shown ? `${shown} of ${rows.length} shown` : `No match for “${input.value.trim()}”`)
        : `${rows.length} entr${rows.length === 1 ? "y" : "ies"}`;
      statusEl.classList.remove("is-err", "is-pending");
      statusEl.classList.add("is-ok");
    }
  }

  function renderDatabaseNode(nodeKey, onLoaded) {
    const tableEl = document.getElementById("developer-db-table");
    const statusEl = document.getElementById("developer-db-status");
    if (!tableEl || !statusEl) return;
    statusEl.textContent = "Loading…";
    statusEl.classList.remove("is-ok", "is-err", "is-pending");
    statusEl.classList.add("is-pending");
    tableEl.innerHTML = "";
    let db;
    try { db = firebase.database(); } catch (e) { db = null; }
    if (!db) {
      statusEl.textContent = "Firebase not configured.";
      statusEl.classList.replace("is-pending", "is-err");
      return;
    }
    db.ref(nodeKey).once("value").then(snap => {
      const val = snap.val();
      if (val == null) {
        statusEl.textContent = "Empty.";
        statusEl.classList.replace("is-pending", "is-ok");
        if (typeof onLoaded === "function") onLoaded([]);
        // Still refresh the Sort options — otherwise an empty node leaves the
        // previous node's field names sitting in the dropdown.
        populateDbSortOptions(nodeKey, []);
        return;
      }
      const entries = Object.entries(val);
      if (typeof onLoaded === "function") onLoaded(entries);
      // Rebuild the Sort options for this node's fields before rendering, so
      // the dropdown and the order on screen always agree.
      populateDbSortOptions(nodeKey, entries);
      statusEl.textContent = `${entries.length} entr${entries.length === 1 ? "y" : "ies"}`;
      statusEl.classList.replace("is-pending", "is-ok");
      // winRates keys are sanitized lowercase usernames — not super
      // readable. Resolve each to the actual cased username from the
      // public /profiles index so the table shows recognizable names
      // alongside the W/L/T counts. One bulk read; the rule change
      // already gives Developers a wildcard /profiles .read.
      if (nodeKey === "winRates") {
        db.ref("profiles").once("value").then(pSnap => {
          const profiles = pSnap.val() || {};
          entries.forEach(([k, v]) => {
            if (v && typeof v === "object") {
              const p = profiles[k];
              v.username = (p && p.username) || "";
            }
          });
          tableEl.innerHTML = renderDbTableHtml(nodeKey, entries);
          applyDbSearch();
        }).catch(() => {
          // Profiles read failed — still render winRates without names.
          tableEl.innerHTML = renderDbTableHtml(nodeKey, entries);
          applyDbSearch();
        });
        return;
      }
      tableEl.innerHTML = renderDbTableHtml(nodeKey, entries);
      // Re-apply any active search to the freshly rendered rows, so Refresh
      // (and an edit / delete that re-renders) keeps the filter you typed.
      applyDbSearch();
    }).catch(err => {
      console.warn("[db viewer] read failed:", nodeKey, err);
      statusEl.textContent = "Read failed: " + (err && err.message ? err.message : err);
      statusEl.classList.replace("is-pending", "is-err");
    });
  }

  // Work out a node's columns once, so the renderer and the Sort dropdown can't
  // disagree about what fields exist.
  //
  // Every field is shown — the card layout stacks them vertically, so there's
  // no width pressure to hide any. The per-node preset is still used, purely
  // for ORDER: the fields worth reading first (name, mode, host…) lead, and
  // anything else follows alphabetically.
  function dbColumnsFor(nodeKey, entries) {
    const firstVal = entries[0] && entries[0][1];
    const firstIsScalar = (firstVal == null) || typeof firstVal !== "object";
    let cols = [];
    if (!firstIsScalar) {
      const all = new Set();
      entries.forEach(([, v]) => {
        if (v && typeof v === "object") Object.keys(v).forEach(k => all.add(k));
      });
      const preset = (DB_COLUMN_PRESETS[nodeKey] || []).filter(k => all.has(k));
      const presetSet = new Set(preset);
      const remaining = Array.from(all).filter(k => !presetSet.has(k)).sort();
      cols = preset.concat(remaining);
    }
    return { firstIsScalar, cols };
  }

  // Sort keys use sentinels for the two pseudo-columns so they can't collide
  // with a real field name.
  const DB_SORT_KEY = " key";
  const DB_SORT_VALUE = " value";

  function dbSortSpec() {
    const sel = document.getElementById("developer-db-sort");
    const dirBtn = document.getElementById("developer-db-sortdir");
    return {
      col: (sel && sel.value) || DB_SORT_KEY,
      desc: !!(dirBtn && dirBtn.dataset.dir === "desc")
    };
  }

  // Compare two cell values of the same column. Numbers numerically, booleans
  // true-first, objects by how many entries they hold (the only ordering that
  // means anything for a "{12} …" summary cell), everything else as text with
  // natural number handling so "Top 8" precedes "Top 12".
  function dbCompareValues(a, b) {
    if (typeof a === "number" && typeof b === "number") return a - b;
    if (typeof a === "boolean" && typeof b === "boolean") return (b ? 1 : 0) - (a ? 1 : 0);
    if (a && b && typeof a === "object" && typeof b === "object") {
      return Object.keys(a).length - Object.keys(b).length;
    }
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
  }

  function dbSortEntries(entries, spec) {
    const { col, desc } = spec;
    const valueOf = ([key, val]) => {
      if (col === DB_SORT_KEY) return key;
      if (col === DB_SORT_VALUE) return val;
      return (val && typeof val === "object") ? val[col] : undefined;
    };
    // "Blank" means whatever formatDbCell renders as "—", so what sinks to the
    // bottom matches what looks empty on screen. An empty map counts: showing
    // "—" but sorting above a populated one reads as a bug.
    const isBlank = (v) => v === undefined || v === null || v === ""
      || (typeof v === "object" && Object.keys(v).length === 0);
    // Keys and uids are opaque identifiers, so they compare as plain text.
    // Numeric collation is right for field values ("Top 8" before "Top 12")
    // but scrambles codes like 49FG3W / 9CGR9N by their leading digits.
    const byKey = (x, y) => String(x[0]).localeCompare(String(y[0]));
    const dir = desc ? -1 : 1;
    // Copy first — the caller's array is the cached entry list, and re-sorting
    // it in place would make the order depend on how many times you've toggled.
    return entries.slice().sort((x, y) => {
      if (col === DB_SORT_KEY) return dir * byKey(x, y);
      const a = valueOf(x), b = valueOf(y);
      // Blanks always sink, whichever direction: a column that's empty on half
      // the rows is useless if flipping to descending just fills the screen
      // with dashes. Two blanks fall back to key order, so a column that's
      // empty everywhere still lands in a predictable order rather than
      // whatever order the node happened to arrive in.
      const aB = isBlank(a), bB = isBlank(b);
      if (aB || bB) return (aB && bB) ? byKey(x, y) : (aB ? 1 : -1);
      const cmp = dbCompareValues(a, b);
      // Ties fall back to the key so the order is stable and reproducible.
      return cmp !== 0 ? dir * cmp : byKey(x, y);
    });
  }

  function renderDbTableHtml(nodeKey, entries) {
    const escape = (s) => String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const { firstIsScalar, cols } = dbColumnsFor(nodeKey, entries);
    entries = dbSortEntries(entries, dbSortSpec());
    const valueCol = firstIsScalar ? "Value" : null;
    const head = `<thead><tr><th>Key</th>${
      valueCol
        ? `<th>${escape(valueCol)}</th>`
        : cols.map(c => `<th>${escape(c)}</th>`).join("")
    }<th class="developer-db-actions-h">Actions</th></tr></thead>`;
    // Cells are clipped with an ellipsis to keep columns readable, so every one
    // also carries its full text as a title — hovering a truncated uid or
    // tournament name shows the whole value without opening the JSON editor.
    const cell = (colName, value, extraAttr) => {
      const text = formatDbCell(value);
      return `<td data-col="${escape(colName)}" title="${escape(text)}"${extraAttr || ""}>${escape(text)}</td>`;
    };
    const rows = entries.map(([key, val]) => {
      let cells;
      if (firstIsScalar) {
        cells = cell(valueCol || "Value", val);
      } else if (val == null || typeof val !== "object") {
        cells = cell("Value", val, ` colspan="${cols.length}"`);
      } else {
        // data-col on every cell so the mobile card layout can render the
        // column name as an inline label via CSS ::before.
        cells = cols.map(c => cell(c, val[c])).join("");
      }
      const actions = `
        <td class="developer-db-actions" data-col="Actions">
          <button type="button" class="developer-db-act" data-act="edit-fields" data-key="${escape(key)}" title="Edit fields">&#9998;</button>
          <button type="button" class="developer-db-act" data-act="edit-json"   data-key="${escape(key)}" title="Edit raw JSON">{}</button>
          <button type="button" class="developer-db-act developer-db-act-del" data-act="delete" data-key="${escape(key)}" title="Delete">&#128465;</button>
        </td>`;
      // Search haystack built from EVERY field, not just the visible columns —
      // otherwise hiding a column would silently make its contents
      // unsearchable. Pre-lowercased so filtering doesn't re-lowercase a long
      // string on every keystroke, and built from formatDbCell so photo /
      // banner data-URLs land as "[N KB img]" rather than the whole blob.
      const haystack = [key].concat(
        (val && typeof val === "object")
          ? cols.map(c => formatDbCell(val[c]))
          : [formatDbCell(val)]
      ).join(" ").toLowerCase();
      return `<tr data-search="${escape(haystack)}"><td class="developer-db-key" data-col="Key" title="${escape(key)}">${escape(key)}</td>${cells}${actions}</tr>`;
    }).join("");
    return `<table class="developer-db-table-inner">${head}<tbody>${rows}</tbody></table>`;
  }

  // ---- Edit / delete / add helpers ----
  // Write attempts surface PERMISSION_DENIED loudly — Developers can write
  // most public-index nodes but a few (swissRooms unless you're the host,
  // usernames unless you own the key, userDecks / userTournaments) are
  // restricted by the per-path rules. The alert tells you to update rules
  // or pick a different node rather than fail silently.
  function dbAlertOk(msg) { alert(msg); }
  function dbAlertErr(msg) { alert(msg); }

  function confirmDeleteDbEntry(nodeKey, keyName, onDone) {
    if (!keyName) return;
    if (!confirm(`Delete ${nodeKey}/${keyName}?\n\nThis can't be undone.`)) return;
    const db = firebase.database();
    db.ref(`${nodeKey}/${keyName}`).set(null).then(() => {
      onDone?.();
    }).catch(err => {
      console.warn("[db viewer] delete failed:", err);
      dbAlertErr(`Delete failed: ${err && err.message ? err.message : err}`);
    });
  }

  // Raw JSON editor — works for any node (handles nested objects). When
  // isNew is true, the popup also exposes a Key input so the user can
  // name the new entry.
  function openDbEditJsonPopup(opts) {
    const { nodeKey, keyName, value, isNew, onSaved } = opts;
    document.getElementById("dbg-edit-popup")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "dbg-edit-popup";
    overlay.className = "popup-overlay";
    const pretty = value == null ? "{\n  \n}" : JSON.stringify(value, null, 2);
    overlay.innerHTML = `
      <div class="popup-card" style="max-width:min(600px, 92vw);">
        <h2 class="popup-title">${isNew ? "Add entry" : "Edit JSON"}</h2>
        <p class="popup-text">${nodeKey}/${isNew ? "<key>" : (keyName || "")}</p>
        ${isNew ? `
          <label class="popup-text" style="display:block;margin-top:6px;">Key</label>
          <input id="dbg-edit-key" class="account-bio" type="text" maxlength="128" style="width:100%;padding:8px 10px;" value="">
        ` : ""}
        <label class="popup-text" style="display:block;margin-top:8px;">Value (JSON)</label>
        <textarea id="dbg-edit-json" class="account-bio" rows="14" style="width:100%;min-height:240px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.78rem;">${pretty.replace(/&/g,"&amp;").replace(/</g,"&lt;")}</textarea>
        <p class="popup-text" style="font-size:0.78rem;margin-top:4px;opacity:.7;">Strings, numbers, booleans, arrays and nested objects all work. Set to <code>null</code> (without quotes) to delete on save.</p>
        <div class="popup-actions">
          <button type="button" class="btn" data-act="save">Save</button>
          <button type="button" class="btn popup-cancel" data-act="cancel">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('[data-act="cancel"]').onclick = close;
    overlay.querySelector('[data-act="save"]').onclick = () => {
      const ta = overlay.querySelector("#dbg-edit-json");
      const keyInput = overlay.querySelector("#dbg-edit-key");
      let parsed;
      try {
        parsed = JSON.parse(ta.value);
      } catch (e) {
        dbAlertErr("Invalid JSON: " + e.message);
        return;
      }
      const useKey = isNew ? (keyInput && keyInput.value.trim()) : keyName;
      if (!useKey) { dbAlertErr("Enter a key."); return; }
      if (/[.#$/\[\]]/.test(useKey)) {
        dbAlertErr("Key can't contain . # $ / [ ]");
        return;
      }
      const db = firebase.database();
      db.ref(`${nodeKey}/${useKey}`).set(parsed).then(() => {
        close();
        onSaved?.();
      }).catch(err => {
        console.warn("[db viewer] save failed:", err);
        dbAlertErr(`Save failed: ${err && err.message ? err.message : err}`);
      });
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); document.removeEventListener("keydown", onKey); }
    };
    document.addEventListener("keydown", onKey);
  }

  // Per-field editor — top-level fields only. Inputs are type-appropriate
  // (text / number / checkbox). Nested objects show a read-only summary
  // with a "use raw JSON" hint, since editing a tree inline is messy.
  function openDbEditFieldsPopup(opts) {
    const { nodeKey, keyName, value, onSaved } = opts;
    if (value == null || typeof value !== "object") {
      // Scalar value — fall back to JSON editor.
      openDbEditJsonPopup({ nodeKey, keyName, value, isNew: false, onSaved });
      return;
    }
    document.getElementById("dbg-edit-popup")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "dbg-edit-popup";
    overlay.className = "popup-overlay";
    const fields = Object.entries(value);
    const rowsHtml = fields.map(([k, v]) => {
      const fieldId = `dbg-edit-f-${k.replace(/[^A-Za-z0-9_-]/g, "_")}`;
      if (v === null || v === undefined) {
        return `<div class="dbg-field"><label class="popup-text" for="${fieldId}">${k} <em style="opacity:.6;">(null)</em></label><input id="${fieldId}" data-field="${k}" data-type="string" class="account-bio" type="text" style="width:100%;padding:6px 10px;" value=""></div>`;
      }
      if (typeof v === "boolean") {
        return `<div class="dbg-field"><label class="popup-text" style="display:flex;align-items:center;gap:6px;"><input id="${fieldId}" data-field="${k}" data-type="boolean" type="checkbox" ${v ? "checked" : ""}> ${k}</label></div>`;
      }
      if (typeof v === "number") {
        return `<div class="dbg-field"><label class="popup-text" for="${fieldId}">${k}</label><input id="${fieldId}" data-field="${k}" data-type="number" class="account-bio" type="number" step="any" style="width:100%;padding:6px 10px;" value="${v}"></div>`;
      }
      if (typeof v === "string") {
        const safe = v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
        // Known image fields (photo / banner / smallBanner) always render
        // as an image picker — preview + replace + clear when there's
        // data, or just a "Select image" button when empty. Detection is
        // by field name OR by value being a data-URL image; that way an
        // unrelated field that happens to hold a data URL also gets the
        // visual treatment.
        const isImageField = (k === "photo" || k === "banner" || k === "smallBanner")
          || v.startsWith("data:image/");
        if (isImageField) {
          if (v.startsWith("data:image/")) {
            const kb = Math.round(v.length * 0.75 / 1024);
            return `<div class="dbg-field">
              <label class="popup-text">${k} <em style="opacity:.6;">(${kb} KB)</em></label>
              <div style="display:flex;gap:8px;align-items:flex-start;">
                <img class="dbg-img-preview" data-preview-for="${k}" src="${safe}" alt="" style="max-width:140px;max-height:120px;border:1px solid #30363d;border-radius:4px;object-fit:cover;background:#0d1117;">
                <div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                  <input type="file" accept="image/*" class="dbg-img-file" data-file-for="${k}">
                  <button type="button" class="btn btn-sm dbg-img-clear" data-clear-for="${k}">Clear</button>
                </div>
              </div>
              <input type="hidden" id="${fieldId}" data-field="${k}" data-type="string" value="${safe}">
            </div>`;
          }
          // Empty image field — just the file picker, no blank preview.
          return `<div class="dbg-field">
            <label class="popup-text">${k} <em style="opacity:.6;">(empty)</em></label>
            <div style="display:flex;gap:8px;align-items:center;">
              <input type="file" accept="image/*" class="dbg-img-file" data-file-for="${k}">
              <img class="dbg-img-preview" data-preview-for="${k}" alt="" style="display:none;max-width:140px;max-height:120px;border:1px solid #30363d;border-radius:4px;object-fit:cover;background:#0d1117;">
            </div>
            <input type="hidden" id="${fieldId}" data-field="${k}" data-type="string" value="">
          </div>`;
        }
        const isLong = v.length > 80;
        if (isLong) {
          return `<div class="dbg-field"><label class="popup-text" for="${fieldId}">${k}</label><textarea id="${fieldId}" data-field="${k}" data-type="string" class="account-bio" rows="3" style="width:100%;padding:6px 10px;resize:vertical;">${safe}</textarea></div>`;
        }
        return `<div class="dbg-field"><label class="popup-text" for="${fieldId}">${k}</label><input id="${fieldId}" data-field="${k}" data-type="string" class="account-bio" type="text" style="width:100%;padding:6px 10px;" value="${safe}"></div>`;
      }
      // Nested object / array — read-only summary.
      const cnt = Object.keys(v).length;
      return `<div class="dbg-field"><label class="popup-text">${k} <em style="opacity:.6;">(nested, ${cnt} entries — use Edit JSON to change)</em></label></div>`;
    }).join("");
    overlay.innerHTML = `
      <div class="popup-card" style="max-width:min(560px, 92vw);">
        <h2 class="popup-title">Edit fields</h2>
        <p class="popup-text">${nodeKey}/${keyName || ""}</p>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;max-height:60vh;overflow-y:auto;">
          ${rowsHtml || `<p class="popup-text" style="opacity:.7;font-style:italic;">No editable fields.</p>`}
        </div>
        <div class="popup-actions">
          <button type="button" class="btn" data-act="save">Save</button>
          <button type="button" class="btn popup-cancel" data-act="cancel">Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('[data-act="cancel"]').onclick = close;

    // Image upload — read the picked file as a data URL, swap the
    // hidden input value + the preview img. GIFs go through unchanged
    // (animation preserved); other types likewise go through unmodified
    // (no canvas re-encode here — the Save user is a Developer doing
    // raw editing, and re-encoding would freeze animations / strip
    // metadata they may want). Size warnings surface if the new file
    // exceeds the Firebase .validate cap for that field type.
    const sizeCapFor = (fieldName) => {
      if (fieldName === "banner") return 1000000;
      if (fieldName === "photo" || fieldName === "smallBanner") return 500000;
      return 0; // unknown — no client-side check
    };
    overlay.querySelectorAll(".dbg-img-file").forEach(input => {
      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result;
          const f = input.dataset.fileFor;
          const cap = sizeCapFor(f);
          if (cap && dataUrl.length > cap) {
            const kb = Math.round(dataUrl.length * 0.75 / 1024);
            const capKb = Math.round(cap * 0.75 / 1024);
            alert(`That ${f} is ~${kb} KB — Firebase rule cap is ~${capKb} KB for this field.`);
            input.value = "";
            return;
          }
          const hidden = overlay.querySelector(`input[type="hidden"][data-field="${f}"]`);
          const preview = overlay.querySelector(`img.dbg-img-preview[data-preview-for="${f}"]`);
          if (hidden) hidden.value = dataUrl;
          if (preview) {
            preview.src = dataUrl;
            preview.style.display = ""; // reveal if previously empty
          }
        };
        reader.onerror = () => alert("Couldn't read that file.");
        reader.readAsDataURL(file);
      });
    });
    overlay.querySelectorAll(".dbg-img-clear").forEach(btn => {
      btn.addEventListener("click", () => {
        const f = btn.dataset.clearFor;
        const hidden = overlay.querySelector(`input[type="hidden"][data-field="${f}"]`);
        const preview = overlay.querySelector(`img.dbg-img-preview[data-preview-for="${f}"]`);
        if (hidden) hidden.value = "";
        if (preview) {
          preview.removeAttribute("src");
          preview.style.display = "none";
        }
      });
    });

    overlay.querySelector('[data-act="save"]').onclick = () => {
      const patch = {};
      overlay.querySelectorAll("[data-field]").forEach(input => {
        const f = input.dataset.field;
        const t = input.dataset.type;
        let raw;
        if (t === "boolean") raw = !!input.checked;
        else if (t === "number") {
          const n = Number(input.value);
          if (!Number.isFinite(n)) { return; }
          raw = n;
        } else {
          raw = input.value;
        }
        patch[f] = raw;
      });
      const db = firebase.database();
      db.ref(`${nodeKey}/${keyName}`).update(patch).then(() => {
        close();
        onSaved?.();
      }).catch(err => {
        console.warn("[db viewer] update failed:", err);
        dbAlertErr(`Save failed: ${err && err.message ? err.message : err}`);
      });
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); document.removeEventListener("keydown", onKey); }
    };
    document.addEventListener("keydown", onKey);
  }

  function formatDbCell(v) {
    if (v === undefined || v === null) return "—";
    if (typeof v === "boolean") return v ? "✓" : "—";
    if (typeof v === "number") return String(v);
    if (typeof v === "string") {
      // Data URLs (photo / banner blobs) — show size, not the 200KB blob.
      if (v.startsWith("data:")) {
        const kb = Math.round(v.length * 0.75 / 1024);
        return `[${kb} KB ${v.startsWith("data:image/gif") ? "gif" : "img"}]`;
      }
      if (v.length > 80) return v.slice(0, 77) + "…";
      return v;
    }
    if (typeof v === "object") {
      // Map / list — surface entry count + first few keys for orientation.
      const keys = Object.keys(v);
      if (!keys.length) return "—";
      const head = keys.slice(0, 4).join(", ");
      return keys.length > 4
        ? `{${keys.length}} ${head}…`
        : `{${keys.length}} ${head}`;
    }
    return String(v);
  }

  window.addEventListener("userprofilechange", () => {
    paintDeveloperTab();
    paintRevoxTab();
    paintJudgeTab();
    paintOrganizerTab();
    paintAchievementTab();
    paintBattleRoyaleTab();
    paintFriendsTab();
    ensureActiveTabVisible();
    applyRevoxThemeGate();
    applyMedalThemeGate();
    applyAchievementThemeGate();
    renderDeveloperPage();
  });
  window.onAuthChange(() => {
    paintDeveloperTab();
    paintRevoxTab();
    paintJudgeTab();
    paintOrganizerTab();
    paintAchievementTab();
    paintBattleRoyaleTab();
    paintFriendsTab();
    ensureActiveTabVisible();
    applyAchievementThemeGate();
    renderDeveloperPage();
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      paintDeveloperTab();
      paintRevoxTab();
      paintJudgeTab();
    paintOrganizerTab();
      paintAchievementTab();
      paintBattleRoyaleTab();
      paintFriendsTab();
      ensureActiveTabVisible();
      applyAchievementThemeGate();
      initDeveloperPageControls();
    });
  } else {
    paintDeveloperTab();
    paintRevoxTab();
    paintJudgeTab();
    paintOrganizerTab();
    paintAchievementTab();
    paintBattleRoyaleTab();
    paintFriendsTab();
    ensureActiveTabVisible();
    applyAchievementThemeGate();
    initDeveloperPageControls();
  }
})();

// ===== More-menu badges =====
// Moved here from tournament/tournament.js so they run on every page —
// Achievement and Judge do not load tournament.js, and the red count on More
// (and on the Revox entry) was missing there.
(function () {
  // Sum every More-menu item's own count badge (.tab-count) into the collapsed
  // More button's alert (.tab-alert), so Friends unread + Revox pending (and any
  // future sub-tab badge) combine instead of overwriting each other. Exposed on
  // window so friends.js can share it.
  window.refreshMoreTabAlert = function refreshMoreTabAlert() {
    const moreBtn = document.getElementById("tab-more-btn");
    if (!moreBtn) return;
    let total = 0;
    document.querySelectorAll(".tab-more-item .tab-count").forEach(el => {
      const t = (el.textContent || "").trim();
      const n = parseInt(t, 10);
      if (!isNaN(n)) total += (t.indexOf("+") >= 0 ? n + 1 : n);
    });
    let dot = moreBtn.querySelector(".tab-alert");
    if (total > 0) {
      if (!dot) { dot = document.createElement("span"); dot.className = "tab-alert"; moreBtn.appendChild(dot); }
      dot.textContent = total > 99 ? "99+" : String(total);
      dot.title = "Needs attention";
    } else if (dot) {
      dot.remove();
    }
  };

  // Show / clear the pending-approval count on the Revox tab (More-menu item),
  // then roll it into the More button badge.
  function updateRevoxNavBadge(count) {
    const item = document.querySelector('a.tab-more-item[data-mode="revox"]');
    if (item) {
      let cnt = item.querySelector(".tab-count");
      if (count > 0) {
        if (!cnt) { cnt = document.createElement("span"); cnt.className = "tab-count"; item.appendChild(cnt); }
        cnt.textContent = count > 99 ? "99+" : String(count);
        cnt.setAttribute("aria-label", `${count} awaiting approval`);
      } else if (cnt) {
        cnt.remove();
      }
    }
    if (window.refreshMoreTabAlert) window.refreshMoreTabAlert();
    try { localStorage.setItem(REVOX_PENDING_KEY, String(count > 0 ? count : 0)); } catch (e) {}
  }

  // The live count only arrives after three round trips in a row — the saved
  // sign-in is restored, the profile (with its tags) is read, then the
  // pending list is read — which took seconds. The last count seen on this
  // device is shown straight away and corrected when the live one lands.
  const REVOX_PENDING_KEY = "xopt:revoxPending";
  (function showRememberedCount() {
    let n = 0;
    try { n = parseInt(localStorage.getItem(REVOX_PENDING_KEY) || "0", 10) || 0; } catch (e) {}
    if (n <= 0) return;
    const paint = () => updateRevoxNavBadge(n);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
    else paint();
  })();

  // Live badge on the Revox tab counting submissions awaiting approval. Runs on
  // every page for Revox Admins (so they see it wherever they are); cleared for
  // everyone else.
  (function initRevoxPendingBadge() {
    let ref = null;
    const detach = () => { if (ref) { try { ref.off(); } catch (e) {} ref = null; } };
    // Whether the saved sign-in has been restored yet. Until it has — and,
    // when signed in, until the profile with its tags has loaded — "not a
    // Revox Admin" only means "not known yet", so the remembered count is
    // left alone instead of being wiped.
    let authKnown = false;
    const sync = () => {
      const db = (window.getFirebaseAuth() && typeof firebase !== "undefined" && firebase.database) ? firebase.database() : null;
      if (!db) return;
      if (!authKnown) return;
      const signedIn = !!window.getCurrentUser();
      if (signedIn && !window.getCurrentProfile()) return; // profile still loading
      if (!signedIn || !(typeof window.isRevoxAdmin === "function" && window.isRevoxAdmin())) {
        detach();
        updateRevoxNavBadge(0);
        return;
      }
      if (ref) return; // already listening
      ref = db.ref("revoxPending");
      ref.on("value",
        snap => updateRevoxNavBadge(snap.exists() ? Object.keys(snap.val() || {}).length : 0),
        () => { /* read blocked / offline — leave the badge as-is */ });
    };
    window.addEventListener("userprofilechange", sync);
    window.onAuthChange(() => { authKnown = true; sync(); });
  })();
})();

// Keep Chrome's password manager on the sign-in popup only. The popup's
// fields sit loose on every page (no <form>), so Chrome grouped them with
// every other loose text box on the page — a chat message, a search box —
// took that box for the username and popped "Use saved password?" while the
// user was typing something else. Wrapping the popup's contents in their own
// form scopes the login to the popup. The buttons are type="button", so the
// form never submits; Enter is handled by auth.js as before.
(function scopeSignInFields() {
  const wrap = () => {
    const pw = document.getElementById("signin-password");
    if (!pw || pw.closest("form")) return;
    const card = pw.closest(".popup-card");
    if (!card) return;
    const form = document.createElement("form");
    form.className = "signin-form-scope";
    form.setAttribute("novalidate", "");
    form.style.display = "contents";
    form.addEventListener("submit", e => e.preventDefault());
    while (card.firstChild) form.appendChild(card.firstChild);
    card.appendChild(form);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrap);
  else wrap();
})();
