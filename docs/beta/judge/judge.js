// docs/judge/judge.js — the Judge tab.
//
// THE LADDER: Guest Judge < Judge < Head Judge. Each rung replaces the one
// below it rather than stacking on it, so a promoted Guest Judge drops that
// tag rather than wearing both, and a Head Judge needs no separate Judge tag
// to do a Judge's job.
//
// Three sub-tabs:
//
//   Exam      a TIMED sitting on the official Beyblade X tournament
//             regulations. Its result files an APPLICATION, not a tag.
//   Ranking   judges ordered by how many events they have run, counting both
//             hosting and co-hosting.
//   Approvals a Head Judge signs applications off. Hidden from everyone else.
//
// HOW SOMEONE BECOMES A JUDGE
//
//   CURRENT ROUTE: Judge is applied for with a photo of the applicant's
//   Judge Certification (stored at judgeCerts/{uid}); Guest Judge is a plain
//   request with nothing attached. Both are filed as pending applications
//   (via "cert" / "request") and approved by a Head Judge exactly as below.
//   Only Head Judge is still earned by exam. The exam notes that follow
//   describe that paper and the earlier exam-only route.
//
//   1. They sit the exam against a clock. Three outcomes:
//        * every answer right, in time   -> applies for "Judge"
//        * all answered in time, not all right -> applies for "Guest Judge"
//        * the clock beat them           -> nothing is filed; sit it again
//      Their device writes judgeApplications/{uid} with the score, the role
//      earned, and status "pending".
//
//      A perfect score is the bar for Judge because a judge's calls are not
//      partially right in a tournament. Guest Judge is the consolation and a
//      real role: it carries co-hosting but not the right to create a
//      tournament, so someone who knows most of the rules can still be useful
//      beside someone who knows all of them.
//   2. A Head Judge (or a Developer, who counts as one) approves it on the
//      Approvals tab. That write sets status to "approved" and, in the same
//      breath, the two PUBLIC markers: profiles/{key}/tags/<role> for the badge
//      everyone sees, and judges/{key} so the Battle Royale picker and the
//      sub-host typeahead find them straight away (both roles feed that index).
//   3. The applicant's own device claims users/{uid}/tags/<role>, which is what
//      isJudge() / isGuestJudge() actually read. The database rules allow that claim only when
//      the application says approved, so step 2 has to have happened. It lands
//      the next time they open this tab, which is why the Exam tab checks for
//      an approved-but-unclaimed application every time it renders.
//
// Step 3 is the applicant's own write because users/{uid} is writable only by
// that account and by Developers — a Head Judge cannot reach into it. Hence
// the split: the public markers appear the moment it is approved, and the
// private tag catches up on their next visit.
//
// The exam is a competence gate and the approval is the real one. A determined
// person could file an application with a perfect score from a console, and
// the clock is client-side so it can be lied to as well; what they cannot do
// is approve it. The timer is there to stop someone reading the answers off
// another tab, not to stop someone editing their own JavaScript.
(function () {
  "use strict";

  // The clock turns red for the last quarter of the sitting. Kept as a
  // fraction rather than a flat minute: a minute was a sensible warning on a

  const JUDGE_TAG = "Judge";
  const GUEST_TAG = "Guest Judge";
  const HEAD_TAG = "Head Judge";
  // Lowest first. Earning a rung drops everything below it, so nobody wears
  // two badges for the same thing — in the account's own tags and in the
  // public profile both.
  const ROLE_LADDER = [GUEST_TAG, JUDGE_TAG, HEAD_TAG];
  function rolesBelow(tag) {
    const i = ROLE_LADDER.indexOf(tag);
    return i > 0 ? ROLE_LADDER.slice(0, i) : [];
  }
  // Every tag that keeps a name in the public `judges` index — the list the
  // sub-host typeahead and the Battle Royale picker read. Mirrors
  // PUBLIC_TAG_INDEXES in auth.js; both must name the same set or a rejection
  // here will evict someone another tag still entitles to be there.
  const INDEXED_TAGS = ["Judge", "Head Judge", "Guest Judge", "Keeper"];

  // Straight from the official regulations (12th Edition and the 2026
  // updates). `a` is the index of the correct option.
  // The rules questions. Both exams draw on these; the Head Judge paper adds
  // the manual ones below.
  const RULES_QUESTIONS = [
    {
      q: "How many points does a Spin Finish score?",
      o: ["1 point", "2 points", "3 points", "No points"],
      a: 0,
      why: "A Spin Finish is 1 point — your Beyblade is still spinning after your opponent's has stopped.",
    },
    {
      q: "Your opponent's Beyblade is knocked out of the main play area into the side pocket. What is that worth?",
      o: ["1 point", "2 points", "3 points", "4 points"],
      a: 1,
      why: "An Over Finish is 2 points.",
    },
    {
      q: "How many points is a Burst Finish?",
      o: ["1 point", "2 points", "3 points", "It ends the match"],
      a: 1,
      why: "A Burst Finish is 2 points — the same as an Over Finish.",
    },
    {
      q: "A Beyblade is sent into the central Xtreme pocket by an Xtreme Dash. What is that worth?",
      o: ["1 point", "2 points", "3 points", "5 points"],
      a: 2,
      why: "An Xtreme Finish is 3 points, the highest single finish.",
    },
    {
      q: "How many points wins a standard match?",
      o: ["3 points", "4 points", "5 points", "7 points"],
      a: 1,
      why: "First to 4 points takes the match. Specific tournament final stages are played to 7.",
    },
    {
      q: "Both Beyblades stop at the same moment. What do you call?",
      o: [
        "A point to each blader",
        "A point to the blader who launched second",
        "No points — replay the battle",
        "The battle is void and the match restarts from 0",
      ],
      a: 2,
      why: "A Draw scores nothing for either side and the battle is replayed. The match score is untouched.",
    },
    {
      q: "In the 3-on-3 format, what must be true of the three combos in a deck?",
      o: [
        "They must share a Blade but differ in Ratchet and Bit",
        "No part may be repeated across the three combos",
        "Only the Bit must differ between combos",
        "Any parts may repeat as long as the combos differ",
      ],
      a: 1,
      why: "No Blade, Ratchet or Bit may be duplicated anywhere across the three combos.",
    },
    {
      q: "Which of these is LEGAL in official play?",
      o: [
        "A 3D-printed Bit",
        "A part from the older Beyblade Burst series",
        "An official Beyblade X part released after July 2023",
        "A Ratchet swapped out of a different Blade's assembly",
      ],
      a: 2,
      why: "Only official Beyblade X parts, released July 2023 onward, are legal.",
    },
    {
      q: "A blader turns up with a modified Bit, filed down to change its shape. What do you do?",
      o: [
        "Allow it if both bladers agree",
        "Allow it in group stages only",
        "Refuse it — modified parts are illegal",
        "Allow it but award the opponent a point",
      ],
      a: 2,
      why: "Modified parts are strictly illegal, with no agreement between bladers that can permit them.",
    },
    {
      q: "A blader on 2 points wins the next battle with a Burst Finish. What happens?",
      o: [
        "They reach 4 points and win the match",
        "They go to 3 points — a Burst only counts 1 near the end",
        "Nothing changes until both bladers have launched again",
        "The battle is replayed, because the match point must be a Spin Finish",
      ],
      a: 0,
      why: "A Burst Finish is 2 points, so 2 + 2 = 4 — first to 4 points takes the match.",
    },
  ];

  // Questions from the Manual — running a tournament, not scoring a battle.
  // A Head Judge approves other judges and directs matches, so knowing the
  // rules is the floor, not the bar.
  const MANUAL_QUESTIONS = [
    {
      q: "Which tag is required to create a tournament?",
      o: ["Guest Judge", "Judge", "Keeper", "Any signed-in account"],
      a: 1,
      why: "Judge \u2014 and a Head Judge counts as one. A Guest Judge can be invited to co-host but cannot create.",
    },
    {
      q: "When are a tournament's date, time and stadium asked for?",
      o: [
        "Every time you tap Share",
        "Once, when the tournament is created",
        "Only after the tournament finishes",
        "They are never asked \u2014 you type them into the share message",
      ],
      a: 1,
      why: "Once at creation, so Share just shares. The Details button reopens them later.",
    },
    {
      q: "A co-host's phone dies mid-tournament. Who can still score their match?",
      o: [
        "Nobody \u2014 the match is stuck",
        "The host, and any other co-host",
        "Only the player who was assigned it",
        "Only a Head Judge",
      ],
      a: 1,
      why: "Scoring is open to the host and every co-host. Being put on a match directs who should run it; it never leaves a match unreachable.",
    },
    {
      q: "A player registered weeks ago and has built a new deck since. What happens?",
      o: [
        "Their registered deck updates automatically",
        "They are stuck with the old deck",
        "They can change it themselves, and the judge is told",
        "Only the host can change it, in secret",
      ],
      a: 2,
      why: "They change it from Your Matches, and host and co-hosts get a toast naming them \u2014 check it at Bey Check.",
    },
    {
      q: "What does Bey Check pre-fill each player's deck from?",
      o: [
        "Nothing \u2014 the judge types it in",
        "What they registered",
        "The last tournament they played",
        "Their highest-rated deck",
      ],
      a: 1,
      why: "From the registration, with any banned part flagged. The judge can change it there if the player has switched.",
    },
    {
      q: "A finished tournament is still sitting in the lobby. What happens if nobody closes it?",
      o: [
        "It stays there forever",
        "It closes automatically at midnight, Malaysia time",
        "It is deleted along with its results",
        "It reopens for registration",
      ],
      a: 1,
      why: "Closed automatically overnight. The results were archived when the final standings appeared, so nothing is lost.",
    },
    {
      q: "When are a tournament's results saved to Past Tournaments?",
      o: [
        "When the host taps Leave",
        "The moment the final standings appear",
        "At midnight",
        "Only if the host taps Share first",
      ],
      a: 1,
      why: "Before anybody touches a button. That is why the exit button turns into Leave rather than Reset.",
    },
    {
      q: "A sub-host without the Head Judge tag wants to reshuffle the draw. What happens?",
      o: [
        "They can \u2014 any sub-host can",
        "They can't \u2014 only the host, or a Head Judge sub-host",
        "They can, once the host approves it",
        "Only a Keeper can reshuffle",
      ],
      a: 1,
      why: "Start, groups, event details, sub-hosts, add, remove, reshuffle, move, reopen and reset belong to the host \u2014 and to a Head Judge sub-host. Other sub-hosts score.",
    },
    {
      q: "You put a co-host on a match. What can they do until it is scored?",
      o: [
        "Open any match, as before",
        "Open only that match",
        "Nothing \u2014 they are locked out entirely",
        "Only watch, not score",
      ],
      a: 1,
      why: "It is a job, not a suggestion. Score it, or take them off it, and they are free again.",
    },
    {
      q: "Who can mark a registrant's fee as paid?",
      o: [
        "Anyone in the room",
        "The host, and a Keeper invited as a co-host",
        "Only the player themselves",
        "Only a Head Judge",
      ],
      a: 1,
      why: "A Keeper handles fees once invited as a co-host; the host can too.",
    },
  ];

  // Running matches with the newer tools: reopening a result, Mark as Live,
  // the scoreboard's save check, the score log and the replay. Head Judge
  // paper only — these are the calls a Head Judge gets asked about.
  const OPERATIONS_QUESTIONS = [
    {
      q: "A completed match was scored wrongly and the tournament is still running. How do you clear the score and send it back to the judge?",
      o: [
        "Reset the whole tournament",
        "Tap the match, choose Reopen Match and confirm",
        "Ask the player to re-register",
        "Delete the match from the Log",
      ],
      a: 1,
      why: "Reopen Match clears the score and puts the match back on Live, waiting for a judge to score it again.",
    },
    {
      q: "What happens to a match the moment it is reopened?",
      o: [
        "It is removed from the bracket",
        "Its score is cleared and it goes back to Live, waiting for a judge",
        "It is marked as a draw",
        "Both players get a bye",
      ],
      a: 1,
      why: "It returns to Live with no judge on it, just like Mark as Live — any judge can open it and score it again.",
    },
    {
      q: "You try to reopen a quarter-final, but the semifinal its winner went into has already been played. What happens?",
      o: [
        "The quarter-final reopens and the semifinal is deleted",
        "It is refused — reopen the semifinal first",
        "Both matches reopen together",
        "The semifinal result is kept and the quarter-final is replayed anyway",
      ],
      a: 1,
      why: "A result that a later match has already used can't be pulled back. Reopen the later match first, then this one.",
    },
    {
      q: "Can a group-stage match be reopened once the knockout has started?",
      o: [
        "Yes, at any time",
        "No — not once a knockout match has been played or started",
        "Only by the player who lost it",
        "Only if both players agree",
      ],
      a: 1,
      why: "Before the knockout starts, reopening removes the unplayed draw so it is redrawn from the corrected standings. Once it has started, the group results are locked in.",
    },
    {
      q: "Can you reopen a match in a tournament that has finished and moved to Past?",
      o: [
        "Yes, from the Past tab",
        "No — finished tournaments can't be reopened",
        "Only the final can be reopened",
        "Yes, but only within 24 hours",
      ],
      a: 1,
      why: "Once a tournament is complete its results are archived, and its matches can no longer be reopened.",
    },
    {
      q: "What does Mark as Live do?",
      o: [
        "Starts the scoreboard for you",
        "Shows the match as LIVE before any judge opens it",
        "Saves a 0–0 result",
        "Streams your camera to the Calling Monitor",
      ],
      a: 1,
      why: "The organizer calls the match: it shows as LIVE on the Live screen and the Calling Monitor right away, and a judge then taps it to score.",
    },
    {
      q: "On the scoreboard, when does the ✓ (save) button appear?",
      o: [
        "As soon as the board opens",
        "Only once a score has been entered",
        "Only after 4 points",
        "Only after the Ready countdown",
      ],
      a: 1,
      why: "At 0–0 there is nothing to save, so the ✓ stays hidden — an accidental tap can't mark a match Completed with no score.",
    },
    {
      q: "Where do you check who saved a score, how, and when?",
      o: [
        "The Log button on the tournament",
        "The player's profile",
        "The Calling Monitor",
        "Past Tournaments only",
      ],
      a: 0,
      why: "The Score log lists every saved score, newest first, with who saved it and whether it changed an earlier result.",
    },
    {
      q: "A finish is disputed and the judge has Live on. What does Replay show?",
      o: [
        "A recording uploaded to the server",
        "The last moments recorded on the judge's own phone",
        "The other judge's camera",
        "Nothing — Replay only works after the match is saved",
      ],
      a: 1,
      why: "While Live is on, the phone keeps the recent video on the device — nothing is uploaded — so the judge can step back through the last moments.",
    },
    {
      q: "While registration is open, a registered player wants to look at another tournament but keep their spot. What should they tap?",
      o: [
        "Withdraw",
        "Leave",
        "Reset",
        "They can't — they must stay in the tournament",
      ],
      a: 1,
      why: "Leave just steps out and keeps the registration; tapping the tournament again takes them back in. Withdraw is the one that removes the registration.",
    },
  ];

  // ---- the two exams ----
  //
  // Same engine, different papers. A Judge sitting the Head Judge exam is
  // being asked whether they can RUN the thing, not just score it, so the
  // paper adds the manual questions, runs longer, and has no consolation
  // role: they already hold Judge, and there is no rung between.
  // 30 seconds a question, never under 5 minutes: enough to read and think
  // (the Manual questions are long), not just to click through answers
  // someone has memorised.
  function examMs(questions) {
    return Math.max(5, Math.ceil(questions * 0.5)) * 60 * 1000;
  }
  const EXAMS = {
    judge: {
      id: "judge",
      title: "The exam",
      earns: JUDGE_TAG,
      consolation: GUEST_TAG,
      requires: null,
      get ms() { return examMs(this.pool().length); },
      pool: () => RULES_QUESTIONS.slice(),
    },
    head: {
      id: "head",
      title: "The Head Judge exam",
      earns: HEAD_TAG,
      consolation: null,
      passPct: 0.9,                 // 27 of 30: a strong paper, not a flawless one
      requires: JUDGE_TAG,
      get ms() { return examMs(this.pool().length); },
      pool: () => RULES_QUESTIONS.concat(MANUAL_QUESTIONS, OPERATIONS_QUESTIONS),
    },
  };

  // ---- state ----
  let view = "exam";               // exam | ranking | approve

  // The exam is a sitting with a beginning and an end, so it has a phase.
  // `answers` and the clock only mean anything while sitting, and an explicit
  // "intro" is also what lets someone with an application already pending see
  // its status until they deliberately choose to sit it again.
  let phase = "intro";             // intro | sitting | result
  // The paper actually being sat: the exam's questions in THIS attempt's
  // order. Shuffled per sitting, so answers cannot be memorised as a
  // sequence of positions and passed around as "C, A, A, D...".
  let paper = [];
  let examId = "judge";            // which of EXAMS this sitting is
  let answers = [];                // chosen option index per question
  let endsAt = 0;                  // epoch ms the clock runs out
  let ticker = null;               // the one-second interval while sitting
  let outcome = null;              // { finished, answered, score, role }

  let busy = false;                // a write is in flight
  let errorMsg = "";

  let myApp = null;                // judgeApplications/{uid}, once read
  let myAppRead = false;
  let claimed = false;             // the approved-but-unclaimed catch-up ran

  let ranking = null;              // aggregated judgeStats, once read
  let rankingError = "";

  // Head Judge paper gates: a track record first, and a day's wait after a
  // failed sitting. myRecord is how many tournaments this account has hosted
  // or co-hosted (judgeStats/{uid}); null until read.
  const HEAD_MIN_EVENTS = 5;
  const HEAD_RETRY_MS = 24 * 60 * 60 * 1000;
  let myRecord = null;
  let myRecordFor = "";

  // Applying for Judge: a photo of the applicant's Judge Certification,
  // compressed on the device, waiting to be sent. Guest Judge is a plain
  // request with nothing attached. Only Head Judge still takes the exam.
  let certPhoto = "";              // JPEG data URL, ready to send
  let certBusy = false;            // reading / compressing the picked photo
  const CERT_MAX_EDGE = 1600;      // enough to read the certificate's text
  const CERT_MAX_BYTES = 480000;   // the rule allows 600000
  let certViews = {};              // uid -> data URL, loaded on demand for reviewers
  let certOpen = "";               // uid whose certificate is shown

  let queue = null;                // every application, for a Head Judge
  let queueError = "";

  function db() {
    try { return firebase.database(); } catch (e) { return null; }
  }
  function tabVisible() {
    const f = document.getElementById("form-judge");
    return !!(f && !f.classList.contains("hidden"));
  }
  function me() {
    return (typeof window.getCurrentUser === "function" && window.getCurrentUser()) || null;
  }
  function amJudge() {
    return !!(typeof window.isJudge === "function" && window.isJudge());
  }
  function amHeadJudge() {
    return !!(typeof window.isHeadJudge === "function" && window.isHeadJudge());
  }
  // The exam can earn either role, so every "do they already have this?"
  // question has to name which one it means.
  function holds(tag) {
    if (tag === GUEST_TAG) {
      return !!(typeof window.isGuestJudge === "function" && window.isGuestJudge());
    }
    // Asked about the top rung this used to fall through to amJudge(), which
    // is true for every Judge — so a Judge looked like they already held Head
    // Judge and was never offered the paper for it.
    if (tag === HEAD_TAG) return amHeadJudge();
    return amJudge();
  }
  function esc(v) {
    return typeof escapeHtml === "function" ? escapeHtml(v) : String(v == null ? "" : v);
  }
  function myName() {
    return (window.getCurrentUsername && window.getCurrentUsername()) || "";
  }
  function keyFor(name) {
    return (name && window.usernameKey) ? window.usernameKey(name) : "";
  }

  // Which exam this account is being offered.
  //
  // Already a Judge? The next paper up is the Head Judge one. Everybody else
  // sits the Judge exam, including a Guest Judge working their way up — the
  // Head Judge exam is a promotion from Judge, not a shortcut past it.
  function currentExam() {
    // Anyone who already holds Judge OR Head Judge gets the Head Judge paper.
    //
    // For a Judge that is the promotion. For a Head Judge it is a refresher:
    // they are at the top, so nothing is filed either way (the result view's
    // `already` check sees to that), but showing them the paper BELOW the one
    // they passed would be odd — and worse, it is the one whose consolation
    // is Guest Judge.
    return EXAMS.head;
  }

  function score() {
    return paper.reduce((n, q, i) => n + (answers[i] === q.a ? 1 : 0), 0);
  }
  function answeredAll() {
    return paper.length > 0 && paper.every((_, i) => answers[i] != null);
  }
  function answeredCount() {
    return paper.reduce((n, _, i) => n + (answers[i] != null ? 1 : 0), 0);
  }
  // A judge's calls are not partially right, so the full role takes every
  // answer. The Judge exam has a consolation below it; the Head Judge exam
  // has none, because the person sitting it already holds the rung below.
  // How many right answers the full role needs: every one on the Judge
  // paper, the exam's pass mark (90%) on the Head Judge paper.
  function needFor(exam, n) {
    return exam && exam.passPct ? Math.ceil(n * exam.passPct) : n;
  }
  function roleFor(s, exam) {
    if (s >= needFor(exam, paper.length)) return exam.earns;
    return exam.consolation;        // null on the Head Judge paper
  }

  // Fisher-Yates. A fresh order every sitting, so the answers cannot be
  // learned as positions — which matters most on the retake-as-often-as-you
  // -like exams here.
  function shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }
  function clock(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  }

  // ---- Head Judge gates ----
  function headFailKey() {
    const u = me();
    return u ? "xopt:headExamFailedAt:" + u.uid : "";
  }
  function headRetryLeft() {
    const k = headFailKey();
    if (!k) return 0;
    let at = 0;
    try { at = Number(localStorage.getItem(k)) || 0; } catch (e) {}
    return Math.max(0, at + HEAD_RETRY_MS - Date.now());
  }
  function loadMyRecord() {
    const u = me();
    const d = db();
    if (!u || !d) { myRecord = 0; return Promise.resolve(); }
    if (myRecordFor === u.uid && myRecord !== null) return Promise.resolve();
    myRecordFor = u.uid;
    return d.ref("judgeStats/" + u.uid).once("value")
      .then(snap => { myRecord = snap.numChildren(); })
      .catch(() => { myRecord = 0; });
  }
  // Why this account can't sit the Head Judge paper right now, or "". A
  // Head Judge re-sitting it as a refresher is never held back.
  function headGate(exam) {
    if (!exam || exam.id !== "head" || holds(HEAD_TAG)) return "";
    if (myRecord === null) return "Checking your tournament record\u2026";
    if (myRecord < HEAD_MIN_EVENTS) {
      return `The Head Judge paper opens after you have hosted or co-hosted ${HEAD_MIN_EVENTS} tournaments \u2014 you have ${myRecord} so far.`;
    }
    const left = headRetryLeft();
    if (left > 0) {
      const h = Math.floor(left / 3600000), m = Math.ceil((left % 3600000) / 60000);
      return `A failed Head Judge paper can be sat again after 24 hours \u2014 ${h ? h + "h " : ""}${m}m to go.`;
    }
    return "";
  }

  // Each question's options in a fresh order too, with the answer index moved
  // to match, so "it's always the second one" is not something to learn.
  function shuffleOptions(q) {
    const order = shuffled(q.o.map((_, i) => i));
    return { q: q.q, o: order.map(i => q.o[i]), a: order.indexOf(q.a), why: q.why };
  }

  function startExam() {
    const exam = currentExam();
    if (headGate(exam)) { phase = "intro"; render(); return; }
    examId = exam.id;
    paper = shuffled(exam.pool()).map(shuffleOptions);
    answers = [];
    outcome = null;
    errorMsg = "";
    phase = "sitting";
    endsAt = Date.now() + exam.ms;
    stopClock();
    // Only the clock's own text is rewritten each second. Re-rendering the
    // whole panel every tick would throw away the scroll position, which on a
    // ten-question page makes the exam unusable.
    //
    // The deadline is an absolute time, so leaving for another sub-tab does
    // NOT pause it — which is the point of a timed exam. Coming back shows
    // however much is left, or the result if the clock ran out meanwhile.
    ticker = setInterval(() => {
      const left = endsAt - Date.now();
      if (left <= 0) { finishExam(); return; }
      const el = document.getElementById("judge-clock");
      if (!el) return;
      el.textContent = clock(left);
      if (left <= Math.round(exam.ms / 4)) el.className = "judge-clock is-low";
    }, 1000);
    render();
  }

  function stopClock() {
    if (ticker) { clearInterval(ticker); ticker = null; }
  }

  // Grades whatever is on the page, whether the clock ran out or they pressed
  // Submit. Leaving a question blank is the one thing that cannot be graded:
  // an unfinished paper earns no role at all, only another go.
  function finishExam() {
    stopClock();
    const exam = EXAMS[examId] || EXAMS.judge;
    const finished = answeredAll();
    const s = score();
    outcome = {
      finished,
      answered: answeredCount(),
      total: paper.length,
      score: s,
      exam: exam.id,
      role: finished ? roleFor(s, exam) : null,
    };
    // A failed Head Judge paper (wrong answers or out of time) starts the
    // day's wait. Not for a Head Judge sitting it as a refresher.
    if (exam.id === "head" && !holds(HEAD_TAG) && !(finished && s >= needFor(exam, paper.length))) {
      try { localStorage.setItem(headFailKey(), String(Date.now())); } catch (e) {}
    }
    phase = "result";
    render();
  }

  function shortDate(iso) {
    const d = new Date(iso || "");
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  // ---- reads ---------------------------------------------------------------

  // The applicant's own application. Needed before the Exam tab can say
  // anything useful — without it someone who already applied would be shown
  // the quiz again as though nothing had happened.
  function loadMyApplication() {
    const user = me();
    const d = db();
    if (!user || !d) { myAppRead = true; return Promise.resolve(); }
    return d.ref("judgeApplications/" + user.uid).once("value")
      .then(snap => { myApp = snap.val() || null; myAppRead = true; })
      .catch(() => { myAppRead = true; });
  }

  // Someone whose application was approved while they were away. The public
  // markers are already set; this is the private tag catching up.
  function claimApprovedTag() {
    const user = me();
    const d = db();
    if (claimed || !user || !d) return Promise.resolve();
    if (!myApp || myApp.status !== "approved") return Promise.resolve();
    // Whichever role was approved — claiming the wrong one is what the
    // database rules reject, since they check the application's own role.
    const tag = ROLE_LADDER.includes(myApp.role) ? myApp.role : JUDGE_TAG;
    if (holds(tag)) return Promise.resolve();
    claimed = true;
    return d.ref("users/" + user.uid + "/tags/" + tag).set(true)
      .then(() => {
        // The roles are a ladder, not a collection: moving up to Judge drops
        // the Guest Judge tag rather than wearing both. Removing the key
        // rather than setting it false matters — the rules only let an account
        // set its OWN tag to true, so writing false here would be rejected,
        // while a delete skips validation entirely.
        // Every rung BELOW the one just claimed comes off. Unconditional on
        // purpose: asking holds() first would read the cached profile, which
        // has not necessarily loaded when this runs, and a false reading
        // there leaves the account wearing two badges. Deleting a key that
        // was never set is a no-op.
        const below = rolesBelow(tag);
        if (!below.length) return;
        return Promise.all(below.map(lower =>
          d.ref("users/" + user.uid + "/tags/" + lower).set(null)
            .catch(e => console.warn("Dropping " + lower + " failed:", e && e.message))));
      })
      .then(() => {
        if (typeof window.refreshCurrentProfile === "function") {
          window.refreshCurrentProfile();
        } else {
          window.dispatchEvent(new Event("userprofilechange"));
        }
      })
      .catch(e => {
        claimed = false;
        errorMsg = /permission|denied/i.test((e && e.message) || "")
          ? "Your application is approved but this account can't claim the tag yet. Ask a Developer to deploy the updated database rules."
          : "Couldn't finish setting up your role: " + ((e && e.message) || e);
      });
  }

  // judgeStats is uid -> { tournamentCode -> { role, at, name, event } }, one
  // child per event. Counting children is the whole aggregation — see
  // recordJudgeActivity in tournament.js for why it is shaped that way.
  function loadRanking() {
    const d = db();
    if (!d) { ranking = []; rankingError = "Live sync isn't configured on this build."; return Promise.resolve(); }
    return d.ref("judgeStats").once("value")
      .then(snap => {
        const all = snap.val() || {};
        const rows = Object.keys(all).map(uid => {
          const events = all[uid] || {};
          const codes = Object.keys(events);
          let hosted = 0, cohosted = 0, name = "", last = "";
          codes.forEach(code => {
            const e = events[code] || {};
            if (e.role === "cohost") cohosted++; else hosted++;
            // Names can change; the most recent event wins.
            if (e.name && (!last || String(e.at || "") > last)) { name = e.name; last = String(e.at || ""); }
          });
          return { uid, name, hosted, cohosted, total: codes.length, last };
        });
        // Most events first; a tie goes to whoever hosted more of them, since
        // running an event outright is the bigger job.
        rows.sort((a, b) => b.total - a.total || b.hosted - a.hosted ||
          String(a.name).localeCompare(String(b.name)));
        ranking = rows;
      })
      .catch(e => { ranking = []; rankingError = (e && e.message) || String(e); });
  }

  // Every application, for a Head Judge. The collection read is gated on the
  // Head Judge / Developer tag by the rules, so this is only ever called from
  // the Approvals tab.
  function loadQueue() {
    const d = db();
    if (!d) { queue = []; queueError = "Live sync isn't configured on this build."; return Promise.resolve(); }
    return d.ref("judgeApplications").once("value")
      .then(snap => {
        const all = snap.val() || {};
        queue = Object.keys(all).map(uid => Object.assign({ uid }, all[uid]))
          .sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
      })
      .catch(e => {
        queue = [];
        queueError = /permission|denied/i.test((e && e.message) || "")
          ? "This account can't read the applications. Either the database rules haven't been deployed yet, or the Head Judge tag isn't set on it."
          : (e && e.message) || String(e);
      });
  }

  // ---- writes --------------------------------------------------------------

  // Finishing the exam files an application for the role it earned. It does
  // NOT grant anything.
  function apply() {
    const user = me();
    const d = db();
    if (busy) return;
    // Nothing to apply with: the clock beat them, so no role was earned.
    if (!outcome || !outcome.finished || !outcome.role) return;
    if (!user || !d) {
      errorMsg = "Couldn't reach your account. Sign in and try again.";
      render();
      return;
    }
    const name = myName();
    busy = true;
    errorMsg = "";
    render();
    const app = {
      username: name,
      key: keyFor(name),
      score: outcome.score,
      total: paper.length,
      at: new Date().toISOString(),
      status: "pending",
      role: outcome.role,
      via: "exam",
    };
    d.ref("judgeApplications/" + user.uid).set(app)
      .then(() => {
        myApp = app;
        busy = false;
        // Back to the status card — the sitting has served its purpose.
        phase = "intro";
        outcome = null;
        answers = [];
        render();
      })
      .catch(e => {
        busy = false;
        const msg = (e && e.message) || String(e);
        errorMsg = /permission|denied/i.test(msg)
          ? "The database rules don't accept judge applications yet. Ask a Developer to deploy the updated rules."
          : "Couldn't file your application: " + msg;
        render();
      });
  }

  // Shrink a photo of the certificate to one JPEG that fits a database value.
  // Quality steps down before the size does, so the printed text survives.
  function compressCert(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || "")) { reject(new Error("Pick a photo of your certificate.")); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let edge = CERT_MAX_EDGE;
        while (edge >= 800) {
          const k = Math.min(1, edge / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * k));
          c.height = Math.max(1, Math.round(img.height * k));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          let q = 0.85, out = c.toDataURL("image/jpeg", q);
          while (out.length > CERT_MAX_BYTES && q > 0.4) { q -= 0.08; out = c.toDataURL("image/jpeg", q); }
          if (out.length <= CERT_MAX_BYTES) { resolve(out); return; }
          edge -= 300;
        }
        reject(new Error("That photo is too large. Try a closer, simpler shot."));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that photo.")); };
      img.src = url;
    });
  }

  function pickCert(file) {
    if (!file) return;
    certBusy = true;
    errorMsg = "";
    render();
    compressCert(file)
      .then(out => { certPhoto = out; })
      .catch(e => { certPhoto = ""; errorMsg = (e && e.message) || String(e); })
      .then(() => { certBusy = false; render(); });
  }

  // Files an application without the exam: Judge with a certificate photo,
  // Guest Judge as a plain request. The photo lives in its own node
  // (judgeCerts/{uid}) so the Approvals list doesn't download every picture.
  function applyDirect(role) {
    const user = me();
    const d = db();
    if (busy) return;
    if (!user || !d) { errorMsg = "Couldn't reach your account. Sign in and try again."; render(); return; }
    const withCert = role === JUDGE_TAG;
    if (withCert && !certPhoto) { errorMsg = "Add a photo of your Judge Certification first."; render(); return; }
    const name = myName();
    busy = true;
    errorMsg = "";
    render();
    const app = {
      username: name,
      key: keyFor(name),
      at: new Date().toISOString(),
      status: "pending",
      role,
      via: withCert ? "cert" : "request",
    };
    const photo = withCert ? d.ref("judgeCerts/" + user.uid).set(certPhoto) : Promise.resolve();
    photo
      .then(() => d.ref("judgeApplications/" + user.uid).set(app))
      .then(() => {
        myApp = app;
        busy = false;
        certPhoto = "";
        render();
      })
      .catch(e => {
        busy = false;
        const msg = (e && e.message) || String(e);
        errorMsg = /permission|denied/i.test(msg)
          ? "The database rules don't accept this application yet. Ask a Developer to deploy the updated rules."
          : "Couldn't send your application: " + msg;
        render();
      });
  }

  // A reviewer opening an applicant's certificate. Loaded only when asked.
  function toggleCert(uid) {
    if (certOpen === uid) { certOpen = ""; render(); return; }
    certOpen = uid;
    if (certViews[uid] !== undefined) { render(); return; }
    certViews[uid] = null; // loading
    render();
    const d = db();
    if (!d) return;
    d.ref("judgeCerts/" + uid).once("value")
      .then(snap => { certViews[uid] = snap.val() || ""; })
      .catch(() => { certViews[uid] = ""; })
      .then(render);
  }

  // A Head Judge's decision. On approval the two public markers go out with
  // it, so the badge and the Battle Royale picker are right immediately —
  // the applicant's private tag follows on their next visit.
  function decide(app, status) {
    const d = db();
    if (busy || !d || !app || !app.uid) return;
    busy = true;
    errorMsg = "";
    render();
    const decidedBy = myName();
    const decidedAt = new Date().toISOString();
    d.ref("judgeApplications/" + app.uid).update({ status, decidedBy, decidedAt })
      .then(() => {
        const key = app.key || keyFor(app.username);
        if (!key) return null;
        // The role the exam earned them, not a fixed one — a Guest Judge
        // application must not quietly hand out the full Judge badge.
        const tag = ROLE_LADDER.includes(app.role) ? app.role : JUDGE_TAG;
        if (status === "approved") {
          const writes = [
            d.ref("profiles/" + key + "/tags/" + tag).set(true),
            d.ref("judges/" + key).set(app.username || key),
          ];
          // A promotion takes the lower badges off at the same time, or they
          // wear both until their own device catches up — and the public
          // badge is the one everyone else sees.
          rolesBelow(tag).forEach(lower => {
            writes.push(d.ref("profiles/" + key + "/tags/" + lower).set(null)
              .catch(() => null));
          });
          return Promise.all(writes);
        }
        // A rejection after a previous approval has to take the markers back
        // out, or the picker would keep offering them. profiles/{key}/tags is
        // what the Battle Royale picker filters on.
        //
        // The judges index is shared: "Judge", "Head Judge", "Guest Judge" and
        // "Keeper" all feed it. Turning down a Guest Judge's bid for Judge
        // must not drop them out of the sub-host typeahead they still belong
        // in, so clear the entry only when nothing is left pointing at it.
        // profiles/{key} is world-readable, which is what makes that checkable
        // from the reviewer's device.
        return d.ref("profiles/" + key + "/tags/" + tag).set(null)
          .then(() => d.ref("profiles/" + key + "/tags").once("value"))
          .then(snap => {
            const tags = snap.val() || {};
            const stillListed = INDEXED_TAGS.some(t => tags[t]);
            if (stillListed) return null;
            return d.ref("judges/" + key).set(null);
          })
          .catch(() => null);
      })
      .then(() => {
        busy = false;
        Object.assign(app, { status, decidedBy, decidedAt });
        render();
      })
      .catch(e => {
        busy = false;
        errorMsg = "Couldn't save that decision: " + ((e && e.message) || e);
        render();
      });
  }

  // ---- views ---------------------------------------------------------------

  // How many applications are still waiting on a decision.
  //
  // Two sources, deliberately. Once the Approvals tab has been opened `queue`
  // is loaded and is the fresher of the two — a decision shows in it
  // immediately, before the database round-trip. Until then the only thing
  // that knows is auth.js's live listener, which runs on every page.
  function pendingCount() {
    if (queue) return queue.filter(a => a && a.status === "pending").length;
    return Number(window.judgePendingCount) || 0;
  }

  function subTabs() {
    const tabs = [
      { id: "exam", label: (amJudge() || holds(HEAD_TAG)) ? "Exam" : "Apply" },
      { id: "ranking", label: "Ranking" },
    ];
    // The Approvals tab is for Head Judges and Developers. Hiding it is not
    // the permission — the rules are — but there is no reason to show a tab
    // that can only report that it can't read anything.
    if (amHeadJudge()) tabs.push({ id: "approve", label: "Approvals" });
    const waiting = amHeadJudge() ? pendingCount() : 0;
    // The row is a flex strip sized to its labels, so a third tab needs no
    // help from a column count the way the grid-based rows elsewhere do.
    return `<div class="judge-sub-tabs" role="tablist">${tabs.map(t => {
      // Somebody is waiting on a decision. Shown on the tab itself as well as
      // on the nav badge, because once you are ON this page the nav badge is
      // the thing you have stopped looking at.
      const flag = (t.id === "approve" && waiting > 0)
        ? `<span class="judge-sub-badge" aria-hidden="true">!</span>`
        : "";
      const label = (t.id === "approve" && waiting > 0)
        ? `${t.label} — ${waiting} waiting`
        : t.label;
      return `<button type="button" class="judge-sub-tab${view === t.id ? " active" : ""}${flag ? " has-badge" : ""}"
               data-judge-view="${t.id}" role="tab"
               aria-selected="${view === t.id ? "true" : "false"}"
               aria-label="${esc(label)}">${t.label}${flag}</button>`;
    }).join("")}</div>`;
  }

  function renderQuestions() {
    const graded = phase === "result";
    // The right answers (and why) only show on a perfect paper. Otherwise the
    // result marks each question right or wrong without giving the answer
    // away, so a failed sitting is not a crib sheet for the next one.
    const reveal = graded && !!outcome && outcome.finished && outcome.score >= needFor(EXAMS[outcome.exam], paper.length);
    return paper.map((q, i) => {
      const chosen = answers[i];
      const right = graded && chosen === q.a;
      const wrong = graded && chosen !== q.a;
      return `
        <li class="judge-q${right ? " is-right" : ""}${wrong ? " is-wrong" : ""}${!graded && chosen != null ? " is-done" : ""}">
          <p class="judge-q-text"><span class="judge-q-n">${i + 1}</span>${esc(q.q)}</p>
          <div class="judge-q-options" role="radiogroup" aria-label="Question ${i + 1}">
            ${q.o.map((opt, oi) => `
              <button type="button" class="judge-opt${chosen === oi ? " is-chosen" : ""}${reveal && oi === q.a ? " is-answer" : ""}"
                      data-q="${i}" data-o="${oi}" role="radio"
                      aria-checked="${chosen === oi ? "true" : "false"}"
                      ${graded ? "disabled" : ""}><span class="judge-opt-key" aria-hidden="true">${"ABCD"[oi] || ""}</span><span class="judge-opt-text">${esc(opt)}</span></button>`).join("")}
          </div>
          ${reveal ? `<p class="judge-q-why">${esc(q.why)}</p>` : ""}
        </li>`;
    }).join("");
  }

  function examView() {
    if (!me()) return `<p class="judge-empty">Sign in to apply as a judge.</p>`;
    if (!myAppRead) return `<p class="judge-empty">Loading…</p>`;
    // Judge and Guest Judge are applied for, not examined. The exam is only
    // the step from Judge up to Head Judge.
    if (!amJudge() && !holds(HEAD_TAG) && phase !== "sitting" && phase !== "result") return applyView();
    if (phase === "sitting") return sittingView();
    if (phase === "result") return resultView();
    return introView();
  }

  // What this account already holds, or is waiting on. Shown before a sitting
  // starts and never during one — mid-exam the only thing that matters is the
  // clock.
  function roleCard(role, cls, text) {
    return `<div class="judge-rolecard ${cls}">
        <span class="judge-rolecard-ico" aria-hidden="true">\u2696</span>
        <div><span class="judge-rolecard-kicker">Your role</span>
          <strong class="judge-rolecard-role">${esc(role)}</strong>
          <p>${esc(text)}</p></div>
      </div>`;
  }

  function statusHead() {
    const status = myApp && myApp.status;
    const role = (myApp && myApp.role) || JUDGE_TAG;
    if (holds(HEAD_TAG)) {
      return roleCard("Head Judge", "is-head", "Top rank. Approve new judges, and run any tournament you co-host with the host's full controls \u2014 start, groups, sub-hosts, reshuffle, reset.");
    }
    if (amJudge()) {
      return roleCard("Judge", "", "Create and host tournaments (assigning judges included), co-host, and oversee Battle Royale battles. Pass the exam below to become Head Judge.");
    }
    if (holds(GUEST_TAG)) {
      return roleCard("Guest Judge", "is-guest", "Co-host and oversee Battle Royale battles. Send your Judge Certification below to become a full Judge.");
    }
    if (status === "approved") {
      return `<div class="judge-status is-judge">Approved as ${esc(role)}${myApp.decidedBy ? " by " + esc(myApp.decidedBy) : ""}. Setting up your tag…</div>`;
    }
    if (status === "pending") {
      return `<div class="judge-status is-pending">
                <strong>Application sent — ${esc(role)}.</strong> ${myApp.via === "cert"
                  ? "Your certificate photo was sent"
                  : myApp.via === "request" ? "Your request was sent"
                  : `You scored ${esc(myApp.score)} / ${esc(myApp.total)}`}
                on ${esc(shortDate(myApp.at))}. A Head Judge reviews it from here.
              </div>`;
    }
    if (status === "rejected") {
      return `<div class="judge-status is-rejected">
                <strong>Not approved${myApp.decidedBy ? " by " + esc(myApp.decidedBy) : ""}.</strong>
                You can apply again.
              </div>`;
    }
    return "";
  }

  // Side-by-side of the three roles, shown under Apply and Exam.
  function rolesTable() {
    const Y = `<span class="judge-cmp-yes" aria-label="Yes">\u2714</span>`;
    const N = `<span class="judge-cmp-no" aria-label="No">\u2716</span>`;
    const rows = [
      ["How to get it", "Ask for it", "Certificate photo", `Exam (27/30) + ${HEAD_MIN_EVENTS} events`],
      ["Co-host &amp; score matches", Y, Y, Y],
      ["Oversee Battle Royale", Y, Y, Y],
      ["Create tournaments", N, Y, Y],
      ["Host: assign judges, start, groups", N, Y, Y],
      ["Host controls as a sub-host", N, N, Y],
      ["Approve new judges", N, N, Y],
    ];
    const mine = holds(HEAD_TAG) ? 3 : amJudge() ? 2 : holds(GUEST_TAG) ? 1 : 0;
    const th = (label, i, cls) => `<th class="${cls}${mine === i ? " is-mine" : ""}">${label}${mine === i ? `<small>You</small>` : ""}</th>`;
    return `
      <details class="judge-cmp" open>
        <summary>Compare roles</summary>
        <div class="judge-cmp-wrap">
          <table class="judge-cmp-table">
            <thead><tr><th></th>${th("Guest Judge", 1, "is-guest")}${th("Judge", 2, "is-judge")}${th("Head Judge", 3, "is-head")}</tr></thead>
            <tbody>${rows.map(([label, ...cells]) =>
              `<tr><th scope="row">${label}</th>${cells.map((c, i) => `<td${mine === i + 1 ? ` class="is-mine"` : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
      </details>`;
  }

  function applyView() {
    const pending = !!(myApp && myApp.status === "pending");
    const guest = holds(GUEST_TAG);
    const lock = pending || busy;
    return `${statusHead()}
      <div class="judge-apply-card">
        <h3 class="judge-h">Judge</h3>
        <p>Take a clear photo of your <strong>Judge Certification</strong> and send it. A Head Judge checks it
        and approves you as a Judge: create tournaments, co-host, and oversee Battle Royale battles.</p>
        <label class="judge-cert-pick${lock ? " is-disabled" : ""}">
          <input type="file" id="judge-cert-file" accept="image/*"${lock ? " disabled" : ""} hidden>
          <span class="btn">${certBusy ? "Reading photo\u2026" : certPhoto ? "Change photo" : "\u{1F4F7} Add certificate photo"}</span>
        </label>
        ${certPhoto ? `<img class="judge-cert-preview" src="${certPhoto}" alt="Your certificate photo">` : ""}
        <button type="button" class="btn" id="judge-apply-cert"${!certPhoto || lock ? " disabled" : ""}>${busy ? "Sending\u2026" : "Send for approval"}</button>
      </div>
      ${guest ? "" : `
      <div class="judge-apply-card">
        <h3 class="judge-h">Guest Judge</h3>
        <p>No certificate? Ask to be a <strong>Guest Judge</strong>: you can be invited to co-host and oversee
        Battle Royale battles, but not create tournaments. A Head Judge approves it.</p>
        <button type="button" class="btn" id="judge-apply-guest"${lock ? " disabled" : ""}>Request Guest Judge</button>
      </div>`}
      <p class="judge-note">${pending ? "You already have an application waiting on a Head Judge. " : ""}Head Judge is
      the one role with an exam \u2014 it opens once you are a Judge.</p>
      ${rolesTable()}`;
  }

  function introView() {
    const exam = currentExam();
    const n = exam.pool().length;
    const mins = Math.round(exam.ms / 60000);
    const head = exam.id === "head";
    const need = needFor(exam, n);
    const again = !!(myApp || amJudge() || holds(GUEST_TAG));
    const practice = holds(HEAD_TAG);
    const gate = headGate(exam);
    const rec = myRecord == null ? null : Math.min(myRecord, HEAD_MIN_EVENTS);
    const row = (ico, title, text, cls) =>
      `<li class="judge-rule${cls ? " " + cls : ""}"><span class="judge-rule-ico" aria-hidden="true">${ico}</span>
         <span><strong>${title}</strong><span class="judge-rule-text">${text}</span></span></li>`;
    return `${statusHead()}
      <div class="judge-intro">
        <h3 class="judge-h">${esc(exam.title)}${practice ? ` <span class="judge-tagchip">Practice</span>` : ""}</h3>
        <div class="judge-stats">
          <div class="judge-stat"><b>${n}</b><span>questions</span></div>
          <div class="judge-stat"><b>${mins}</b><span>minutes</span></div>
          <div class="judge-stat"><b>${head ? need : n}/${n}</b><span>to pass</span></div>
        </div>
        <p class="judge-intro-lead">${head
          ? "Covers the official rules <em>and</em> the Manual. Read the Manual first \u2014 it's the Manual button beside Open Tournaments."
          : "Covers the official tournament regulations."}</p>
        <ul class="judge-rules">
          ${head ? row("\u2714", "Pass", `${need}+ right in time \u2014 apply as <em>Head Judge</em>.`, "is-ok") : ""}
          ${head ? row("\u2716", "Fail", "Answers stay hidden. Try again after 24 hours.", "is-bad") : ""}
          ${head && !practice ? row("\u{1F3C6}", "Experience", `Host or co-host ${HEAD_MIN_EVENTS} tournaments first${rec == null ? "" : ` \u2014 <b>${rec}/${HEAD_MIN_EVENTS}</b> done`}.`, rec != null && rec >= HEAD_MIN_EVENTS ? "is-ok" : "") : ""}
          ${row("\u23F1", "The clock keeps running", "Leaving the page doesn't pause it. Running out of time files nothing.")}
        </ul>
        ${practice ? `<p class="judge-note">You already hold Head Judge \u2014 sit it any time to test yourself. Nothing is filed.</p>` : ""}
      </div>
      <div class="judge-actions">
        ${gate ? `<div class="judge-status is-wait">${esc(gate)}</div>` : ""}
        <button type="button" class="btn judge-start-btn" id="judge-start"${gate ? " disabled" : ""}>${again ? "Start exam" : "Start the exam"}</button>
      </div>
      ${rolesTable()}`;
  }

  function sittingView() {
    const exam = EXAMS[examId] || EXAMS.judge;
    const warnAt = Math.round(exam.ms / 4);
    const left = endsAt - Date.now();
    return `
      <div class="judge-clock-bar">
        <span class="judge-clock-label">Time left</span>
        <span class="judge-clock${left <= warnAt ? " is-low" : ""}" id="judge-clock">${clock(left)}</span>
        <span class="judge-clock-count" id="judge-answered">${answeredCount()} / ${paper.length} answered</span>
        <span class="judge-progress" aria-hidden="true"><i style="width:${paper.length ? (answeredCount() / paper.length * 100).toFixed(1) : 0}%"></i></span>
      </div>
      <ol class="judge-quiz">${renderQuestions()}</ol>
      <div class="judge-actions">
        <button type="button" class="btn judge-submit-btn${answeredAll() ? " is-ready" : ""}" id="judge-submit">${answeredAll()
          ? "Submit answers"
          : `Submit answers <small>(${paper.length - answeredCount()} left)</small>`}</button>
      </div>`;
  }

  function resultView() {
    const o = outcome || { finished: false, answered: 0, score: 0, role: null };
    const n = o.total || paper.length;
    let card;

    if (!o.finished) {
      // The one outcome that earns nothing at all. Deliberately not graded as
      // a Guest Judge pass: leaving questions blank says nothing about whether
      // the answers would have been right.
      card = `<div class="judge-result is-fail">
          <strong>Time's up — ${o.answered} of ${n} answered.</strong>
          An unfinished paper earns no role. The answers aren't shown \u2014 read the rules and the Manual, then sit it again.
        </div>`;
    } else {
      const sat = EXAMS[o.exam] || EXAMS.judge;
      const need = needFor(sat, n);
      const perfect = o.score >= need;   // passed the top rung (every answer on the Judge paper)
      const already = !!o.role && holds(o.role);
      // Two different "nothing to apply for" cases. On the Judge paper, a full
      // Judge who drops a question must not be able to talk themselves down
      // into a Guest Judge application. On the Head Judge paper there IS no
      // lesser role, so an imperfect sitting simply earns nothing.
      const noConsolation = !perfect && !sat.consolation;
      const demotion = !perfect && sat.id === "judge" && amJudge();
      const waiting = !!(myApp && myApp.status === "pending");
      const canApply = !!o.role && !already && !demotion && !noConsolation && !waiting;
      card = `<div class="judge-result ${perfect ? "is-pass" : "is-partial"}">
          <strong>${o.score} / ${n} — ${o.score === n ? "a perfect paper." : perfect ? `${n - o.score} wrong \u2014 a pass.` : `${n - o.score} wrong.`}</strong>
          ${perfect
            ? `You qualify to apply as a ${esc(sat.earns)}.`
            : noConsolation
              ? `The Head Judge paper needs ${need} of ${n} right \u2014 you stay a Judge. The answers aren't shown; read the Manual and sit it again in 24 hours.`
              : "You qualify to apply as a Guest Judge \u2014 co-hosting and Battle Royale, but not creating tournaments of your own. Sit it again and get every answer right to apply as a full Judge."}
          ${demotion ? " You already hold the full Judge tag, so there is nothing to apply for here." : ""}
          ${already && !demotion ? ` You already hold ${esc(o.role)}.` : ""}
          ${waiting ? " You already have an application waiting on a Head Judge." : ""}
          ${canApply && busy ? " Sending…" : ""}
          ${canApply && !busy ? `<button type="button" class="btn" id="judge-apply">Apply as ${esc(o.role)}</button>` : ""}
        </div>`;
    }

    const gate = headGate(currentExam());
    return `${card}
      <ol class="judge-quiz">${renderQuestions()}</ol>
      <div class="judge-actions">
        ${gate ? `<p class="judge-note">${esc(gate)}</p>` : ""}
        <button type="button" class="btn" id="judge-again"${gate ? " disabled" : ""}>Sit the exam again</button>
      </div>`;
  }

  function rankingView() {
    if (ranking === null) return `<p class="judge-empty">Loading…</p>`;
    if (rankingError) return `<p class="judge-error">${esc(rankingError)}</p>`;
    if (!ranking.length) {
      return `<p class="judge-empty">No events counted yet. A judge is credited here when a tournament they
              hosted or co-hosted finishes and is archived.</p>`;
    }
    const mine = me() && me().uid;
    return `
      <div class="judge-rank-legend">
        <span><i class="is-host"></i>Hosted</span><span><i class="is-co"></i>Co-hosted</span>
        <span class="judge-rank-legend-note">Counts once a tournament finishes</span>
      </div>
      <ol class="judge-rank">
        ${ranking.map((r, i) => {
          const max = ranking[0].total || 1;
          const medal = i < 3 ? ` is-medal is-medal-${i + 1}` : "";
          const key = keyFor(r.name);
          return `
          <li class="judge-rank-row${r.uid === mine ? " is-me" : ""}${medal}"${key ? ` data-face="${esc(key)}"` : ""}>
            <span class="judge-rank-n">${i + 1}</span>
            <span class="judge-app-avatar judge-rank-avatar" aria-hidden="true"></span>
            <span class="judge-rank-who">
              <span class="judge-rank-name">${esc(r.name || "Unnamed judge")}${r.uid === mine ? ` <span class="judge-rank-you">You</span>` : ""}</span>
              <span class="judge-rank-bar" aria-hidden="true">
                <i class="is-host" style="width:${(r.hosted / max * 100).toFixed(1)}%"></i><i class="is-co" style="width:${(r.cohosted / max * 100).toFixed(1)}%"></i>
              </span>
              <span class="judge-rank-split">${r.hosted} hosted · ${r.cohosted} co-hosted</span>
            </span>
            <span class="judge-rank-total">${r.total}<small>events</small></span>
          </li>`;
        }).join("")}
      </ol>
      <p class="judge-note">Co-hosting counts only if you actually opened the room \u2014 being listed as a sub-host isn't enough.</p>`;
  }

  function approveView() {
    if (!amHeadJudge()) return `<p class="judge-empty">Head Judges only.</p>`;
    if (queue === null) return `<p class="judge-empty">Loading…</p>`;
    if (queueError) return `<p class="judge-error">${esc(queueError)}</p>`;

    const pending = queue.filter(a => a.status === "pending");
    const decided = queue.filter(a => a.status !== "pending").reverse();

    // The banner and avatar are fetched after the markup lands — see
    // hydrateApplicantFaces. `data-face` is what pairs an empty frame with the
    // profile that fills it.
    const card = (a, showActions) => {
      const key = a.key || keyFor(a.username);
      const guest = a.role === GUEST_TAG;
      const head = a.role === HEAD_TAG;
      return `
      <li class="judge-app${a.status === "approved" ? " is-approved" : ""}${a.status === "rejected" ? " is-rejected" : ""}"
          data-face="${esc(key)}">
        <div class="judge-app-banner" aria-hidden="true"></div>
        <div class="judge-app-body">
          <span class="judge-app-avatar" aria-hidden="true"></span>
          <div class="judge-app-who">
            <span class="judge-app-name">${esc(a.username || a.uid)}</span>
            <span class="judge-app-meta">
              <span class="judge-app-role${guest ? " is-guest" : ""}${head ? " is-head" : ""}">${esc(a.role || JUDGE_TAG)}</span>
              ${a.via === "cert" ? `<span class="judge-app-score">Certificate</span>`
                : a.via === "request" ? `<span class="judge-app-score">Request</span>`
                : head && a.score != null ? `<span class="judge-app-score">${esc(a.score)} / ${esc(a.total)}</span>` : ""}
              <span class="judge-app-date">${esc(shortDate(a.at))}</span>
            </span>
          </div>
          ${a.via === "cert" ? `<button type="button" class="judge-app-btn is-cert" data-cert="${esc(a.uid)}">${certOpen === a.uid ? "Hide certificate" : "View certificate"}</button>` : ""}
          ${showActions
            ? `<div class="judge-app-actions">
                 <button type="button" class="judge-app-btn is-approve" data-approve="${esc(a.uid)}" ${busy ? "disabled" : ""}>Approve</button>
                 <button type="button" class="judge-app-btn is-reject" data-reject="${esc(a.uid)}" ${busy ? "disabled" : ""}>Reject</button>
               </div>`
            : `<span class="judge-app-verdict ${a.status === "approved" ? "is-ok" : "is-bad"}">${a.status === "approved" ? "\u2714 Approved" : "\u2716 Rejected"}${a.decidedBy ? `<small>by ${esc(a.decidedBy)}</small>` : ""}</span>`}
        </div>
        ${certOpen === a.uid ? `<div class="judge-cert-view">${certViews[a.uid] === null
          ? `<p class="judge-empty">Loading certificate\u2026</p>`
          : certViews[a.uid]
            ? `<a href="${certViews[a.uid]}" target="_blank" rel="noopener"><img src="${certViews[a.uid]}" alt="Judge Certification of ${esc(a.username || "")}"></a>`
            : `<p class="judge-empty">No certificate photo found.</p>`}</div>` : ""}
      </li>`;
    };

    return `
      <div class="judge-stats judge-appr-stats">
        <div class="judge-stat is-wait"><b>${pending.length}</b><span>waiting</span></div>
        <div class="judge-stat is-ok"><b>${decided.filter(a => a.status === "approved").length}</b><span>approved</span></div>
        <div class="judge-stat is-bad"><b>${decided.filter(a => a.status === "rejected").length}</b><span>rejected</span></div>
      </div>
      <p class="judge-appr-lead">Check each request, then approve or reject. The badge updates straight away.</p>
      <div class="judge-appr-legend">
        <span><span class="judge-app-role">Judge</span> cert</span>
        <span><span class="judge-app-role is-guest">Guest Judge</span> request</span>
        <span><span class="judge-app-role is-head">Head Judge</span> exam</span>
      </div>
      <h3 class="judge-h">Waiting</h3>
      ${pending.length
        ? `<ul class="judge-apps">${pending.map(a => card(a, true)).join("")}</ul>`
        : `<div class="judge-appr-empty"><span aria-hidden="true">\u2714</span><strong>All caught up</strong><small>New requests will show up here.</small></div>`}
      ${decided.length
        ? `<details class="judge-appr-decided"${pending.length ? "" : " open"}>
             <summary><span class="judge-h">Decided</span><span class="judge-appr-count">${decided.length}</span></summary>
             <ul class="judge-apps">${decided.slice(0, 30).map(a => card(a, false)).join("")}</ul>
           </details>`
        : ""}`;
  }

  function render() {
    const root = document.getElementById("judge-content");
    if (!root) return;

    const body = view === "ranking" ? rankingView()
      : view === "approve" ? approveView()
      : examView();

    root.innerHTML = `${subTabs()}
      ${errorMsg ? `<p class="judge-error">${esc(errorMsg)}</p>` : ""}
      <div class="judge-panel">${body}</div>`;

    root.querySelectorAll("[data-judge-view]").forEach(btn => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.judgeView;
        if (next === view) return;
        view = next;
        errorMsg = "";
        render();
        ensureDataFor(next);
      });
    });

    root.querySelectorAll(".judge-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        if (phase !== "sitting") return;
        answers[Number(btn.dataset.q)] = Number(btn.dataset.o);
        // Repainting is the simplest way to restate ten questions' worth of
        // selected state, but on its own it throws the page back to the top on
        // every tap — unusable on a phone, and worse against a clock. Put the
        // scroll back where it was.
        const y = (typeof window.scrollY === "number") ? window.scrollY : null;
        render();
        if (y !== null && typeof window.scrollTo === "function") window.scrollTo(0, y);
      });
    });
    const on = (sel, fn) => {
      const el = root.querySelector(sel);
      if (el) el.addEventListener("click", fn);
    };
    on("#judge-start", startExam);
    on("#judge-again", startExam);
    on("#judge-submit", () => {
      const unanswered = paper.findIndex((_, i) => answers[i] == null);
      if (unanswered !== -1) {
        alert(`Question ${unanswered + 1} hasn't been answered yet. The clock is still running.`);
        return;
      }
      finishExam();
    });
    on("#judge-apply", apply);
    on("#judge-apply-cert", () => applyDirect(JUDGE_TAG));
    on("#judge-apply-guest", () => {
      if (confirm("Request to become a Guest Judge?")) applyDirect(GUEST_TAG);
    });
    const certInput = root.querySelector("#judge-cert-file");
    if (certInput) certInput.addEventListener("change", () => pickCert(certInput.files && certInput.files[0]));
    root.querySelectorAll("[data-cert]").forEach(btn => btn.addEventListener("click", () => toggleCert(btn.dataset.cert)));

    root.querySelectorAll("[data-approve]").forEach(btn => {
      btn.addEventListener("click", () => {
        const app = (queue || []).find(a => a.uid === btn.dataset.approve);
        if (app) decide(app, "approved");
      });
    });
    root.querySelectorAll("[data-reject]").forEach(btn => {
      btn.addEventListener("click", () => {
        const app = (queue || []).find(a => a.uid === btn.dataset.reject);
        if (app) decide(app, "rejected");
      });
    });

    hydrateApplicantFaces(root);
  }

  // Fill in each applicant's photo and banner once the rows exist.
  //
  // Done after the markup rather than inside it because the images come from
  // ProfileCache, which is asynchronous and shared — rows paint immediately
  // and the faces arrive when they arrive. A profile with neither just keeps
  // the plain card, which is why the frames are styled to look deliberate
  // when empty rather than broken.
  function hydrateApplicantFaces(root) {
    if (!root || !window.ProfileCache) return;
    root.querySelectorAll("[data-face]").forEach(li => {
      const key = li.getAttribute("data-face");
      if (!key) return;
      window.ProfileCache.row(key).then(r => {
        if (!r) return;
        if (r.banner) {
          const b = li.querySelector(".judge-app-banner");
          if (b) {
            b.style.backgroundImage = `url("${r.banner}")`;
            b.style.backgroundPosition = r.bannerPos || "50% 50%";
            li.classList.add("has-banner");
          }
        }
        if (r.photo) {
          const av = li.querySelector(".judge-app-avatar");
          if (av) {
            av.style.backgroundImage = `url("${r.photo}")`;
            av.style.backgroundPosition = r.photoPos || "50% 50%";
            li.classList.add("has-photo");
          }
        }
      }).catch(() => {});
    });
  }

  // Each sub-tab loads its own data the first time it is opened, so someone
  // who only ever takes the exam never pays for the ranking read.
  function ensureDataFor(which) {
    if (which === "ranking") {
      if (ranking === null) loadRanking().then(render);
    } else if (which === "approve") {
      if (queue === null) loadQueue().then(render);
    } else if (!myAppRead && me()) {
      Promise.all([loadMyApplication(), loadMyRecord()]).then(() => claimApprovedTag()).then(render);
    }
  }

  // ---- entry point (called by core.js when the tab is active) ----
  window.renderJudge = function renderJudge() {
    if (!tabVisible()) return;
    render();
    ensureDataFor(view);
  };

  // The profile arrives asynchronously after sign-in, so repaint when it
  // lands — otherwise someone who opens the page directly is told to sign in
  // when they already are, and the Approvals tab never appears for a Head
  // Judge whose tags hadn't loaded yet.
  window.addEventListener("userprofilechange", () => {
    if (!tabVisible()) return;
    render();
    ensureDataFor(view);
  });

  // An application can land while the page is open — on the Exam tab, say —
  // and the "!" has to appear without a reload.
  window.addEventListener("judgequeuechange", () => {
    if (tabVisible()) render();
  });
})();
