// docs/js/organizer-core.js — the organizer's player list.
//
// Every player who joins a tournament is filed under the organizer who runs
// it (the host), so an organizer can see everyone who has played at their
// events and how many players that adds up to.
//
// Stored at organizerPlayers/{organizerUid}/{playerKey}/{tournamentCode}:
//   { name, at, event }
// one child per tournament the player joined. Counting children is the whole
// aggregation — the same shape as judgeStats — so a write is idempotent and
// nothing ever has to be read back before it is written.
//
// Who writes it:
//   * the host's own device, live, while their room is open (players appear
//     as soon as they register; someone who leaves before the start is
//     taken back out);
//   * whoever archives the finished tournament (the host or a Developer);
//   * the Organizer page, which back-fills the organizer's own past
//     tournaments the first time it is opened.
// The database rules let the organizer and Developer accounts write it, and
// only the organizer (or a Developer) read it.
(function () {
  "use strict";

  // One person, one key, across tournaments.
  //   An account that registered itself  -> "u_<uid>" (survives renames)
  //   A guest typed in by the host       -> "n_<name>" (case / spacing folded)
  // A registrant added by the host is a guest even when it carries the
  // host's uid as createdBy, which is why isGuest is checked first.
  function playerKey(r) {
    if (!r) return "";
    if (!r.isGuest && typeof r.createdBy === "string" && r.createdBy) {
      return "u_" + r.createdBy.replace(/[.#$\[\]\/]/g, "_").slice(0, 128);
    }
    const name = String(r.name || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!name) return "";
    return "n_" + name.replace(/[.#$\[\]\/]/g, "_").slice(0, 60);
  }

  // The day the tournament ran: the host's event date, else the day it was
  // created. Fixed per tournament, so rewriting an entry never changes it.
  function eventDay(state) {
    const d = state && state.eventDetails && state.eventDetails.date;
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
    return String((state && (state.createdAt || state.archivedAt)) || new Date().toISOString()).slice(0, 32);
  }

  // { playerKey: { name, at, event } } for everyone registered in `state`.
  function entriesFor(state) {
    const out = {};
    const regs = (state && state.registrants) || {};
    const at = eventDay(state);
    const event = String((state && state.tournamentName) || "").trim().slice(0, 80);
    Object.keys(regs).forEach(id => {
      const r = regs[id];
      const key = playerKey(r);
      const name = String((r && r.name) || "").trim().slice(0, 60);
      if (!key || !name || out[key]) return;
      out[key] = event ? { name, at, event } : { name, at };
    });
    return out;
  }

  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }

  // Write this tournament's players under the organizer. `previous` (the keys
  // written earlier in this session) lets players who have since left be taken
  // back out; without it nothing is removed.
  function write(orgUid, code, state, previous) {
    const d = db();
    if (!d || !orgUid || !code || !state) return Promise.resolve(null);
    const now = entriesFor(state);
    const updates = {};
    Object.keys(now).forEach(k => {
      updates["organizerPlayers/" + orgUid + "/" + k + "/" + code] = now[k];
    });
    if (previous) {
      Object.keys(previous).forEach(k => {
        if (!now[k]) updates["organizerPlayers/" + orgUid + "/" + k + "/" + code] = null;
      });
    }
    if (!Object.keys(updates).length) return Promise.resolve(now);
    return d.ref().update(updates).then(() => now);
  }

  // Live sync from the host's device. Called on every render of a room they
  // host; only writes when the player list has actually changed.
  const synced = {};      // code -> { signature, entries }
  let broken = false;     // a write was refused (rules not deployed): stop trying
  function syncLive(code, state) {
    if (broken || !code || !state) return;
    const user = typeof window.getCurrentUser === "function" ? window.getCurrentUser() : null;
    if (!user || !state.hostUid || state.hostUid !== user.uid) return;
    const now = entriesFor(state);
    const signature = JSON.stringify(now);
    const prev = synced[code];
    if (prev && prev.signature === signature) return;
    synced[code] = { signature, entries: now };
    write(user.uid, code, state, prev ? prev.entries : null).catch(e => {
      delete synced[code];
      if (/permission|denied/i.test((e && e.message) || "")) broken = true;
      console.warn("Organizer player list write failed:", e && e.message);
    });
  }

  window.OrganizerPlayers = { playerKey, entriesFor, eventDay, write, syncLive };
})();
