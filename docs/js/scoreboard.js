// docs/js/scoreboard.js - landscape-activated match scoreboard overlay
// ================= SCOREBOARD =================
let scoreboardEnabled = false;
let scoreboardSaveCallback = null;

(function () {
  let scoreA = 0;
  let scoreB = 0;
  // Round indicator. Each scoring button press counts; every 3 presses
  // (across both sides combined) advances the displayed round.
  //
  // The same counter drives the bey indicator: a round is fought with three
  // beys, so the press count within the current round IS the bey in play.
  // Press 1st Bey → 2nd → 3rd, and rolling into the next round puts the 1st
  // bey back up.
  let scorePresses = 0;
  const PRESSES_PER_ROUND = 3;
  const BEYS_PER_ROUND = PRESSES_PER_ROUND;

  // Undo history, one stack per side. Every scoring press records the points
  // it actually applied, so a swipe-down can put the score back exactly as it
  // was before that tap — undoing a Burst returns 2 points, not 1.
  let pressHistory = { a: [], b: [] };
  function clearPressHistory() {
    pressHistory = { a: [], b: [] };
  }
  // Optional callback fired on every score change (re-keyed to the original
  // A/B order), so the running score can be pushed to the room and shown live
  // on the tournament Calling Monitor.
  let scoreboardScoreChange = null;
  // Fired once when the board is closed without saving (X / Escape).
  let scoreboardCancelCallback = null;

  const overlay = document.getElementById("scoreboard-overlay");
  const scoreAEl = document.getElementById("score-a");
  const scoreBEl = document.getElementById("score-b");
  const labelA = overlay?.querySelector(".scoreboard-left .scoreboard-player-label");
  const labelB = overlay?.querySelector(".scoreboard-right .scoreboard-player-label");
  const resetBtn = document.getElementById("scoreboard-reset");
  const closeBtn = document.getElementById("scoreboard-close");
  const exitBtn = document.getElementById("scoreboard-exit");
  const leftSide = document.getElementById("scoreboard-left");
  const rightSide = document.getElementById("scoreboard-right");
  const roundEl = document.getElementById("scoreboard-round");
  const beyEl = document.getElementById("scoreboard-bey");

  if (!overlay) return;

  // ---- Live camera (tournament matches) ----
  // The caller passes opts.liveCam = { start() -> Promise<MediaStream>, stop() }
  // when the match can be streamed to the Calling Monitor (tournament.js does
  // the streaming). The board only shows the Live button and a small preview
  // so the judge can aim the phone at the stadium.
  let liveCamCtl = null;
  let liveCamOn = false;
  let liveCamBusy = false;
  // Starting the camera (permission prompt, camera hand-off) can make Android
  // drop fullscreen / the landscape lock for a moment, which fires a
  // "turned to portrait" event. Until this time, the orientation handler
  // waits and re-checks instead of closing the board and resetting the match.
  let sbOrientGraceUntil = 0;
  const liveBtn = document.createElement("button");
  liveBtn.type = "button";
  liveBtn.id = "sb-live";
  liveBtn.className = "scoreboard-reset sb-live hidden";
  liveBtn.title = "Show this camera on the Calling Monitor";
  liveBtn.setAttribute("aria-label", "Show this camera live on the Calling Monitor");
  liveBtn.setAttribute("aria-pressed", "false");
  liveBtn.innerHTML = '<span class="sb-live-dot" aria-hidden="true"></span><span class="sb-live-text">Live</span>';
  overlay.querySelector(".scoreboard-divider")?.appendChild(liveBtn);
  // The preview is also the way into the instant replay: tap it to look back
  // at the last moments (a finish the judge wants to check).
  const livePreviewWrap = document.createElement("button");
  livePreviewWrap.type = "button";
  livePreviewWrap.className = "sb-live-preview hidden";
  livePreviewWrap.title = "Tap to watch full screen";
  livePreviewWrap.setAttribute("aria-label", "Watch the live camera full screen");
  const livePreview = document.createElement("video");
  livePreview.className = "sb-live-preview-video";
  livePreview.muted = true;
  livePreview.autoplay = true;
  livePreview.playsInline = true;
  livePreview.setAttribute("playsinline", "");
  livePreview.setAttribute("aria-hidden", "true");
  livePreviewWrap.appendChild(livePreview);
  livePreviewWrap.insertAdjacentHTML("beforeend", '<span class="sb-live-preview-hint" aria-hidden="true">&#x26F6; Full screen</span>');
  overlay.appendChild(livePreviewWrap);

  // ---- Full-screen live view ----
  // Turning Live on opens the camera full screen over the board, so the judge
  // can actually see the stadium. Replay is one tap away from here. Closing
  // it only hides the big view: the stream keeps going to the Calling
  // Monitor, the small preview stays, and the board underneath is untouched
  // (it was never changed). Tapping the small preview opens it again.
  const liveFull = document.createElement("div");
  liveFull.className = "sb-livefull hidden";
  liveFull.setAttribute("role", "dialog");
  liveFull.setAttribute("aria-label", "Live camera");
  liveFull.innerHTML =
    '<video class="sb-livefull-video" muted autoplay playsinline aria-hidden="true"></video>' +
    '<div class="sb-livefull-top">' +
      '<span class="sb-livefull-tag"><span class="sb-live-dot" aria-hidden="true"></span>LIVE</span>' +
      '<span class="sb-lf-round"><span class="sb-lf-round-r">1st Round</span><span class="sb-lf-round-b">1st Bey</span></span>' +
      '<button type="button" class="sb-livefull-replay">&#x27F2; Replay</button>' +
      '<button type="button" class="sb-livefull-close" title="Back to scoreboard" aria-label="Back to scoreboard">&times;</button>' +
    '</div>';
  overlay.appendChild(liveFull);
  const liveFullVideo = liveFull.querySelector(".sb-livefull-video");

  // Score from the camera view: one panel per side of the board, each a copy
  // of that side's finish buttons. A tap presses the board's own button, so
  // the score, sound, undo history and save all work exactly as on the board.
  // "Left"/"right" follow the board (side a / side b), swaps included.
  const LF_FINISHES = [["Spin", "1"], ["Over", "2"], ["Burst", "2"], ["Extreme", "3"]];
  function lfPanel(side) {
    return '<div class="sb-lf-side sb-lf-' + side + '">' +
      '<div class="sb-lf-head"><span class="sb-lf-name"></span><span class="sb-lf-score">0</span></div>' +
      LF_FINISHES.map(([label, d]) =>
        '<button type="button" class="sb-lf-btn" data-lf-side="' + side + '" data-lf-label="' + label + '">' +
        label + ' <small>+' + d + '</small></button>').join("") +
      '<button type="button" class="sb-lf-undo" data-lf-undo="' + side + '" title="Undo this side\'s last score">&#x21B6; Undo</button>' +
    '</div>';
  }
  liveFull.insertAdjacentHTML("beforeend", lfPanel("a") + lfPanel("b") +
    '<button type="button" class="sb-lf-save hidden">&#x2713; Save score</button>');
  const lfSave = liveFull.querySelector(".sb-lf-save");
  function boardFinishBtn(side, label) {
    return Array.from(overlay.querySelectorAll('.sb-btn[data-side="' + side + '"]'))
      .find(b => b.textContent.trim() === label) || null;
  }
  liveFull.querySelectorAll(".sb-lf-btn").forEach(btn => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const target = boardFinishBtn(btn.dataset.lfSide, btn.dataset.lfLabel);
    if (target) target.click();
  }));
  liveFull.querySelectorAll(".sb-lf-undo").forEach(btn => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    undoLastPress(btn.dataset.lfUndo);
  }));
  lfSave.addEventListener("click", (e) => {
    e.stopPropagation();
    if (closeBtn && !closeBtn.classList.contains("hidden")) closeBtn.click();
  });
  function paintLiveFullScore() {
    const names = overlay.querySelectorAll(".scoreboard-side .scoreboard-player-name");
    const setTxt = (sel, txt) => { const el = liveFull.querySelector(sel); if (el) el.textContent = txt; };
    setTxt(".sb-lf-a .sb-lf-name", names[0] ? names[0].textContent : "A");
    setTxt(".sb-lf-b .sb-lf-name", names[1] ? names[1].textContent : "B");
    setTxt(".sb-lf-a .sb-lf-score", scoreAEl.textContent);
    setTxt(".sb-lf-b .sb-lf-score", scoreBEl.textContent);
    if (roundEl) setTxt(".sb-lf-round-r", roundEl.textContent);
    if (beyEl) setTxt(".sb-lf-round-b", beyEl.textContent);
    lfSave.classList.toggle("hidden", !closeBtn || closeBtn.classList.contains("hidden"));
  }
  liveFullVideo.muted = true;
  liveFullVideo.playsInline = true;
  function openLiveFull() {
    if (!liveCamOn || !livePreview.srcObject) return;
    if (liveFullVideo.srcObject !== livePreview.srcObject) liveFullVideo.srcObject = livePreview.srcObject;
    liveFull.classList.remove("hidden");
    paintLiveFullScore();
    const p = liveFullVideo.play();
    if (p && p.catch) p.catch(() => {});
  }
  function closeLiveFull() {
    liveFull.classList.add("hidden");
    try { liveFullVideo.pause(); } catch (e) {}
    liveFullVideo.srcObject = null;
  }
  // Taps on the full view never reach the board underneath.
  ["click", "pointerdown", "touchstart"].forEach(ev =>
    liveFull.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
  liveFull.querySelector(".sb-livefull-close").addEventListener("click", closeLiveFull);

  // ---- Instant replay ----
  // While Live is on, the phone keeps the recent video on the device (nothing
  // is uploaded). Two recorders run 30s apart and each starts over every 60s,
  // so at any moment one of them holds at least the last 30s. A replay takes
  // whatever the older one has so far, which is a complete, playable file.
  const REPLAY_SEG_MS = 60000;
  const REPLAY_STAGGER_MS = 30000;
  const REPLAY_LEAD_S = 10;        // replay starts this many seconds before now
  const REPLAY_RATES = [1, 0.5, 0.25];
  let replayStream = null;
  let replaySlots = [];
  let replayStaggerTimer = null;
  let replayUrl = null;

  function replayMime() {
    if (typeof MediaRecorder !== "function") return null;
    // VP8 first: most phones encode it in hardware. VP9 is done by the CPU
    // and, with two recorders running, is what made phones run hot.
    const types = ["video/webm;codecs=vp8", "video/webm", "video/mp4", "video/webm;codecs=vp9"];
    for (const t of types) {
      try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (e) {}
    }
    return "";
  }
  function startReplaySlot(i) {
    if (!replayStream) return;
    const mime = replayMime();
    if (mime === null) return;
    let rec;
    try {
      rec = new MediaRecorder(replayStream, mime ? { mimeType: mime, videoBitsPerSecond: 1500000 } : undefined);
    } catch (e) { return; }
    const slot = { rec, chunks: [], startedAt: Date.now(), timer: null, waiters: [] };
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) slot.chunks.push(e.data);
      const w = slot.waiters.splice(0);
      w.forEach(fn => fn());
    };
    try { rec.start(1000); } catch (e) { return; }
    slot.timer = setTimeout(() => {
      try { rec.ondataavailable = null; rec.stop(); } catch (e) {}
      startReplaySlot(i);
    }, REPLAY_SEG_MS);
    replaySlots[i] = slot;
  }
  function startReplayBuffer(stream) {
    stopReplayBuffer();
    if (typeof MediaRecorder !== "function") return;
    replayStream = stream;
    startReplaySlot(0);
    replayStaggerTimer = setTimeout(() => startReplaySlot(1), REPLAY_STAGGER_MS);
  }
  function stopReplayBuffer() {
    clearTimeout(replayStaggerTimer);
    replaySlots.forEach(sl => {
      if (!sl) return;
      clearTimeout(sl.timer);
      try { sl.rec.ondataavailable = null; if (sl.rec.state !== "inactive") sl.rec.stop(); } catch (e) {}
    });
    replaySlots = [];
    replayStream = null;
  }
  // The recording so far from the recorder that has been running longest.
  function captureReplay() {
    return new Promise(resolve => {
      const sl = replaySlots.filter(x => x && x.rec.state === "recording")
        .sort((a, b) => a.startedAt - b.startedAt)[0];
      if (!sl) { resolve(null); return; }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(sl.chunks.length ? new Blob(sl.chunks, { type: sl.rec.mimeType || "video/webm" }) : null);
      };
      sl.waiters.push(finish);
      try { sl.rec.requestData(); } catch (e) { finish(); }
      setTimeout(finish, 700);
    });
  }

  const replayEl = document.createElement("div");
  replayEl.className = "sb-replay hidden";
  replayEl.innerHTML =
    '<video class="sb-replay-video" playsinline muted></video>' +
    '<div class="sb-replay-top">' +
      '<span class="sb-replay-tag">REPLAY</span>' +
      '<span class="sb-replay-time">&minus;0.0s</span>' +
      '<button type="button" class="sb-replay-close">Back to live &times;</button>' +
    '</div>' +
    '<div class="sb-replay-bar">' +
      '<input type="range" class="sb-replay-seek" min="0" max="1000" value="1000" aria-label="Replay position">' +
      '<div class="sb-replay-btns">' +
        '<button type="button" data-skip="-5">&minus;5s</button>' +
        '<button type="button" data-skip="-1">&minus;1s</button>' +
        '<button type="button" class="sb-replay-play" aria-label="Play or pause">&#10074;&#10074;</button>' +
        '<button type="button" data-skip="1">+1s</button>' +
        '<button type="button" class="sb-replay-rate" aria-label="Playback speed">1&times;</button>' +
      '</div>' +
    '</div>';
  overlay.appendChild(replayEl);
  const rv = replayEl.querySelector(".sb-replay-video");
  const rSeek = replayEl.querySelector(".sb-replay-seek");
  const rTime = replayEl.querySelector(".sb-replay-time");
  const rPlay = replayEl.querySelector(".sb-replay-play");
  const rRate = replayEl.querySelector(".sb-replay-rate");
  let rSeeking = false;
  const replayOpen = () => !replayEl.classList.contains("hidden");

  // Recorded files carry no length, so the browser reports Infinity until it
  // has been made to scan to the end once.
  function whenReplayDuration() {
    return new Promise(resolve => {
      if (isFinite(rv.duration) && rv.duration > 0) { resolve(); return; }
      let done = false;
      const fin = () => { if (done) return; done = true; rv.removeEventListener("durationchange", on); resolve(); };
      const on = () => { if (isFinite(rv.duration) && rv.duration > 0) fin(); };
      rv.addEventListener("durationchange", on);
      try { rv.currentTime = 1e101; } catch (e) {}
      setTimeout(fin, 2000);
    });
  }
  function replayDur() { return isFinite(rv.duration) && rv.duration > 0 ? rv.duration : 0; }
  function paintReplay() {
    const d = replayDur();
    const t = Math.min(rv.currentTime || 0, d);
    rTime.textContent = "\u2212" + Math.max(0, d - t).toFixed(1) + "s";
    if (!rSeeking) rSeek.value = d ? String(Math.round((t / d) * 1000)) : "1000";
    rPlay.innerHTML = rv.paused ? "&#9654;" : "&#10074;&#10074;";
  }
  ["timeupdate", "play", "pause", "seeked", "ended"].forEach(ev => rv.addEventListener(ev, paintReplay));

  function openReplay() {
    if (replayOpen()) return;
    livePreviewWrap.classList.add("is-busy");
    liveFull.classList.add("is-busy");
    captureReplay().then(blob => {
      livePreviewWrap.classList.remove("is-busy");
      liveFull.classList.remove("is-busy");
      if (!blob) {
        alert(typeof MediaRecorder === "function"
          ? "Nothing recorded yet. Give it a second, then tap again."
          : "Replay isn't supported in this browser.");
        return;
      }
      if (replayUrl) URL.revokeObjectURL(replayUrl);
      replayUrl = URL.createObjectURL(blob);
      rv.playbackRate = 1;
      rRate.innerHTML = "1&times;";
      rv.src = replayUrl;
      replayEl.classList.remove("hidden");
      rv.addEventListener("loadedmetadata", function once() {
        rv.removeEventListener("loadedmetadata", once);
        whenReplayDuration().then(() => {
          const d = replayDur();
          rv.currentTime = Math.max(0, d - REPLAY_LEAD_S);
          const p = rv.play();
          if (p && p.catch) p.catch(() => {});
          paintReplay();
        });
      });
    });
  }
  function closeReplay() {
    if (!replayOpen()) return;
    try { rv.pause(); } catch (e) {}
    rv.removeAttribute("src");
    try { rv.load(); } catch (e) {}
    if (replayUrl) { URL.revokeObjectURL(replayUrl); replayUrl = null; }
    replayEl.classList.add("hidden");
  }
  livePreviewWrap.addEventListener("click", (e) => { e.stopPropagation(); if (liveCamOn) openLiveFull(); });
  liveFull.querySelector(".sb-livefull-replay").addEventListener("click", () => { if (liveCamOn) openReplay(); });
  // Taps on the replay never reach the board underneath.
  ["click", "pointerdown", "touchstart"].forEach(ev =>
    replayEl.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
  replayEl.querySelector(".sb-replay-close").addEventListener("click", closeReplay);
  rPlay.addEventListener("click", () => {
    const d = replayDur();
    if (rv.ended || (d && rv.currentTime >= d - 0.05)) rv.currentTime = Math.max(0, d - REPLAY_LEAD_S);
    const p = rv.paused ? rv.play() : (rv.pause(), null);
    if (p && p.catch) p.catch(() => {});
  });
  replayEl.querySelectorAll("[data-skip]").forEach(b => b.addEventListener("click", () => {
    const d = replayDur();
    rv.currentTime = Math.min(d, Math.max(0, (rv.currentTime || 0) + Number(b.getAttribute("data-skip"))));
  }));
  rRate.addEventListener("click", () => {
    const i = REPLAY_RATES.indexOf(rv.playbackRate);
    const r = REPLAY_RATES[(i + 1) % REPLAY_RATES.length];
    rv.playbackRate = r;
    rRate.innerHTML = r + "&times;";
  });
  rSeek.addEventListener("input", () => {
    rSeeking = true;
    const d = replayDur();
    if (d) rv.currentTime = (Number(rSeek.value) / 1000) * d;
  });
  rSeek.addEventListener("change", () => { rSeeking = false; paintReplay(); });

  function paintLiveCam() {
    liveBtn.classList.toggle("hidden", !liveCamCtl);
    liveBtn.classList.toggle("is-on", liveCamOn);
    liveBtn.classList.toggle("is-busy", liveCamBusy);
    liveBtn.setAttribute("aria-pressed", liveCamOn ? "true" : "false");
    liveBtn.querySelector(".sb-live-text").textContent = liveCamBusy ? "Starting\u2026" : "Live";
    livePreviewWrap.classList.toggle("hidden", !liveCamOn);
  }
  function stopBoardLiveCam() {
    if (liveCamCtl && (liveCamOn || liveCamBusy)) { try { liveCamCtl.stop(); } catch (e) {} }
    liveCamOn = false;
    liveCamBusy = false;
    closeReplay();
    closeLiveFull();
    stopReplayBuffer();
    livePreview.srcObject = null;
    paintLiveCam();
  }
  // A new match (or none) on the board: whatever was streaming stops.
  function setBoardLiveCam(ctl) {
    stopBoardLiveCam();
    liveCamCtl = ctl && typeof ctl.start === "function" ? ctl : null;
    paintLiveCam();
  }
  liveBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!liveCamCtl || liveCamBusy) return;
    if (liveCamOn) { stopBoardLiveCam(); return; }
    const ctl = liveCamCtl;
    liveCamBusy = true;
    sbOrientGraceUntil = Date.now() + 15000;
    paintLiveCam();
    // Once the camera has settled, give the phone a moment to rotate back,
    // and take the landscape lock back if Android dropped it.
    const settle = () => {
      sbOrientGraceUntil = Date.now() + 2500;
      if (typeof window.__sbRelock === "function") window.__sbRelock();
      if (typeof window.__sbSyncExit === "function") window.__sbSyncExit();
    };
    ctl.start().then(stream => {
      settle();
      if (liveCamCtl !== ctl || !liveCamBusy) return; // board moved on meanwhile
      liveCamBusy = false;
      liveCamOn = true;
      livePreview.srcObject = stream;
      startReplayBuffer(stream);
      const p = livePreview.play();
      if (p && p.catch) p.catch(() => {});
      paintLiveCam();
      openLiveFull();
    }).catch(err => {
      settle();
      if (liveCamCtl !== ctl) return;
      liveCamBusy = false;
      paintLiveCam();
      if (err && err.message === "cancelled") return;
      const blocked = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
      alert(blocked
        ? "Camera blocked. Allow camera access for this site, then tap Live again."
        : (err && err.message === "unsupported")
          ? "This browser can't stream the camera."
          : (err && err.name === "NotFoundError")
            ? "No camera found on this device."
            : "Couldn't start the camera. Check your connection and try again.");
    });
  });

  // Neutral silhouette shown until a real photo resolves (or kept for
  // accounts with no photo). Matches the placeholder used elsewhere.
  const SB_AVATAR_PH = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%2321262d'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%23484f58'/%3E%3Cpath d='M11 57c0-12 10-20 21-20s21 8 21 20z' fill='%23484f58'/%3E%3C/svg%3E";

  // Paint a player label: avatar above the name. `name` empty / "A" / "B"
  // is the standalone (no-match) board, where the avatar is hidden. For a
  // real player the avatar starts on the placeholder, then the photo is
  // resolved via window.resolveProfilePhoto (defined in tournament.js).
  function setScoreboardLabel(labelEl, name) {
    if (!labelEl) return;
    const display = name || "A";
    const real = !!name && name !== "A" && name !== "B";
    labelEl.innerHTML = '<img class="scoreboard-avatar" alt="">'
      + '<span class="scoreboard-player-name"></span>';
    const img = labelEl.querySelector(".scoreboard-avatar");
    const nameSpan = labelEl.querySelector(".scoreboard-player-name");
    if (nameSpan) nameSpan.textContent = display;
    if (!img) return;
    if (!real) { img.classList.add("hidden"); return; }
    img.src = SB_AVATAR_PH;
    if (typeof window.resolveProfilePhoto === "function") {
      window.resolveProfilePhoto(name).then(photo => {
        if (photo) img.src = photo;
      }).catch(() => {});
    }
    if (typeof window.applyAchievementFrame === "function") window.applyAchievementFrame(img, name);
  }

  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function currentRound() {
    return Math.floor(scorePresses / PRESSES_PER_ROUND) + 1;
  }

  // Which bey is up: 1–3, restarting at 1 on every new round.
  function currentBey() {
    return (scorePresses % BEYS_PER_ROUND) + 1;
  }

  // Revert the most recent scoring press on `side`, restoring the score to
  // what it was before that tap. The shared press counter steps back too, so
  // the bey chip and the round counter rewind with it — undoing the 1st bey of
  // a new round drops back to the 3rd bey of the round before. Does nothing
  // when that side has nothing left to undo, so the score can't fall below
  // whatever it was loaded with.
  function undoLastPress(side) {
    const stack = pressHistory[side];
    if (!stack || !stack.length) return;
    const delta = stack.pop();
    if (side === "a") scoreA = Math.max(0, scoreA - delta);
    else scoreB = Math.max(0, scoreB - delta);
    scorePresses = Math.max(0, scorePresses - 1);
    updateDisplay();
  }

  // The save check only shows once there is a score to save: a 0-0 board
  // has nothing to record, and an accidental tap used to mark the match
  // Completed with no score at all.
  function paintSaveBtn() {
    closeBtn?.classList.toggle("hidden", !scoreboardSaveCallback || (scoreA === 0 && scoreB === 0));
  }
  function updateDisplay() {
    scoreAEl.textContent = scoreA;
    scoreBEl.textContent = scoreB;
    paintSaveBtn();
    if (roundEl) roundEl.textContent = `${ordinal(currentRound())} Round`;
    if (beyEl) beyEl.textContent = `${ordinal(currentBey())} Bey`;
    paintLiveFullScore();
    if (typeof scoreboardScoreChange === "function") {
      // `swapped` (declared below) flips the visible sides — re-key so the
      // callback always receives scores in the original m.a / m.b order.
      const out = swapped ? { scoreA: scoreB, scoreB: scoreA } : { scoreA, scoreB };
      try { scoreboardScoreChange(out); } catch (e) { /* non-fatal */ }
    }
  }

  // iPadOS 13+ Safari/Chrome report the UA as desktop "Macintosh" (no "iPad"),
  // so detect an iPad by its multi-touch MacIntel platform — a real Mac reports
  // 0 touch points, so this stays false on desktop.
  const isIPadOS = navigator.maxTouchPoints > 1 &&
    (navigator.platform === "MacIntel" || /Macintosh/.test(navigator.userAgent));
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIPadOS;

  if (isMobile) {
    const addSwipe = (el, onChange) => {
      let startY = 0;
      let swiping = false;
      el.addEventListener("touchstart", e => { startY = e.touches[0].clientY; swiping = true; }, { passive: true });
      el.addEventListener("touchend", e => {
        if (!swiping) return;
        swiping = false;
        const dy = startY - e.changedTouches[0].clientY;
        if (Math.abs(dy) < 30) return;
        onChange(dy > 0 ? 1 : -1);
      });
    };
    // Swipe down on a side = undo that side's last scoring tap. It used to be a
    // flat -1, which couldn't take back a Burst or an Extreme and left the bey
    // and round counters where they were.
    addSwipe(leftSide, d => { if (d < 0) undoLastPress("a"); });
    addSwipe(rightSide, d => { if (d < 0) undoLastPress("b"); });
    // The gate sits over the board after every score, so the same gesture has
    // to work on its panels — otherwise undo is unreachable for the whole of
    // the match except the opening bey.
    const gateA = overlay.querySelector(".sb-ready-a");
    const gateB = overlay.querySelector(".sb-ready-b");
    if (gateA) addSwipe(gateA, d => { if (d < 0) undoLastPress("a"); });
    if (gateB) addSwipe(gateB, d => { if (d < 0) undoLastPress("b"); });
  }

  const finishSounds = {
    Spin: new Audio("assets/voices/spinFinish.wav"),
    Over: new Audio("assets/voices/overFinish.wav"),
    Burst: new Audio("assets/voices/burstFinish.wav"),
    Extreme: new Audio("assets/voices/extremeFinish.wav")
  };

  const COUNTDOWN_FILES = [
    "assets/voices/ready.wav",
    "assets/voices/set.wav",
    "assets/voices/3.wav",
    "assets/voices/2.wav",
    "assets/voices/1.wav",
    "assets/voices/gooShoot.wav"
  ];
  const countdownClips = COUNTDOWN_FILES.map(src => {
    const a = new Audio(src);
    // Ask for the bytes up front. Only the FIRST word plays off the tap; the
    // rest fire from timers, and a clip still fetching when its timer lands
    // arrives late or not at all.
    try { a.preload = "auto"; } catch (e) {}
    return a;
  });

  // ===== Why this is not just `clip.play()` =====
  //
  // On iOS the countdown was silent from "3" onwards - "Ready" played and
  // nothing after it. Two separate iOS rules cause that, and both have to be
  // handled or the sequence is mute on iPhone:
  //
  // 1. Every HTMLAudioElement needs its own play() inside a user gesture
  //    before it will EVER play. The Ready tap unlocks the clip it starts
  //    then and there, but "set", "3", "2", "1" and "gooShoot" start from
  //    setTimeout - no gesture - so iOS rejects them. The rejection lands in
  //    a .catch() as NotAllowedError, which is why it failed silently.
  //
  // 2. The ring/silent switch mutes HTML5 audio outright. Web Audio with an
  //    audioSession of "playback" is exempt, so a phone on silent still gets
  //    the countdown - which matters when the board is the thing calling the
  //    launch in a room.
  //
  // So the clips are decoded into AudioBuffers and played as buffer sources.
  // A buffer source has no per-element unlock: once the context is running,
  // it can be started from a timer like anything else. The HTMLAudio objects
  // stay as the fallback for browsers without decodeAudioData, and they get
  // the play/pause unlock treatment so that path works on iOS too.
  //
  // This also replaces createMediaElementSource for the gain. That call
  // permanently re-routes an element's output into the graph, so if the
  // context never starts the element is silent even though play() resolves -
  // exactly the failure mode being fixed here.
  const COUNTDOWN_GAIN = 2.0;
  let audioCtx = null;
  let countdownGain = null;
  const countdownBuffers = new Array(COUNTDOWN_FILES.length).fill(null);
  let clipsUnlocked = false;

  function ensureCountdownAmplifier() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return; // unsupported — clips just play at native volume
    try {
      // iOS 16.4+. "playback" tells the OS this is media rather than UI
      // chirps, which exempts it from the ring/silent switch. Unknown values
      // throw on some builds, hence the guard.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch (e) {}
    try {
      audioCtx = new Ctx();
      countdownGain = audioCtx.createGain();
      // HTMLAudio.volume caps at 1.0, so the boost has to happen in the graph.
      countdownGain.gain.value = COUNTDOWN_GAIN;
      countdownGain.connect(audioCtx.destination);
    } catch (e) { audioCtx = null; countdownGain = null; return; }
    decodeCountdownClips();
  }

  // "Gooo Shoot!" is one recording, played as it is. It used to be a brisk
  // "Go Shoot!" that the code stretched at runtime — repeating a slice of the
  // vowel with crossfades to hold the "oo" — because the call was over before
  // the words had finished being read. A recording that is already drawn out
  // does that job properly, so all of it is gone: no slicing, no crossfades,
  // no rebuilt buffer, nothing that can fall out of step with the file.

  // Fetch and decode every clip once. Same origin, so no CORS to negotiate.
  function decodeCountdownClips() {
    if (!audioCtx || typeof fetch !== "function") return;
    COUNTDOWN_FILES.forEach((url, i) => {
      if (countdownBuffers[i]) return;
      fetch(url)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then(buf => new Promise((resolve, reject) => {
          // Safari still wants the callback form of decodeAudioData; the
          // promise form returns undefined there on older builds.
          const out = audioCtx.decodeAudioData(buf, resolve, reject);
          if (out && typeof out.then === "function") out.then(resolve, reject);
        }))
        .then(decoded => { countdownBuffers[i] = decoded; })
        .catch(() => { /* fall back to the HTMLAudio element for this clip */ });
    });
  }

  // Unlock the HTMLAudio fallbacks. Must run INSIDE a user gesture: a muted
  // play/pause is enough to mark each element as user-approved, so a later
  // timer-driven play() is allowed. Without this the fallback path is mute on
  // iOS for every word except the one that played on the tap itself.
  function unlockCountdownClips() {
    if (clipsUnlocked) return;
    clipsUnlocked = true;
    countdownClips.forEach(clip => {
      try {
        const wasMuted = clip.muted;
        clip.muted = true;
        const settle = () => {
          try {
            clip.pause();
            clip.currentTime = 0;
            clip.muted = wasMuted;
          } catch (e) {}
        };
        const p = clip.play();
        if (p && typeof p.then === "function") p.then(settle, settle);
        else settle();
      } catch (e) {}
    });
  }

  // Called on the FIRST Ready tap rather than the second, so there is a whole
  // side's worth of thinking time to finish decoding before the words start.
  function primeCountdownAudio() {
    ensureCountdownAmplifier();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    unlockCountdownClips();
  }

  // Play one countdown clip: buffer source if it decoded, HTMLAudio if not.
  function playCountdownClip(i) {
    if (i == null) return;
    const buf = countdownBuffers[i];
    if (buf && audioCtx && countdownGain && audioCtx.state !== "suspended") {
      try {
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(countdownGain);
        src.start(0);
        return;
      } catch (e) { /* fall through to the element */ }
    }
    const clip = countdownClips[i];
    if (!clip) return;
    try {
      clip.currentTime = 0;
      const p = clip.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (e) {}
  }

  // Time between the START of consecutive countdown clips. Tight enough to
  // feel like the real "Three! Two! One! Let it Rip!" cadence even when the
  // wav files have trailing silence.
  //
  // There used to be a ▶ button in the divider that replayed this on demand.
  // The pre-start gate now runs the countdown itself, before the board is even
  // on screen, so the button had nothing left to do.
  const COUNTDOWN_STEP_MS = 850;

  // ===== Pre-start gate =====
  // The board doesn't go straight to 0-0. Both sides tap Ready, then a
  // 3 - 2 - 1 - Go - Shoot countdown plays, then the board fades in. The gate
  // is a layer INSIDE the overlay rather than a separate screen, so every
  // existing reveal path (tilt, desktop modal, "Show anyway") is untouched:
  // whatever reveals the overlay now reveals the gate, and the board waits
  // underneath it.
  const prestartEl = document.getElementById("sb-prestart");
  const countEl = document.getElementById("sb-count");
  const readyNameA = document.getElementById("sb-ready-name-a");
  const readyNameB = document.getElementById("sb-ready-name-b");

  // Each step's `ms` is how long until the NEXT one. 3 / 2 / 1 sit on the clip
  // cadence; "Go" and "Shoot" are one continuous call from the single
  // gooShoot clip, so only the first of them plays audio.
  // "Ready" and "Set" are a 7-second window on purpose: that is the time it
  // takes to seat the bey on the launcher and get the launcher positioned. It
  // is NOT dead air to be trimmed — cutting it to speaking pace (which this
  // briefly did) leaves players still setting up when "3" lands.
  //
  // What made 7 seconds feel wrong before was that nothing moved during it, so
  // it read as the sequence having stalled. The fix is the `sb-setup` progress
  // bar below, not a shorter window: the bar drains across both words and hits
  // empty exactly as "3" appears, so the wait is visibly a countdown to launch
  // rather than a hang. Change these two and the bar follows automatically —
  // its duration is handed to CSS as a custom property.
  //
  // `hold` keeps the word on screen for its whole step instead of popping back
  // out. The digits pop in and out because each is replaced 850ms later, but a
  // held-then-faded long step leaves the screen blank, and THAT blank is what
  // used to read as a gap between "Ready" and "Set".
  const READY_MS = 2500;
  const SET_MS = 4500;
  const SETUP_MS = READY_MS + SET_MS;       // the 7s setup window

  // Both measured from gooShoot.wav rather than chosen. Its envelope, read
  // as peak level per 10ms frame, runs: quiet until 100ms, "Gooo" from 100 to
  // 555, a gap, "Shoot" from 620 to 725, then tail silence out to 917.
  //
  // So the word on screen changes at 600ms — inside the gap, just before
  // "Shoot" is heard. Any earlier or later and the screen visibly disagrees
  // with the voice.
  //
  // SHOOT_MS then holds the board back until the call has finished and had a
  // beat to land: 600 + 620 = 1220ms against 917ms of audio.
  //
  // Re-record the clip and both need re-measuring against the new envelope.
  const GO_MS = 600;
  const SHOOT_MS = 620;

  const PRESTART_STEPS = [
    { text: "Ready", ms: READY_MS,          clip: 0, hold: true },
    { text: "Set",   ms: SET_MS,            clip: 1, hold: true },
    { text: "3",     ms: COUNTDOWN_STEP_MS, clip: 2 },
    { text: "2",     ms: COUNTDOWN_STEP_MS, clip: 3 },
    { text: "1",     ms: COUNTDOWN_STEP_MS, clip: 4 },
    { text: "Go",    ms: GO_MS,            clip: 5 },
    { text: "Shoot", ms: SHOOT_MS,          clip: null }
  ];

  let readySides = { a: false, b: false };
  let prestartTimers = [];
  function clearPrestartTimers() {
    prestartTimers.forEach(t => clearTimeout(t));
    prestartTimers = [];
  }

  // Put the gate back up: both sides un-ready, no countdown, board hidden.
  // Called whenever a board is loaded or reset, so every match starts here.
  // ===== Whether this board has a Ready gate at all =====
  //
  // Battle Royale and the standalone board keep it: there, the board IS the
  // start of the battle, so both players confirming and a countdown are the
  // point.
  //
  // A tournament match does not. The judge has already called the players up,
  // the match is already LIVE on the monitor, and the countdown has been done
  // out loud in the room — so a gate on the screen is a second start for
  // something that already started, and three taps before anyone can score.
  //
  // One flag rather than a check at each of the five places the gate is
  // raised: setupScoreboard, after every score, Reset, the untilt restart and
  // the load-time arm. They must all agree, and they would not stay agreed if
  // each tested the caller for itself.
  let prestartEnabled = true;

  // Skip, and it stays skipped for the rest of the match.
  //
  // It has to: the gate is re-armed after EVERY scored point, because each
  // point is its own launch. A Skip that lasted one point would need pressing
  // seven times a match — more taps than the two Ready buttons it replaces.
  //
  // Cleared by Reset and by loading a different match, so it is a decision
  // about this match rather than a setting that quietly sticks forever.
  let prestartSkipped = false;

  function armPrestart() {
    // Nothing to arm — either this board has no gate at all (a tournament
    // match) or the judge has skipped it for this match. Either way, go
    // straight to the live board. Doing it here rather than at the call sites
    // is what keeps "after a score", "after Reset" and "after a tilt"
    // consistent.
    if (!prestartEnabled || prestartSkipped) { revealBoard(); return; }
    clearPrestartTimers();
    countdownRunning = false;
    readySides = { a: false, b: false };
    overlay.classList.add("sb-prestarting");
    prestartEl?.classList.remove("sb-counting", "sb-setup");
    if (countEl) { countEl.textContent = ""; countEl.classList.remove("is-pop", "is-hold"); }
    paintReadyButtons();
    syncPrestartNames();
    // Restart the entrance animation. The element is never recreated, so the
    // class has to be dropped and re-added around a forced reflow or the
    // browser coalesces the two and nothing replays.
    if (prestartEl) {
      prestartEl.classList.remove("sb-gate-in");
      void prestartEl.offsetWidth;
      prestartEl.classList.add("sb-gate-in");
    }
  }

  // Render both Ready buttons from `readySides`. Driven off state rather than
  // toggled in place, so a side swap can just move the flags and repaint.
  function paintReadyButtons() {
    overlay.querySelectorAll(".sb-ready-btn").forEach(btn => {
      const side = btn.dataset.readySide === "a" ? "a" : "b";
      const on = !!readySides[side];
      btn.classList.toggle("is-ready", on);
      btn.disabled = on;
      btn.textContent = on ? "Ready ✓" : "Ready";
      btn.closest(".sb-ready")?.classList.toggle("is-ready", on);
    });
  }

  function nameOf(labelEl) {
    if (!labelEl) return "";
    const span = labelEl.querySelector(".scoreboard-player-name");
    return ((span ? span.textContent : labelEl.textContent) || "").trim();
  }

  // Mirror the board's player names onto the gate, so each Ready button says
  // who it belongs to. Reads the rendered labels rather than taking the names
  // again, which keeps it correct after a side swap.
  function syncPrestartNames() {
    // The page SHIPS the label as bare text — <div class="...-label">A</div>.
    // The inner .scoreboard-player-name span only exists once
    // setScoreboardLabel has run, which happens when a match is loaded. On the
    // standalone board that never happens, so reading only the span found
    // nothing, fell back to the hard-coded "A" / "B", and a swap looked like
    // it did nothing even though the labels underneath had swapped.
    if (readyNameA) readyNameA.textContent = nameOf(labelA) || "A";
    if (readyNameB) readyNameB.textContent = nameOf(labelB) || "B";
  }

  // Show one countdown word, restarting the pop animation each time. Removing
  // the class and forcing a reflow is what makes it replay — without the
  // reflow the browser coalesces the remove/add and nothing animates.
  function showCountWord(text, hold) {
    if (!countEl) return;
    countEl.classList.remove("is-pop", "is-hold");
    void countEl.offsetWidth;
    countEl.textContent = text;
    countEl.classList.add(hold ? "is-hold" : "is-pop");
  }

  // Run 3 - 2 - 1 - Go - Shoot, then call `onDone`. Shared by the pre-start
  // gate (where it ends by revealing the board) and the divider's Countdown
  // button (where it just plays over the live board). The word element lives
  // OUTSIDE the gate layer, so it paints over either one.
  //
  // True while a sequence is in flight, so a second trigger can't interleave
  // two sets of words.
  let countdownRunning = false;
  function playCountdownWords(onDone) {
    clearPrestartTimers();
    countdownRunning = true;
    // The tap that got us here is the user gesture, so this is the moment
    // iOS / Safari will let the audio context start. Normally the first Ready
    // tap already did this; repeating it is harmless and covers any path that
    // reaches the countdown without going through the gate.
    primeCountdownAudio();

    // Run the setup bar for the Ready/Set window. Same remove / reflow / add
    // dance as every other replayed animation here — without the forced
    // reflow the browser coalesces the two and the bar never restarts on the
    // second bey.
    if (prestartEl) {
      prestartEl.style.setProperty("--sb-setup-ms", SETUP_MS + "ms");
      prestartEl.classList.remove("sb-setup");
      void prestartEl.offsetWidth;
      prestartEl.classList.add("sb-setup");
    }

    let at = 0;
    PRESTART_STEPS.forEach(step => {
      const fire = () => {
        // The bar measures the setup window, so it ends where the digits
        // begin — the first word that isn't held is "3".
        if (!step.hold) prestartEl?.classList.remove("sb-setup");
        showCountWord(step.text, step.hold);
        playCountdownClip(step.clip);
      };
      // The first word runs synchronously off the tap. Through a 0ms timer it
      // would land a frame late, so the panels would fade out to a blank
      // screen before the "3" arrived.
      if (at === 0) fire();
      else prestartTimers.push(setTimeout(fire, at));
      at += step.ms;
    });
    // `at` is now the end of the last word.
    prestartTimers.push(setTimeout(() => {
      countdownRunning = false;
      if (countEl) { countEl.textContent = ""; countEl.classList.remove("is-pop", "is-hold"); }
      if (onDone) onDone();
    }, at));
  }

  function runPrestartCountdown() {
    prestartEl?.classList.add("sb-counting");
    playCountdownWords(revealBoard);
  }

  function revealBoard() {
    clearPrestartTimers();
    countdownRunning = false;
    overlay.classList.remove("sb-prestarting");
    prestartEl?.classList.remove("sb-counting");
    if (countEl) { countEl.textContent = ""; countEl.classList.remove("is-pop", "is-hold"); }
  }

  // Arm once at load, not only when a match is loaded. The STANDALONE board
  // (no match, sides still "A" / "B") is revealed straight from the
  // orientation handler whenever scoreboardEnabled is true — app.js sets that
  // on every page — so it never passes through setupScoreboard. Without this
  // the gate simply never appeared for anyone who just tilted their phone.
  armPrestart();

  // Sides can be put right before the match starts. Ignored once the
  // countdown is running — at that point the match is already under way.
  document.getElementById("sb-swap")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (prestartEl?.classList.contains("sb-counting")) return;
    openSwapChooser();
  });

  // Straight to the board, no Ready and no countdown. For a judge who is
  // calling the start themselves, or scoring a battle that has already begun.
  //
  // Deliberately does NOT prime the audio the way Ready does: skipping is a
  // choice not to hear the clips, so there is nothing to unlock. If the gate
  // is armed again afterwards — after a score, a Reset, or a tilt — it comes
  // back, because skipping is a decision about THIS start, not a setting.
  //
  // Only reachable before the countdown begins: once it is running, the whole
  // divider is faded out and click-through (.sb-counting .sb-divider), so
  // there is nothing to press.
  document.getElementById("sb-skip")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!prestartEnabled) return;
    prestartSkipped = true;
    revealBoard();
  });

  overlay.querySelectorAll(".sb-ready-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!prestartEnabled) return;      // no gate on this board
      const side = btn.dataset.readySide === "a" ? "a" : "b";
      if (readySides[side]) return;      // already in, no un-readying mid-gate
      // This tap is a user gesture, and it is the EARLIEST one the gate is
      // guaranteed to get. Unlocking here rather than on the second tap gives
      // the clips the other player's thinking time to decode, and means the
      // audio is already approved by the time the words run.
      primeCountdownAudio();
      readySides[side] = true;
      paintReadyButtons();
      if (readySides.a && readySides.b) runPrestartCountdown();
    });
  });

  overlay.querySelectorAll(".sb-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const side = btn.dataset.side === "a" ? "a" : "b";
      const delta = parseInt(btn.dataset.delta, 10);
      // Record what the press actually changed (not the nominal delta), so an
      // undo is exact even if the score was clamped at 0.
      const before = side === "a" ? scoreA : scoreB;
      const after = Math.max(0, before + delta);
      if (side === "a") scoreA = after; else scoreB = after;
      pressHistory[side].push(after - before);
      scorePresses += 1;
      updateDisplay();
      const sound = finishSounds[btn.textContent.trim()];
      if (sound) {
        sound.currentTime = 0;
        sound.play().catch(() => {});
      }
      // A finish ends that bey, so hand straight back to the Ready gate for
      // the next one: both sides confirm, the countdown runs, the board comes
      // back. The SCORE is kept — only the launch repeats.
      //
      // On the Sorcerer Supreme theme the scorer's wizard blasts the other
      // one first. The gate would fade the board out mid-blast, so it waits
      // for the duel to finish. Parked in prestartTimers, so a Reset or any
      // other re-arm in the meantime cancels it instead of arming twice.
      // On Deep Sea, a shark swims in and eats the old number instead.
      const duelMs = after > before ? (playWizardDuel(side) || playSharkBite(side, before) || playValkyrieClash(side)) : 0;
      if (duelMs && prestartEnabled && !prestartSkipped) {
        clearPrestartTimers();
        prestartTimers.push(setTimeout(armPrestart, duelMs));
      } else {
        armPrestart();
      }
    });
  });

  // ===== Wizard duel (Sorcerer Supreme theme) =====
  //
  // One wizard per side, facing each other across the divider. When a side
  // scores, its wizard casts, a blast crosses the board, and the other
  // wizard is knocked flat and climbs back up. Built on first use and hidden
  // by CSS on every other theme, so nothing changes for anyone else.
  //
  // The wizards belong to the board's LEFT and RIGHT, not to players: the
  // buttons stay put when sides are swapped, and so do the wizards.
  const DUEL_CAST_MS = 220;   // cast wind-up before the blast leaves the staff
  const DUEL_FLY_MS = 320;    // blast in flight
  const DUEL_FALL_MS = 1300;  // knocked down, lying there, back up
  let duelEl = null;
  let duelTimers = [];

  const DUEL_WIZARD_SVG =
    '<svg viewBox="0 0 200 320" aria-hidden="true">' +
      '<g class="sb-duel-robe">' +
        '<path d="M72 118 Q60 200 42 282 Q100 296 158 282 Q140 200 128 118 Z"/>' +
        '<path d="M120 140 Q150 148 160 170 L150 178 Q138 160 116 158 Z"/>' +
        '<path d="M84 112 Q100 192 116 112 Z"/>' +
        '<ellipse cx="100" cy="112" rx="42" ry="8"/>' +
        '<path d="M66 112 Q86 70 98 34 Q104 18 124 10 Q110 30 112 52 Q120 84 134 112 Z"/>' +
      '</g>' +
      '<path class="sb-duel-staff" d="M163 66 L150 292"/>' +
      '<circle class="sb-duel-orb" cx="164" cy="56" r="10"/>' +
    '</svg>';

  function ensureDuel() {
    if (duelEl) return duelEl;
    duelEl = document.createElement("div");
    duelEl.className = "sb-duel";
    duelEl.setAttribute("aria-hidden", "true");
    duelEl.innerHTML =
      '<div class="sb-duel-wiz" data-duel-side="a"><div class="sb-duel-body">' + DUEL_WIZARD_SVG + '</div></div>' +
      '<div class="sb-duel-wiz" data-duel-side="b"><div class="sb-duel-body">' + DUEL_WIZARD_SVG + '</div></div>' +
      '<span class="sb-duel-blast"></span>';
    overlay.appendChild(duelEl);
    return duelEl;
  }
  // Built up front so both wizards are already standing before the first
  // point; CSS keeps the layer hidden on every other theme.
  ensureDuel();

  // Drop a class and add it back around a forced reflow, so an animation
  // that is already running starts over instead of being ignored.
  function restartClass(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // Plays the duel for a point scored by `side`. Returns how long it runs
  // in ms, or 0 when it does not play (another theme, or reduced motion —
  // a wizard hurled across the screen is exactly what that setting is for).
  function playWizardDuel(side) {
    if (!document.body.classList.contains("sorcerersupreme-mode")) return 0;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
    const root = ensureDuel();
    const attacker = root.querySelector('[data-duel-side="' + side + '"]');
    const target = root.querySelector('[data-duel-side="' + (side === "a" ? "b" : "a") + '"]');
    const blast = root.querySelector(".sb-duel-blast");

    // A second point mid-duel starts a fresh one rather than queueing.
    duelTimers.forEach(t => clearTimeout(t));
    duelTimers = [];
    root.querySelectorAll(".sb-duel-wiz").forEach(w => w.classList.remove("is-casting", "is-hit"));
    blast.classList.remove("is-flying");

    // Flight path: attacker's staff orb to the middle of the target, in the
    // duel layer's own coordinates. Taken from layout (offset*) rather than
    // getBoundingClientRect, which includes transforms — while the board is
    // still easing in, or a wizard is mid-animation, the measured rects are
    // somewhere else and the bolt flew off at an angle. The orb sits at
    // (164, 56) in the 200 x 320 drawing; the right wizard is mirrored.
    //
    // Stored as percentages of the layer, not px, so the path still lands
    // if the board resizes mid-flight (a phone rotating, the bar showing).
    const W = root.offsetWidth || 1, H = root.offsetHeight || 1;
    const geo = (w) => {
      const width = w.offsetWidth, height = w.offsetHeight;
      return { left: w.offsetLeft - width / 2, top: w.offsetTop, width, height }; // undo translateX(-50%)
    };
    const a = geo(attacker), t = geo(target);
    const orbX = side === "a" ? a.left + a.width * (164 / 200) : a.left + a.width * (1 - 164 / 200);
    const pct = (v, of) => (v / of * 100).toFixed(2) + "%";
    blast.style.setProperty("--x0", pct(orbX, W));
    blast.style.setProperty("--y0", pct(a.top + a.height * (56 / 320), H));
    blast.style.setProperty("--x1", pct(t.left + t.width / 2, W));
    blast.style.setProperty("--y1", pct(t.top + t.height * 0.45, H));

    restartClass(attacker, "is-casting");
    duelTimers.push(setTimeout(() => restartClass(blast, "is-flying"), DUEL_CAST_MS));
    duelTimers.push(setTimeout(() => restartClass(target, "is-hit"), DUEL_CAST_MS + DUEL_FLY_MS));
    duelTimers.push(setTimeout(() => {
      attacker.classList.remove("is-casting");
      target.classList.remove("is-hit");
      blast.classList.remove("is-flying");
    }, DUEL_CAST_MS + DUEL_FLY_MS + DUEL_FALL_MS));
    return DUEL_CAST_MS + DUEL_FLY_MS + DUEL_FALL_MS;
  }

  // ===== Valkyrie clash (The Valkyrie theme) =====
  //
  // One Valkyrie per side, facing each other across the divider. When a side
  // scores, its Valkyrie winds up, lunges and thrusts her spear; the other
  // raises her shield, blocks it in a flash of sparks, is pushed back a step
  // and settles. Built up front and hidden by CSS on every other theme. Like
  // the wizards, they belong to the board's LEFT and RIGHT, not to players.
  const VALK_MS = 1250;         // whole clash
  const VALK_IMPACT_MS = 540;   // spear meets shield
  let valkEl = null;
  let valkTimers = [];
  const VALK_SVG =
    '<svg viewBox="0 0 200 320" aria-hidden="true">' +
      '<g class="sb-valk-wings">' +
        '<path d="M92 128 Q44 100 14 34 Q44 62 58 66 Q34 44 30 14 Q60 54 74 58 Q64 36 68 18 Q86 62 100 116 Z"/>' +
        '<path d="M108 128 Q156 100 186 34 Q156 62 142 66 Q166 44 170 14 Q140 54 126 58 Q136 36 132 18 Q114 62 100 116 Z"/>' +
      '</g>' +
      '<path class="sb-valk-robe" d="M80 130 Q66 210 48 286 Q100 300 152 286 Q134 210 120 130 Z"/>' +
      '<path class="sb-valk-gold" d="M86 130 L100 176 L114 130 Z"/>' +
      '<circle class="sb-valk-face" cx="100" cy="104" r="14"/>' +
      '<path class="sb-valk-gold" d="M85 103 Q86 82 100 80 Q114 82 115 103 Z"/>' +
      '<path class="sb-valk-plume" d="M86 94 Q70 86 64 70 Q76 80 88 86 Z M114 94 Q130 86 136 70 Q124 80 112 86 Z"/>' +
      '<g class="sb-valk-spear">' +
        '<path class="sb-valk-shaft" d="M156 40 L144 292"/>' +
        '<path class="sb-valk-tip" d="M157 16 L164 42 L156 38 L148 42 Z"/>' +
      '</g>' +
      '<g class="sb-valk-shield">' +
        '<circle cx="64" cy="196" r="26"/>' +
        '<path d="M64 180 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4 Z"/>' +
      '</g>' +
    '</svg>';

  function ensureValk() {
    if (valkEl) return valkEl;
    valkEl = document.createElement("div");
    valkEl.className = "sb-valk";
    valkEl.setAttribute("aria-hidden", "true");
    valkEl.innerHTML =
      '<div class="sb-valk-fig" data-valk-side="a"><div class="sb-valk-body">' + VALK_SVG + '</div></div>' +
      '<div class="sb-valk-fig" data-valk-side="b"><div class="sb-valk-body">' + VALK_SVG + '</div></div>' +
      '<span class="sb-valk-spark"></span>';
    overlay.appendChild(valkEl);
    return valkEl;
  }
  ensureValk();

  function playValkyrieClash(side) {
    if (!document.body.classList.contains("valkyrie-mode")) return 0;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
    const root = ensureValk();
    const attacker = root.querySelector('[data-valk-side="' + side + '"]');
    const target = root.querySelector('[data-valk-side="' + (side === "a" ? "b" : "a") + '"]');
    const spark = root.querySelector(".sb-valk-spark");

    valkTimers.forEach(t => clearTimeout(t));
    valkTimers = [];
    root.querySelectorAll(".sb-valk-fig").forEach(f => f.classList.remove("is-attacking", "is-guarding"));
    spark.classList.remove("is-flashing");

    // Lunge distance from layout (offset*, which ignores transforms): stop
    // where the levelled spear tip (about 1.02 figure-widths in front of
    // her centre) meets the raised shield (about 0.3 widths in front of the
    // target's centre). The wrapper's translateX(-50%) puts its centre at
    // offsetLeft. The right figure is mirrored, so a positive dash is
    // "forward" for both.
    const W = root.offsetWidth || 1, H = root.offsetHeight || 1;
    const w = attacker.offsetWidth, h = attacker.offsetHeight;
    const gap = Math.abs(target.offsetLeft - attacker.offsetLeft);
    const dash = Math.max(0, gap - 1.32 * w);
    attacker.style.setProperty("--valk-dash", dash + "px");
    const dir = side === "a" ? 1 : -1;
    const hitX = attacker.offsetLeft + dir * (dash + 1.02 * w);
    spark.style.left = (hitX / W * 100).toFixed(2) + "%";
    spark.style.top = ((attacker.offsetTop + h * (170 / 320)) / H * 100).toFixed(2) + "%";

    restartClass(attacker, "is-attacking");
    restartClass(target, "is-guarding");
    valkTimers.push(setTimeout(() => restartClass(spark, "is-flashing"), VALK_IMPACT_MS));
    valkTimers.push(setTimeout(() => {
      attacker.classList.remove("is-attacking");
      target.classList.remove("is-guarding");
      spark.classList.remove("is-flashing");
    }, VALK_MS));
    return VALK_MS;
  }

  // ===== Shark bite (Deep Sea theme) =====
  //
  // When a side scores, a shark swims across that side's score row with its
  // jaws open, bites the old number (it shrinks into the mouth), and the new
  // number pops up in the water behind it. The left shark swims left to
  // right, the right one is mirrored, so each heads toward the middle.
  //
  // Only the DISPLAY waits: the score itself (and the live push) changed
  // with the tap. The number shown after the bite is read from the live
  // score at that moment, so an undo or Reset mid-bite can't leave a stale
  // digit behind.
  const SHARK_BITE_MS = 1150;
  const SHARK_EAT_AT = 470;     // jaws reach the number
  const SHARK_SHOW_AT = 760;    // new number surfaces behind the tail
  const SHARK_SVG =
    '<svg viewBox="0 0 300 140" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="sbSharkG" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="120">' +
    '<stop offset="0" stop-color="#a6e2f2"/>' +
    '<stop offset=".5" stop-color="#5aa6bf"/>' +
    '<stop offset="1" stop-color="#2b6880"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<g class="sb-shark-mouth">' +
    '<path d="M299 47 L232 70 L294 110 C301 90 303 64 299 47 Z" fill="#14060c"/>' +
    '<path d="M298 50 L240 70 L290 104 C296 88 300 66 298 50 Z" fill="#5a1626" fill-opacity=".55"/>' +
    '<path d="M297.0 49.0L295.5 58.9L288.6 51.7ZM288.6 51.7L287.1 61.6L280.1 54.4ZM280.1 54.4L278.7 64.4L271.7 57.1ZM271.7 57.1L270.3 67.1L263.3 59.9ZM263.3 59.9L261.8 69.8L254.9 62.6ZM254.9 62.6L253.4 72.5L246.4 65.3ZM246.4 65.3L245.0 75.2L238.0 68.0Z" fill="#f4fbfd"/>' +
    '</g>' +
    '<g fill="url(#sbSharkG)">' +
    '<path d="M60 62 C46 48 32 30 14 10 C28 15 44 28 58 42 C63 49 67 55 72 62 Z"/>' +
    '<path d="M60 66 C48 78 38 92 24 110 C38 104 52 92 62 80 C67 75 70 70 72 66 Z"/>' +
    '<path d="M54 64 C66 60 82 56 100 52 C140 42 190 36 236 38 C266 39 288 42 299 47 C286 54 262 62 232 70 C226 80 222 88 214 94 C180 98 136 94 100 80 C82 74 66 68 54 64 Z"/>' +
    '<path d="M200 40 C190 24 176 10 158 2 C162 16 160 30 150 44 Z"/>' +
    '<path d="M106 51 C102 45 98 41 92 38 C94 43 94 48 92 53 Z"/>' +
    '<path d="M106 80 C102 85 98 89 92 92 C94 87 94 83 92 78 Z"/>' +
    '<path d="M144 92 C138 99 130 105 120 108 C126 103 130 97 132 90 Z"/>' +
    '<path d="M204 92 C194 104 180 116 160 126 C178 124 196 114 216 95 Z"/>' +
    '</g>' +
    '<path d="M208 94 C180 98 140 95 102 81 C140 89 180 91 208 90 Z" fill="#e2f7fc" fill-opacity=".35"/>' +
    '<g class="sb-shark-jaw">' +
    '<path d="M230 70 L294 110 C282 118 254 117 228 107 C220 102 214 97 214 94 C220 86 226 78 230 70 Z" fill="url(#sbSharkG)"/>' +
    '<path d="M290 112 C270 117 246 113 226 104 C248 110 270 112 290 108 Z" fill="#e2f7fc" fill-opacity=".4"/>' +
    '<path d="M236.0 74.0L235.2 84.0L243.7 78.7ZM243.7 78.7L242.9 88.8L251.4 83.4ZM251.4 83.4L250.6 93.5L259.1 88.1ZM259.1 88.1L258.3 98.2L266.9 92.9ZM266.9 92.9L266.0 102.9L274.6 97.6ZM274.6 97.6L273.7 107.6L282.3 102.3ZM282.3 102.3L281.4 112.3L290.0 107.0Z" fill="#f4fbfd"/>' +
    '</g>' +
    '<g class="sb-shark-closed">' +
    '<path d="M299 47 C297 60 291 71 281 79 C263 92 240 99 212 97 C218 87 225 78 232 70 Z" fill="url(#sbSharkG)"/>' +
    '<path d="M286 82 C268 94 242 99 214 97 C238 96 262 91 280 80 Z" fill="#e2f7fc" fill-opacity=".4"/>' +
    '<path d="M292.0 55.0L289.4 60.6L284.0 57.7ZM284.0 57.7L281.4 63.3L276.0 60.3ZM276.0 60.3L273.4 65.9L268.0 63.0ZM268.0 63.0L265.4 68.6L260.0 65.7ZM260.0 65.7L257.4 71.3L252.0 68.3ZM252.0 68.3L249.4 73.9L244.0 71.0Z" fill="#f4fbfd"/>' +
    '<path d="M298 51 C284 60 262 68 236 73" fill="none" stroke="#03141f" stroke-width="2.4" stroke-linecap="round"/>' +
    '</g>' +
    '<g fill="none" stroke="#03141f" stroke-opacity=".45" stroke-width="2" stroke-linecap="round">' +
    '<path d="M206 50 C202 58 202 66 204 74"/>' +
    '<path d="M214 48 C210 56 210 64 212 72"/>' +
    '<path d="M222 47 C218 55 218 62 220 69"/>' +
    '</g>' +
    '<circle cx="258" cy="46" r="3.6" fill="#03141f"/>' +
    '<circle cx="259.2" cy="44.8" r="1.2" fill="#fff" fill-opacity=".85"/>' +
    '</svg>';
  const sharkTimers = { a: [], b: [] };

  function playSharkBite(side, before) {
    if (!document.body.classList.contains("deepsea-mode")) return 0;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
    const scoreEl = side === "a" ? scoreAEl : scoreBEl;
    const row = scoreEl && scoreEl.closest(".scoreboard-score-row");
    if (!row) return 0;
    let lane = row.querySelector(".sb-shark-lane");
    if (!lane) {
      lane = document.createElement("div");
      lane.className = "sb-shark-lane";
      lane.dataset.sharkSide = side;
      lane.setAttribute("aria-hidden", "true");
      lane.innerHTML = '<div class="sb-shark">' + SHARK_SVG + '</div>';
      row.appendChild(lane);
    }
    const shark = lane.firstElementChild;
    const live = () => String(side === "a" ? scoreA : scoreB);
    // A second point mid-bite starts over from what is on screen now.
    sharkTimers[side].forEach(t => clearTimeout(t));
    sharkTimers[side] = [];
    scoreEl.classList.remove("sb-eaten", "sb-surfaced");
    shark.classList.remove("is-biting", "is-swimming");
    scoreEl.textContent = String(before);
    restartClass(shark, "is-swimming");
    sharkTimers[side].push(setTimeout(() => {
      shark.classList.add("is-biting");
      restartClass(scoreEl, "sb-eaten");
    }, SHARK_EAT_AT));
    sharkTimers[side].push(setTimeout(() => {
      scoreEl.textContent = live();
      scoreEl.classList.remove("sb-eaten");
      restartClass(scoreEl, "sb-surfaced");
    }, SHARK_SHOW_AT));
    sharkTimers[side].push(setTimeout(() => {
      shark.classList.remove("is-swimming", "is-biting");
      scoreEl.classList.remove("sb-surfaced");
      scoreEl.textContent = live();
    }, SHARK_BITE_MS));
    return SHARK_BITE_MS;
  }

  // Back to 0-0, 1st Round, 1st Bey, with nothing left to undo. Scores only —
  // `resetMatch` below pairs it with the gate.
  //
  // `swapped` is deliberately left alone: it records that the visible sides
  // are flipped from the original m.a / m.b order, and the save callback is
  // re-keyed through it. Clearing it without also swapping the labels back
  // would hand the match's scores to the wrong players.
  function clearScores() {
    scoreA = 0;
    scoreB = 0;
    scorePresses = 0;
    clearPressHistory();
    updateDisplay();
  }

  // Reset means "start this match over", not just "zero the numbers". Clearing
  // the score but leaving a live board mid-match left the next bey with no
  // launch — so it goes back to the Ready gate too, exactly as the untilt
  // restart does. Both callers go through here so they can't drift apart.
  function resetMatch() {
    clearScores();
    // Reset is "start this match over", which includes the launch ritual, so
    // it also undoes a Skip.
    prestartSkipped = false;
    armPrestart();
  }

  resetBtn.addEventListener("click", resetMatch);

  // True when the visible left/right have been swapped from the original
  // m.a/m.b. We re-swap on save so the callback receives scores keyed to the
  // ORIGINAL player order (avoids mis-attributing scores after a visual flip).
  let swapped = false;
  const swapBtn = document.getElementById("scoreboard-swap");
  // Shared by the divider's swap button and the one on the pre-start gate, so
  // sides can be put right BEFORE the match starts as well as during it.
  function swapSides() {
    const tmpScore = scoreA;
    scoreA = scoreB;
    scoreB = tmpScore;
    // The undo stacks follow their scores across, or a swipe-down would take
    // points off the player who didn't earn them.
    const tmpHist = pressHistory.a;
    pressHistory.a = pressHistory.b;
    pressHistory.b = tmpHist;
    // Ready state belongs to the PLAYER, not the side, so it travels with
    // them — swapping must not make someone who already tapped Ready tap
    // again, nor mark the other player ready on their behalf.
    const tmpReady = readySides.a;
    readySides.a = readySides.b;
    readySides.b = tmpReady;
    if (labelA && labelB) {
      // Swap the FULL label (avatar + name), not just text — `.textContent`
      // dropped the avatar <img>, so the profile pic vanished on swap.
      // Swapping innerHTML moves the already-resolved photo across, no reload.
      const tmpLabel = labelA.innerHTML;
      labelA.innerHTML = labelB.innerHTML;
      labelB.innerHTML = tmpLabel;
    }
    swapped = !swapped;
    syncPrestartNames();
    paintReadyButtons();
    updateDisplay();
  }

  // ===== Who moves: ask, or play for it =====
  //
  // Judges were swapping sides by fiat, which is fine when both players
  // agree and awkward when they do not. Rock-paper-scissors is what they
  // do at the table anyway, so the board can run it.
  const RPS_THROWS = ["rock", "paper", "scissors"];
  const RPS_BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };

  // Two different throws, so the roulette after a draw always ends it.
  function rpsRand(n) {
    try {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % n;
    } catch (e) { return Math.floor(Math.random() * n); }
  }
  function rpsRandomPair() {
    const i = rpsRand(3);
    return [RPS_THROWS[i], RPS_THROWS[(i + 1 + rpsRand(2)) % 3]];
  }

  function rpsOutcome(mine, theirs) {
    if (mine === theirs) return "draw";
    return RPS_BEATS[mine] === theirs ? "win" : "lose";
  }

  function sbSideName(side) {
    // Through nameOf, so the bare-text labels of the standalone board are
    // read too — otherwise a swapped B-vs-A board still came out "A" / "B".
    return nameOf(side === "a" ? labelA : labelB) || (side === "a" ? "A" : "B");
  }

  function rpsIcon(throwName) {
    return "assets/icons/" + throwName + ".png";
  }

  // The icon is the span's MASK, not its content, so the colour comes from
  // currentColor and follows whatever theme the board is wearing. Drawn as
  // an <img> these are black-on-transparent and vanish on a dark card.
  //
  // `is-ready` is what turns the fill on. Until then the span is
  // transparent, because a mask whose image has not arrived yet does not
  // mask anything and the element would paint as a solid block of colour.
  function setRpsThrow(el, throwName) {
    if (!el) return;
    el.style.setProperty("--rps-ico", 'url("' + rpsIcon(throwName) + '")');
    el.dataset.throw = throwName;
  }

  // Fetched once per session. Resolves true when all three are in cache,
  // false if any failed — in which case the reels show the word instead of
  // a square that would never be cut out.
  // Where the last tap / pointer was, so a freshly drawn Rock-Paper-Scissors
  // button sitting under it can be kept from showing a hover highlight.
  let rpsLastPoint = null;
  const noteRpsPoint = e => { rpsLastPoint = { x: e.clientX, y: e.clientY }; };
  document.addEventListener("pointerdown", noteRpsPoint, true);
  document.addEventListener("pointermove", noteRpsPoint, true);
  let rpsIconsReady = null;
  function preloadRpsIcons() {
    if (rpsIconsReady) return rpsIconsReady;
    rpsIconsReady = Promise.all(RPS_THROWS.map(t => new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = rpsIcon(t);
    }))).then(all => all.every(Boolean));
    return rpsIconsReady;
  }

  let sbSwapUi = null;
  let sbSwapTimers = [];
  function sbSwapCleanup() {
    // Intervals and timeouts both land here; browsers share one id space,
    // but clearing each explicitly costs nothing and says what is meant.
    sbSwapTimers.forEach(t => { clearInterval(t); clearTimeout(t); });
    sbSwapTimers = [];
    if (sbSwapUi) sbSwapUi.remove();
    sbSwapUi = null;
  }

  // The chooser, and the two steps that can follow it. One element, its
  // body replaced per step, so there is only ever one thing to clean up.
  function openSwapChooser() {
    sbSwapCleanup();
    const box = document.createElement("div");
    box.className = "sb-swapmode";
    box.innerHTML = '<div class="sb-swapmode-card" role="dialog" aria-modal="true"></div>';
    const card = box.querySelector(".sb-swapmode-card");
    sbSwapUi = box;
    (overlay || document.body).appendChild(box);

    const close = () => sbSwapCleanup();
    box.addEventListener("click", (e) => { if (e.target === box) close(); });

    const step1 = () => {
      card.innerHTML =
        '<h3 class="sb-swapmode-title">Switch positions</h3>' +
        '<p class="sb-swapmode-sub">How do the players change sides?</p>' +
        '<div class="sb-swapmode-opts">' +
          '<button type="button" class="sb-swapmode-btn sb-swapmode-opt" data-mode="normal">' +
            '<span class="sb-swapmode-badge" aria-hidden="true">\u21C4</span>' +
            '<span class="sb-swapmode-text"><strong>Normal switch</strong>' +
              '<span>Swap the two sides now.</span></span>' +
            '<span class="sb-swapmode-go" aria-hidden="true">\u203A</span></button>' +
          '<button type="button" class="sb-swapmode-btn sb-swapmode-opt" data-mode="player">' +
            '<span class="sb-swapmode-badge is-rps" aria-hidden="true"><span class="sb-rps-ico"></span></span>' +
            '<span class="sb-swapmode-text"><strong>Player switch</strong>' +
              '<span>Rock-paper-scissors decides. A draw spins automatically.</span></span>' +
            '<span class="sb-swapmode-go" aria-hidden="true">\u203A</span></button>' +
        '</div>' +
        '<button type="button" class="sb-swapmode-cancel">Cancel</button>';
      const badgeIco = card.querySelector(".sb-swapmode-badge.is-rps .sb-rps-ico");
      setRpsThrow(badgeIco, "scissors");
      preloadRpsIcons().then(ok => { if (ok) badgeIco.classList.add("is-ready"); });
      card.querySelector('[data-mode="normal"]').onclick = () => { close(); swapSides(); };
      card.querySelector('[data-mode="player"]').onclick = step2;
      card.querySelector(".sb-swapmode-cancel").onclick = close;
    };

    const step2 = () => {
      card.innerHTML =
        '<h3 class="sb-swapmode-title">Who wants to change position?</h3>' +
        '<div class="sb-swapmode-opts sb-swapmode-who">' +
          '<button type="button" class="sb-swapmode-btn" data-who="a"></button>' +
          '<button type="button" class="sb-swapmode-btn" data-who="b"></button>' +
        '</div>' +
        '<button type="button" class="sb-swapmode-cancel">Back</button>';
      ["a", "b"].forEach(side => {
        const b = card.querySelector('[data-who="' + side + '"]');
        b.textContent = sbSideName(side);
        b.onclick = () => pickStep(side, null, 0);
      });
      card.querySelector(".sb-swapmode-cancel").onclick = step1;
    };

    // The players throw for real, one after the other on the same device:
    // the challenger picks first, then the board is handed to the other
    // player. The first pick is never shown on the second player's screen,
    // so passing the phone across does not give it away.
    //
    // `mine` is null while the challenger is picking, and holds their throw
    // while the other player picks. `draws` is carried across re-throws so
    // the result line can say how many there were.
    const pickStep = (challenger, mine, draws) => {
      const other = challenger === "a" ? "b" : "a";
      const picker = mine ? other : challenger;
      card.innerHTML =
        '<h3 class="sb-swapmode-title">' + escapeSb(sbSideName(picker)) + ', choose</h3>' +
        '<p class="sb-rps-result">' + (mine
          ? "Your opponent has picked. Your turn."
          : (draws ? "Draw — throw again. " : "") + "Keep it hidden from " +
            escapeSb(sbSideName(other)) + ".") + '</p>' +
        '<div class="sb-swapmode-opts sb-rps-pick">' +
          RPS_THROWS.map(t =>
            '<button type="button" class="sb-swapmode-btn" data-throw-pick="' + t + '">' +
              '<span class="sb-rps-ico" role="img" aria-label="' + t + '"></span>' +
              '<span class="sb-rps-pick-name">' + t + '</span></button>').join("") +
        '</div>' +
        '<button type="button" class="sb-swapmode-cancel">Back</button>';
      card.querySelectorAll("[data-throw-pick]").forEach(btn => {
        const t = btn.dataset.throwPick;
        const ico = btn.querySelector(".sb-rps-ico");
        setRpsThrow(ico, t);
        // Without the icons the word under the button already names it.
        preloadRpsIcons().then(ok => { if (ok) ico.classList.add("is-ready"); });
        // The new buttons are drawn exactly where the last ones were, so the
        // one under the finger (or a resting mouse) would light up with its
        // hover style and show the next player what was just picked. That
        // button stays plain until the pointer has left it.
        if (rpsLastPoint && document.elementFromPoint(rpsLastPoint.x, rpsLastPoint.y)?.closest("[data-throw-pick]") === btn) {
          btn.classList.add("no-hover");
          btn.addEventListener("pointerleave", () => btn.classList.remove("no-hover"), { once: true });
        }
        btn.onclick = () => {
          if (!mine) pickStep(challenger, t, draws);
          else reveal(challenger, mine, t, draws);
        };
      });
      card.querySelector(".sb-swapmode-cancel").onclick = mine
        ? () => pickStep(challenger, null, draws)
        : step2;
    };

    // The slot machine. Both reels cycle, then land on the two throws the
    // players picked. The outcome is already settled by their picks — the
    // spin is only the reveal.
    //
    // `auto` is the roulette after a draw: the board throws for both
    // players instead of making them pick again, so one draw costs a
    // second or two rather than another round of passing the phone.
    const reveal = (challenger, mineThrow, theirsThrow, draws, auto) => {
      const other = challenger === "a" ? "b" : "a";
      const result = rpsOutcome(mineThrow, theirsThrow);
      const final = { mine: mineThrow, theirs: theirsThrow };
      // Reels sit in the board's own order — side A on the left, B on the
      // right — whoever asked to move, so the card matches the table.
      const reelSide = (reel, side) =>
        '<div class="sb-rps-side"><span class="sb-rps-name">' + escapeSb(sbSideName(side)) + '</span>' +
          '<div class="sb-rps-reel" data-reel="' + reel + '">' +
            '<span class="sb-rps-ico" role="img"></span></div></div>';
      const mineSide = reelSide("mine", challenger);
      const theirsSide = reelSide("theirs", other);
      card.innerHTML =
        '<h3 class="sb-swapmode-title">' + (auto ? "Draw \u2014 roulette decides" :
          escapeSb(sbSideName(challenger)) + ' wants to switch') + '</h3>' +
        '<div class="sb-rps">' +
          (challenger === "a" ? mineSide : theirsSide) +
          '<span class="sb-rps-vs">VS</span>' +
          (challenger === "a" ? theirsSide : mineSide) +
        '</div>' +
        '<p class="sb-rps-result" aria-live="polite">' + (auto ? "Spinning for a winner\u2026" : "Rock, paper, scissors\u2026") + '</p>' +
        '<button type="button" class="sb-swapmode-cancel hidden">Close</button>';
      const mineImg = card.querySelector('[data-reel="mine"] .sb-rps-ico');
      const theirsImg = card.querySelector('[data-reel="theirs"] .sb-rps-ico');
      const resultEl = card.querySelector(".sb-rps-result");
      const doneBtn = card.querySelector(".sb-swapmode-cancel");

      const startSpin = (ready) => {
        // The card can be gone before the images land.
        if (!sbSwapUi || !card.isConnected) return;
        const paint = (mine, theirs) => {
          setRpsThrow(mineImg, mine);
          setRpsThrow(theirsImg, theirs);
          if (!ready) {
            mineImg.textContent = mine;
            theirsImg.textContent = theirs;
          }
        };
        // The first frame is painted BEFORE the fill is switched on.
        //
        // setInterval does not run its callback until the first tick, so
        // turning the fill on up here left 90ms where the span had a
        // colour and no mask URL at all — and `mask-image: var(--rps-ico)`
        // with nothing in the property is not a mask, so the browser drew
        // the whole square. That was the white box, and preloading the
        // files could not fix it because the problem was never the files.
        paint(RPS_THROWS[0], RPS_THROWS[1]);
        if (ready) {
          mineImg.classList.add("is-ready");
          theirsImg.classList.add("is-ready");
        } else {
          // No icons: say the throw rather than show an empty square.
          mineImg.classList.add("is-text");
          theirsImg.classList.add("is-text");
        }
        let i = 1;
        const spin = setInterval(() => {
          paint(RPS_THROWS[i % 3], RPS_THROWS[(i + 1) % 3]);
          i++;
        }, 90);
        sbSwapTimers.push(spin);

        const land = setTimeout(() => {
          clearInterval(spin);
          setRpsThrow(mineImg, final.mine);
          setRpsThrow(theirsImg, final.theirs);
          if (!ready) {
            mineImg.textContent = final.mine;
            theirsImg.textContent = final.theirs;
          }
          // Named for a screen reader, which cannot see a masked background.
          mineImg.setAttribute("aria-label", final.mine);
          theirsImg.setAttribute("aria-label", final.theirs);
          // A draw is not counted as "stay" — that would quietly favour the
          // player who did not ask to move. The board spins a roulette for
          // both instead, which can never draw.
          if (result === "draw") {
            resultEl.textContent = "Draw \u2014 spinning for a winner\u2026";
            const next = setTimeout(() => {
              const pair = rpsRandomPair();
              reveal(challenger, pair[0], pair[1], draws + 1, true);
            }, 1100);
            sbSwapTimers.push(next);
            return;
          }
          doneBtn.classList.remove("hidden");
          const won = result === "win";
          resultEl.textContent = (auto ? "Roulette: " : "")
            + (won
              ? sbSideName(challenger) + " wins — switching."
              : sbSideName(challenger) + " loses — positions stay.");
          resultEl.classList.add(won ? "is-win" : "is-lose");
          card.classList.add("is-done");
          doneBtn.textContent = "Close";
          // Swapped only when they close, so the board does not move under
          // the result they are still reading.
          doneBtn.onclick = () => { close(); if (won) swapSides(); };
        }, 1500);
        sbSwapTimers.push(land);
      };
      // Nothing spins until the three files are in cache. They are local
      // and cached after the first play, so this is a frame on the first
      // run and nothing afterwards.
      preloadRpsIcons().then(startSpin);
    };

    step1();
  }

  function escapeSb(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  swapBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    openSwapChooser();
  });

  // Set when the user taps check to save — the scoreboard keeps the just-
  // scored names/scores on screen, and only resets to the default board once
  // the user tilts back to portrait (see handleOrientation below).
  let pendingResetOnPortrait = false;

  closeBtn?.addEventListener("click", () => {
    if (scoreA === 0 && scoreB === 0) { paintSaveBtn(); return; } // nothing scored yet
    const cb = scoreboardSaveCallback;
    scoreboardSaveCallback = null;
    scoreboardCancelCallback = null; // saved, so the dismiss hook must not fire
    closeBtn.classList.add("hidden");
    scoreboardScoreChange = null; // stop pushing live score once the match is saved
    setBoardLiveCam(null); // match is over, so is the stream
    if (cb) {
      // Re-key to original m.a/m.b order if the user swapped sides.
      const out = swapped
        ? { scoreA: scoreB, scoreB: scoreA }
        : { scoreA, scoreB };
      cb(out);
    }
    pendingResetOnPortrait = true;
    // Desktop: no portrait tilt will follow, so hide + reset the modal now.
    if (!isMobile && desktopModalOpen) closeScoreboardDesktopModal();
    // Mobile: the match is saved, so close the board right away, same as the
    // exit button does. Waiting for a tilt back to portrait left the board up
    // with its check button gone, which read as stuck (and a rotation-locked
    // phone never sends that tilt at all).
    if (isMobile) {
      releaseLandscape();
      overlay.classList.add("hidden");
      pendingResetOnPortrait = false;
      if (typeof window.resetScoreboardToDefault === "function") window.resetScoreboardToDefault();
    }
  });

  const isLandscape = () => screen.orientation ? screen.orientation.type.startsWith("landscape") : window.innerWidth > window.innerHeight;
  // Both guard on the call RETURNING a promise, not just on the method
  // existing. The old `(... || (() => {})).call(el).catch(...)` threw outright
  // on any browser without the Fullscreen API, because the no-op fallback
  // returns undefined and undefined has no .catch — taking the whole tilt
  // flow down with it. Older implementations return undefined too.
  const enterFullscreen = () => {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) return;
    try { const p = req.call(el); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused */ }
  };
  const exitFullscreen = () => {
    const fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (!fn || !(document.fullscreenElement || document.webkitFullscreenElement)) return;
    try { const p = fn.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused */ }
  };

  // Release a landscape lock so the phone follows its physical position again.
  // Safe to call when nothing is locked.
  const unlockOrientation = () => {
    try { screen.orientation?.unlock?.(); } catch (e) { /* unsupported */ }
  };

  // True while we're holding the screen in landscape ourselves.
  let orientationLocked = false;

  // Settings → Auto Scoreboard. On (default): turning the phone sideways
  // opens the board. Off: it opens only from More → Scoreboard, or when a
  // match asks for it (Score Match, a Battle Royale prompt).
  const autoRotateOn = () => {
    try { return localStorage.getItem("scoreboardAutoRotate") !== "off"; } catch (e) { return true; }
  };

  // True while the board was opened on purpose (More → Scoreboard, or a
  // match's Score Match). Such a board stays up when the phone is turned
  // back upright — in the portrait layout, score intact — and closes with ✕.
  let sbManualOpen = false;

  // Rotate the board to match the screen's shape, whatever the device says it
  // is. A phone in Chrome's "Desktop site" mode, or a narrow browser window,
  // reports a desktop and takes the desktop path — where nothing rotated, so
  // a board opened from More sat upright on a tall screen. Set by a hand
  // open; while it's set, a tall screen gets the rotated (sideways) board and
  // a wide one the normal board, following every resize / turn.
  let sbRotateWanted = false;
  const viewportTall = () => window.innerHeight > window.innerWidth;
  function syncRotation() {
    if (!sbRotateWanted || overlay.classList.contains("hidden")) return;
    overlay.classList.toggle("scoreboard-portrait", viewportTall());
  }
  window.addEventListener("resize", syncRotation);

  // Set when the user chooses "Show anyway" from the rotate prompt: the board
  // is shown in portrait for this match instead of waiting on a tilt.
  let portraitOverride = false;

  // True only between "the user tapped Scoreboard / Score Match while in
  // portrait" and the board actually opening (or being dismissed). The prompt
  // is gated on THIS, not on the board being armed: app.js sets
  // scoreboardEnabled = true on every page load, so "armed" is always true and
  // gating on it popped the prompt on every tilt back to portrait — including
  // straight after tapping ✕, which releases the landscape lock and lets the
  // phone rotate back.
  let awaitingRotate = false;

  // ===== Rotate prompt (mobile, portrait) =====
  // On Android we rotate the phone ourselves. iOS Safari has no
  // screen.orientation.lock, so the board can only appear when the user tilts —
  // and if they have iOS Portrait Orientation Lock switched on, tilting rotates
  // nothing, fires no orientation event, and the board never appears. Before
  // this prompt existed, tapping Score Match on such a phone looked like it did
  // nothing at all, with no way through and nothing on screen to explain it.
  //
  // Injected rather than added to all 16 page templates: one copy to maintain.
  let rotateHint = null;
  function ensureRotateHint() {
    if (rotateHint) return rotateHint;
    rotateHint = document.createElement("div");
    rotateHint.id = "scoreboard-rotate-hint";
    rotateHint.className = "scoreboard-rotate-hint hidden";
    rotateHint.innerHTML =
      '<div class="scoreboard-rotate-card">' +
        '<div class="scoreboard-rotate-icon" aria-hidden="true">&#x21BB;</div>' +
        '<p class="scoreboard-rotate-title">Turn your phone sideways</p>' +
        '<p class="scoreboard-rotate-sub">Nothing happening? Your phone’s rotation lock is on — ' +
          'swipe into Control Centre and switch it off, or show the board as it is.</p>' +
        '<button type="button" class="btn" id="scoreboard-rotate-anyway">Show anyway</button>' +
      '</div>';
    document.body.appendChild(rotateHint);
    rotateHint.querySelector("#scoreboard-rotate-anyway").addEventListener("click", () => {
      portraitOverride = true;
      awaitingRotate = false;
      hideRotateHint();
      overlay.classList.remove("hidden");
      overlay.classList.add("scoreboard-portrait");
      // No tilt back to portrait to dismiss with, so offer the exit button.
      exitBtn?.classList.remove("hidden");
    });
    return rotateHint;
  }
  function showRotateHint() {
    ensureRotateHint().classList.remove("hidden");
  }
  function hideRotateHint() {
    if (rotateHint) rotateHint.classList.add("hidden");
  }

  // Rotate the phone to landscape on tap instead of making the judge tilt it.
  // The Screen Orientation API only allows a lock while fullscreen, so the two
  // are chained — and both need the user gesture that got us here, which is why
  // this runs straight off the button click with no await in front of it.
  //
  // Android Chromium supports this. iOS Safari has no screen.orientation.lock
  // at all, so the promise chain no-ops and the existing tilt-to-reveal flow is
  // still what shows the board there.
  const tryLockLandscape = () => {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const lock = screen.orientation && screen.orientation.lock;
    // Both are checked up front: optional-calling a missing lock() resolves
    // instead of throwing, which would leave us claiming a lock we never got —
    // and entering fullscreen for a rotation that can't happen would strand the
    // page fullscreen in portrait with the board still hidden.
    if (!req || !lock) return;
    Promise.resolve()
      .then(() => req.call(el))
      .then(() => lock.call(screen.orientation, "landscape"))
      .then(() => {
        // Locked: tilting back to portrait no longer works as the way out, so
        // surface the exit button on mobile as well.
        orientationLocked = true;
        exitBtn?.classList.remove("hidden");
      })
      .catch(() => { exitFullscreen(); syncMobileExit(); }); // refused — undo the fullscreen, tilt still works
  };

  // Phones: the ✕ (exit without saving) shows whenever a match is loaded on
  // the board — however the board got sideways (tilted by hand, our lock, or
  // a lock Android dropped when the camera started). Tilting back to portrait
  // still works as well. Only showing it after our own lock succeeded left
  // the board with no Cancel button some of the time.
  const syncMobileExit = () => {
    if (!isMobile || !exitBtn) return;
    // Any board on screen gets the ✕ — the standalone one too, so a board
    // opened from More always has a way out.
    const show = !!scoreboardSaveCallback || orientationLocked || portraitOverride ||
      sbManualOpen || !overlay.classList.contains("hidden");
    exitBtn.classList.toggle("hidden", !show);
  };

  // Hand orientation control back to the phone and drop out of fullscreen.
  const releaseLandscape = () => {
    orientationLocked = false;
    exitBtn?.classList.add("hidden");
    unlockOrientation();
    exitFullscreen();
  };

  // Clear any match-linked state so the scoreboard behaves as the default
  // standalone board again (empty names, 0-0, no save target). Called when
  // the user leaves / resets a live room so they don't end up with stale
  // match context stuck on the overlay.
  window.resetScoreboardToDefault = function () {
    scoreboardSaveCallback = null;
    setScoreboardLabel(labelA, "A");
    setScoreboardLabel(labelB, "B");
    scoreA = 0;
    scoreB = 0;
    scorePresses = 0;
    clearPressHistory();
    swapped = false;
    scoreboardScoreChange = null;
    scoreboardCancelCallback = null;
    setBoardLiveCam(null);
    updateDisplay();
    closeBtn?.classList.add("hidden");
    // Back to the standalone board, which does want the gate — otherwise a
    // tournament match would leave every later tilt gateless until reload.
    prestartEnabled = true;
    prestartSkipped = false;
    armPrestart();
    // The match is over, so neither the rotate prompt, the outstanding open
    // request, nor the portrait fallback should outlive it.
    portraitOverride = false;
    awaitingRotate = false;
    sbManualOpen = false;
    sbRotateWanted = false;
    overlay?.classList.remove("scoreboard-portrait");
    hideRotateHint();
  };

  // Load names/scores + save callback onto the board, revealing it if already
  // in landscape (otherwise the orientation handler shows it on tilt).
  function setupScoreboard(nameA, nameB, onSave, initialA, initialB, onScoreChange, onCancel, opts) {
    // Safety net: if called for a view-only participant, drop the match
    // context and fall back to the default standalone scoreboard (no save
    // callback, no pre-filled names/scores).
    if (swissEditCode && !swissCanEdit) {
      nameA = ""; nameB = ""; onSave = null; initialA = 0; initialB = 0; onScoreChange = null; onCancel = null;
    }
    // Fired when the board is dismissed without saving, so the caller can undo
    // whatever opening it set up (the tournament takes the match off LIVE).
    scoreboardCancelCallback = typeof onCancel === "function" ? onCancel : null;
    setScoreboardLabel(labelA, nameA || "A");
    setScoreboardLabel(labelB, nameB || "B");
    scoreA = typeof initialA === "number" ? initialA : 0;
    scoreB = typeof initialB === "number" ? initialB : 0;
    scorePresses = 0;
    // A freshly loaded match has no taps to take back — an undo must never
    // eat into the score it was opened with.
    clearPressHistory();
    swapped = false;
    // Set the live-score hook BEFORE the first updateDisplay so the opening
    // 0–0 is pushed immediately (the monitor shows the score the moment the
    // match goes live).
    scoreboardScoreChange = typeof onScoreChange === "function" ? onScoreChange : null;
    updateDisplay();
    scoreboardSaveCallback = typeof onSave === "function" ? onSave : null;
    paintSaveBtn();
    // Only a match with a save target can go live on camera.
    setBoardLiveCam(scoreboardSaveCallback && opts ? opts.liveCam : null);
    // Set before arming, since arming is what reads it.
    prestartEnabled = !(opts && opts.skipPrestart);
    prestartSkipped = false;
    // Opens on the Ready gate unless the caller said otherwise.
    armPrestart();
    // Mobile is tilt-driven: reveal now only if already landscape, otherwise
    // the orientation handler shows it on the next tilt. Desktop has no tilt —
    // openScoreboard reveals the board as a modal popup itself (below).
    if (isMobile) {
      // A silent arm (Battle Royale) doesn't pop the board up on its own when
      // Auto Scoreboard is off — the judge opens it from More.
      if (isLandscape() && (autoRotateOn() || sbManualOpen)) {
        overlay.classList.remove("hidden");
        overlay.classList.remove("scoreboard-portrait");
        hideRotateHint();
        enterFullscreen();
      } else {
        // Portrait: stay hidden and wait for the tilt. The rotate prompt is
        // raised by openScoreboard instead — setupScoreboard also runs for
        // armScoreboard (Battle Royale arms the board silently the moment a
        // battle is accepted), and that must not throw a prompt at anyone.
        overlay.classList.add("hidden");
        overlay.classList.remove("scoreboard-portrait");
        portraitOverride = false;
      }
    }
  }

  // On desktop there's no tilt to reveal/hide the board, so we show it as a
  // modal popup (the overlay is position:fixed inset:0, so removing `hidden`
  // presents the same board a tilted phone shows) and hide it again on save /
  // Escape. Tracked so the close + Escape handlers know a desktop modal is up.
  let desktopModalOpen = false;
  function openScoreboardDesktopModal() {
    overlay.classList.remove("hidden");
    desktopModalOpen = true;
    // Desktop-only: mobile dismisses by tilting back to portrait, so the exit
    // button stays hidden there.
    exitBtn?.classList.remove("hidden");
  }
  function closeScoreboardDesktopModal() {
    overlay.classList.add("hidden");
    overlay.classList.remove("scoreboard-portrait");
    sbRotateWanted = false;
    desktopModalOpen = false;
    exitBtn?.classList.add("hidden");
    pendingResetOnPortrait = false;
    if (typeof window.resetScoreboardToDefault === "function") {
      window.resetScoreboardToDefault();
    }
  }

  // Scores are entered only via the scoreboard overlay. On mobile it's revealed
  // by tilting to landscape; on desktop openScoreboard shows it as a modal
  // popup directly (no tilt / fullscreen needed).
  window.openScoreboard = function (nameA, nameB, onSave, initialA, initialB, onScoreChange, onCancel, opts) {
    // Asked for by a tap (Score Match), so it counts as opened on purpose.
    if (isMobile) sbManualOpen = true;
    setupScoreboard(nameA, nameB, onSave, initialA, initialB, onScoreChange, onCancel, opts);
    if (isMobile) {
      // Already landscape? setupScoreboard has revealed it. Otherwise rotate
      // for them rather than waiting on a tilt.
      if (!isLandscape()) {
        tryLockLandscape();
        // Android's lock resolves a moment later and the board opens on its
        // own; the prompt is cleared by the landscape branch of the orientation
        // handler when that happens. On iOS the lock isn't available at all, so
        // this prompt is the only thing the judge has to go on.
        awaitingRotate = true;
        showRotateHint();
      }
      syncMobileExit();
    } else {
      openScoreboardDesktopModal();
      // A touch screen that reports as a desktop (a phone on "Desktop site")
      // still gets the board turned to match a tall screen.
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
        sbRotateWanted = true;
        syncRotation();
      }
    }
  };

  // Desktop dismiss without saving. Mobile leaves the board by tilting back to
  // portrait, so this is desktop-only — there the modal would otherwise be
  // escapable only by a keypress with nothing on screen to say so.
  function dismissScoreboardDesktopModal() {
    if (!desktopModalOpen) return;
    // Only worth a confirm when there's something to lose: a score was entered
    // on a match that's waiting to be saved.
    if (scoreboardSaveCallback && (scoreA > 0 || scoreB > 0)
        && !confirm("Exit without saving? The score on screen won't be recorded.")) {
      return;
    }
    scoreboardSaveCallback = null;
    scoreboardScoreChange = null; // stop pushing a live score for an abandoned board
    clearPrestartTimers();
    fireScoreboardCancel();
    closeScoreboardDesktopModal();
  }

  // Run the dismiss hook exactly once — the caller uses it to undo what opening
  // the board set up, so a second call would act on an already-cleared match.
  function fireScoreboardCancel() {
    const cb = scoreboardCancelCallback;
    scoreboardCancelCallback = null;
    if (cb) cb();
  }

  // Same button on mobile, but there it undoes the landscape lock instead of
  // closing a modal — without it a locked screen has no in-page way out.
  function dismissScoreboardMobile() {
    if (scoreboardSaveCallback && (scoreA > 0 || scoreB > 0)
        && !confirm("Exit without saving? The score on screen won't be recorded.")) {
      return;
    }
    scoreboardSaveCallback = null;
    scoreboardScoreChange = null;
    clearPrestartTimers();
    fireScoreboardCancel();
    releaseLandscape();
    overlay.classList.add("hidden");
    pendingResetOnPortrait = false;
    if (typeof window.resetScoreboardToDefault === "function") {
      window.resetScoreboardToDefault();
    }
  }

  exitBtn?.addEventListener("click", () => {
    if (isMobile) dismissScoreboardMobile();
    else dismissScoreboardDesktopModal();
  });

  // Escape is the keyboard equivalent of the same button. No-op on mobile /
  // when no modal is open.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && replayOpen()) { closeReplay(); return; }
    if (e.key !== "Escape" || !desktopModalOpen) return;
    dismissScoreboardDesktopModal();
  });

  // armScoreboard is the silent (auto) entry — used by Battle Royale to arm the
  // board the moment a battle is accepted, so the Judge just tilts to score.
  // No desktop alert (nothing to do on a device that can't tilt).
  //
  // `opts.promptRotate` raises the same "Turn your phone sideways" prompt that
  // the tournament's Score Match button gets. Battle Royale needs it for the
  // identical reason: on an iPhone with Portrait Orientation Lock on, tilting
  // rotates nothing and fires no orientation event, so the board never appears
  // and nothing on screen says why. The Judge is left with a battle they
  // simply cannot score.
  //
  // It is opt-in rather than automatic because this entry fires on its own,
  // off a database update, possibly while the user is on another tab — a
  // full-screen prompt appearing unbidden would be an ambush. The caller
  // passes it only when the user is actually looking at Battle Royale.
  window.armScoreboard = function (nameA, nameB, onSave, initialA, initialB, onScoreChange, opts) {
    if (!isMobile) return;
    setupScoreboard(nameA, nameB, onSave, initialA, initialB, onScoreChange);
    // Already sideways? setupScoreboard has revealed the board; there is
    // nothing to prompt for.
    if (opts && opts.promptRotate && !isLandscape() && !portraitOverride) {
      awaitingRotate = true;
      showRotateHint();
    }
  };

  // Raise the rotate prompt for a board that is already armed. Battle Royale
  // arms the Judge's board from a database update, which can land while they
  // are on another tab — armScoreboard deliberately stays quiet then. When the
  // Judge later opens Battle Royale, the board is armed but nothing has ever
  // explained why the screen is blank, so the tab asks for the prompt here.
  //
  // Gated on scoreboardSaveCallback, NOT on scoreboardEnabled: app.js sets
  // scoreboardEnabled = true on every page load, so it is always true and
  // would pop this prompt with no match loaded at all.
  window.promptScoreboardRotate = function () {
    if (!isMobile) return false;
    if (!scoreboardSaveCallback) return false;   // nothing armed to score
    if (isLandscape() || portraitOverride) return false;
    awaitingRotate = true;
    showRotateHint();
    return true;
  };

  window.__sbSyncExit = () => syncMobileExit();

  // More → Scoreboard. Opens whatever is on the board — a match that's
  // loaded, or the standalone board — without waiting for a tilt. Sideways
  // when the phone allows (Android), otherwise straight away upright.
  window.openScoreboardManual = function () {
    sbRotateWanted = true;
    if (!isMobile) { openScoreboardDesktopModal(); syncRotation(); return; }
    sbManualOpen = true;
    awaitingRotate = false;
    hideRotateHint();
    overlay.classList.remove("hidden");
    if (isLandscape()) {
      portraitOverride = false;
      overlay.classList.remove("scoreboard-portrait");
      enterFullscreen();
    } else {
      portraitOverride = true;
      overlay.classList.add("scoreboard-portrait");
      tryLockLandscape();
    }
    syncRotation();
    syncMobileExit();
  };

  // Re-take the landscape lock after the camera starts (see sbOrientGraceUntil).
  window.__sbRelock = () => {
    if (!isMobile || overlay.classList.contains("hidden")) return;
    if (orientationLocked && screen.orientation && screen.orientation.lock) {
      Promise.resolve().then(() => screen.orientation.lock("landscape")).catch(() => {});
    }
  };

  if (isMobile) {
    let orientRecheck = null;
    const handleOrientation = () => {
      clearTimeout(orientRecheck);
      // Portrait during the camera grace window: not a real "turned away".
      // Check again shortly; only close if it's still portrait after it ends.
      if (!isLandscape() && !portraitOverride && Date.now() < sbOrientGraceUntil &&
          !overlay.classList.contains("hidden")) {
        orientRecheck = setTimeout(handleOrientation, Math.min(1000, sbOrientGraceUntil - Date.now() + 50));
        return;
      }
      const armed = scoreboardEnabled || !!scoreboardSaveCallback;
      if (!armed) {
        overlay.classList.add("hidden");
        overlay.classList.remove("scoreboard-portrait");
        portraitOverride = false;
        awaitingRotate = false;
        hideRotateHint();
        exitFullscreen();
        return;
      }
      if (isLandscape()) {
        // Auto Scoreboard off: a tilt alone doesn't open the board. It still
        // switches to landscape when it was opened on purpose or asked for.
        if (!autoRotateOn() && !sbManualOpen && !awaitingRotate && !portraitOverride &&
            overlay.classList.contains("hidden")) {
          return;
        }
        // Rotating is what the prompt asked for, so it's done — and the real
        // landscape board replaces the portrait layout.
        awaitingRotate = false;
        hideRotateHint();
        portraitOverride = false;
        overlay.classList.remove("scoreboard-portrait");
        overlay.classList.remove("hidden");
        enterFullscreen();
        syncMobileExit();
      } else if (portraitOverride) {
        // They chose to score in portrait — leave the board up on a tilt back.
        hideRotateHint();
      } else {
        // Just saved: close and clear, as before.
        if (pendingResetOnPortrait) {
          pendingResetOnPortrait = false;
          overlay.classList.add("hidden");
          hideRotateHint();
          releaseLandscape();
          if (typeof window.resetScoreboardToDefault === "function") {
            window.resetScoreboardToDefault();
          }
          return;
        }
        // Opened on purpose: stay up in the portrait layout, score and all.
        // ✕ is the way out.
        if (sbManualOpen && !overlay.classList.contains("hidden")) {
          portraitOverride = true;
          overlay.classList.add("scoreboard-portrait");
          hideRotateHint();
          orientationLocked = false;
          syncMobileExit();
          return;
        }
        overlay.classList.add("hidden");
        // Only while an open request is outstanding. Tilting back to portrait
        // after finishing or exiting a match must not re-raise it.
        if (awaitingRotate) showRotateHint(); else hideRotateHint();
        releaseLandscape();
        // Turning away PAUSES the board; it no longer wipes the score. The
        // next tilt brings back the same names and the same score. Only a
        // countdown caught mid-way is put back to Ready, so it can't fire
        // against a hidden board.
        if (countdownRunning) armPrestart();
      }
    };
    overlay.addEventListener("touchstart", () => {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) enterFullscreen();
    }, { once: false, passive: true });
    if (screen.orientation) screen.orientation.addEventListener("change", handleOrientation);
    else window.addEventListener("orientationchange", handleOrientation);
  }
})();
