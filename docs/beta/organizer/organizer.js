// docs/organizer/organizer.js — the Organizer page.
//
// Everyone who has joined a tournament this account ran, and how many
// players that adds up to. The list itself is organizerPlayers/{uid}, kept
// by js/organizer-core.js; this page reads it, back-fills the account's own
// past tournaments into it the first time, and presents it.
//
// Open to Judge, Head Judge and Developer accounts — the ones who can run a
// tournament. Everyone else sees a locked card.
(function () {
  "use strict";

  let data = null;          // { playerKey: { code: { name, at, event } } }
  let loadError = "";
  let loadingFor = "";      // uid the current load is for
  let backfilled = "";      // uid whose past tournaments were filed this visit
  let query = "";
  let sort = "most";        // most | recent | name
  let open = "";            // the expanded player's key
  let monthMetric = "players";   // players | tournaments (the month chart)

  function esc(v) {
    return typeof escapeHtml === "function" ? escapeHtml(v) : String(v == null ? "" : v);
  }
  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }
  function me() {
    return (typeof window.getCurrentUser === "function" && window.getCurrentUser()) || null;
  }
  function canOrganize() {
    return !!((typeof window.isJudge === "function" && window.isJudge()) ||
      (typeof window.isDeveloper === "function" && window.isDeveloper()));
  }
  function profileReady() {
    return typeof window.getCurrentProfile === "function" && !!window.getCurrentProfile();
  }
  function tabVisible() {
    const f = document.getElementById("form-organizer");
    return !!(f && !f.classList.contains("hidden"));
  }
  function shortDate(at) {
    const s = String(at || "");
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00") : new Date(s);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  // ---- data ------------------------------------------------------------------

  function load(uid) {
    const d = db();
    if (!d) { data = {}; loadError = "Live sync isn't configured on this build."; return Promise.resolve(); }
    loadingFor = uid;
    return d.ref("organizerPlayers/" + uid).once("value")
      .then(snap => { if (loadingFor === uid) { data = snap.val() || {}; loadError = ""; } })
      .catch(e => {
        data = {};
        loadError = /permission|denied/i.test((e && e.message) || "")
          ? "Your player list can't be read yet. The database rules for it haven't been deployed."
          : "Couldn't load your players: " + ((e && e.message) || e);
      });
  }

  // Tournaments this account hosted before the list existed are already in
  // Past Tournaments, with their full registrant lists. File any that are
  // missing, once per visit. Only writes what isn't there yet.
  function backfill(uid) {
    const d = db();
    if (!d || backfilled === uid || !window.OrganizerPlayers) return Promise.resolve(false);
    backfilled = uid;
    return d.ref("pastTournaments").orderByChild("hostUid").equalTo(uid).once("value")
      .catch(() => d.ref("pastTournaments").once("value"))  // no index: read all, filter here
      .then(snap => {
        const all = snap.val() || {};
        const jobs = [];
        Object.keys(all).forEach(code => {
          const t = all[code];
          if (!t || t.hostUid !== uid) return;
          const entries = window.OrganizerPlayers.entriesFor(t);
          const missing = Object.keys(entries).some(k => !(data[k] && data[k][code]));
          if (missing) jobs.push(window.OrganizerPlayers.write(uid, code, t));
        });
        return Promise.all(jobs).then(() => jobs.length > 0);
      })
      .catch(e => { console.warn("Organizer back-fill failed:", e && e.message); return false; });
  }

  // One row per player: how many of your tournaments, and which.
  function rows() {
    return Object.keys(data || {}).map(key => {
      const events = data[key] || {};
      const list = Object.keys(events).map(code => Object.assign({ code }, events[code]))
        .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
      const latest = list[0] || {};
      return {
        key,
        name: latest.name || key.replace(/^[un]_/, ""),
        guest: key.indexOf("n_") === 0,
        count: list.length,
        last: latest.at || "",
        list
      };
    }).filter(r => r.count > 0);
  }

  // ---- charts ----------------------------------------------------------------

  // Graphs over the same list: players and tournaments per month, the
  // turnout of your latest tournaments, how often players come back, and
  // accounts vs guests. Charts come from js/charts.js.
  function chartsView(all) {
    const C = window.XCharts;
    const months = C.lastMonths(12);
    const perMonth = {};
    months.forEach(k => { perMonth[k] = { players: 0, codes: new Set() }; });
    const events = {};   // code -> { label, at, players }
    all.forEach(r => r.list.forEach(e => {
      const m = String(e.at || "").slice(0, 7);
      if (perMonth[m]) { perMonth[m].players++; perMonth[m].codes.add(e.code); }
      const ev = events[e.code] || (events[e.code] = { label: e.event || "Untitled tournament", at: e.at || "", value: 0 });
      ev.value++;
    }));
    const isPlayers = monthMetric === "players";
    const value = k => isPlayers ? perMonth[k].players : perMonth[k].codes.size;

    const latest = Object.keys(events).map(c => events[c])
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8)
      .map(e => Object.assign({}, e, { label: e.label + (shortDate(e.at) ? " · " + shortDate(e.at) : "") }));

    const loyalty = [
      { label: "1 event", value: all.filter(r => r.count === 1).length },
      { label: "2 events", value: all.filter(r => r.count === 2).length },
      { label: "3 events", value: all.filter(r => r.count === 3).length },
      { label: "4+ events", value: all.filter(r => r.count >= 4).length }
    ];
    const guests = all.filter(r => r.guest).length;
    const kinds = [
      { label: "With an account", value: all.length - guests },
      { label: "Guests", value: guests }
    ];
    const share = i => C.fmt(i.value) + " (" + Math.round((i.value / all.length) * 100) + "%)";

    return `
      ${C.columns({
        title: isPlayers ? "Players per month" : "Tournaments per month",
        sub: "Last 12 months of your tournaments, by event date.",
        months,
        values: months.map(value),
        unit: isPlayers ? ["player", "players"] : ["tournament", "tournaments"],
        tabs: [{ id: "players", label: "Players" }, { id: "tournaments", label: "Tournaments" }],
        active: monthMetric,
        table: {
          head: ["Month", "Tournaments", "Players"],
          rows: months.map(k => [C.monthLong(k), C.fmt(perMonth[k].codes.size), C.fmt(perMonth[k].players)])
        }
      })}
      ${C.bars("Turnout", "Players at your latest tournaments.", latest, i => C.fmt(i.value))}
      ${C.bars("Returning players", "How many of your tournaments each player has joined.", loyalty, share)}
      ${C.bars("Accounts and guests", "Players who signed up vs. guests you typed in.", kinds, share)}`;
  }

  // ---- views -----------------------------------------------------------------

  function lockedView() {
    return `
      <div class="org-locked">
        <div class="org-locked-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
        </div>
        <h3 class="org-locked-title">Organizer is locked</h3>
        <p class="org-locked-text">Only <strong>Judge</strong> and <strong>Head Judge</strong> accounts can organize tournaments.
          Pass the exam on the Judge page to apply.</p>
        <a class="btn org-locked-btn" href="judge/">Go to Judge</a>
      </div>`;
  }

  function listView() {
    if (data === null) return `<p class="org-empty">Loading your players…</p>`;
    const all = rows();
    const codes = new Set();
    all.forEach(r => r.list.forEach(e => codes.add(e.code)));
    const entries = all.reduce((n, r) => n + r.count, 0);

    const q = query.trim().toLowerCase();
    let shown = q ? all.filter(r => r.name.toLowerCase().indexOf(q) >= 0) : all.slice();
    shown.sort(sort === "name"
      ? (a, b) => a.name.localeCompare(b.name)
      : sort === "recent"
        ? (a, b) => String(b.last).localeCompare(String(a.last)) || b.count - a.count
        : (a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const stat = (n, label, accent) =>
      `<div class="org-stat${accent ? " is-accent" : ""}"><b>${n}</b><span>${label}</span></div>`;
    const charts = all.length && window.XCharts ? chartsView(all) : "";
    const sortBtn = (id, label) =>
      `<button type="button" class="org-sort${sort === id ? " is-active" : ""}" data-sort="${id}">${label}</button>`;

    return `
      ${loadError ? `<p class="org-error">${esc(loadError)}</p>` : ""}
      <div class="org-stats">
        ${stat(all.length, all.length === 1 ? "Player" : "Players", true)}
        ${stat(entries, entries === 1 ? "Entry" : "Entries")}
        ${stat(codes.size, codes.size === 1 ? "Tournament" : "Tournaments")}
      </div>
      <p class="org-note">Everyone who has joined a tournament you hosted. <b>Players</b> counts each person once;
        <b>Entries</b> counts every tournament they joined.</p>
      ${charts}
      ${all.length ? `
        <h3 class="org-list-title">Players</h3>
        <div class="org-tools">
          <input type="search" id="org-search" class="org-search" placeholder="Search players" value="${esc(query)}" autocomplete="off">
          <div class="org-sorts" role="group" aria-label="Sort players">
            ${sortBtn("most", "Most played")}${sortBtn("recent", "Recent")}${sortBtn("name", "A–Z")}
          </div>
        </div>
        <ul class="org-list">
          ${shown.map(r => `
            <li class="org-row${open === r.key ? " is-open" : ""}">
              <button type="button" class="org-row-head" data-key="${esc(r.key)}" aria-expanded="${open === r.key}">
                <span class="org-avatar" aria-hidden="true">${esc(r.name.charAt(0).toUpperCase() || "?")}</span>
                <span class="org-who">
                  <span class="org-name">${esc(r.name)}${r.guest ? `<span class="org-guest">Guest</span>` : ""}</span>
                  <span class="org-meta">Last joined ${esc(shortDate(r.last) || "—")}</span>
                </span>
                <span class="org-count"><b>${r.count}</b><small>${r.count === 1 ? "event" : "events"}</small></span>
              </button>
              ${open === r.key ? `
                <ol class="org-events">
                  ${r.list.map(e => `<li><span>${esc(e.event || "Untitled tournament")}</span><em>${esc(shortDate(e.at))}</em></li>`).join("")}
                </ol>` : ""}
            </li>`).join("")}
        </ul>
        ${q && !shown.length ? `<p class="org-empty">No players match “${esc(query)}”.</p>` : ""}`
      : `<p class="org-empty">No players yet. Players show up here as soon as they register for a tournament you host.</p>`}
      <div class="org-actions"><button type="button" class="btn btn-sm" id="org-refresh">Refresh</button></div>`;
  }

  function render() {
    const root = document.getElementById("organizer-content");
    if (!root) return;
    const user = me();
    let body;
    if (!user) body = `<p class="org-empty">Sign in to see your players.</p>`;
    else if (!profileReady()) body = `<p class="org-empty">Loading…</p>`;
    else if (!canOrganize()) body = lockedView();
    else body = listView();
    root.innerHTML = body;

    const search = root.querySelector("#org-search");
    if (search) {
      search.addEventListener("input", () => {
        query = search.value;
        const pos = search.selectionStart;
        render();
        const again = document.getElementById("org-search");
        if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
      });
    }
    if (window.XCharts) window.XCharts.wire(root, metric => { monthMetric = metric; render(); });
    root.querySelectorAll("[data-sort]").forEach(b => b.addEventListener("click", () => { sort = b.dataset.sort; render(); }));
    root.querySelectorAll(".org-row-head").forEach(b => b.addEventListener("click", () => {
      open = open === b.dataset.key ? "" : b.dataset.key;
      render();
    }));
    const refresh = root.querySelector("#org-refresh");
    if (refresh) refresh.addEventListener("click", () => { data = null; backfilled = ""; render(); start(); });
  }

  function start() {
    const user = me();
    if (!user || !profileReady() || !canOrganize()) return;
    if (data !== null && loadingFor === user.uid) return;
    load(user.uid)
      .then(() => { render(); return backfill(user.uid); })
      .then(changed => changed ? load(user.uid).then(render) : null);
  }

  window.renderOrganizer = function renderOrganizer() {
    if (!tabVisible()) return;
    render();
    start();
  };
  // Tags arrive after sign-in; repaint (and load) when they do.
  window.addEventListener("userprofilechange", () => {
    if (!tabVisible()) return;
    render();
    start();
  });
})();
