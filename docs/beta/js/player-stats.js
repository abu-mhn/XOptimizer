// docs/js/player-stats.js — one player's tournament record, for the Home
// welcome card and the Profile page.
//
// Built from public data: the archived tournaments (pastTournaments) and the
// season ranking (ranking). A player is matched in an archive by
//   * a registration they made themselves (createdBy === their uid), or
//   * a registration under their exact username (case-insensitive) —
//     how a host types in a player who has an account.
// Matches are the scored ones where they played: byes, unplayed and drawn
// matches don't count.
//
// PlayerStats.load(uid, username) -> Promise<{
//   played, wins, losses, winRate (0–100 or null), tournaments,
//   best (best finishing place or null), recent: [match…] newest first,
//   rank (season position or null), points (season points)
// }>
(function () {
  "use strict";

  let pastPromise = null;   // pastTournaments, read once per page

  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }
  function readPast() {
    const d = db();
    if (!d) return Promise.resolve({});
    if (!pastPromise) {
      pastPromise = d.ref("pastTournaments").once("value").then(s => s.val() || {})
        .catch(e => { pastPromise = null; throw e; });
    }
    return pastPromise;
  }
  function key(name) {
    return String(name || "").trim().toLowerCase().replace(/[.#$/\[\]]/g, "_");
  }

  function eventDay(t) {
    const d = t.eventDetails && t.eventDetails.date;
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
    const c = new Date(t.createdAt || t.archivedAt || "");
    if (isNaN(c.getTime())) return "";
    return c.getFullYear() + "-" + String(c.getMonth() + 1).padStart(2, "0") + "-" + String(c.getDate()).padStart(2, "0");
  }

  function roundLabel(m) {
    if (m.round === "f") return "Final";
    if (m.round === "3rd") return "3rd place match";
    if (m.round === "5th") return "5th place match";
    if (m.bracket) return "Knockout";
    return "Swiss";
  }

  function compute(past, uid, username) {
    const me = String(username || "").trim().toLowerCase();
    const out = { played: 0, wins: 0, losses: 0, winRate: null, tournaments: 0, best: null, recent: [] };
    const all = [];
    Object.keys(past).forEach(code => {
      const t = past[code];
      if (!t || typeof t !== "object") return;
      const names = new Set();
      Object.values(t.registrants || {}).forEach(r => {
        if (!r || typeof r.name !== "string") return;
        const n = r.name.trim();
        if ((uid && r.createdBy === uid && !r.isGuest) || (me && n.toLowerCase() === me)) names.add(n.toLowerCase());
      });
      if (!names.size) return;
      out.tournaments++;
      const day = eventDay(t);
      Object.keys(t.matches || {}).forEach(id => {
        const m = t.matches[id];
        if (!m || m.bye || typeof m.scoreA !== "number" || typeof m.scoreB !== "number" || m.scoreA === m.scoreB) return;
        const a = String(m.a || "").trim(), b = String(m.b || "").trim();
        const mineA = names.has(a.toLowerCase()), mineB = names.has(b.toLowerCase());
        if (mineA === mineB) return;   // not theirs (or, oddly, both sides)
        const my = mineA ? m.scoreA : m.scoreB;
        const their = mineA ? m.scoreB : m.scoreA;
        const won = my > their;
        out.played++;
        if (won) out.wins++; else out.losses++;
        all.push({
          event: (t.tournamentName || "").trim() || "Untitled tournament",
          day, round: roundLabel(m), opponent: mineA ? b : a, my, their, won,
          order: day + "|" + (m.bracket ? "b" : "a") + "|" + String(m.round).padStart(3, "0")
        });
      });
      // Best finish, using the Tournament page's own placement rules.
      if (typeof computeTournamentPlacements === "function") {
        try {
          computeTournamentPlacements(t).forEach(p => {
            if (p && p.name && names.has(String(p.name).trim().toLowerCase()) &&
                (out.best == null || p.place < out.best)) out.best = p.place;
          });
        } catch (e) { /* an odd archive shouldn't break the profile */ }
      }
    });
    out.winRate = out.played ? Math.round((out.wins / out.played) * 100) : null;
    out.recent = all.sort((x, y) => y.order.localeCompare(x.order)).slice(0, 5);
    return out;
  }

  function seasonRank(username) {
    const d = db();
    const k = key(username);
    if (!d || !k) return Promise.resolve({ rank: null, points: 0 });
    return d.ref("ranking").once("value").then(s => {
      const list = Object.entries(s.val() || {})
        .map(([kk, v]) => ({ k: kk, points: (v && Number(v.points)) || 0 }))
        .filter(r => r.points > 0)
        .sort((a, b) => b.points - a.points);
      const i = list.findIndex(r => r.k === k);
      return { rank: i >= 0 ? i + 1 : null, points: i >= 0 ? list[i].points : 0 };
    }).catch(() => ({ rank: null, points: 0 }));
  }

  // The official win/loss counter (winRates/{name}), the same one the
  // Profile page and profile cards show. Null when there's no record.
  function officialRecord(username) {
    const d = db();
    const k = key(username);
    if (!d || !k) return Promise.resolve(null);
    return d.ref("winRates/" + k).once("value").then(s => s.val()).catch(() => null);
  }

  function load(uid, username) {
    return Promise.all([readPast().catch(() => ({})), seasonRank(username), officialRecord(username)])
      .then(([past, r, official]) => {
        const out = Object.assign(compute(past, uid, username), r);
        const w = (official && official.wins) || 0;
        const l = (official && official.losses) || 0;
        const t = (official && official.ties) || 0;
        if (w + l + t > 0) {
          // Prefer the counter so every screen shows the same numbers.
          out.wins = w; out.losses = l; out.ties = t;
          out.played = w + l + t;
          out.winRate = Math.round((w / out.played) * 100);
        }
        return out;
      });
  }

  function placeLabel(n) {
    if (n == null) return "—";
    return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th";
  }

  window.PlayerStats = { load, compute, placeLabel };
})();
