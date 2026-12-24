// docs/dashboard/home.js — the welcome card at the top of the Dashboard,
// which is where "Enter as → Player" lands.
//
// Signed in: your photo and name, your season rank, points and win rate
// (js/player-stats.js), quick links, and the tournaments open right now.
// Signed out: a short pitch and a Sign in button.
(function () {
  "use strict";

  let stats = null;          // PlayerStats result for statsFor
  let statsFor = "";
  let openRooms = null;      // openTournaments, newest first
  let subHostOf = {};        // editCode -> true: rooms that list this user as sub-host
  let subHostFor = "";       // username subHostOf was worked out for

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }
  function user() {
    return (typeof window.getCurrentUser === "function" && window.getCurrentUser()) || null;
  }
  function username() {
    return (typeof window.getCurrentUsername === "function" && window.getCurrentUsername()) || "";
  }
  function canHost() {
    return !!((typeof window.isJudge === "function" && window.isJudge()) ||
      (typeof window.isDeveloper === "function" && window.isDeveloper()));
  }
  // The account's profile banner (same one as on the Profile page), with the
  // owner's crop. None set: the card shows a themed strip instead.
  function bannerHtml() {
    const p = (typeof window.getCurrentProfile === "function" && window.getCurrentProfile()) || null;
    const src = p && p.banner;
    if (!src) return `<div class="home-banner home-banner-empty" aria-hidden="true"></div>`;
    const pos = (p.bannerPos || "50% 50%").replace(/[^0-9.% ]/g, "");
    return `<img class="home-banner" src="${esc(src)}" alt="" style="object-position:${esc(pos)}">`;
  }

  function avatarSrc() {
    const img = document.getElementById("account-tab-avatar");
    const src = img && img.getAttribute("src");
    return src && src.indexOf("data:image/svg+xml") !== 0 ? src : "assets/revoxriseup/riseup-icon.webp";
  }

  const ICONS = {
    find: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    rank: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>',
    hosts: '<path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>',
    host: '<path d="M12 5v14M5 12h14"/>'
  };
  function action(href, icon, label, primary) {
    return `<a class="btn home-action${primary ? " is-primary" : ""}" href="${href}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg>
      <span>${esc(label)}</span></a>`;
  }

  // Same key the tournament page files sub-hosts under (subHostKey there).
  function subHostKey(name) {
    return String(name || "").replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, "")
      .trim().toLowerCase().replace(/[.#$/[\]]/g, "_");
  }
  function isSubHostRoom(r) {
    return !!(r && subHostFor && subHostFor === username() && subHostOf[r.editCode]);
  }

  // "Open now" only appears when something is open: an empty or loading
  // list would just push the rest of the Dashboard down. Tournaments where
  // the host named you sub-host come first, with a notice above the list.
  function openSection() {
    if (!openRooms || !openRooms.length) return "";
    const mine = openRooms.filter(isSubHostRoom);
    const rest = openRooms.filter(r => !isSubHostRoom(r));
    const shown = mine.concat(rest.slice(0, Math.max(0, 3 - mine.length)));
    const notice = mine.length ? `<div class="home-subhost-note" role="status">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z"/></svg>
        <span>You're a <b>sub-host</b> for ${mine.length === 1 ? "a tournament" : mine.length + " tournaments"}. Tap it to help run it.</span>
      </div>` : "";
    return `<section class="home-open"><h3>Open now</h3>${notice}${openList(shown)}</section>`;
  }
  function openList(rooms) {
    return `<ul class="home-open-list">${rooms.map(r => {
      const fmt = typeof tournamentFormatLabel === "function" ? tournamentFormatLabel(r.mode, null, true, r.topN) : "";
      const n = r.registrantCount || 0;
      const sub = isSubHostRoom(r);
      // #join= makes the Tournament page open this one's Join popup.
      return `<li${sub ? ' class="is-subhost"' : ""}><a href="tournament/#join=${encodeURIComponent(r.editCode || "")}">
        <span class="home-open-name">${esc((r.name || "").trim() || "Untitled tournament")}${sub ? ' <span class="home-subhost-pill">Sub-host</span>' : ""}</span>
        <span class="home-open-meta">${fmt}${fmt ? " · " : ""}${n} registered</span>
      </a></li>`;
    }).join("")}</ul>`;
  }

  // Which open tournaments name this account as sub-host. The list lives on
  // each room (swissRooms/{code}/subHosts), one small read per open room.
  function loadSubHosts() {
    const d = db();
    const u = user();
    const name = username();
    if (!d || !u || u.isAnonymous || !name || !openRooms || !openRooms.length) return;
    if (subHostFor === name) return;
    subHostFor = name;
    const key = subHostKey(name);
    const found = {};
    Promise.all(openRooms.map(r =>
      d.ref("swissRooms/" + r.editCode + "/subHosts/" + key).once("value")
        .then(s => { if (s.val()) found[r.editCode] = true; })
        .catch(() => {})
    )).then(() => {
      if (subHostFor !== name) return;
      subHostOf = found;
      if (Object.keys(found).length) render();
    });
  }

  function render() {
    const root = document.getElementById("home-welcome");
    if (!root) return;
    const u = user();
    root.classList.remove("hidden");
    if (!u || u.isAnonymous) {
      root.innerHTML = `
        <div class="home-card">
          <p class="home-kicker">Welcome to Rise:Up</p>
          <h2 class="home-name">Track your rank, record and combos</h2>
          <p class="home-sub">Sign in to see where you stand this season.</p>
          <div class="home-actions is-two">
            <a class="btn home-action is-primary" id="home-signin" href="account/"><span>Get started</span></a>
            ${action("tournament/", "find", "Find tournaments")}
          </div>
        </div>
        ${openSection()}`;
      // Sign in is a link to the Profile page, which has Create account and
      // Login for a guest.
      return;
    }
    const name = username() || "Player";
    const s = stats && statsFor === u.uid ? stats : null;
    const tile = (label, value) => `<div class="home-tile"><span>${label}</span><b>${value}</b></div>`;
    root.innerHTML = `
      <div class="home-card has-banner">
        <a class="home-profile-link" href="account/" aria-label="Open your profile">
        ${bannerHtml()}
        <div class="home-who">
          <img class="home-avatar" src="${esc(avatarSrc())}" alt="">
          <div>
            <p class="home-kicker">Welcome back,</p>
            <h2 class="home-name">${esc(name)}</h2>
            <p class="home-sub">${s
              ? `${s.wins}W – ${s.losses}L · ${s.tournaments} ${s.tournaments === 1 ? "tournament" : "tournaments"}`
              : "Loading your record…"}</p>
            <span class="home-view-profile">View profile <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span>
          </div>
        </div>
        <div class="home-tiles">
          ${tile("Rank", s && s.rank ? "#" + s.rank : "—")}
          ${tile("Points", s ? s.points : "—")}
          ${tile("Win rate", s && s.winRate != null ? s.winRate + "%" : "—")}
        </div>
        </a>
        <div class="home-actions">
          ${action("tournament/", "find", "Find tournaments", true)}
          ${action("tournament/#ranking", "rank", "Leaderboard")}
          ${canHost() ? action("tournament/#host", "host", "Host a tournament") : action("tournament/#hosts", "hosts", "Hosts")}
        </div>
      </div>
      ${openSection()}
      <div class="home-signout-row">
        <a href="./" class="btn btn-sm btn-reset home-signout" aria-label="Back to Main Menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
          <span class="btn-label">Main Menu</span>
        </a>
        <button type="button" id="home-signout-btn" class="btn btn-sm btn-reset home-signout">
          <img src="assets/icons/logout.png" alt="" onerror="this.style.display='none'">
          <span class="btn-label">Sign out</span>
        </button>
      </div>`;
  }

  // Sign out lives on the main page (moved from the profile page). The card
  // is re-rendered often, so the click is caught on the document.
  document.addEventListener("click", (e) => {
    if (!e.target.closest || !e.target.closest("#home-signout-btn")) return;
    if (typeof window.signOutCurrentUser !== "function") return;
    if (!confirm("Sign out of this account?")) return;
    window.signOutCurrentUser().catch(err => alert("Sign out failed: " + (err && err.message || err)));
  });

  function loadStats() {
    const u = user();
    if (!u || u.isAnonymous || !window.PlayerStats) return;
    const name = username();
    if (!name || statsFor === u.uid) return;
    statsFor = u.uid;
    window.PlayerStats.load(u.uid, name).then(s => { if (statsFor === u.uid) { stats = s; render(); } })
      .catch(() => { stats = null; });
  }

  function loadOpen() {
    const d = db();
    if (!d) { openRooms = []; return; }
    d.ref("openTournaments").once("value").then(s => {
      openRooms = Object.values(s.val() || {}).filter(r => r && r.editCode)
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      render();
      loadSubHosts();
    }).catch(() => { openRooms = []; render(); });
  }

  function go() { render(); loadStats(); loadSubHosts(); }
  function start() {
    if (!document.getElementById("home-welcome")) return;
    go();
    loadOpen();
    if (typeof window.onAuthChange === "function") window.onAuthChange(() => setTimeout(go, 0));
    window.addEventListener("userprofilechange", go);
  }
  // "Host a tournament" is only shown to a Judge / Developer, so the tap itself
  // says they may host. Note it for the tournament page, which can then open
  // Create Tournament as soon as sign-in is restored instead of waiting for
  // the profile download to confirm the Judge tag again.
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href="tournament/#host"]');
    if (!a || !canHost()) return;
    try { sessionStorage.setItem("xopt:hostIntent", String(Date.now())); } catch (_) {}
  }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
