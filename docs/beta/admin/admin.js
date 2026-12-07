// docs/admin/admin.js — the Admin dashboard (Developer accounts only).
//
// Reached from the start screen's "Enter as → Admin". Reads what a Developer
// can already read and charts it (charts from js/charts.js):
//   pastTournaments   tournaments and players per month, formats, top
//                     organizers, the blades players register with
//   openTournaments   how many are live right now
//   usernames         how many accounts exist (and organizer names)
//   presence          who is online, and who was seen recently
//   judges            how many judges there are
// Nothing here writes to the database.
(function () {
  "use strict";

  const C = window.XCharts;
  const { esc, fmt, plural } = C;

  let data = null;        // the loaded snapshot, see load()
  let loadError = "";
  let loadingFor = "";
  let monthMetric = "tournaments";   // tournaments | players

  const FORMAT_LABELS = {
    "swiss": "Swiss + knockout",
    "swiss-only": "Swiss only",
    "single-elim": "Single elimination",
    "double-elim": "Double elimination"
  };

  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }
  function me() {
    return (typeof window.getCurrentUser === "function" && window.getCurrentUser()) || null;
  }
  function isDev() {
    return typeof window.isDeveloper === "function" && window.isDeveloper();
  }
  function profileReady() {
    return typeof window.getCurrentProfile === "function" && !!window.getCurrentProfile();
  }

  // ---- data ------------------------------------------------------------------

  // Each source is read on its own, so one refused read (rules not deployed,
  // offline) leaves the others on the page instead of blanking it.
  function read(path) {
    return db().ref(path).once("value").then(s => s.val() || {}, e => {
      console.warn("Admin: couldn't read " + path + ":", e && e.message);
      return null;
    });
  }

  function load(uid) {
    if (!db()) {
      data = {}; loadError = "Live sync isn't configured on this build.";
      return Promise.resolve();
    }
    loadingFor = uid;
    return Promise.all([
      read("pastTournaments"), read("openTournaments"), read("usernames"),
      read("presence"), read("judges")
    ]).then(([past, open, usernames, presence, judges]) => {
      if (loadingFor !== uid) return;
      data = { past, open, usernames, presence, judges, at: Date.now() };
      backfillHostNames(past, usernames);
      const missing = [["tournaments", past], ["accounts", usernames], ["activity", presence]]
        .filter(p => p[1] === null).map(p => p[0]);
      loadError = missing.length ? "Couldn't read " + missing.join(", ") + " — those parts are left out." : "";
    });
  }

  // Archives made before they stored hostName show up in the public Hosts
  // list without a name, and players can't look one up (usernames is
  // Developer-only). A Developer can, so add the missing names — one small
  // multi-path update, only the hostName leaves, nothing else touched.
  function backfillHostNames(past, usernames) {
    if (!past || !usernames) return;
    const names = {};
    Object.keys(usernames).forEach(k => {
      const v = usernames[k];
      if (v && v.uid && v.username) names[v.uid] = v.username;
    });
    const updates = {};
    Object.keys(past).forEach(code => {
      const t = past[code];
      if (t && t.hostUid && !t.hostName && names[t.hostUid]) {
        updates["pastTournaments/" + code + "/hostName"] = names[t.hostUid];
      }
    });
    if (!Object.keys(updates).length) return;
    db().ref().update(updates).catch(e => console.warn("Admin: host name back-fill failed:", e && e.message));
  }

  // The month a tournament ran: the host's event date, else when it was made.
  function tournamentMonth(t) {
    const d = t && t.eventDetails && t.eventDetails.date;
    if (typeof d === "string" && /^\d{4}-\d{2}/.test(d)) return d.slice(0, 7);
    const c = String((t && (t.createdAt || t.archivedAt)) || "");
    return /^\d{4}-\d{2}/.test(c) ? c.slice(0, 7) : "";
  }

  function summarize() {
    const past = data.past || {};
    const tournaments = Object.keys(past).map(code => past[code]).filter(t => t && typeof t === "object");

    const months = C.lastMonths(12);
    const perMonth = {};
    months.forEach(k => { perMonth[k] = { tournaments: 0, players: 0 }; });

    const formats = {};
    const hosts = {};
    const blades = {};
    let entries = 0;
    tournaments.forEach(t => {
      const regs = t.registrants && typeof t.registrants === "object" ? Object.values(t.registrants) : [];
      entries += regs.length;
      const m = tournamentMonth(t);
      if (perMonth[m]) { perMonth[m].tournaments++; perMonth[m].players += regs.length; }
      const f = FORMAT_LABELS[t.mode] || "Other";
      formats[f] = (formats[f] || 0) + 1;
      if (t.hostUid) {
        const h = hosts[t.hostUid] || (hosts[t.hostUid] = { tournaments: 0, players: 0 });
        h.tournaments++; h.players += regs.length;
      }
      regs.forEach(r => (Array.isArray(r && r.deck) ? r.deck : []).forEach(slot => {
        const b = slot && slot.parts && slot.parts.blade;
        if (typeof b === "string" && b) blades[b] = (blades[b] || 0) + 1;
      }));
    });

    // uid -> username, for the organizer chart. Emails are never shown.
    const names = {};
    const un = data.usernames || {};
    Object.keys(un).forEach(k => {
      const v = un[k];
      if (v && v.uid) names[v.uid] = v.username || k;
    });

    // Presence: lastSeen is the newest heartbeat; connections means online now.
    const pres = data.presence || {};
    const nowMs = Date.now();
    const DAY = 864e5;
    const act = { online: 0, day: 0, week: 0, month: 0 };
    Object.keys(pres).forEach(uid => {
      const p = pres[uid] || {};
      const online = !!(p.connections && Object.keys(p.connections).length);
      const age = typeof p.lastSeen === "number" ? nowMs - p.lastSeen : Infinity;
      if (online) act.online++;
      if (online || age <= DAY) act.day++;
      if (online || age <= 7 * DAY) act.week++;
      if (online || age <= 30 * DAY) act.month++;
    });

    return {
      months, perMonth, formats, hosts, blades, names, act,
      tournaments: tournaments.length,
      entries,
      avg: tournaments.length ? entries / tournaments.length : 0,
      accounts: data.usernames ? Object.keys(data.usernames).length : null,
      live: Object.keys(data.open || {}).length
    };
  }

  // ---- views -----------------------------------------------------------------

  function lockedView() {
    return `
      <div class="org-locked">
        <div class="org-locked-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
        </div>
        <h3 class="org-locked-title">Admin is locked</h3>
        <p class="org-locked-text">The Admin dashboard is for <strong>Developer</strong> accounts only.</p>
        <a class="btn org-locked-btn" href="./">Back to start</a>
      </div>`;
  }

  function dashboardView() {
    if (data === null) return `<p class="org-empty">Loading the dashboard…</p>`;
    const s = summarize();
    const stat = (n, label, accent) =>
      `<div class="org-stat${accent ? " is-accent" : ""}"><b>${n == null ? "—" : n}</b><span>${label}</span></div>`;

    const players = monthMetric === "players";
    const activity = [
      { label: "Online now", value: s.act.online },
      { label: "Last 24 hours", value: s.act.day },
      { label: "Last 7 days", value: s.act.week },
      { label: "Last 30 days", value: s.act.month }
    ];
    const formats = Object.keys(s.formats).map(k => ({ label: k, value: s.formats[k] }))
      .sort((a, b) => b.value - a.value);
    const hosts = Object.keys(s.hosts).map(uid => ({
      label: s.names[uid] || "Unknown account", value: s.hosts[uid].tournaments, players: s.hosts[uid].players
    })).sort((a, b) => b.value - a.value || b.players - a.players).slice(0, 8);
    const blades = Object.keys(s.blades).map(k => ({ label: k, value: s.blades[k] }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, 10);
    const updated = new Date(data.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    return `
      ${loadError ? `<p class="org-error">${esc(loadError)}</p>` : ""}
      <div class="org-stats adm-stats">
        ${stat(s.accounts == null ? null : fmt(s.accounts), "Accounts", true)}
        ${stat(fmt(s.act.online), "Online now")}
        ${stat(fmt(s.live), "Live tournaments")}
        ${stat(fmt(s.tournaments), "Tournaments run")}
        ${stat(fmt(s.entries), "Player entries")}
        ${stat(s.avg ? s.avg.toFixed(1) : "0", "Avg per tournament")}
      </div>
      ${C.columns({
        title: players ? "Players per month" : "Tournaments per month",
        sub: "Last 12 months, by event date. Players counts every registration.",
        months: s.months,
        values: s.months.map(k => s.perMonth[k][monthMetric]),
        unit: players ? ["player", "players"] : ["tournament", "tournaments"],
        tabs: [{ id: "tournaments", label: "Tournaments" }, { id: "players", label: "Players" }],
        active: monthMetric,
        table: {
          head: ["Month", "Tournaments", "Players"],
          rows: s.months.map(k => [C.monthLong(k), fmt(s.perMonth[k].tournaments), fmt(s.perMonth[k].players)])
        }
      })}
      ${C.bars("Active players", "Accounts seen in each window (each includes the shorter ones).",
        activity, i => fmt(i.value), "No activity recorded yet.")}
      ${C.bars("Top organizers", "By finished tournaments hosted.",
        hosts, i => plural(i.value, "event", "events") + " · " + fmt(i.players) + " players", "No finished tournaments yet.")}
      ${C.bars("Most-registered blades", "From the combos players registered with.",
        blades, i => fmt(i.value), "No registered combos yet.")}
      ${C.bars("Tournament formats", "Finished tournaments by format.",
        formats, i => fmt(i.value), "No finished tournaments yet.")}
      <div class="org-actions adm-actions">
        <span class="adm-updated">Updated ${esc(updated)}</span>
        <a class="btn btn-sm" href="developer/">Developer tools</a>
        <button type="button" class="btn btn-sm" id="adm-refresh">Refresh</button>
      </div>`;
  }

  function render() {
    const root = document.getElementById("admin-content");
    if (!root) return;
    const user = me();
    let body;
    if (!user) body = `<p class="org-empty">Sign in with a Developer account to see the dashboard.</p>`;
    else if (!profileReady()) body = `<p class="org-empty">Loading…</p>`;
    else if (!isDev()) body = lockedView();
    else body = dashboardView();
    root.innerHTML = body;

    C.wire(root, metric => { monthMetric = metric; render(); });
    const refresh = root.querySelector("#adm-refresh");
    if (refresh) refresh.addEventListener("click", () => { data = null; loadingFor = ""; render(); start(); });
  }

  function start() {
    const user = me();
    if (!user || !profileReady() || !isDev()) return;
    if (loadingFor === user.uid) return;   // loaded, or loading
    load(user.uid).then(render);
  }

  function go() { render(); start(); }
  window.renderAdmin = go;
  window.addEventListener("userprofilechange", go);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
  else go();
  if (typeof window.onAuthChange === "function") window.onAuthChange(() => setTimeout(go, 0));
})();
