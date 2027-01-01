// docs/settings/settings.js — Settings tab extras.
//
// "Show Features" button: opens a popup with a copy-pasteable plaintext
// list of every user-visible feature in X Optimizer. Update FEATURES_TEXT
// whenever a meaningful new capability ships so the dump stays accurate.
(function initFeaturesPopup() {
  const FEATURES_TEXT = `X Optimizer — Features

Dashboard
- Auto-sliding carousel: Combo of the Day, Heaviest Bey, Max ATK / DEF / STA
- Combo names computed exactly like the calculator (e.g. BULLETGRIFFONY) — codename + ratchet name + bit codename
- Tap any part image for a larger preview
- Best Parts carousel: top 3 most-used parts per type (Blade, Lock Chip, Ratchet, Bit, etc.), ranked 1st (gold) / 2nd (silver) / 3rd (bronze). It's a COMMUNITY figure — every host's tournament folds its parts usage into a shared monthly tally as it finishes, so the panel reflects what everyone brought that month rather than whatever the last tournament on this device happened to use
- Best Parts resets every month. The tally is stored per month, so the new month's bucket is simply empty — no scheduled job to run on the 1st, nothing that breaks if nobody opens the app that day, and past months stay readable. A tournament is counted once, claimed through the room the same way ranking and Revox awards are, so a re-firing completion render can't add the same decks twice
- Best Parts reads the database and nothing else. There's no local snapshot and no fall-back to this device's last tournament: both were per-device answers to a community-wide question, and a local copy would have outlived the monthly reset — showing last month's parts under a new month's heading. The card reads "No tournament data yet" before the read lands, when the month is empty, and when the database is unreachable
- Respects calculator constraints: ratchet-less "expandCX" blades (Bullet Griffon, Glory Valkyrie) build with a blade + bit only and no ratchet slot, Clock Mirage's -5 ratchet requirement
- Combo of the Day is seeded by today's date — every visitor sees the same combo until local midnight
- Tier List (Most Played): the same monthly tally as Best Parts, but ranking the WHOLE field instead of a podium — every part of the chosen type dropped into S / A / B / C / D / F by how often it was actually brought. S means most played, not strongest on paper, so this and the Library's tier list will disagree; that's the point of having both. Chips switch part type, and only types with data this month get one
- Only parts that were played appear at all. A part nobody brought has no entry in the tally, so it's absent rather than sitting in F — F is the least played of what WAS played. A remembered part type with no data this month falls back to one that has some, rather than showing an empty card for a type picked weeks ago
- Desktop side panel: on screens 1200px and wider, every tab EXCEPT the Dashboard shows the dashboard in a sticky panel to the right of the page column, so that empty gutter earns its keep. Settings picks what it holds — the carousels, or just the tier list (see Settings > Side panel). In the panel the tier list is a mini version: smaller tiles, no part names, and the play count as a badge on the tile, so all six rows fit at once
- Because the side panel already shows the dashboard on every other tab, the Dashboard TAB is hidden at that same width, and the app opens on the Calculator instead. Below 1200px there's no panel, so the tab is there and the app opens on the Dashboard as before. The tab and the panel share one breakpoint, so the dashboard can never be unreachable
- On a phone the tier lists switch to a compact layout — smaller tiles, the count as a badge on the tile, and part names held to two lines — which takes a row from about 100px to 70px so six rows aren't twice the height of the screen

Calculator
- Three combo modes: Standard, CX (Custom), CX Expand
- One combined fieldset per mode (Top + Bottom merged) for a cleaner form
- Searchable part dropdowns
- Action buttons (Calculate / Reset / Random) show icon + label inline
- The same drag-to-swap works on the slots in the registration popup and at Bey Check, not only in the Deck tab. One implementation in core.js drives all of them — two copies of pointer handling would drift, and the drift would be invisible until a deck rearranged itself
- Those slots stack in one column at every width, desktop included. Side-by-side was tried twice and dropped both times: letting the browser pick the column count gave two columns with the third slot stranded on its own row, and forcing three gave columns narrower than three part tiles need, so every slot quietly clipped its last part. A slot showing two parts of three looks complete, which is worse than one that is simply tall
- Combos can be rearranged by dragging. Each slot has a handle; drag it onto another slot and the two trade places. Swap rather than insert — with a few slots "put this one where that one is" is what people mean, and an empty slot is a valid destination, so dragging a combo onto one moves it there
- Dragged from the handle rather than the card body: the deck is a vertical list on a vertically scrolling page, so a drag starting anywhere on the card competes with the page scroll on every touch, and the card is full of buttons (edit, remove, the mode chips, the graph toggle) that a body drag would have to out-guess. The handle claims the gesture and scrolling everywhere else is unchanged
- Built on pointer events, not HTML5 drag-and-drop, which does not fire on touch at all — on a phone the feature would simply not exist. A short press is still a tap; the drag starts past 5px. The card follows your finger, the slot underneath is outlined, and a drag the system cancels (a swipe-back, the notification shade, a palm on the screen) puts the card back without rearranging anything
- The handle is a real button, so ArrowUp / ArrowDown move a slot without a pointer, and focus follows the slot that moved so a second press carries on with the same combo
- Additional button modes: Random, Meta
- Meta picker for Clock Mirage narrows the ratchet slot to names ending in "5", then applies the normal meta-first preference inside that pool. No -5 ratchet is flagged meta this month, so it falls back to picking across the whole -5 pool; in a month where one is, it lands on that one. Same rule applies to the tournament's auto-generated meta decks, which honour the per-deck no-repeat exclusion on top
- Ratchet-less "expandCX" blades (e.g. Bullet Griffon, Glory Valkyrie) auto-force "No Ratchet" and restrict the bit list to regular (non-ratchet) bits — they compute and build as blade + bit everywhere (Calculator, Deck, Dashboard, Bey Check)
- CX / CX Expand results show the lock chip, blade(s) and assist blade assembled into one combined image (also used in the Deck, History and Dashboard)
- Tap the combined blade to flip through its parts in an auto-sliding, swipeable carousel
- Polished result card: framed stat-chart, part-thumbnail and data panels, a spec-sheet stats table (muted labels, bold right-aligned values), and refined action buttons
- The part mode renders as a tappable chip (tap to cycle its mode); a downloaded / shared photo flattens it to plain text so the image stays clean
- Share the result as an image — Web Share on mobile, download fallback on desktop

Library
- Two sub-tabs: Search (find a part and read its stats) and Tier (rank a whole part type S to F)
- Search Beyblade X parts by name
- Filter by part type: Blades, Bits, Ratchets, Assist Blades, Main Blades, Metal Blades, Over Blades, Lock Chips
- Sort by Name, ATK, DEF, STA, Weight, Height
- Tap any part image for a larger preview
- Tier sub-tab: pick a part type (Blade, Ratchet, Bit, Main / Metal / Over / Assist Blade) and a basis (ATK, DEF, STA or Weight), and every part of that type is dropped into S / A / B / C / D / F rows. Tap any tile for the usual image popup; your choice is remembered
- Picking a part type leaves the chip row scrolled where it was. The card repaints to show the new tiers, which replaces the row with a fresh element starting at the far left — so choosing one of the types near the right-hand end used to throw you back to the start, and picking the next meant scrolling out there again. Only the chip row is restored: the tier rows below hold a different set of parts after the switch, so putting their old offsets back would be restoring a position into a list that no longer exists. Same fix in the Library's tier sub-tab and the Dashboard's card
- The ranking is PURELY the numbers printed on the part — no votes, no usage counts (that's the Dashboard's Most Played list) — so any placement can be checked against the part itself. Parts flagged "meta" carry a star rather than being pushed up a tier: that flag comes from how much the part was PLAYED last month (S or A on the usage list), which is a different question from how it reads on paper, and folding one into the other would make the tiers unexplainable
- One basis at a time, deliberately: there is no combined "overall" score. Beyblade X gives every part in a class the same stat budget — 63 of the 78 blades total exactly 100, and 35 of the 37 ratchets total 30 — so ranking on ATK + DEF + STA puts nearly every part on the same number and collapses the whole list into one tier
- Each tier takes a fixed share of the pool, so the shape stays put and the parts fall into it rather than the rows being sized by wherever the numbers happen to cluster. Parts with identical scores always share a tier, so two parts with the same number can never straddle a cut-off and sit a tier apart
- A part that switches mode (Hells Nether, Scorpio Spear, Lightning L-Drago, Eclipse, Turn, Dual, Turbo, Operate) is ranked once PER MODE, each with its own image and score — Hells Nether is 50 ATK in Normal and 70 in Low, so it sits in two different tiers at once. The mode name shows under the part name
- Ratchet-bits (Turbo, Operate) are ranked with the bits, since that's the slot they fill. The footer notes that the ratchet is built into them, which is why they head the Weight tier at 12.7g / 14.1g against 2-4g for a plain bit
- Lock chips are the one type with no tier list — they carry no ATK / DEF / STA at all

Deck (3 Slots)
- Multiple named decks with an active selector
- Shuffle slot order
- Reset / clear the deck
- Download the deck as a PNG (background follows your theme)
- Share the deck as an image — Web Share on mobile, download fallback on desktop
- Copy a deck, to paste into the Deck tab or into the host's Add-participant form. Registering yourself no longer needs it: your pinned deck is loaded into the form already
- The registration form is just your name and the three slots now. The Paste and Auto-build buttons are gone from it — the pinned deck is loaded automatically, so pasting it repeated work already done, and Auto-build was a tester shortcut sitting in a player-facing form. Tap a slot to build it, drag a slot's handle to reorder. The host's Add-participant form keeps its own Paste, where there is no pinned deck to load
- Pin a default deck — tap the star on a deck to make it your default; it's auto-loaded into the registration form when you join a tournament (you still review before submitting). The pin syncs across your devices
- The pinned deck is also published to your public profile, so a HOST adding you as a guest can pre-fill it. Only the pinned deck is shared — every other saved deck stays private, since userDecks/{uid} is readable by its owner alone and a host's device has no way in. Unpinning clears the published copy. Publishing happens on save, so an existing pinned deck isn't shared until you next save or re-pin in the Deck tab
- Paste a copied deck straight into the active deck with the Paste button
- Edit any slot's combo in place — tap the pencil to open the calculator-style builder: pick every part from an image grid, and switch lines (BX / CX / CX Expand) or combine Blade + Ratchet / Ratchet + Bit right in the dropdowns — no mode tabs
- Each slot is its own card with a collapsible Stat Graph (tap + / − to open) that draws a bar or radar chart, following your Settings → Stat display choice
- Switch a multi-mode part's mode straight from the slot — parts like Operate (Defense / Attack) show an inline mode chip; tap it to switch and the combo's thumbnail + stats recompute on the spot. The pencil editor has the same per-part mode control
- Ratchet-bits (Turbo, Operate) show their thumbnail in the slot instead of a blank tile
- On desktop a vertical mouse wheel scrolls the part rows, the toolbar and the deck switcher sideways (touch swipe still works)
- Cross-device sync when signed in — decks follow your account everywhere

Tournament
- Four formats: Swiss, Round Robin, Single Elimination, Double Elimination
- Double Elimination: a winners bracket plus a losers bracket — one loss drops you to the losers side, two puts you out. Losers rounds alternate: a consolidation round where losers-side survivors play each other, then a drop round pairing a survivor against whoever just fell out of the winners bracket, which is why the losers side runs twice as long. Needs at least 3 players (a 2-slot bracket has no losers side to drop into); the bracket auto-sizes to the next power of 2 and empty slots become BYEs that auto-advance on both sides
- Grand Final with bracket reset — the winners-bracket player arrives undefeated, the losers-bracket player with one loss. If the winners player takes it that's the other's second loss and the tournament ends; if the losers player wins they're level at one loss each, so a decider (the reset) is created on the spot and pushed to every device in the room. The reset is drawn in the bracket from the start marked "if necessary", so everyone can see it might be coming, and it can't be opened or scored until it's real
- Double Elimination places come from elimination order rather than playoff matches: 1st / 2nd from whichever grand final decided it, 3rd from the losers-final loser, then each earlier losers round contributes its losers as a tied block — capped at the chosen placement depth
- Round Robin: everyone in a group plays everyone else exactly once; rounds are fixed by group size (N players = N-1 rounds, or N with a bye each round when odd)
- Round Robin reuses the Swiss group stage, standings and Top-N knockout — only the per-round pairing differs (fixed everyone-vs-everyone schedule vs. Swiss standings-based pairing)
- A Round Robin bye (forced by an odd group size) is a sit-out, not a win — only real matches count toward standings and the bracket seeding
- Pick Swiss or Round Robin, then choose whether to add a knockout bracket (any top-N) or finish on group records. The knockout size is asked at create time AND any time the host switches an existing tournament into a knockout format mid-registration — Top 4 / 8 / 16 / 32 presets plus a custom number input (2-64). Non-power-of-2 sizes (Top 10, Top 12, …) are padded with byes via the same engine single-elim uses
- Placement depth — set how many finishers to rank to any number (not just Top 8 / 12 / 16) via a free-form picker that matches the Knockout Bracket Size layout; the bracket builds the matching consolation / loser-bracket matches and ranks as deep as its structure allows
- Placings applies to every knockout, not just the elimination formats: a Swiss or Round Robin room that cuts to a bracket is asked for it at create time (right after the bracket size), shows an "N placings" chip on the registration screen, and appears as a "Placings" line in the Start Tournament summary. So a Top 8 cut can decide only 1st–4th — the 5th/7th consolation matches simply aren't created. Defaults to the cut size, i.e. place everyone who made the bracket. Worded "N placings" rather than "Top N" so it can't be misread as the bracket cut size sitting next to it
- Both knockout settings stay editable through the group stage. In a running Swiss / Round Robin room the host or a co-host taps the format chip to change the bracket size (Top 8 → Top 12) and the placings chip to change how deep it ranks — right up until Start Knockout, since that's the moment the bracket is actually built from them. Both lock once the bracket exists, which for an elimination room is from the start. The format itself can't be changed (the groups on screen were drawn from it), so the format chip opens the bracket-size picker rather than the format picker. Each is re-checked on tap, not just at render, so a knockout started on another device closes them off with a message instead of silently writing a value that does nothing
- Configurable groups: 2, 3, or 4 (Swiss and Round Robin)
- Configurable rounds per group for Swiss: 3, 4, 5 (Round Robin derives rounds from group size)
- Open or Closed access: at create time pick Open (listed publicly in the Open Tournaments lobby) or Closed (private). A Closed tournament still appears in the lobby with a "Closed" chip, but tapping it asks for the room code before the join picker opens; the host / invited sub-hosts skip the code. The host sees a copyable join code in the registering view to share
- Hosting requires a free email account (Settings → Account, or prompted on Create Tournament)
- Every tournament is ranked automatically — no host password
- Self-registration via the Open Tournaments lobby (no manual name list)
- Deck is optional for everyone, signed-in players included. Register Myself and any lobby registrant can submit with all 3 slots empty; the judge fills a deck in at their first match. Bringing one is rewarded rather than enforced — see the double-points rule below
- What is still rejected is a HALF-built deck: if any slot has parts but the deck isn't complete, submit is blocked with a "Slot N is missing parts — finish it, or clear the deck to register without one" message. A partial deck helps nobody (the judge can't use it, and it doesn't reach the bonus), so the player is pointed at both exits. Same rule in the host's Add Participant popup. Guests skip deck validation entirely, so a partial guest deck is still accepted as-is. An empty deck is excluded from the finish parts-usage pie chart
- Tournaments you host show a "Hosting" badge in the Open Tournaments lobby when you're signed in
- Running tournaments stay listed in the Open Tournaments lobby with an "In progress" badge — registration is closed, but co-hosts and viewers can still join
- My Tournaments: a signed-in host is dropped straight back into the tournament they host on any device — the room index follows your account, not the device (a pick list appears only if you host more than one)
- Join from the lobby as Participant (register name + deck) or Viewer (watch only)
- Joining as Participant asks "Sign in" or "Become Guest" — signed-in players earn ranking points on finish; guests play normally and stay off the leaderboard UNLESS the name they used belongs to a registered account, in which case they score as that account (see the guest scoring entry below)
- Deck bonus: a signed-in player who registered a COMPLETE 3-combo deck earns DOUBLE global ranking points at every placing — 1st 5→10, 2nd 4→8, 3rd 3→6, top 8 2→4, played 1→2. A partly-built deck doesn't qualify (same completeness check the host sees in the pre-start warnings). A guest entry qualifies too when its name resolves to a registered account — anyone who scores should be able to earn the multiplier, and with pinned decks auto-filling for guests that's now the common case; a walk-in guest with no account earns neither. The multiplier is applied after placings resolve, so a doubled participation point (2) can't shadow a genuine top-8 placing (2). Revox points are deliberately untouched, keeping their own 7/5/3/2 scheme so the club leaderboard stays comparable with past events
- Become Guest opens the bulk-guests popup — enter your name (and any friends, one per line) and every entry is created as a deck-less guest in a single write; you're then dropped into the tournament view as participant. No account needed, not even anonymous sign-in: registrants are flagged isGuest with no createdBy, accepted by the relaxed rule's tail clause. If the Anonymous provider IS enabled in the Firebase project, it's used silently for createdBy ownership stamping, but not required
- Sign in to a tournament you're already registered in (matched on your username) and the deck-registration step is skipped — you go straight into the participant view
- Signing in as the room's host (matched on hostUid) drops you straight into the host view, even on a fresh device
- Signing out while inside a tournament returns you to the Open Tournaments lobby; the room itself stays alive in Firebase, so signing back in puts you back inside
- Sub-hosts: the host lists co-host usernames in a "Sub-hosts" popup — anyone signed in with a listed username gets full co-host powers (no host code) and joins straight as co-host from the lobby
- The room badge shows the host and the room's designated sub-hosts
- Sub-hosts and co-host access survive every mid-tournament edit. The room's sub-host list and its co-host grant map are room-level fields deliberately kept out of the cached tournament state, so any action pushing that state back as a whole-room write used to delete both — the host's sub-host list vanished, and because the database rules read the co-host map to grant write access, every co-host silently lost the ability to score. Add / Remove / Move / Reshuffle / Bulk add all re-attach them now (see swissRoomPayload in tournament.js)
- Hosts AND co-hosts can play (+ Register Myself), start the tournament, add participants, and remove registrants
- Player profile photos show beside the name everywhere a player appears — registrant rows, group + bracket match cards, group standings, and the live scoreboard — pulled from a public profiles index so it works for every host / co-host (a silhouette shows for free-form Bulk Guests / Test names that have no account)
- Register Myself pre-fills your account's username and locks the name field, so no one can register under someone else's name from your device
- Bulk Guests (host / co-host AND registered participants): the single "add others" path. Paste a name list (one per line) and every entry is created as a deck-less guest in one Firebase update, so they all appear together in the registrants list. Single-add works too — type one line for one guest. Max 50 names per batch; duplicates within the batch and against existing registrants are auto-skipped. These entries are flagged isGuest; Register Myself stays tied to your account. A pasted name that matches a registered account picks up that account's published pinned deck automatically, so the judge isn't rebuilding it at match time — names with no account stay deck-less exactly as before, and one unreadable profile can't break the batch
- Guests whose name matches a registered account DO earn points, on both leaderboards. A regular player bulk-added by the host, or joining as a guest under their own username, is still that player: eligibility is resolved against the public usernames index for global ranking, and against the revoxAccounts index for Revox. A genuine walk-in with no account still earns nothing, which is what keeps them off the leaderboards. Because both checks are name-based, typing an existing account's username as a guest credits that account whether or not they actually played
- Once a tournament is finished, the host's red "Reset" button becomes a green "Leave". It no longer resets anything — the results were archived to Past Tournaments the moment the final standings rendered — so it just closes the live room. Hosts were leaving finished events sitting in the lobby for days because a red "Reset" read as "your tournament will be cleared", and after the nightly auto-close that button was the only way out of a room they were stuck in. A tournament with no room still says "Reset", because nothing was archived and resetting really would lose it
- Poster / banner: the Event details popup takes an image, picked when the tournament is created or added later from the same popup. It shows as a band across the top of the tournament's card in Open Tournaments and My Tournaments. Optional — a tournament without one looks exactly as it did
- Tap the poster to open it full-screen; tap outside it, the X, or press Escape to close. The card itself still joins the tournament — the poster is its own button sitting above the card rather than inside it, because the card is already a button and one cannot be nested in another
- Two sizes are stored from one decode: a 640px copy under 120 KB that the cards draw, and a 1600px copy under 480 KB that only the viewer fetches, and only when somebody opens it. The viewer opens on the copy already on screen and swaps in the bigger one when it arrives, so it never flashes empty. A poster whose big copy will not fit still works — the viewer just opens the card copy
- Both are JPEG-compressed by stepping the QUALITY down rather than the size, so the text printed on a poster stays readable. An image that cannot be made to fit at all is refused with a message instead of being silently truncated
- Stored at tournamentPosters/{code}, NOT on the tournament room. The room is under a live listener for everyone inside it and Firebase resends the whole node on every change, so a poster kept there would be re-downloaded by every device on every score. Reading it separately also means the lobby fetches each poster once per session and caches the answer — including "this one has no poster", which is the common case and would otherwise cost a read per room per refresh
- Cards render instantly and the posters fill in behind them, so a slow image never holds up the list. Deleting the tournament with Reset deletes its poster; Leave does not, because the tournament is still running
- Every tournament card — in Open Tournaments and in My Tournaments — shows the event details the host filled in at creation: date, time and stadium on one line ("Sat 17 Oct - 12:15 PM - Xtreme"), with the remark on its own line underneath. Blank fields are dropped rather than printed as gaps, so a tournament with only a stadium still reads as a sentence. The remark is clamped to two lines, with the full text on hover, so one chatty host cannot make their row three times the height of everyone else's
- Short forms on purpose: the share message has a line per field and spells everything out, a lobby row has one line for all of it. The year is shown only when it is not the current one. Times are converted out of the 24-hour value the time field stores
- Read live off the room on both lists, not from the stored summaries. The lobby summary has a field whitelist in the database rules, so details kept there would be rejected; the My Tournaments summary is written once when the tournament is created and never updated, so anything edited later would never reach it. Reading the room directly needs no rules change and is correct in both cases
- One renderer draws the block for both cards, so the host and the players can never be shown different details for the same tournament
- Open Tournaments lists only tournaments you can actually join — rooms you host are filtered out of it, because tapping your own there just put you back in as host, which is My Tournaments' job. One tournament was taking two rows on one screen, one of them badged "Hosting"; that badge is gone with it. The filter runs at render, AFTER the stale-entry prune and the co-host invite count, both of which still see every room — otherwise the host would be the one person unable to clear their own dead lobby entry
- Signed out, nothing is filtered. Co-host invitations are someone else's room, so they still show. If the only open tournaments are yours the list says so and points at My Tournaments, rather than claiming there are none
- A grey "Leave" button sits beside Reset for the host, in both the registering and the running view. It steps out of the room and leaves everything standing — the room, its registrants, its Open Tournaments listing and its My Tournaments entry are all untouched, and co-hosts can keep running it. Reset remains the only button that cancels anything. The confirm spells out the difference, because the two sit side by side and one of them is destructive
- Leaving marks the room locally so the host is not auto-entered straight back into it on the next render — a lone live tournament normally drops its host in automatically, which would have made Leave look like it did nothing. Instead the My Tournaments pick list is shown, one tap back in. Walking back in clears the mark, so auto-enter resumes as before
- Once a tournament is finished the Leave button is hidden, because the other button already says Leave there and closing the finished room is the right end to it
- "Is this the deck you're playing today?" — while registration is open, a player who is registered sees their registered deck once, with "That's my deck" and "Change it". A registrant's deck is a SNAPSHOT taken when they were registered, so a player who built something new and never re-pinned it gets checked against last month's deck, and nothing is wrong from the app's side to warn anybody about. Someone with no deck registered is told that instead, and offered only "Add my deck"
- Your deck gets a section of its own above the registrants list, for as long as you can still change it. Unanswered it is the amber prompt asking whether this is the deck you're playing; answered, it stays put as a quiet "Your deck" block with a Change my deck button — because "where is my deck and how do I change it" is a question people go looking for later, and a prompt that vanishes the moment you answer it is a prompt that is never there when wanted
- That replaced a chip in your own registrant row. The name has always opened the editor for the person it belongs to, but the only thing saying so was a title attribute — a tooltip, which does not exist on a phone — so players who wanted to change a part before the tournament started did not know they could. The chip was wrong twice over: a control hidden among badges, which are statements, and sitting on one row out of eleven where it read as a label rather than an action. The section is still resolved the same way the deck check resolves it — created by your account and carrying your name. The set of rows a device may EDIT is a different and much larger thing: a host who bulk-adds ten walk-ins created all ten, so keying it off that put "You" on every row in the list
- The same question is asked again when your match is called, inside the "You're up!" toast — with Yes and Change it, where the registration banner's version was advice with nothing to tap. That toast is the one thing a player reliably reads, and it is the last moment at which telling the judge costs nobody anything. Answering in either place counts as the same answer
- Judges can see who has not answered. A registrant with a legal deck that has not been confirmed today carries an "Unconfirmed" marker next to "Deck ✓" — the two are different facts, since the registered deck is a snapshot from whenever that player signed up. Amber rather than red: it is an unanswered question, not a rule violation
- The marker is only shown where it can be acted on. An entry the host typed in has no account to answer from, and a deck-less or incomplete entry has nothing to confirm, so neither is flagged — pointing the judge at something nobody can fix is worse than not pointing at all
- The answer is stored on the registrant now rather than only on the player's phone, which is what lets the judge see it, and needed a rules change: registrants reject unknown fields. The device copy stays as the fallback, because a guest with no account cannot write to the room at all
- It asks only about YOUR OWN registration, identified as an entry created by your account AND carrying your account's name. A host who bulk-adds walk-ins owns every one of those entries, so "which registrations may this device delete" is not the same question as "who is the player" — asking the first of those was showing hosts a guest's deck and calling it theirs. Signed out, the device's single registration counts as you; with several there is no way to tell which, so it does not guess
- Tap any part in a deck list to see it full size, in the same popup the Library uses. A combined CX tile opens the carousel version instead of zooming the composite: three or four parts are fused into that thumbnail and telling them apart is the reason for looking closely. Live view, registration section, match recap and Past-tournament results all do it; the Bey Check slot popup deliberately does not, because there the slot is a button that opens the combo builder and a zoom would steal the tap
- The registered deck is shown in full wherever it appears — the registration banner, "Your deck" in the match recap, and the opponent's deck inside each match row: a numbered row per slot, every part of it pictured and named. One renderer behind all of them, so the same deck can never be described two different ways. A CX build keeps its combined blade thumbnail, as everywhere else in the app. That tile is a stack of absolutely positioned layers at fixed pixel sizes, so resizing the box alone used to leave the layers at full size inside it — it sat 79x60 among 40px tiles and broke the row. Every layer and the box itself are now multiplied by one custom property, so a single number per context sizes the whole thing and the two can never disagree. Two sizes: full in the banner, which asks a question once and wants to be looked at, and compact in the recap, which sits in the view for the whole tournament with results underneath it. A modifier on the same markup, not a second renderer. The recap used to draw only each slot's lead part with the rest spelled out as text, which is the information without the recognition. Not just the blade — two decks can share all three blades and differ in every ratchet and bit, so a row of blades cannot answer the question being asked. Drawn by the same renderer Bey Check uses, so the player sees exactly what the judge will check against, including the combined CX tile and the per-mode field list. Empty slots contribute no row, and the placeholder a slot carries when its bit supplies the ratchet is not drawn as a part. The match toasts keep the text form, which has one line to fit in
- It asks only while registration is open, because that is the window in which the PLAYER can change it themselves — the database rules only let someone write their own registrant while the phase is "registering". The deck is NOT locked afterwards: the judge records the actual deck per match at Bey Check, so a player who switches mid-tournament just tells them. The answer is in all three places a player might ask it: the registration banner, the "You're up!" toast, and the "Your deck" block in Your Matches — the last of those being the one that is there all tournament long, which is where people actually look. The recap hint is hidden for a past tournament opened from History, where there is no judge left to ask.
- Players change their own deck mid-tournament. "Your Matches" carries a "Change my deck" button that opens the same deck picker as registration, with the name locked. Only the deck moves — the write touches the deck and a timestamp and nothing else, so the name, guest flag, fee-paid flag and owner stamp are as locked as they ever were
- Offered only for a registration the account actually owns (one made while signed in, carrying createdBy). A guest the host bulk-added has no owner the database rules can check, so they still ask the judge — and the button is never shown where the write would come back denied
- The judge is told. Host and co-hosts get a toast naming the player, the deck they switched to, and a reminder to check it at Bey Check. It is read off the room snapshot their device already receives, so there is no extra listener and nothing depends on the player's phone reaching the judge's
- The marker is a timestamp rather than a flag, so a SECOND change announces again instead of latching quiet. Opening the room or reconnecting does not re-announce changes that happened before you were watching, and the same change never toasts twice on one device It asks once per tournament, and "Change it" counts as answered on the way into the edit popup so the banner isn't still asking when they come back
- The answer is kept on the device, not on the registrant: registrants reject unknown fields, so a stored flag would need a database-rules deploy and would fail silently until then. Nobody else needs to see the answer — it is a nudge to one player, not an audit trail. On a device with storage blocked it asks nothing rather than asking on every render
- Event details (date, time, stadium, rule, remark) are asked ONCE, right after the format, when the tournament is created. Share then just shares — no form between you and sending a link, for the host or anyone else. The details ride on the state the room is created from, so they are in the database on the first write rather than needing a second one that might not happen; an untouched form stores nothing, and backing out of it creates no tournament
- A "Details" button beside Share reopens the same form, pre-filled, for a host or co-host who needs to fix a date or add a remark later. Hidden for viewers, and for a finished or archived tournament
- QR button in the Open Tournaments header shows a scannable QR code that opens /tournament/ on any phone
- That same button says "Manual" to anyone tagged Judge, Head Judge or Guest Judge, and opens a four-tab guide to running a tournament instead: Create, Register, Run, Finish. The Tutorial is about joining one, which is not a judge's problem — but it stays for everyone else rather than being removed, since the people who need it most are the ones without a tag. Which one you get is decided when the button is tapped, not when the page loads, because the tag arrives after sign-in
- The Manual is text, not screenshots: every answer in it changes with a release, and a stale screenshot is worse than none. It also tells a Guest Judge the one thing they cannot do — create a tournament of their own — since they are shown the same manual
- Tutorial button next to QR / Refresh opens a two-tab walkthrough — Sign In and Guest. Each tab shows a single demo gif (assets/tutorial/signin/signin.gif and guest/guest.gif) with a one-line caption. No carousel, no swipe, no auto-advance — the gifs walk through the flow on their own
- Header buttons (Tutorial / QR / Refresh / Create Tournament) sit on a single horizontal row with an invisible scroller
- Only accounts tagged "Judge" can Create Tournament — the button hides entirely for signed-out or non-Judge accounts. The tag is earned on the Judge tab: a perfect paper on the timed exam, then a Head Judge approves you
- Sub-hosts typeahead lists accounts tagged "Judge", "Head Judge", "Guest Judge" or "Keeper" (via a public judges index, written when the tag is granted — by a Head Judge approving an application, or by a Developer by hand). A "Guest Judge" can be invited to co-host but cannot create a tournament of their own
- Fee tracking: a "Keeper" (handles participation fees), once invited to a tournament as a co-host, can tap each registrant to mark them Paid / Unpaid — the host can too. Everyone in the room sees a green "Paid ✓" badge, and the registrant count shows a "· N paid" tally for the host / Keeper. Stored per registrant (registrants/$id/paid)
- Participant limit: set a maximum number of registrants when creating a tournament (a "Set limit / No limit" step after picking the format, with − / + steppers), or change it anytime from the registration screen via the "Cap N" chip. Registration closes automatically when the cap is reached — the count shows "N / cap", a red "Full" badge appears, and the self-register / bulk-guest buttons disable. The Open Tournaments lobby shows each room's limit ("5 / 16 registered") and a "Full" badge so players see it before joining
- Leaving a running tournament is no longer one-way. Registration closing shuts the door on NEW players, not on the ones already in it — but the Participant button used to be disabled outright once a room started, so a player whose phone died, who closed the tab, or who tapped Leave by accident had no route back to their own matches while their registrant entry sat in the room the whole time. Opening that room now offers "you can rejoin your matches"
- Rejoining recognises you two ways, because players arrive both ways: a registration under your signed-in username, or one this DEVICE made — the only handle a guest has, and it survives a mid-tournament Leave (it is cleared only during registration). Nothing is created on that path: it reads the registrants and either takes you to your matches or tells you registration is closed, so a stranger still cannot walk into a running tournament
- Lobby cards flag a tournament you've been invited to co-host with a small "!" alert badge
- The Tournament tab itself shows a live "!" the moment a host adds you as a co-host to any open tournament — visible from any page, and it clears once you open that tournament
- Edit the format while waiting for players — tap the format chip to switch between Swiss, Round Robin and Single Elimination, or the groups / rounds chips to adjust them; registrants are kept, no reset needed. Switching INTO a knockout format (Swiss + Top N or Round Robin + Top N) re-opens the Top-N picker so the host picks the bracket size right there — same flow as create time
- Test button: bulk-adds synthetic participants for QA — visible only to accounts tagged "Tester"
- Copy Names button (Tester-only, host / co-host): copies every registrant's name to the clipboard, one per line — a QA aid; the button flashes the copied count
- Test decks obey "one of each part per deck" across all 3 slots (only light lock chips can repeat; Emperor / Valkyrie cannot)
- Test deck mode mix is weighted realistic: ~75% Standard, ~13% CX, ~12% CX Expand
- Test registrants never earn global ranking points or appear on the leaderboard
- Edit a registrant in place — tap their name to change the name or rebuild their deck. Account-based registrations keep the name locked on edit (it keys their ranking entry); only guest / Register Others entries stay name-editable. Participants can tap their OWN row to re-open the edit popup too (matched by createdBy = auth.uid for signed-in users, or per-room localStorage tracking for unauthed Become Guest entries) — no need to ping the host
- Each registrant row carries a deck-status badge so the host can spot problem entries at a glance: green "Deck ✓" when every slot has every required part for its mode (standard / CX / CX Expand), amber "Incomplete" when at least one slot is missing a required part (tooltip names the offending slot numbers), red "No deck" when all 3 slots are empty, or red "Banned parts" when any slot contains a part on the room's Banned Parts list (tooltip names the banned parts + slot numbers). The banned-parts check is cross-field — a banned name (e.g. a banned ratchet) flags the deck no matter which slot field it appears in, so registrants who entered BEFORE a ban was added are flagged automatically without re-asking them to edit. Bullet Griffon slots pass "Deck ✓" without a ratchet (BG has a built-in ratchet, so its ratchet field is optional)
- Leave Room also unregisters you — tapping the leave button during the registering phase removes any registrant entries the device owns (matched by createdBy = auth.uid, or by per-room localStorage tracking for unauthed Become Guest entries). No need to ping the host to remove your name. Hosts use the existing × next to each name (with an "Are you sure you want to remove [name]?" confirm to prevent accidental boots) — and when the host removes you that way, your device auto-disconnects from the room with a clear notice so no stale session is left open
- Start Tournament confirmation — tapping Start Tournament opens one final prompt before the draw is generated, summarising what's about to run: the chosen format (Swiss + Top 8, Round Robin + Top 4, Single Elimination, …), the player count, the group count, the round count (Swiss only — Round Robin derives its rounds from group size once the draw exists) and whether it's Ranked or Casual. Cancel goes back to the registration list with nothing changed
- Pre-Start deck check — the same prompt also sweeps every registrant and lists any deck problems: anyone with incomplete slots (and which slots), and anyone whose deck contains banned parts (and which parts). A missing deck is no longer listed at all, for anyone: registering without one is a legitimate choice now, not a problem for the host to chase. Format summary and deck warnings share one dialog, so the host confirms the whole picture at once instead of clearing two prompts back to back — and can still fix the listed issues or override and start anyway
- Add participants in bulk during round 1 — paste a list of names (one per line) into the + Add popup and every entry is created as a deckless guest. Swiss / Round Robin slots them in as round-1 free wins (or pairs them against existing byes), no reset; Single Elim confirms once and regenerates the bracket with every new name included
- Remove participants before round 2 — the − Remove button opens a list of every player with × buttons (same gate as Add — round 1 only). Swiss / Round Robin unwind the player in place, no reset: their round-1 match becomes a free win for their opponent, or — if that group already has a bye — the opponent inherits it instead, so a group never ends up with two free wins. Every other group, pairing, score and setting is untouched. Single / Double Elim brackets can't drop a player mid-bracket, so those confirm once and regenerate; the popup and the confirm prompt both say which behaviour applies before anything happens
- Reopen registration — a Reopen button takes a started tournament back to the registration screen so the host or a co-host can change the format (or anything else) and start again. The draw is discarded; registrants, sub-hosts, co-hosts, event details, banned parts, the participant cap and the room codes are all kept, which is what separates it from Reset (Reset tears the room down and every player has to sign up again). The confirm says whether scores will be lost. Already-awarded ranking / Revox points stay recorded, so a re-run can't pay the same players twice. Hidden once the tournament is complete
- Reshuffle the draw — a Reshuffle button (group formats, round 1, no scores yet) re-randomises the groups and round-1 pairings from the same players, for a fresh draw without a full reset
- Move a player between groups — a Move button opens a popup where the host taps a group letter next to any player to move them there; only the round-1 pairings of the two affected groups re-draw. Same gate as Reshuffle (round 1, before scores)
- The bracket strip follows play instead of resetting: it sits on the leftmost unfinished round and steps right as each round completes (quarterfinals → semifinals → Final + placements). Swiss and Round Robin knockouts use the same column walk as the elimination formats — they previously fell through to a legacy Top-8 check that couldn't recognise a round-indexed bracket, so the strip snapped back to the far left on every re-render, i.e. every time a score was submitted
- Group standings show a plain-language key for the abbreviations: W-L-D (Wins-Losses-Draws), PS (Points Scored), PD (Points Difference) and MB (Median-Buchholz tiebreaker)
- Group standings mark who advances — once the group stage finishes, an "Advancing" badge appears next to the players who make it through to the finals
- The running tournament shows its format under the host badge — the format chip ("Swiss + Top 8", "Double Elimination", …) plus the placings count. Read-only, since the format is locked once a draw exists. Group and round counts are left out because each group header already reads "Group A · Round 1 / 3"
- A private (Closed) room keeps its Closed pill and tap-to-copy join code visible after the draw starts, not just during registration — that code is how latecomers and spectators follow along. Host / co-hosts only; open rooms don't show one since they're listed in the lobby
- Scoreboard: the swap button asks how. "Normal switch" trades the two sides as it always did. "Player switch" asks which player wants to move, then the two players play rock-paper-scissors on the board: the player who asked picks rock, paper or scissors first, then hands the phone over and the other player picks — the first pick is never shown on the second player's screen. Both reels then spin and land on the two picks. The player who asked wins and the sides swap; they lose and the positions stay. The reveal follows the board's own order — the left player on the left, whoever asked
- A draw is re-thrown: both players pick again, starting with the player who asked to move. Counting a draw as "no change" would quietly favour the player who did not ask. Draws on the way are shown in the result ("2 draws, then …")
- The result is settled by the two picks — the spin only reveals them. The sides only move once you close the result, so the board does not shift under what you are still reading. Player names on the popup are read from the board, so they stay right after a side swap
- Both swap buttons go through it, the one on the divider and the one on the pre-start gate. The gate's is still ignored once the countdown is running: at that point the match is under way
- Toolbar buttons show icon + text labels (Share / Sub-hosts / + Add / − Remove / Reset or Leave) and sit on a horizontal row with an invisible scroller, so the row scrolls sideways on narrow phone screens instead of clipping or wrapping
- Rename any participant after the tournament starts — tap their name in a group's Standings
- Adjust the total round count mid-tournament — tap "Round X / Y" in a group header; already-played rounds are kept
- Registrant list tools (host / co-host): a search box filters players by name, and a sort toggle orders the list by name (A–Z / Z–A) or by Added (oldest / newest). A row filter narrows to All / No Deck / Banned Parts / Incomplete / Deck, plus Paid / Unpaid for a Keeper; all combine with the search
- Each filter chip carries a count, so the host can see how many players sit behind each status without tapping through them. Counts are tallied from the same deck-status check that draws the row badges, so a chip can never disagree with the list below it, and they cover every registrant rather than only the ones matching the search — the chips describe the field, the search narrows what's shown. A filter with nobody in it stays visible but dimmed, so the row of chips doesn't reshuffle as decks come in
- Every single-line chip row (toolbar actions, room pills, format chips, the registrant filters) scrolls sideways with the scrollbar hidden. On desktop a vertical mouse wheel pans them and they can be grabbed and dragged; a press only becomes a drag past a few pixels, so the chips still click normally
- Sorting by Added reproduces the exact order players were added, including a bulk paste. Registrant ids carry a monotonic stamp, so a whole pasted list minted inside one millisecond still keeps its paste order instead of coming out shuffled by the id's random suffix. The choice persists across renders and reloads
- Long participant names are truncated with an ellipsis (registrant list, match cards, standings, scoreboard, Calling Monitor) so they never break the layout
- Registered decks pre-fill every match; judges can override per match
- Build Combo popup (registration + Bey Check) uses the same calculator-style picker as the Deck editor — image part grid, line switching and Blade + Ratchet / Ratchet + Bit combines in the dropdowns, no mode tabs
- CX / CX Expand decks paste from the Deck tab without losing parts (lock chip / main blade / assist blade preserved)
- Tap an empty slot to build a combo there. An empty slot used to be inert — a combo could only arrive from the Calculator or a paste — so it opens the same editor the pencil opens on a filled slot, just with nothing pre-filled. One combo builder, not two. It is a real button covering the whole card, so it is reachable by keyboard and announced as pressable, and the slot keeps its dashed, faded look: still a gap in the deck, just one you can act on. The popup titles itself New Combo rather than Edit Combo, and the no-duplicate-parts rule applies exactly as it does to an edit
- Bey Check slots show just "Slot 1 / 2 / 3" with an invisible-scrollbar part row (swipe still works)
- Swiss + Top N auto-generates the knockout bracket from group standings the moment every group's final round completes — top finishers from each group are pooled, sorted by Swiss tiebreakers, and seeded into a standard fold bracket (1 vs N, 2 vs N-1, …). Non-power-of-2 N pads with byes that auto-advance, so Top 10 / Top 12 work the same as Top 8 / Top 16. Legacy Top 8 tournaments already in flight keep their original QF/SF/F structure
- Ready gate: the board does not open straight onto 0-0, and it does not stay open once a point is scored. Both sides get a Ready button labelled with that player's name, and only once BOTH have tapped does the match begin — so nobody is caught out by a board that was already counting. It shows however the board was revealed (a tilt to landscape, the desktop popup, or the portrait "Show anyway" fallback), including the standalone board with no match loaded
- NOT in a tournament, though. A tournament match opens straight onto the live board — no Ready, no 3-2-1. The judge has already called the players up, the match is already LIVE on the Calling Monitor, and the countdown has been done out loud in the room, so a gate on the screen is a second start for something that already started, plus three taps before anyone can score. Battle Royale and the standalone board keep it, because there the board opening IS the start of the battle
- One flag decides that, not a check at each place the gate is raised. The gate goes up on open, after every score, on Reset, on the untilt restart and at load; they all have to agree, and they would not stay agreed if each tested the caller for itself. So on a gateless board the arm step reveals the board instead, and every path inherits it: scoring keeps the board up, Reset clears without raising a gate, and a stray tap on a Ready button does nothing. The flag is reset when the match is cleared — otherwise one tournament match would leave every later tilt gateless until the page reloaded
- Countdown: once both are Ready the panels fade out and Ready - Set - 3 - 2 - 1 - Go - Shoot play one word at a time over a dimmed screen, with the matching voice clips. Then the board itself fades in. "Go" and "Shoot" are one continuous call from a single recording, so only the first of them plays audio. A reduced-motion preference keeps the whole sequence but stops it moving
- The launch call is a drawn-out "Gooo Shoot!" rather than a brisk "Go Shoot!". It was briefly stretched at runtime instead — slicing the decoded clip and repeating a slice of the vowel with crossfades to hold the "oo" — because the call was over before the words had finished being read. A recording that is already drawn out does that job properly, so none of that code remains: no slicing, no crossfades, no rebuilt buffer, nothing that can fall out of step with the file
- The two timings around it are measured from the recording, not chosen. Its envelope, read as peak level per 10ms frame, runs: quiet to 100ms, "Gooo" from 100 to 555, a gap, "Shoot" from 620 to 725, tail silence to 917. So the word on screen changes at 600ms — inside the gap, after "Gooo" has finished and before "Shoot" is heard — and the board is held back until 1220ms, which is past the end of the call with a beat to spare. Re-record the clip and both need re-measuring
- "Ready" and "Set" hold for a full 7 seconds before the digits, because that is how long it takes to seat the bey on the launcher and get the launcher positioned. The window is a requirement, not padding — trimmed to speaking pace it left players still setting up when "3" landed
- The countdown is audible on iPhone. It used to go quiet after the first word there, because iOS only lets an audio element play if THAT element was played inside a user gesture — the Ready tap unlocked the clip it started, but "Set", "3", "2", "1" and "Go / Shoot" all begin on a timer, so iOS refused them and the rejection was swallowed by a catch. The clips are now decoded into audio buffers and played through the Web Audio graph, which has no such per-element rule: once the context is running, a buffer can start from a timer like anything else. The plain audio elements remain as a fallback for browsers without decodeAudioData, and they are unlocked up front with a silent play/pause on the first Ready tap so that path works on iOS too
- Audio is primed on the FIRST Ready tap rather than the second, so decoding has the other player's thinking time to finish before the words start
- The countdown is exempt from the ring/silent switch (iOS 16.4+), which otherwise mutes web audio outright — the board is often the thing calling the launch for a room, so a phone on silent still has to be heard
- The volume boost no longer runs through createMediaElementSource. That call permanently re-routes an element's output into the audio graph, so a context that never starts leaves the clip silent even though play() resolved — it removed the very fallback it was meant to sit alongside. The gain now applies to the buffer sources instead
- A setup bar drains across those 7 seconds and empties exactly as "3" appears. Without it the wait read as the countdown having frozen, since nothing on screen moved; with it the pause is visibly counting down to the launch. The bar takes its duration from the same two numbers that time the words, handed to CSS as a custom property, so it cannot drift out of step with them. It is deliberately left moving under a reduced-motion preference — it is the only thing telling a player how much setup time is left, and a single linear drain is about as calm as motion gets
- The two long words HOLD on screen; the digits pop in and out. A digit is replaced 850ms later so fading it out looks right, but a multi-second word that fades out leaves a blank screen for the rest of its turn — that blank was what read as a gap between "Ready" and "Set", rather than the timing itself
- Every finish hands straight back to the gate. Tapping Extreme / Burst / Over / Spin ends that bey, so the board returns to Ready for the next one and the whole launch repeats: both confirm, the countdown runs, the board comes back. The SCORE is kept — only the launch repeats, which is what separates this from an untilt (below). The gate replays its entrance animation each time; the element is never recreated, so the class is dropped and re-added around a forced reflow, otherwise the browser coalesces the two and nothing moves
- The divider's old play button is gone. It replayed the countdown on demand, which the gate now does before every bey on its own
- Because the gate covers the board between beys, two things follow. The save check stays visible ON the gate — hiding it there (as it first did) would strand a finished match with no way to record it. And the swipe-to-undo is bound to the gate's panels as well as the board's sides, or undo would be unreachable for the whole match bar the opening bey
- Swap sides from the gate, not just mid-match: a middle column mirrors the board's own divider (same width, same strip) and carries a swap button, so a mis-seated match is fixed BEFORE it starts. Ready state travels with the PLAYER rather than the side, so swapping never makes someone tap twice nor marks the other player ready on their behalf. Ignored once the countdown is running
- Reset restarts the MATCH rather than just zeroing the numbers: the score goes to 0-0 at the 1st Round / 1st Bey, the undo history is cleared, and the Ready gate comes back up so the next bey has a launch. Clearing the score but leaving a live board stranded the next bey with no countdown. Reset and the untilt restart run the same code, so the two cannot drift apart
- Turning the phone back to portrait restarts the MATCH, not just the launch: the gate goes back up and the score returns to 0-0 at the 1st Round / 1st Bey, and the undo history is cleared, so a half-finished attempt can never carry on by accident. The match context (names, save target) is kept — it is the same fixture, started again. A countdown still running when the phone turns is cancelled rather than firing against a hidden board
- Player names are sized to fit rather than at one fixed size — they scale with the screen's short edge (so the same rule holds in portrait, landscape and the rotated fallback) and the letter-spacing scales with them, with a desktop ceiling at the original size. The rotated "Show anyway" fallback caps the name against the correct axis: that view turns the whole board 90 degrees and its width is the viewport HEIGHT, but a width cap in vw still measured the phone's short edge — so a name was cut off at less than half the room it actually had. An ellipsis remains the last resort for a genuinely long name
- Scoreboard round counter above VS, advancing every 3 score taps, with a bey chip under it naming which of the three beys is up — 1st, 2nd or 3rd — restarting at the 1st on every new round. Both read off the same tap count, so they can't drift apart
- Swipe down on a player's side to undo their last score tap. It takes back exactly what that tap added — a Burst returns 2 and an Extreme 3, where the old gesture was a flat −1 that couldn't undo either — and rewinds the bey and round with it, so undoing the tap that opened a new round lands back on the 3rd bey of the one before. Each side keeps its own history, which follows the player across a Swap, and a board opened on an existing score has nothing to undo, so a swipe can never eat into points it didn't add. Mobile only (the gesture is a touch swipe); on desktop Reset is the fallback, though it restarts the whole match rather than taking back the one tap
- Bracket connector lines — Single Elimination, Double Elimination and the Swiss / Round Robin knockout all draw the lines linking each match to the next round. Matches are laid out as equal-height slots so a match sits exactly on the midpoint of its two feeders. Rounds that halve draw a merging elbow; rounds that feed 1:1 (the losers bracket's drop rounds, and the winners final into the grand final) draw a straight run. Side branches (Consolation, 3rd / 5th / 7th place) sit in their own strip below the bracket so the main tree stays one unbroken chain
- Empty bracket slots are blank instead of reading "TBD". Double Elimination names what's coming instead — "Loser of W1-3" for a losers-bracket slot fed by a winners-bracket match, "Winner of Winners Bracket" / "Winner of Losers Bracket" at the grand final. Slots waiting on a winner elsewhere stay blank, the way printed brackets read. Cards are round-qualified (W2-3 = winners round 2, match 3; L1-1 = losers round 1, match 1) so every hint points at exactly one card
- Two ways to score a match, both from the Bey Check popup: "Scoreboard" opens the full tap-to-count board, "Score Match" opens a small popup where the judge types the final score for each player straight in. Same engine behind both — next-round generation, knockout build, bracket propagation, bye auto-advance and win-rate counters all run identically whichever one is used, so a hand-typed result and a scoreboard result leave the tournament in the same state
- Score Match popup — one row per player (name + number box), Enter saves, Escape cancels. Whole numbers only, and a tie on a bracket match warns first (a tie leaves the next slot empty and has to be re-scored). Re-opening a finished match pre-fills the existing score, so it doubles as the fix-a-score path
- A match goes LIVE the moment either scoring surface opens — NOW CALLING on the monitor, the judge's name attached, and the running score pushed as it's counted or typed. It comes off LIVE when the score is saved, or if the judge backs out without saving (scoreboard ✕ / Esc, or the Score Match Cancel button), so an abandoned match never sits on the projector
- Scoreboard scoring on any device — on mobile, tapping Scoreboard rotates the phone to landscape for you (Android Chromium; iPhone Safari has no orientation-lock API, so there it opens on tilt), or it opens as a popup on desktop with no tilt needed
- Rotate prompt on mobile — opening the board in portrait shows "Turn your phone sideways" rather than nothing. This matters on iPhone: the app can't rotate the screen itself, and if the owner has iOS Portrait Orientation Lock on, tilting rotates nothing and fires no orientation event, so the board could never appear and nothing on screen said why — tapping Score Match simply looked broken. The prompt names rotation lock as the likely cause and carries a "Show anyway" button that opens the board in portrait with the two sides stacked (plus the ✕, since there's no tilt-back to dismiss with). Rotating at any point drops the portrait layout for the real landscape board, and the prompt clears when the match is saved or abandoned so it never outlives the board
- Scoreboard buttons give their own feedback and nothing else: the browser's tap highlight is suppressed across the board (it ignores border-radius, so tapping the pill-shaped Ready button flashed a hard rectangle around it), and the focus ring is :focus-visible only — a mouse or touch tap leaves nothing behind, while tabbing through still shows clearly where you are
- Scoreboard exit button — a ✕ in the corner opposite the green save check closes the board without saving (Esc does the same on desktop). It asks first if a score is already on screen, and it's deliberately in the far corner so it can't be mistaken for the save button mid-match. On mobile it also releases the landscape lock, so the phone rotates freely again
- Calling Monitor — a Monitor button opens a big-screen "who's up" board for a projector / TV (a separate window on desktop, a full-screen overlay on mobile). NOW CALLING shows the matches you've made LIVE (large player names + group / round or knockout label), UP NEXT lists the next unplayed matches, with a live clock and the tournament name; it updates live off the room and opens maximized (a corner button or F11 goes true fullscreen). The tournament's format (Swiss + Top 8, Round Robin, Single Elimination, …) shows under the name, so anyone glancing at the board knows what they're watching. The scrollbar is hidden on both the desktop window and the mobile overlay — it's a projector view, so nothing eats the screen edge; the board still scrolls by wheel or touch when the queue runs long. Each live match shows its running score as it's played and a "Called by <judge>" line naming whoever went live on it, so players know who's calling them. Built-in voice call-outs announce each match the moment it goes LIVE ("Now calling: A versus B, Group A") in a female voice at a natural pace — on automatically, no setup
- Match-start alerts — when a host goes LIVE on a match, every other device connected to the room (host, co-hosts, participants, viewers — everyone in the room) pops an in-app toast in the top-right naming the players + round / group, with a "You're up!" green highlight when the signed-in user's username is one of the players. Tap to dismiss or auto-dismisses after 8s. Optional system notifications via the "Turn on alerts" button in the first toast — once Notification permission is granted, every later match-start also fires an OS-level notification so users still get pinged when the phone is locked or the browser tab is in the background (mobile Chrome / Edge / Brave supported; iOS Safari needs the site installed as a PWA via Add to Home Screen). A Match Alerts row in Settings shows the current state (unsupported / blocked / off / on) and lets you turn alerts on, or mute them per device without revoking the permission. Each alert is keyed to the match's start stamp rather than just its id, so the room echoing a match back several times raises one toast — and saving a score never re-announces the match you just finished as freshly started
- Share button opens a popup for date, time, stadium (Xtreme / Infinity / Double Xtreme), rule (Official / Unofficial), and remark — date renders as "14 May 2026 (Thursday)"
- Sharing opens the OS native share sheet via navigator.share when available (mobile Chrome / Edge / Brave / Safari, recent desktop Edge) — pick WhatsApp, Discord, Messages, etc. straight from the picker. Desktop browsers without the Web Share API fall back to clipboard copy (button flashes a thumbs-up) so you can paste anywhere yourself
- Share message keeps it short — event details, the registration link, and a pointer to the in-app Tutorial button for how to join (no participant list, no step-by-step register text)
- A finished tournament takes itself off the Open Tournaments list at the first midnight (Malaysian time) after it finished, so a host who forgets to press Reset does not leave it sitting there for days. It keeps the rest of its own day, so the people who were there can still see the results, and until then it is badged Finished rather than In progress — that badge was half the reason these went unnoticed. Only the lobby entry goes: the room and the Past Tournaments archive are untouched, which is exactly what Reset would have removed
- Midnight means Malaysia's, not the viewer's device. Malaysia is UTC+8 all year with no daylight saving, so the rule shifts into that reckoning and back using a fixed offset and never asks the device what day it is — otherwise the same tournament would close at different moments for different people. There is no server, so the close happens when any signed-in device next refreshes the lobby after midnight; in practice that is minutes into the next day
- When it finished is read from the archive's own timestamp, which is already written the moment a complete tournament is first rendered and is world-readable. Nothing new is stored and no rules change was needed — the lobby entry has a field whitelist that would reject an extra field, and a field on the room could only be written by the host, who is the one person you cannot rely on here
- Closing also requires the tournament to be finished RIGHT NOW, not merely to have finished once. Nothing ever deletes the archive and Reopen keeps the same edit code, so a tournament finished yesterday and reopened today carries yesterday's timestamp while being very much live. The room's own Final is the check: decided means finished, undecided or absent means a fresh draw is being played. A tied Final does not count — that gets replayed
- A lobby entry is only ever removed on evidence, never on silence. The refresh re-reads each room's phase, and a FAILED read used to be collapsed to the same null the host's deletion produces — so one viewer's phone losing signal mid-event deleted a live tournament from the lobby for everyone, permanently, since only the host republishes it. A read that fails now leaves the entry exactly as it was
- Past tournaments stay viewable in history after reset (cached snapshot)
- Past Tournaments tab: a public, sign-in-free archive of finished tournaments. When a host reaches the final results the whole tournament (groups, bracket, every match, registrants) is snapshotted to a world-readable node, so anyone can tap a past tournament and watch every match + the final placements read-only — it survives even after the host resets the room. Cards show the format, player count and champion. "Finished" is judged from the placement finals the bracket actually built, so a knockout that decides fewer placings (a Top 8 cut stopping at 1st–4th) still completes and archives — it isn't held open waiting on 5th/7th matches that were never created
- A Swiss "free win" (bye from an odd group size) counts as a clean 4-0: the win plus 4 Points Scored (0 against), so it doesn't drag the player's PS / PD tiebreakers down (Round Robin byes remain a scoreless sit-out)
- Cleaner finish view: once a tournament reaches "Tournament Complete" the running-view toolbar drops the Share, Co-hosts and Add Participant buttons — only the Close button stays, since none of those actions apply after the final is decided
- The toolbar button row (Share / Monitor / Sub-hosts / + Add / − Remove / Reshuffle / Move / Reset) is a single line with an invisible scrollbar. On desktop a vertical mouse wheel scrolls it sideways, and it can also be grabbed and dragged — a press only becomes a drag past a few pixels, so the buttons still click normally and the click that ends a drag is swallowed. Touch swipe is unchanged. Works in both the registering view and the running view
- Parts-usage pie charts at tournament end as an auto-sliding carousel (theme-aware palette)

Achievement
- Tab visible to any signed-in account, under More. The achievement is a progress card (icon + title + description + bar + N / 100 count); once the count hits 100 the card turns red with "Ready to claim" and a Claim button, and a red count appears on the Achievement tab (and on More). Claiming adds the profile tag, and the card flips to "Unlocked · <name> theme" with a Use theme button
- The Sorcerer — win 100 tournament matches with Wizard Rod in your deck (any slot). Each win adds 1. Awards the "The Sorcerer" profile tag + unlocks The Sorcerer theme (Wizard Rod silver and yellow, with an animated wizard background)
- Deep Sea — win 100 tournament matches with Shark Scale in your deck (any slot). Each win adds 1. Awards the "Deep Sea" profile tag + unlocks the Deep Sea theme (ocean blues with light rays, rising bubbles and a shark cruising past)
- The Valkyrie — win 100 tournament matches with Glory Valkyrie in your deck (any slot). Each win adds 1. Awards "The Valkyrie" profile tag + unlocks The Valkyrie theme (a light theme after the blade: pearl white, gold trim and sky blue, with gold and blue sparkles drifting up).
- Forward-only tracking — counters start at 0 and only matches scored from this version onward contribute. Past tournament history is not backfilled
- Storage lives at /achievements/{uid} (keyed by Firebase Auth UID). Reads are private to the user (or Developer); writes happen on the scoring device once a match is finalised. The tag is added to the user's profile when they claim it on the Achievement page, gated by a security rule that checks the counter was actually awarded
- Guests and tied matches don't credit the achievement (same gate as global ranking points)
- Format-agnostic — Swiss groups, Round Robin groups, knockout brackets and Single Elimination matches all run the same scoring path
- The deck checked is the one used in that match: the Bey Check deck if the judge saved one, otherwise the player's registered deck, otherwise the most recent deck they used earlier in the tournament

Judge
  How to become one (current)
- Judge: no exam. On the Apply tab, take or pick a photo of your Judge Certification and tap Send for approval. The photo is compressed on the phone and stored separately at judgeCerts/{uid}, so the Approvals list stays light; a Head Judge taps View certificate, checks it, then approves or rejects
- Guest Judge: no exam and no certificate. Tap Request Guest Judge; a Head Judge approves it
- Head Judge: still by exam — 30 questions, 27 to pass, open to Judges with 5 hosted or co-hosted tournaments, 24-hour wait after a fail
- The sub-tab is called Apply for anyone who is not yet a Judge, and Exam for Judges and Head Judges
- The sections below describe the earlier exam-only route and are kept for reference

  The tab
- A Judge tab under More, open to any signed-in account — it is where the Judge tag is earned, so gating it on holding that tag would mean only judges could become judges
- Three sub-tabs: Exam, Ranking, and Approvals (Approvals only exists for a Head Judge or a Developer)

  Sitting the exam
- Exam: ten questions on the official Beyblade X tournament regulations — finish scores, match length, draws, 3-on-3 deck rules, part legality and the banned part. It is a timed sitting: press Start and a 1-minute clock runs — six seconds a question, long enough to recognise an answer you know on sight and not long enough to read a question you do not. It counts down in a bar that follows you down the page and turns red for the last quarter. The clock does not stop if you switch sub-tabs
- Three outcomes. Every answer right before the clock runs out applies for "Judge". All ten answered in time but not all right applies for "Guest Judge" — co-hosting and Battle Royale, but not creating tournaments of your own. Run out of time with questions still blank and nothing is filed at all: an unfinished paper says nothing about whether the answers would have been right, so it earns no role and you simply sit it again
- A perfect score is the bar for Judge because a judge's calls are not partially right in a tournament. Answering everything and not pressing Submit before the clock beats you is still a finished paper, and is graded
- Every question shows the correct answer with a one-line explanation once the paper is graded, however it ended
- Passing files an application, not a tag. It records your score and the role it earned, and sits as "pending" until a Head Judge approves it, so the exam proves competence and a person makes the call

  The three roles
- The three roles are a ladder: Guest Judge < Judge < Head Judge. Each rung replaces the one below rather than stacking on it, so nobody wears two badges for the same thing
- A Guest Judge can sit the exam again and get every answer right to apply as a full Judge. When that is approved the Guest Judge tag is dropped — both the private tag and the public badge — and only "Judge" remains. A full Judge who sits it again and drops a question is not demoted; there is simply nothing to apply for
- A Head Judge counts as a Judge everywhere a Judge is required (Create Tournament, scoring, picking yourself to oversee a Battle Royale battle), so the account needs only the one tag
- A Judge is offered the paper above: 20 questions against a 3-minute clock, drawn from the official regulations AND the Manual — creating a tournament, running it, what to do when something goes wrong. It has no consolation role, because the person sitting it already holds Judge and there is nothing between the two: an imperfect paper leaves them exactly where they were
- A Head Judge is told they are one, and that it is the top of the ladder. They are shown the Head Judge paper rather than the one below it — sitting it files nothing, since they already hold the role, so it is a way to check yourself against it. A Developer, who approves applications too, gets the same. The status checks the HIGHEST rung first: isJudge() is true for a Head Judge, so testing that first told the top rung it was the middle one
- Approving a Head Judge application drops the Judge tag, private and public, the same way Judge drops Guest Judge. The roles are a ladder, and a Head Judge application can still only be approved by a Head Judge or a Developer
- The questions come in a different order every sitting, on both papers. These exams can be retaken as often as you like, so a fixed order means the answers can be memorised as positions and passed around as a string of letters
- "Head Judge" can be earned by exam or assigned by hand on the Developer page. Hand-assignment is what gets the first one in place: a Developer counts as a Head Judge, so a build with nobody holding the tag is still a build where applications can be approved

  Approving an application
- Approvals: a Head Judge sees everyone waiting, oldest first, with their score and which role it earned, and approves or rejects each one. Approving grants that role and nothing more — a Guest Judge application cannot quietly hand out the full Judge badge, and the database rules enforce the same thing by checking the application's own role, not just that it was approved. It sets the public badge and adds them to the judges index immediately, so they show up in the sub-hosts typeahead straight away; the tag itself lands on their own account the next time they open the app (their account is the only thing that can write it)
- Each waiting applicant is shown as a card carrying their profile photo and their banner behind it, because a name alone tells a Head Judge nothing about who is asking. Someone with no photo or banner keeps a plain card rather than an empty frame
- Turning down a Guest Judge's bid for Judge leaves their Guest Judge role intact, including their place in the sub-hosts typeahead. That index is shared by "Judge", "Head Judge", "Guest Judge" and "Keeper", so a rejection clears it only when none of those is left on the account

  Being told about one
- A Head Judge gets a count badge on the Judge item in the More menu the moment an application lands, rolled into the More button's own alert so it shows from any page without opening the tab. It clears itself as applications are decided — a live listener, not a refresh. Only attached for an account that can actually read the queue, since the rules refuse everyone else
- The Approvals sub-tab itself carries a red "!" while anything is waiting, so it is visible once you are already on the Judge page — which is exactly when the nav badge is the thing you have stopped looking at. It appears without a reload if an application lands while you sit on another sub-tab, and clears the instant you decide the last one rather than waiting for the database round-trip

  Putting a judge on a match
- Host-only controls: start, Groups, event details, sub-hosts, add / remove, reshuffle, move, reopen and reset belong to the host. A Head Judge who is a sub-host gets every one of them too; other sub-hosts score and judge. The host also gets the Keeper's fee tools (Paid / Unpaid).
- Putting a judge on a match: when you are the HOST of a tournament (or a Head Judge sub-host), every unscored match card carries a small chip under it. Tap it to pick a co-host to run that match, and everyone in the room sees the name from then on. Your own matches are chipped green so they stand out in a long list, and the Calling Monitor names the assigned judge beside each queued match, which is the screen a sub-host actually watches while waiting
- Co-hosts only — the host is not in their own picker, even if they added themselves to the sub-hosts list. They are already running the tournament; the point of putting a judge on a match is to hand it to somebody else. A tournament with no co-hosts says so instead of showing an empty picker
- One live match each. A co-host already on a match that hasn't been scored yet can't be given a second one — they'd have to be in two places at once. They stay in the list, greyed out, saying where they already are ("on Round 3 · Group A"), because a name that simply vanished would read as "they left". Scoring that match frees them straight away
- Both rules are re-checked when the assignment is written, not only when the picker is drawn — a disabled button is a fact about the screen, not a guarantee. Clearing an assignment is never blocked
- The chip sits outside the match card on purpose. The card itself is the tap target that takes a match live, so a control inside it would start matches by accident

  Holding a match
- Being put on a match is a job, not a suggestion: while a co-host is holding one, it is the only match they can open. Every other card goes dim and a tap says which match is holding them. Two ways out — score that match, or have the Head Judge pick "Clear" — and they are free again at once
- The lock applies only to someone who has been given a match. A co-host with no assignment carries on exactly as before and can open anything, which is what stops a host who assigned nothing from freezing the whole tournament. The host is never locked either; they hand the work out and have to be able to step in when a co-host's phone dies
- It stops you being in two places at once, not everyone else from touching "your" match. An unassigned co-host can still open a match assigned to somebody who has walked away, so a match can never be stranded
- Enforced at the tap, where it can explain itself, rather than in the database rules — a rules-level lock would need a deploy to undo if it ever wedged. The assignment also disappears from a match once its score is in

  The ranking
- Ranking: judges ordered by how many events they have run, with hosting and co-hosting counted separately. A judge is credited when a tournament they ran finishes and is archived, keyed by the tournament code — so re-archiving the same event cannot inflate anyone's total
- Co-hosting only counts if you actually opened the room. Being listed as a sub-host is not enough, because that is an invitation rather than a shift worked
- The ranking starts from zero. Nothing in the database could answer "how many events has this person run" before it shipped — the per-host index is private and deleted when a room is reset, and the archive records who hosted but never who co-hosted — so events that ran earlier cannot be recovered

Revox
- Dedicated tab and theme for accounts tagged "Revox Admin" (full edit); "Revox Member" accounts see the tab view-only
- The Revox theme is applied automatically the first time a Revox Admin / Revox Member account is used on a device — after that it's a normal pick in the theme menu, so you can switch to any other theme and it sticks
- Member ranking by points — no password, the account tag is the key
- Add Result popup: pick the tournament, date and placing — the placing sets the points (1st = 7 pts, 2nd = 5, 3rd = 3, Others = 2)
- Add Result's Name dropdown lists accounts tagged "Revox Member" or "Revox Admin" (sourced from the public revoxAccounts index — maintained automatically when a Developer adds/removes either tag, and back-filled whenever a Developer opens the Developer tab), merged with anyone who already has a ranking entry
- The revoxAccounts index is keyed by uid, so a rename updates the member's entry rather than orphaning it and leaving their old name selectable in the dropdown. A member may update their own entry only, and only while they already hold the tag — adding and removing members stays a Developer action. The Developer tab's sync pass also prunes index entries belonging to no account, clearing names left behind by past renames (the judges index is still username-keyed, since the sub-hosts typeahead resolves it by key)
- Auto-entry: any participant whose account is tagged "Revox Member" or "Revox Admin" (matched via the public revoxAccounts index) who plays in a ranked tournament is added to the Revox ranking automatically with placing-based points (1st = 7 pts, 2nd = 5, 3rd = 3, and everyone else who played = 2 "Others") — each result is awarded only once per tournament. A Revox Member added as a GUEST scores too: the revoxAccounts index alone decides eligibility, so filtering guests out beforehand only stripped the members (the non-members were rejected by the index anyway). Test registrants stay excluded
- Add a result onto an existing member straight from their row, or as a brand-new member
- Member self-submit: a "Submit My Result" button lets a Revox Member key in their own result (name locked to their account) with a required reference photo; it goes to a pending queue for a Revox Admin to review
- Pending approvals: Revox Admins get a live "Pending approvals" list (Approve adds it to the ranking, Reject discards it) and a count badge on the Revox tab; members see their own submissions as "Awaiting approval" and can Cancel them. Tap a reference photo to view it full-screen. Everything updates live on every device — no refresh needed
- Reference photos are stored apart from the queue entry, in a thumbnail and a full-size copy. The row shows the thumbnail and the full image is fetched only when you open it, so the lightbox opens on the thumbnail and sharpens a moment later. The count badge matters most here: it keeps a live listener on the queue from every page an admin visits, and with the photos inline it was re-downloading every submission's image on every page load just to render a number. Approving or rejecting deletes the photo with the entry, so nothing is left occupying storage
- Hover a member's name for their profile card; tap it for their full tournament history
- Each member row shows their profile photo beside the name and their profile banner as the row background (top 3 keep a gold / silver / bronze tint)
- The history popup leads with the member's profile (banner, photo, tags, bio), then every event they joined, newest first. It reads the public profiles index, so every member sees every other member's photo and tags — it previously read the private users tree, which only resolved for your own account or a Developer, leaving the header blank for everyone else
- Revox Admins can edit or delete any recorded result — the member's points re-total automatically
- Ranking rows are keyed by account uid, not username, so changing your username keeps your points, history and rank on the same row instead of starting a fresh one. The row's display name and avatar follow the rename immediately. A result recorded for someone with no account is keyed "name:" plus their name until they register, at which point their next result folds those earlier points into their account automatically

Battle Pass
- Bluetooth connection to BEYBLADE_TOOL01 launcher (Chrome / Edge on desktop or Android, Bluefy browser on iOS)
- Connect, Disconnect and Clear Data buttons each carry an icon — link, unlink, and a trash can — so the action reads at a glance

Battle Royale
- A points-duel tab run in weekly rounds: you are given an opponent, you both stake points, and the winner takes the pot (the loser loses the same). There is no challenging and no Judge
- A round runs Monday 00:00 to Sunday 24:00, Malaysian time — the same clock the tournament lobby closes on, so "Sunday midnight" is one instant for everybody rather than whatever each phone thinks. The card counts down in days, hours, minutes and seconds
- The pairing is DERIVED from the week and the pool, not stored: every device computes the same draw from the same seed, so there is no race to write it and no re-rolling an opponent by refreshing. Players are sorted before the shuffle, because the list arrives from Firebase in no particular order and an unsorted input would shuffle differently on two phones holding the same players
- The first device to see a pairing writes it down, and that written record is what counts afterwards — the pool moves during the week, and the opponent you were already shown is the one you keep. The record's id is the round plus the pair, so whichever of the two opens the tab first writes the same id and the second finds it rather than making a duplicate
- Running as a plain ladder for now: no deck, no ability cards, no shop. That layer (draw a hand, equip one card per combo, buy more with points) is built and switched off behind a single flag rather than deleted, so it comes back whole. Cards players already own stay in the database and battles that already had cards keep them — re-enabling restores what people had rather than resetting them. The Deck and Shop sub-tabs are hidden; Battle and Ranking remain
- Points start at 0 and are earned ONLY by placing in tournaments — the tournament's placement points (1st = 5 down to 1) mirror into your Battle Royale balance when you finish, then you gamble them here. Points stay separate from the tournament ranking leaderboard
- You are matched within your own tier and the one either side of it — S meets A, A meets S and B, B meets A and C, C meets B. Two steps apart (S vs B) is out of range. Your tier comes from your tournament win rate AND how many battles you've played (a small record can't reach the top). Nobody left to pair with means you sit the round out, and sitting out costs nothing
- Your standing stake is the most you will play for, set once on the Battle tab. Each round uses the SMALLER of the two players' stakes, so being assigned an opponent can never cost more than you chose. It is frozen onto the pairing when the round is drawn, so raising it affects next week rather than a round already running
- Beating a player from a HIGHER tier pays double the wager. Beating a lower tier, or your own, pays the wager straight
- The double comes out of the favourite's balance, not from nowhere. Battle Royale points are a closed economy — they only enter at the monthly rollover from tournament placements — so paying the underdog double while the favourite lost only the single wager would mint points on every upset and inflate everyone's balance over time. An upset moves twice the wager from one player to the other and the total in circulation is unchanged
- Because of that, a cross-tier wager is capped at the lower of the underdog's balance and HALF the favourite's: the favourite has to be able to settle the double if they lose. Same-tier battles are still capped at the smaller of the two balances
- Points are debited from the loser first and the winner credited exactly what came out. The two sides used to run as independent transactions, so a loser's balance clamping at zero still credited the winner in full — inventing points. Doubling the payout would have doubled that leak, so it was fixed alongside
- Tiers are read when the winner is declared rather than stored on the pairing when it is created. Storing them would mean new fields on the challenge node, which the database rules reject outright, so it would need a rules deploy to go with it. Tiers only move when a tournament is scored, so the two answers differ only if that happens mid-battle
- Developer accounts bypass the tier limit and can be paired with anyone
- BOTH players tap "I'm ready" before the scoreboard will open. A scoreboard one player can open alone is a scoreboard that lies — they enter 3-0, the pot moves, and the other finds out from the standings. The flag is written under the tapper's own uid and the database rules refuse a write to anybody else's, so it cannot be tapped twice from one phone
- Ready can be taken back. It was one-way, which made a mis-tap permanent for the week: the only way out was "Can't play this week", and that costs a point. Taking it back writes false rather than deleting the flag, because a delete skips validation and the rule tying a key to its own uid would not run
- Either player scores it — no Judge. Tap "Score this battle" to open the full-screen board, or just turn the phone sideways; both go through one shared function, so the two ways in cannot pay the pot out differently. A button as well as the tilt because a rotation-locked phone never fires the orientation event and a desktop has no rotation at all
- A round nobody plays is a draw and costs BOTH players a point — the penalty is for not turning up, which is a thing both of them did. Say "Can't play this week" up front and only you lose the point; your opponent keeps theirs, since with an assigned opponent they had no say in who they were waiting on
- The settlement runs on either player's device, over their own rounds only. It used to be a Judge's job, which with no Judge in Battle Royale meant nobody's. Safe to race: the charge is an absolute value computed from the record rather than a decrement, so two devices landing it together write the same number instead of charging twice
- The database rules let any signed-in player write Battle Royale points, because the transfer has to work between two untagged players. Scoped to the balance alone — username, stake and the judge flag keep their owner-only rule. It stops casual cheating in the UI, not a determined user with devtools
- A Head Judge counts as a judge here, in the database rule as well as in the code. The rule accepted only the "Judge" tag while window.isJudge() has always meant "Judge" OR "Head Judge", so a Head Judge's mirrored flag was rejected on every write — and because that write runs from the render and a rejected write reverts, the panel rebuilt itself several times a second and no field in it could be typed into. The flag is also synced once per page now, so a write that does not stick cannot retry on the render it caused
- A Ranking sub-tab lists everyone by points, with your own place stated above the list. Sorted on points, then win rate (two players level on points are not level if one got there over twice as many battles). Players level on points SHARE a place — numbering them 6th and 7th would claim an order the standings do not have
- The "Turn your phone sideways" prompt covers Battle Royale too, with the same "Show anyway" fallback the tournament flow has. It only appears while you are actually on the Battle Royale tab — this arms off a database update that can land on any tab, and a full-screen prompt over whatever you were doing elsewhere would be an ambush
- Skip button on the scoreboard's own Ready gate (the 3-2-1 launch gate, not the one above): a small "Skip" under the swap arrows opens the board straight away — no Ready taps, no "3, 2, 1, Go Shoot", no sound. For calling the start yourself, or scoring a battle already under way
- Skipping lasts the whole match, not one point. The gate is re-armed after every scored point (each point is its own launch), so a Skip that covered one point would need pressing seven times a match — more taps than the two Ready buttons it replaces. Reset puts the gate back, and so does loading a different match
- Skip deliberately does NOT unlock the countdown audio the way Ready does. Skipping is a choice not to hear the clips, and on iOS that tap is the one gesture available to approve sound — no reason to spend it on audio you just turned down
- Notifications: both players are told when a round is resolved (in-app toast + optional system notification, on any tab)
- Every row in the standings shows the player's profile photo and banner; tap a name or avatar to open their profile card (hover on desktop)

Friends
- A Friends tab (sign-in only): add other players by their username, accept or decline incoming requests, and remove friends
- Friend, request and pending rows show each person's profile photo and banner; tap a name or avatar to open their profile card. The chat header shows the friend's photo + banner too. Encryption status and the whole tab follow your active theme
- Direct messages with accepted friends — live one-on-one chat with unread badges (read state persists across page navigations). The More tab and the Friends menu item show your total unread message count, plus toast / system notifications for new messages and new friend requests on any tab
- Friend online status — each friend row shows a green "Online" dot while they have the app open, or "Last seen 5m ago" when they're offline, updated live. Connection-based, so switching between tabs never flips you offline
- Encrypted messages: each conversation uses an AES-GCM key derived from the two participants' account IDs, so message rows only ever store ciphertext (no readable text, no sender name). The key is the same on every device automatically — no password, no setup, nothing to unlock — so your chats open everywhere you sign in, with nothing to sync or recover
- Add Friend from a profile: both the hover profile card and the full profile popup show an "Add Friend" button (labelled Accept Friend / Requested / Friends to match your current status, and hidden on your own profile)

Buzz Bey
- Local, International, and Japan video embeds
- Region sub-tabs show a recognisable icon: KLCC (Local), globe (International), Mt. Fuji (Japan)

History
- Last 3 calculated combos
- Tournament history with role badges: Host, Co-host, Participant, Viewer
- Clickable entries open final placements (cached when the live room is gone)
- Sub-tabs show icons next to "Last 3 Combos" and "Tournaments" for quick scanning

Settings
- Themes: Dark, Light, Space, Tropical, Stormy, Monochrome, Love, Forest (plus Revox, for Revox accounts)
- Medal themes: Gold, Silver and Bronze are reward themes — each is unlocked only while the account holds the matching medal tag (top 3 of the tournament ranking); the menu entry appears when the medal is earned and disappears when it's lost, reverting to Dark if that medal theme was active
- Achievement theme: The Sorcerer, coloured after the Wizard Rod blade — chrome silver, translucent yellow / amber and a near-black core — with gold and silver motes drifting up the screen and a silver wizard on a glowing circle in the corner (the motion stops when the device asks for reduced motion). Buttons and active tabs are yellow with black text and black icons. It appears in the theme menu only while The Sorcerer tag is held (awarded at 100 wins — see the Achievement tab); same demote-to-Dark behavior as the medal themes if the tag is ever lost
- Achievement theme: Deep Sea, ocean blues from the sunlit surface to the abyss, with light rays from above, bubbles rising and a shark silhouette swimming across the background (the motion stops when the device asks for reduced motion). Buttons and active tabs are aqua with dark text. Appears in the theme menu only while the Deep Sea tag is held
- The Sorcerer scoreboard: the board takes the theme's colours (chrome side A, yellow side B), and a wizard stands on each side. Every point makes the scorer's wizard cast a blast across the divider; the other wizard is knocked flat and climbs back up. On boards with the Ready gate, the gate waits for the duel to finish. Turned off when the device asks for reduced motion
- Developer theme preview: accounts tagged "Developer" see every locked theme entry in the menu (Revox, all three Medal themes, The Sorcerer, Deep Sea and The Valkyrie) regardless of whether they hold the matching tag. The demote-on-revoke logic is also bypassed for Developers, so picking a preview theme sticks until they switch manually. Useful for QA and screenshots; non-Developer accounts still follow the normal tag-gate
- Stat display: Bar or Radar
- Additional button mode picker (Random / Meta)
- Side panel picker (Normal / Tier): what the desktop side panel shows — Normal keeps the combo / stat carousel and Best Parts, Tier gives the whole panel to the Most Played tier list. Desktop-only in effect; below 1200px there is no panel and the setting does nothing. The Dashboard tab itself always shows everything, since the setting is about the strip of screen the other tabs lend it
- Account: sign up / sign in with username or email + password, forgot-password reset, sign out
- Match Alerts: per-device toggle for tournament match-start notifications — shows the current state (unsupported on this browser / blocked by browser / off / on) with a single button to turn alerts on (prompts for Notification permission) or mute them. Works alongside the in-app toast: muting only silences the system-level OS notification
- Tournament Pop-ups: per-device switch for the in-app tournament pop-ups (match started / you're up, win or loss result, deck changes); system notifications follow Match Alerts
- Show Features (this list)

Other
- Tapping a popup's dark backdrop closes it, but only when the tap both started and ended there. A plain click handler was not enough: a click event fires on the nearest common ancestor of where a press began and where it ended, so pressing inside a popup and drifting a few pixels before release — dragging to scroll a part picker, a thumb moving on a touchscreen — landed the click on the backdrop and closed the popup, throwing away whatever had been filled in. It hit the Deck part picker hardest, where the dropdown's image grid deliberately overflows the card and sits right over the backdrop. All six popups share one helper now

Profile
- Your own profile tab — the profile photo doubles as the tab icon
- Upload a photo and a banner (tap the image to change it), set a username and a short bio
- Photo / banner crop editor — after upload, a popup opens with the image inside a circle (photo) or 3:1 frame (banner). Drag to pan, pinch / scroll / slider to zoom (1x–4x); Apply bakes the visible crop into the saved image so the display is a plain object-fit:cover with no per-surface transforms. Reset on every fresh upload
- Animated GIF photo / banner — picking a .gif (or any image/gif MIME) skips the canvas crop editor (re-encoding would freeze the animation) and saves the original bytes as-is. A preview popup shows the GIF playing in the target frame shape with the actual file size; tap Use this to commit. Caps: photo ~375 KB raw, banner ~750 KB raw — matched to the Firebase .validate length limits. GIFs animate live everywhere the photo / banner is shown (account card, profile dropdown, Revox member list, tournament-ranking row background)
- Your Battle Royale tier sits beside your win rate, on the Profile tab and the sidebar card — the same two places that show the record it is derived from. Nothing shows until you have played enough scored matches to earn a tier, so a new account gets no badge rather than a bottom-tier one it never played for. The tier table itself moved into core.js, which every page loads first, because three files now need it: a second copy could drift, and that same table decides who may challenge whom in Battle Royale
- Running win-rate counter — every account has a public /winRates/{key} tally (wins / losses / ties). Bumped once per scored tournament match (gated by a wrApplied flag so re-scoring doesn't double-count); guests and single-elim by-name players are skipped (no stable account key). Rendered as "Win rate X% — Y W / Z L · T T" on your Profile card, the profile hover dropdown, and the Revox history popup. Hidden when there's no data yet
- Your profile banner doubles as your tournament-ranking row background — each ranked player's row is painted with their own banner (a medal-tinted scrim keeps the gold / silver / bronze podium identity)
- Discord-style profile card; admin-assigned tags show as colour-coded badges (Revox red, Developer black-and-blue, Revox Admin gold-bordered, Tester teal, Judge black-on-white, Head Judge white-on-black)
- Auto medal tags: the current top 3 of the tournament ranking carry a "Gold Player" / "Silver Player" / "Bronze Player" badge on their profile — derived live from the ranking (not stored on the account), so it always reflects the current standing and shifts automatically as rankings change. The matching medal tag also unlocks the matching Gold / Silver / Bronze theme
- Tag chips render on a single horizontal line with an invisible scroller — same treatment in the profile page, the profile hover card, the Revox history popup and the Developer page rows
- Every one of those hidden-scrollbar rows now works with a mouse: a vertical wheel scrolls them sideways, and they can be grabbed and dragged. Hiding the scrollbar gives a phone a clean strip to swipe, but on desktop it left no affordance at all — no bar to drag, and the wheel scrolled the page instead — so anything past the right edge was unreachable. The Battle Royale judge picker was where this showed: with four judges the last one sat off-screen with no way to get to it. That picker has since gone with the challenge flow, but around twenty other rows had the same problem, and only five had ever been wired up, because each was handled at its own call site; they are now listed in one place and bound together, including rows drawn later into popups. A press only becomes a drag past a few pixels, so buttons inside still click, and a row with nothing to scroll leaves your page scroll alone
- Where you stand in the tournament ranking sits on the card: your place, how many players that is out of, and your points. It comes from the same sorted table the medal tags are read off rather than a second count of its own. Players level on points SHARE a place — numbering two level players 6th and 7th would claim an order the ranking does not have — and a name that is not on the table shows nothing at all rather than coming last
- Your Battle Royale points sit beside it, labelled, because circuit points and Battle Royale points are different currencies that look identical as a bare number
- Your starred deck is shown on the card. It is the copy the Deck tab already publishes to your public profile so a host can pull it into a tournament, rendered with the same part tiles Bey Check uses
- Profile syncs to your account — same photo, name and bio on every device
- Row-sized thumbnails: saving a profile also derives a small photo (128px) and banner (512px) and stores them alongside the originals. Every surface that shows a face at small size — ranking rows, registrant rows, match cards, friends, Battle Royale, the profile hover card, the Revox history header — reads those instead, and they're cached in the browser so moving between tabs re-downloads nothing. A ranking page used to pull each player's FULL photo and banner on every visit (up to ~750 KB apiece for a GIF banner), which is what was burning through the database's monthly download allowance. The originals are untouched — they're still what the Profile tab edits and what a GIF animates from — and profiles saved before this fall back to them, then upgrade themselves the next time their owner signs in. A Developer opening the Users tab upgrades every account at once, including dormant ones
- Anyone's profile opens as a card when you hover or click their username — in a tournament room, the final placement list, the tournament ranking, the Revox member list, or the Developer page
- Sidebar profile card — on wide desktop (1200px and up) your profile shows as a card in the empty space left of the page column: banner, avatar, username, bio, tag badges and win rate. Read-only (editing stays on the Profile tab), sticks just below the tab bar as you scroll, and shows a "Sign in" prompt when signed out. Hidden on narrower screens

Developer
- Extra tab shown only to accounts tagged "Developer"
- Four sub-tabs: Users (the registered-user list + tag controls), Database (raw Firebase data browser), Tags (reference list of every tag the app recognises — Admin / Role, Medal, Achievement — with the real badge styling and a short explanation of what each one unlocks), and Meta (the month-end meta flags)
- Meta tab: the month-end job. Whatever sat in S or A on the usage tier list is meta, so this reads that month's play counts, cuts the tiers through the SAME builder the Tier List card uses, and lists every meta: flag in data.js that no longer matches — which to turn on, which to turn off. It defaults to the month just gone, since this is a month-end job usually run once the new one has started
- Paste the two lists into the box below them and it makes the edit for you: the page fetches its own data.js, changes only the meta: flags you listed, and downloads the finished file to commit in place of the current one. Compute pre-fills the box, so the copy/paste step is only needed when the list came from somewhere else
- It patches the real file text rather than regenerating data.js from the loaded DATA, so comments, key order and formatting survive and the diff is only the flags that moved
- Names repeat between arrays ("Wolf" is a lock chip, "Silver Wolf" is a blade; "Flat" is a bit and so is "Low Flat"), so every entry is scoped to its own array and must match exactly one part. Anything it cannot place with certainty is reported and the download is refused — it never half-applies
- The last step is still yours: data.js is a static file that ships with the site, so the browser cannot write it in place. The tool hands you the file; you commit it
- A part nobody brought all month is not on the list at all, which is below F — so it is not meta either. That falls out of the rule rather than being a separate decision, but it is what moves the most flags, so it is counted separately in the output
- Users sub-tab: lists every registered user with a total count, searchable by username or email; each user's current tags show as badges
- Developers can add AND remove tags on any user (multiple tags per user)
- Hover or click a username in the list to open that account's profile card
- Database sub-tab: scrollable row of tabs across every readable top-level node (swissRooms, openTournaments, users, usernames, profiles, ranking, revoxRanking, winRates, achievements, judges, revoxAccounts, swissViewCodes, userDecks, userTournaments). Pick a node and every entry renders as its own card — heavy fields (photo / banner data URLs) summarized as "[N KB]", nested objects shown as "{count} firstKey, secondKey, …"
- Card layout at every width, not just on a phone. These nodes carry 10-20 fields — an archived tournament is a whole snapshot — so a column per field meant scrolling sideways to read a single row on any screen. One card per entry with each field on its own labelled line reads at any size; cards tile across the width on a desktop (auto-fit, so one entry fills the row rather than sitting in a narrow column) and collapse to one column on a phone. Every field is shown; the per-node preset now only controls ORDER, putting the fields worth reading first at the top of each card
- Search box filters the rendered cards as you type — no re-read, so focus is never lost. It matches the whole row (key plus every field), the count line becomes "2 of 8 shown", and the filter survives Refresh and any edit / delete re-render. Clears when you switch node tabs, since a table opening pre-filtered reads as an empty node
- Sort dropdown orders the cards by any field, with an ascending / descending toggle. Options are rebuilt per node from that node's own fields, and your choice carries over when the next node has the same field. Blank values always sink to the bottom in BOTH directions (a column that's empty on half the rows is useless if reversing just fills the screen with dashes), an empty map counts as blank so what sinks matches what renders as "—", numbers sort numerically, booleans true-first, object cells by entry count, text case-insensitively with natural number ordering ("Top 8" before "Top 12"), and ties break on the key so the order is reproducible. Keys and uids compare as plain text — numeric collation scrambles identifiers like 49FG3W / 9CGR9N by their leading digits
- Long values are clipped with an ellipsis but carry their full text as a hover title, so a truncated uid or tournament name is readable without opening the JSON editor
- Per-row actions: ✎ Edit fields (type-aware inputs — text / number / checkbox / textarea; photo / banner / smallBanner render as image preview + file picker, never raw base64), {} Edit raw JSON (pretty-printed textarea, parse on save, set to literal null to delete), 🗑 Delete (confirm prompt, then null-write)
- + Add entry at the top opens the JSON editor in new-entry mode — exposes a Key input + JSON value
- winRates table joins with /profiles to show the real cased username next to each W/L/T row
- Mobile-friendly: under 600 px the table flips to per-row cards (header hidden, every cell shows its column name as a label via data-col attr)
- Write permissions still enforced by Firebase rules — Developers can write users / profiles / ranking / revoxRanking / winRates / judges / revoxAccounts / openTournaments / swissViewCodes / userDecks / userTournaments, but swissRooms is still host-only and usernames is still owner-only. Failed writes surface a PERMISSION_DENIED alert
- pastTournaments entries can be deleted by a Developer as well as by the host who archived them. Deleting only — a Developer still can't create or edit someone else's archive. This also clears orphaned rows whose room was already deleted, which previously no account could remove

Other
- Per-tab URLs: /dashboard/, /calculator/, /library/, /deck/, /tournament/, /achievement/, /revox/, /battlepass/, /reel/, /history/, /settings/, /account/, /developer/
- "What's New" landing page at the site root
- Single-line horizontal tab bar (invisible scrollbar) — each tab shows its icon with a name label below; scroll position preserved across navigation. On desktop the bar spans the full viewport and stays centered regardless of which conditional tabs (Achievement / Revox / Developer) are visible. Every static tab icon is rendered as a CSS mask filled with the active theme's text color, so switching themes (Dark / Light / Tropical / Stormy / Mono / Love / Forest / Revox / Gold / Silver / Bronze / The Sorcerer) re-colors every icon at once with no per-theme overrides. The Profile tab is the only exception — it shows the user's own avatar photo, not a mask
- "More" menu — the sign-in-only tabs (Battle Royale, Friends, Achievement, Judge, Revox, Developer) collapse into a "More" button at the end of the tab bar, keeping the row short. The dropdown pins under the button, closes on outside-click or Escape, and shows a "sign in to unlock" hint when signed out
- Off-screen unread pointer — when a tab carrying an unread badge (Friends messages, Revox approvals, both rolled up onto the More button) scrolls out of view on a narrow screen, a small red counter pins itself to that edge of the tab row with a nudging arrow. It sums every badge past that edge, and tapping it scrolls that tab into view — so a badge is never missed just because the row needed sliding. Hidden whenever the row fits, and the nudge respects prefers-reduced-motion
- X-Optimizer wordmark in the header is also a CSS-masked silhouette filled with currentColor, so the title logo adopts the active theme's text color on every page (the per-theme img-src swap is gone — one shared PNG works for every palette)
- Live Firebase sync across host / co-host / participant / viewer devices
- Multi-mode part images (Eclipse, Dual, Turbo, Operate, Scorpio Spear, Lightning L-Drago) display correctly everywhere — defaults to mode 0 when no mode is recorded
- Broken-image fallback hides only the image (rank chip + name stay), so Best Parts 1st / 2nd / 3rd rows never shift out of alignment
- Themed end-to-end: dashboard, scoreboard (sb-btn / round / hint / close / divider), tournament registering view (heading / format pills / + Register myself / row names), group + match cards (sub-tabs / round titles / match rows / seed pills / score cells), Bey Check popup (player tabs / slot cards / part tiles / labels), Rounds + Groups picker popups, Open Tournaments list, Revox input + member row action buttons (+ / delete), Account / Profile card (avatar ring, username, email, hint, bio), Developer pane (search field, user rows, names, count), deck-slot pencil edit button, empty-profile avatar placeholder (the silhouette sits on the themed card bg instead of a hard-coded dark slab), What's New page, charts, Battle Pass widgets
`;

  const btn = document.getElementById("settings-show-features");
  const popup = document.getElementById("features-popup");
  if (!btn || !popup) return;

  const listEl = popup.querySelector("#features-list");
  const copyBtn = popup.querySelector("#features-copy");
  const closeBtn = popup.querySelector("#features-close");
  const statusEl = popup.querySelector("#features-status");

  const setStatus = (msg, kind) => {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.classList.remove("is-ok", "is-err", "is-pending");
    if (kind) statusEl.classList.add(`is-${kind}`);
  };

  const open = () => {
    if (listEl) listEl.textContent = FEATURES_TEXT;
    setStatus("");
    popup.classList.remove("hidden");
  };
  const close = () => popup.classList.add("hidden");

  btn.addEventListener("click", open);
  closeBtn?.addEventListener("click", close);
  popup.addEventListener("click", (e) => { if (e.target === popup) close(); });


  copyBtn?.addEventListener("click", () => {
    const text = listEl ? listEl.textContent : FEATURES_TEXT;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => {
          setStatus("Copied to clipboard.", "ok");
          setTimeout(() => setStatus(""), 1500);
        })
        .catch(() => setStatus("Couldn't copy. Select the text and copy manually.", "err"));
      return;
    }
    // Fallback for older browsers / non-HTTPS contexts.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;top:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      setStatus(ok ? "Copied to clipboard." : "Couldn't copy.", ok ? "ok" : "err");
      if (ok) setTimeout(() => setStatus(""), 1500);
    } catch (e) {
      setStatus("Couldn't copy. Select the text and copy manually.", "err");
    }
  });
})();

// ===== Service worker registration =====
// Registers /sw.js once per page load. The SW is minimal — it exists so
// that match-start notifications can be dispatched via
// registration.showNotification(), which mobile Chromium requires
// (it rejects `new Notification(...)` from a regular page). The SW
// itself doesn't intercept fetch or precache anything; updating just
// means bumping its SW_VERSION constant.
if ("serviceWorker" in navigator) {
  // Defer until after load so it doesn't fight the initial render.
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../sw.js").catch(err => {
      console.info("Service worker registration failed:", err && err.message);
    });
  });
}

// ===== Settings → Match Alerts toggle =====
// Surfaces the Notification permission state and lets the user enable /
// disable system match-start notifications. Stored permission is browser-
// scoped; the enable/disable preference is per-device via localStorage,
// so a user with permission already granted can still mute alerts here.
// Reads:
//   - Notification.permission       — browser-managed (granted/denied/default)
//   - localStorage.matchAlertsOff   — "1" = muted even when permission granted
// The tournament-side fire path checks BOTH before showing a system notif.
(function initMatchAlertsSetting() {
  const btn = document.getElementById("match-alert-btn");
  const status = document.getElementById("match-alert-status");
  if (!btn || !status) return; // not the settings page

  const MUTE_KEY = "matchAlertsOff";
  const supported = typeof Notification === "function";

  function isMuted() {
    try { return localStorage.getItem(MUTE_KEY) === "1"; } catch (e) { return false; }
  }
  function setMuted(v) {
    try {
      if (v) localStorage.setItem(MUTE_KEY, "1");
      else localStorage.removeItem(MUTE_KEY);
    } catch (e) {}
  }

  function paint() {
    if (!supported) {
      status.textContent = "Not supported by this browser.";
      btn.textContent = "Unavailable";
      btn.disabled = true;
      return;
    }
    btn.disabled = false;
    const perm = Notification.permission;
    if (perm === "denied") {
      status.textContent = "Blocked by the browser — enable Notifications for this site in your browser settings.";
      btn.textContent = "Blocked";
      btn.disabled = true;
      return;
    }
    if (perm === "default") {
      status.textContent = "Off — system notifications haven't been allowed yet.";
      btn.textContent = "Turn on";
      return;
    }
    // granted
    if (isMuted()) {
      status.textContent = "Muted on this device. Permission is granted, but alerts are off.";
      btn.textContent = "Turn on";
    } else {
      status.textContent = "On — you'll get a system notification when a match goes LIVE in any room you've joined.";
      btn.textContent = "Turn off";
    }
  }

  btn.addEventListener("click", () => {
    if (!supported) return;
    const perm = Notification.permission;
    if (perm === "denied") return; // can't change from here
    if (perm === "default") {
      try {
        const result = Notification.requestPermission();
        const handle = (p) => { if (p === "granted") setMuted(false); paint(); };
        if (result && typeof result.then === "function") result.then(handle);
        else if (typeof result === "string") handle(result);
      } catch (e) { paint(); }
      return;
    }
    // granted — toggle the per-device mute.
    setMuted(!isMuted());
    paint();
  });

  paint();
})();

// ===== Settings → Tournament Pop-ups toggle =====
// The in-app cards a tournament shows: "Match started" / "You're up!", the
// win/lose result and a player's deck change. Per device, in
// localStorage.tournamentToastsOff ("1" = off). Match Alerts (above) is the
// separate switch for system notifications.
(function initTournamentToastSetting() {
  const btn = document.getElementById("tournament-toast-btn");
  const status = document.getElementById("tournament-toast-status");
  if (!btn || !status) return; // not the settings page
  const KEY = "tournamentToastsOff";
  const isOff = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  function paint() {
    if (isOff()) {
      status.textContent = "Off — no pop-ups on this device when a match starts, finishes or a player changes deck.";
      btn.textContent = "Turn on";
    } else {
      status.textContent = "On — a pop-up shows when a match starts, when your match finishes, and when a player changes deck.";
      btn.textContent = "Turn off";
    }
  }
  btn.addEventListener("click", () => {
    try {
      if (isOff()) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "1");
    } catch (e) {}
    paint();
  });
  paint();
})();

// ===== Settings → Auto Scoreboard toggle =====
// On (default): turning the phone sideways opens the scoreboard. Off: it
// opens only from More → Scoreboard (or a match's Score Match). Per device,
// localStorage.scoreboardAutoRotate ("off" = off), read by js/scoreboard.js.
(function initScoreboardAutoSetting() {
  const btn = document.getElementById("scoreboard-auto-btn");
  const status = document.getElementById("scoreboard-auto-status");
  if (!btn || !status) return; // not the settings page
  const KEY = "scoreboardAutoRotate";
  const isOff = () => { try { return localStorage.getItem(KEY) === "off"; } catch (e) { return false; } };
  function paint() {
    if (isOff()) {
      status.textContent = "Off — open the scoreboard from More → Scoreboard. Turning the phone sideways does nothing.";
      btn.textContent = "Turn on";
    } else {
      status.textContent = "On — turn the phone sideways to open the scoreboard, or use More → Scoreboard.";
      btn.textContent = "Turn off";
    }
  }
  btn.addEventListener("click", () => {
    try {
      if (isOff()) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "off");
    } catch (e) {}
    paint();
  });
  paint();
})();

  // ===== Account page (sign in/out + profile: username & photo) =====
  // The Account tab is its own page (/account/); this wires it. settings.js
  // loads on every page, so on non-account pages the elements are absent and
  // this whole block no-ops.
  (function initAccountPage() {
    const signedOut = document.getElementById("account-signedout");
    const signedIn = document.getElementById("account-signedin");
    if (!signedOut && !signedIn) return;
    const signInBtn = document.getElementById("account-signin-btn");
    const signOutBtn = document.getElementById("account-signout-btn");
    const avatar = document.getElementById("account-profile-avatar");
    const nameInput = document.getElementById("account-profile-username");
    const bioInput = document.getElementById("account-bio");
    const emailEl = document.getElementById("account-email");
    const tagsEl = document.getElementById("account-tags");
    const winRateEl = document.getElementById("account-win-rate");
    const standingEl = document.getElementById("account-standing");
    const starredWrap = document.getElementById("account-starred");
    const starredEl = document.getElementById("account-starred-deck");
    const saveBtn = document.getElementById("account-save-btn");
    const fileInput = document.getElementById("account-profile-file");
    const banner = document.getElementById("account-banner");
    const bannerFile = document.getElementById("account-banner-file");
    const statusEl = document.getElementById("account-status");
    const framePicker = document.getElementById("account-frame-picker");

    // ----- Avatar frame -----
    // "" = Auto (first ring the tags unlock), "none" = no ring, or a slug.
    // Saved with the profile to the public profile, so every device shows it.
    let pendingFrame = "";
    const FRAME_LABELS = { sorcerer: "Sorcerer", deepsea: "Deep Sea", valkyrie: "Valkyrie", developer: "Developer" };
    const paintAvatarFrame = () => {
      if (!avatar || !window.AvatarFrame) return;
      const tags = (lastFilledProfile && lastFilledProfile.tags) || [];
      window.AvatarFrame.apply(avatar, window.AvatarFrame.slug({ frame: pendingFrame, tags }));
    };
    const renderFramePicker = () => {
      if (!framePicker) return;
      const AF = window.AvatarFrame;
      const tags = (lastFilledProfile && lastFilledProfile.tags) || [];
      const unlocked = AF ? AF.unlocked(tags) : [];
      // Nothing unlocked, and no leftover pick: no picker at all.
      if (!unlocked.length) { framePicker.innerHTML = ""; framePicker.classList.add("hidden"); return; }
      if (pendingFrame && pendingFrame !== "none" && unlocked.indexOf(pendingFrame) < 0) pendingFrame = "";
      const opts = [["", "Auto"], ["none", "None"]].concat(unlocked.map(k => [k, FRAME_LABELS[k] || k]));
      framePicker.innerHTML =
        '<span class="afp-label">Avatar frame</span>' +
        '<div class="afp-opts">' + opts.map(([val, label]) => {
          const sw = val && val !== "none" ? val : (val === "none" ? "none" : "auto");
          const on = pendingFrame === val;
          return '<button type="button" class="afp-opt' + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + on + '" data-frame="' + val + '">' +
            '<span class="afp-swatch afp-swatch-' + sw + '"></span>' + label + '</button>';
        }).join("") + '</div>';
      framePicker.classList.remove("hidden");
    };
    if (framePicker) framePicker.addEventListener("click", (e) => {
      const btn = e.target.closest(".afp-opt");
      if (!btn) return;
      pendingFrame = btn.getAttribute("data-frame") || "";
      renderFramePicker();
      paintAvatarFrame();
    });

    // Neutral person-silhouette placeholder shown until a photo is set,
    // and a plain dark strip shown until a banner is set.
    const PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%2321262d'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%23484f58'/%3E%3Cpath d='M11 57c0-12 10-20 21-20s21 8 21 20z' fill='%23484f58'/%3E%3C/svg%3E";
    const BANNER_PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 110'%3E%3Crect width='400' height='110' fill='%2321262d'/%3E%3C/svg%3E";

    // Battle Royale keys its players by uid, not by username, and the
    // uid only arrives with the auth user. fill() runs off the profile.
    let accountUid = "";

    let pendingPhoto = "";
    let pendingBanner = "";
    // CSS object-position strings — what part of the uploaded image stays
    // in the visible crop. "" = use the default (centered).
    let pendingPhotoPos = "";
    let pendingBannerPos = "";

    // ----- View / edit mode -----
    // The profile is view-only; "Edit profile" opens the edit page at
    // #edit (so the phone's back button returns to the view). Photo and
    // banner taps, the username and the bio only work while editing.
    const bioView = document.getElementById("account-bio-view");
    const bioField = document.getElementById("account-bio-field");
    const legendEl = document.getElementById("account-legend");
    const cancelEditBtn = document.getElementById("account-cancel-edit-btn");
    const isEditing = () => !!(signedIn && signedIn.classList.contains("is-editing"));
    function paintBioView() {
      const text = (bioInput && bioInput.value || "").trim();
      if (bioView) bioView.textContent = text;
      if (bioField) bioField.classList.toggle("is-empty", !text);
    }
    function applyEditMode() {
      const editing = location.hash === "#edit";
      if (signedIn) signedIn.classList.toggle("is-editing", editing);
      if (nameInput) nameInput.readOnly = !editing;
      if (legendEl) legendEl.textContent = editing ? "Edit profile" : "Profile";
      if (!editing) {
        // Leaving without saving drops unsaved changes.
        if (lastFilledProfile) fill(lastFilledProfile);
        nameInput?.blur();
      }
      setStatus("", "");
      if (editing) window.scrollTo(0, 0);
    }
    function leaveEdit() {
      if (location.hash !== "#edit") return;
      // Came here from the view: step back so the history stays clean.
      if (history.state && history.state.accountEdit) history.back();
      else { history.replaceState(null, "", location.pathname + location.search); applyEditMode(); }
    }
    document.getElementById("account-edit-btn")?.addEventListener("click", (e) => {
      e.preventDefault();
      history.pushState({ accountEdit: true }, "", "#edit");
      applyEditMode();
    });
    cancelEditBtn?.addEventListener("click", leaveEdit);
    window.addEventListener("hashchange", applyEditMode);
    window.addEventListener("popstate", applyEditMode);
    // In view mode the photo and banner aren't buttons: swallow the tap
    // before it reaches the change-photo handlers.
    signedIn?.querySelector(".account-card-cover")?.addEventListener("click", (e) => {
      if (!isEditing()) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    const setStatus = (msg, kind) => {
      if (!statusEl) return;
      statusEl.textContent = msg || "";
      statusEl.classList.remove("is-ok", "is-err", "is-pending");
      if (kind) statusEl.classList.add(`is-${kind}`);
    };

    // Render the tag badges for `profile`, led by the live medal tag
    // (Gold/Silver/Bronze Player) when the account currently sits in the
    // ranking's top 3. Split out of fill() so it can re-run on its own
    // when the medal cache loads — without touching pending photo edits.
    const renderAccountTags = (profile) => {
      if (!tagsEl) return;
      const tags = ((profile && profile.tags) || []).slice();
      const medal = (typeof window.medalTagForName === "function")
        ? window.medalTagForName((profile && profile.username) || "")
        : "";
      const allTags = medal ? [medal].concat(tags) : tags;
      tagsEl.textContent = "";
      allTags.forEach(t => {
        const s = document.createElement("span");
        // Colour the badge by tag family. Shared with the sidebar profile
        // card via auth.js, so both stay the same colour as tags are added.
        const variant = window.profileTagBadgeClass ? window.profileTagBadgeClass(t) : "";
        s.className = "account-tag" + variant;
        s.textContent = window.profileTagLabel ? window.profileTagLabel(t) : t;
        tagsEl.appendChild(s);
      });
      tagsEl.classList.toggle("hidden", !allTags.length);
    };

    // The last profile shown — lets the medal-cache event re-render just
    // the tag row (see the rankingmedalschange listener below).
    let lastFilledProfile = null;

    const fill = (profile) => {
      lastFilledProfile = profile || {};
      pendingPhoto = (profile && profile.photo) || "";
      pendingBanner = (profile && profile.banner) || "";
      pendingPhotoPos = (profile && profile.photoPos) || "";
      pendingBannerPos = (profile && profile.bannerPos) || "";
      if (nameInput) nameInput.value = (profile && profile.username) || "";
      if (bioInput) bioInput.value = (profile && profile.bio) || "";
      paintBioView();
      renderAccountTags(lastFilledProfile);
      pendingFrame = (profile && typeof profile.frame === "string") ? profile.frame : "";
      renderFramePicker();
      if (avatar) {
        avatar.src = pendingPhoto || PLACEHOLDER;
        paintAvatarFrame();
        avatar.style.objectPosition = pendingPhotoPos || "50% 50%";
      }
      if (banner) {
        banner.src = pendingBanner || BANNER_PLACEHOLDER;
        banner.style.objectPosition = pendingBannerPos || "50% 50%";
      }
      loadAccountWinRate(profile && profile.username);
      loadAccountStanding(profile && profile.username);
      loadAccountRecord(profile && profile.username);
      loadAccountStarredDeck(profile && profile.username);
    };

    // Public win-rate counter, fetched from /winRates/{usernameKey}. Hidden
    // entirely when there's no record (new user, never scored). Mirrors the
    // display logic in showProfileByUsername so the same person sees the
    // same numbers here and on their popup card.
    const loadAccountWinRate = (username) => {
      if (!winRateEl) return;
      winRateEl.textContent = "";
      winRateEl.classList.add("hidden");
      if (!username) return;
      const fb = (typeof firebase !== "undefined" && firebase.database) ? firebase.database() : null;
      if (!fb) return;
      const key = String(username)
        .trim()
        .toLowerCase()
        .replace(/[.#$/\[\]]/g, "_");
      if (!key) return;
      fb.ref("winRates/" + key).once("value").then(snap => {
        const v = snap.val();
        const wins = (v && v.wins) || 0;
        const losses = (v && v.losses) || 0;
        const ties = (v && v.ties) || 0;
        const total = wins + losses + ties;
        if (total === 0) return; // no data → leave hidden
        const pct = Math.round((wins / total) * 100);
        const tieBit = ties > 0 ? ` · ${ties}T` : "";
        // The Battle Royale tier is derived from exactly these numbers, so it
        // belongs on the same line rather than being something you have to open
        // another tab to find out.
        const chip = (typeof window.brTierChipHtml === "function")
          ? window.brTierChipHtml(v) : "";
        winRateEl.innerHTML =
          `Win rate ${pct}% — ${wins}W / ${losses}L${tieBit}` + (chip ? " " + chip : "");
        winRateEl.classList.remove("hidden");
      }).catch(() => { /* read failed → leave hidden */ });
    };

    // Tournament record from the archives (js/player-stats.js): how many
    // tournaments, the best finish, and the last five scored matches. The
    // win rate itself stays on the line above, from the official counter.
    const recordEl = document.getElementById("account-record");
    let recordFor = "";
    const loadAccountRecord = (username) => {
      if (!recordEl || !window.PlayerStats || !username || !accountUid) {
        if (recordEl) recordEl.classList.add("hidden");
        return;
      }
      const forKey = accountUid + "|" + username;
      recordFor = forKey;
      window.PlayerStats.load(accountUid, username).then(s => {
        if (recordFor !== forKey) return;
        if (!s.tournaments) { recordEl.classList.add("hidden"); return; }
        const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c =>
          ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
        const day = d => {
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
          return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
        };
        const stat = (v, label) => `<div class="account-record-stat"><b>${esc(v)}</b><span>${esc(label)}</span></div>`;
        const matches = s.recent.map(m => `
          <li class="account-match${m.won ? " is-win" : " is-loss"}">
            <span class="account-match-result" aria-label="${m.won ? "Win" : "Loss"}">${m.won ? "W" : "L"}</span>
            <span class="account-match-main">
              <span class="account-match-opp">vs ${esc(m.opponent || "—")}</span>
              <span class="account-match-where">${esc(m.event)} · ${esc(m.round)}${day(m.day) ? " · " + esc(day(m.day)) : ""}</span>
            </span>
            <span class="account-match-score">${m.my}–${m.their}</span>
          </li>`).join("");
        recordEl.innerHTML = `
          <span class="account-starred-label">Tournament record</span>
          <div class="account-record-stats">
            ${stat(s.tournaments, s.tournaments === 1 ? "Tournament" : "Tournaments")}
            ${stat(window.PlayerStats.placeLabel(s.best), "Best finish")}
            ${stat(s.wins + "–" + s.losses, "Won–lost")}
          </div>
          ${matches ? `<span class="account-starred-label">Recent matches</span><ul class="account-matches">${matches}</ul>` : ""}`;
        recordEl.classList.remove("hidden");
      }).catch(() => recordEl.classList.add("hidden"));
    };

    // Where this account stands, and what it has collected.
    //
    // Two separate scores that are easy to confuse, so they are labelled
    // rather than left as bare numbers: the ranking is tournament points
    // across the circuit, Battle Royale points are a separate balance
    // that only moves on a wager.
    const loadAccountStanding = (username) => {
      if (!standingEl) return;
      const bits = [];

      // A number big enough to read at a glance, with the context that
      // makes sense of it underneath — "#6" alone says nothing about
      // whether that is out of eight or eighty.
      const stat = (value, label, cls) =>
        `<span class="account-stat${cls ? " " + cls : ""}">` +
        `<span class="account-stat-value">${value}</span>` +
        `<span class="account-stat-label">${label}</span></span>`;

      const pos = (typeof window.rankingPositionForName === "function")
        ? window.rankingPositionForName(username) : null;
      if (pos) {
        bits.push(stat(`#${pos.place}`,
          `of ${pos.total} in Ranking \u00b7 ${pos.points} pt${pos.points === 1 ? "" : "s"}`));
      }

      const paint = () => {
        standingEl.innerHTML = bits.join("");
        standingEl.classList.toggle("hidden", !bits.length);
      };
      paint();

      // Battle Royale points, read straight off the public player record.
      const fb = (typeof firebase !== "undefined" && firebase.database) ? firebase.database() : null;
      if (!fb || !accountUid) return;
      fb.ref("battleRoyale/players/" + accountUid + "/points").once("value").then(snap => {
        const v = snap.val();
        if (typeof v !== "number") return;        // never played; nothing to show
        bits.push(stat(String(v), `Battle Royale point${v === 1 ? "" : "s"}`, "account-stat-br"));
        paint();
      }).catch(() => {});
    };

    // The deck pinned on the Deck tab. It is already mirrored to the
    // public profile so a host can pull it into a tournament; this is
    // the same copy, shown to the person who pinned it.
    const loadAccountStarredDeck = (username) => {
      if (!starredWrap || !starredEl) return;
      starredEl.innerHTML = "";
      starredWrap.classList.add("hidden");
      if (!username) return;
      if (typeof window.fetchStarredDeckForName !== "function") return;
      if (typeof window.deckSummaryThumbsHtml !== "function") return;
      window.fetchStarredDeckForName(username).then(deck => {
        if (!deck) return;                        // nothing pinned
        const html = window.deckSummaryThumbsHtml(deck, true);
        if (!html) return;
        starredEl.innerHTML = html;
        starredWrap.classList.remove("hidden");
      }).catch(() => {});
    };

    // The ranking loads after the profile does, so the standing has to be
    // repainted when it lands — the same event the tag row listens to.
    window.addEventListener("rankingmedalschange", () => {
      if (lastFilledProfile) loadAccountStanding(lastFilledProfile.username);
    });

    // The medal cache loads / changes asynchronously — refresh only the
    // tag row so a freshly-known medal appears without wiping a photo the
    // user may have picked but not yet saved.
    window.addEventListener("rankingmedalschange", () => {
      if (lastFilledProfile) renderAccountTags(lastFilledProfile);
    });

    // Whether the saved sign-in has been checked yet. Until it has, "no
    // user" only means "not known yet" — showing the guest welcome then made
    // it flash up for signed-in players on every visit. Set by the auth
    // listeners below (and by the polling backstop when they never fire).
    let accountAuthKnown = false;

    // Toggle the signed-in / signed-out panes and load the profile.
    const render = (user) => {
      try { console.info("[account] render called with user:", !!user, user && user.email); } catch (e) {}
      document.getElementById("account-legend")?.classList.toggle("hidden", !user);
      if (user) {
        accountUid = user.uid || "";
        signedOut?.classList.add("hidden");
        signedIn?.classList.remove("hidden");
        if (emailEl) emailEl.textContent = user.email || "";
        setStatus("");
        if (typeof window.loadUserProfile === "function") {
          window.loadUserProfile().then(p => fill(p || {}));
        } else {
          fill({});
        }
      } else {
        accountUid = "";
        signedIn?.classList.add("hidden");
        // Show the guest welcome only once we know there is no account.
        signedOut?.classList.toggle("hidden", !accountAuthKnown);
      }
    };
    // An anonymous sign-in (left by joining a tournament as a guest) is not
    // an account: show the guest welcome.
    // Guest preview (Guest Tester Mode) shows the guest welcome too.
    const renderFromAuth = (user) => {
      accountAuthKnown = true;
      const preview = typeof window.isGuestPreview === "function" && window.isGuestPreview();
      render(!preview && user && !user.isAnonymous ? user : null);
    };

    // Resolve the current user from whichever source is ready. onAuthChange
    // can miss its first callback on bfcache restore or when auth.js hasn't
    // attached its listener yet; falling through to firebase.auth() directly
    // covers that gap so the signed-in view doesn't get stuck behind the
    // sign-in pane on a returning session.
    const resolveCurrentUser = () => {
      try {
        if (typeof window.getCurrentUser === "function") {
          const u = window.getCurrentUser();
          if (u) return u;
        }
        if (typeof firebase !== "undefined" && firebase.auth) {
          return (typeof window.isGuestPreview === "function" && window.isGuestPreview()) ? null : (firebase.auth().currentUser || null);
        }
      } catch (e) {}
      return null;
    };

    if (typeof window.onAuthChange === "function") {
      try { console.info("[account] registering onAuthChange"); } catch (e) {}
      window.onAuthChange(renderFromAuth);
    }
    if (typeof firebase !== "undefined" && firebase.auth) {
      try {
        firebase.auth().onAuthStateChanged(renderFromAuth);
        console.info("[account] registered firebase.auth().onAuthStateChanged");
      } catch (e) {}
    }
    // Synchronous render with whatever auth state is already known. Then
    // poll for up to ~4 seconds in case the auth listeners never fire (we
    // have seen this on disk-cache restores). Once we see a user, render
    // and stop polling.
    const initialRaw = resolveCurrentUser();
    const initial = initialRaw && !initialRaw.isAnonymous ? initialRaw : null;
    try { console.info("[account] initial resolveCurrentUser:", !!initial); } catch (e) {}
    render(initial);
    if (!initial) {
      let tries = 0;
      const poll = setInterval(() => {
        tries++;
        const u = resolveCurrentUser();
        if (u && !u.isAnonymous) {
          try { console.info("[account] poll resolved user after", tries, "tries"); } catch (e) {}
          clearInterval(poll);
          render(u);
        } else if (tries >= 20) {
          clearInterval(poll);
          // Listeners never answered: treat it as signed out.
          if (!accountAuthKnown) renderFromAuth(null);
        }
      }, 200);
    }

    // Create account and Login are separate buttons on the guest welcome, so
    // each opens its own form without the switch link between them.
    signInBtn?.addEventListener("click", () => {
      if (typeof window.showSignInPopup === "function") window.showSignInPopup({ fixedMode: true }).catch(() => {});
    });
    // "Learn more about Beyblade": a beginner's guide in a popup, one slide
    // per section. Arrows, dots, swipe and the arrow keys move between them;
    // after 5 seconds with no interaction it steps on by itself (looping
    // back to the first). Any touch restarts that 5-second wait. Got it, a
    // tap outside the card, or Esc closes it.
    (function wireLearnPopup() {
      const learnBtn = document.getElementById("account-learn-btn");
      const pop = document.getElementById("learn-popup");
      if (!learnBtn || !pop) return;
      const track = pop.querySelector(".learn-track");
      const slides = Array.from(pop.querySelectorAll(".learn-slide"));
      const dots = Array.from(pop.querySelectorAll(".learn-dot"));
      const IDLE_MS = 5000;
      const carousel = pop.querySelector(".learn-carousel");
      let index = 0;
      let idleTimer = null;

      const isOpen = () => !pop.classList.contains("hidden");
      function show(i) {
        if (!slides.length) return;
        index = (i + slides.length) % slides.length;
        if (track) track.style.transform = "translateX(" + (-100 * index) + "%)";
        slides.forEach((sl, n) => sl.setAttribute("aria-hidden", n === index ? "false" : "true"));
        dots.forEach((d, n) => {
          d.classList.toggle("is-active", n === index);
          d.setAttribute("aria-current", n === index ? "true" : "false");
        });
        // The window takes the active slide's own height (animated in CSS),
        // so a short section leaves no empty gap under it.
        if (carousel && slides[index]) carousel.style.height = (slides[index].offsetHeight + 2) + "px"; // + the 2px top padding
      }
      function restartIdle() {
        clearTimeout(idleTimer);
        // The active dot fills over the idle wait; restart its fill too.
        dots.forEach(d => d.classList.remove("is-timing"));
        if (!isOpen()) return;
        const active = dots[index];
        if (active) { void active.offsetWidth; active.classList.add("is-timing"); }
        idleTimer = setTimeout(() => { show(index + 1); restartIdle(); }, IDLE_MS);
      }
      function go(i) { show(i); restartIdle(); }

      function open() {
        pop.classList.remove("hidden");
        show(0);
        restartIdle();
        // Focus for keyboard users without scrolling the guide down.
        document.getElementById("learn-close")?.focus({ preventScroll: true });
      }
      function close() {
        clearTimeout(idleTimer);
        pop.classList.add("hidden");
        learnBtn.focus();
      }

      learnBtn.addEventListener("click", open);
      // Text rewraps on resize / rotation; re-fit the window to the slide.
      window.addEventListener("resize", () => { if (isOpen()) show(index); });
      document.getElementById("learn-close")?.addEventListener("click", close);
      document.getElementById("learn-prev")?.addEventListener("click", () => go(index - 1));
      document.getElementById("learn-next")?.addEventListener("click", () => go(index + 1));
      dots.forEach((d, n) => d.addEventListener("click", () => go(n)));
      pop.addEventListener("click", e => { if (e.target === pop) close(); });

      // Reading counts as activity too: touching or scrolling the card resets
      // the idle wait, so a slide never moves while someone is on it.
      ["pointerdown", "wheel", "scroll"].forEach(ev =>
        pop.addEventListener(ev, restartIdle, { passive: true, capture: true }));

      // Swipe left / right on the slides.
      let startX = null, startY = null;
      carousel?.addEventListener("touchstart", e => {
        startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      }, { passive: true });
      carousel?.addEventListener("touchend", e => {
        if (startX == null) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        startX = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
      }, { passive: true });

      document.addEventListener("keydown", e => {
        if (!isOpen()) return;
        if (e.key === "Escape") close();
        else if (e.key === "ArrowRight") go(index + 1);
        else if (e.key === "ArrowLeft") go(index - 1);
      });
    })();
    document.getElementById("account-signup-btn")?.addEventListener("click", () => {
      if (typeof window.showSignInPopup === "function") window.showSignInPopup({ mode: "signup", fixedMode: true }).catch(() => {});
    });
    signOutBtn?.addEventListener("click", () => {
      if (typeof window.signOutCurrentUser !== "function") return;
      if (!confirm("Sign out of this account?")) return;
      window.signOutCurrentUser().catch(e => alert("Sign out failed: " + (e?.message || e)));
    });

    // Downscale a picked image to a small JPEG data-URL so the profile
    // record stays tiny enough to live in the Realtime Database.
    const downscale = (file, maxSize) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Couldn't read that file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("That file isn't a readable image."));
        img.onload = () => {
          // iOS Safari can fire `load` before the bitmap is fully decoded,
          // so drawImage() ends up painting blank. Wait for decode() first.
          const finish = () => {
            const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
          };
          if (img.decode) img.decode().then(finish, finish);
          else finish();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    // Image crop editor — opens after a fresh upload so the user can pan
    // AND zoom to pick the visible crop. The image lives in an absolutely
    // positioned <img> inside an overflow:hidden frame; drag updates its
    // top/left, the slider / wheel / pinch updates its scale. zoom = 1 is
    // "cover" — the smaller dimension exactly fills the frame; max zoom
    // 4 is a tight crop. On Apply the visible region is drawn to a canvas
    // and the cropped data URL is the new image — so the display path
    // stays a plain object-fit:cover <img> with no extra transforms.
    const openImageCropEditor = (opts) => {
      const { src, kind, onSave } = opts;
      document.getElementById("image-pos-editor")?.remove();
      const isPhoto = kind === "photo";
      // Smaller editor frames + non-scrolling card so the whole popup fits
      // on a phone-portrait viewport without the popup-card's own scroll
      // kicking in. Banner keeps its 3:1 display aspect at a more modest
      // 280×93; photo at 180×180.
      const frameW = isPhoto ? 180 : 280;
      const frameH = isPhoto ? 180 : 93;
      // Output dims of the baked crop. Photo stays square at 256; banner
      // matches the editor frame's 3:1 aspect at 1024-wide.
      const outputW = isPhoto ? 256 : 1024;
      const outputH = isPhoto ? 256 : Math.round(outputW * frameH / frameW);
      const frameCss = isPhoto
        ? `width:${frameW}px;height:${frameH}px;border-radius:50%;`
        : `width:${frameW}px;height:${frameH}px;border-radius:8px;`;

      const overlay = document.createElement("div");
      overlay.id = "image-pos-editor";
      overlay.className = "popup-overlay";
      overlay.innerHTML = `
        <div class="popup-card" style="overflow:hidden;max-height:none;">
          <h2 class="popup-title">${isPhoto ? "Adjust photo" : "Adjust banner"}</h2>
          <p class="popup-text">Drag to pan, scroll / pinch / use the slider to zoom.</p>
          <div class="image-pos-frame" style="${frameCss}margin:10px auto;overflow:hidden;background:#0d1117;position:relative;cursor:grab;touch-action:none;user-select:none;">
            <img class="image-pos-img" src="${src}" alt="" draggable="false" style="position:absolute;left:0;top:0;pointer-events:none;max-width:none;max-height:none;">
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin:8px 4px 0;">
            <span style="font-size:0.78rem;opacity:.7;">Zoom</span>
            <input type="range" class="image-pos-zoom" min="100" max="400" value="100" step="1" style="flex:1;">
          </div>
          <div class="popup-actions">
            <button type="button" class="btn" data-act="save">Apply</button>
            <button type="button" class="btn popup-cancel" data-act="cancel">Cancel</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const frame = overlay.querySelector(".image-pos-frame");
      const imgEl = overlay.querySelector(".image-pos-img");
      const zoomSlider = overlay.querySelector(".image-pos-zoom");

      // Source image loaded into a hidden <img> too, so we can read
      // naturalWidth/Height before painting (avoids a layout-jump).
      const srcImg = new Image();
      // Same-origin data URLs don't need crossOrigin, but it's harmless.
      srcImg.src = src;

      // Geometry — zoom is multiplicative on baseScale (cover). offsetX/Y
      // is the image element's left/top inside the frame, clamped so the
      // image always covers the frame (no empty space).
      let baseScale = 1;
      let zoom = 1;
      let offsetX = 0, offsetY = 0;

      const clamp = () => {
        const w = srcImg.naturalWidth * baseScale * zoom;
        const h = srcImg.naturalHeight * baseScale * zoom;
        if (w <= frameW) offsetX = (frameW - w) / 2;
        else offsetX = Math.min(0, Math.max(frameW - w, offsetX));
        if (h <= frameH) offsetY = (frameH - h) / 2;
        else offsetY = Math.min(0, Math.max(frameH - h, offsetY));
      };

      const apply = () => {
        clamp();
        const w = srcImg.naturalWidth * baseScale * zoom;
        const h = srcImg.naturalHeight * baseScale * zoom;
        imgEl.style.width = w + "px";
        imgEl.style.height = h + "px";
        imgEl.style.left = offsetX + "px";
        imgEl.style.top = offsetY + "px";
      };

      const initOnLoad = () => {
        baseScale = Math.max(frameW / srcImg.naturalWidth, frameH / srcImg.naturalHeight);
        zoom = 1;
        const w = srcImg.naturalWidth * baseScale * zoom;
        const h = srcImg.naturalHeight * baseScale * zoom;
        offsetX = (frameW - w) / 2;
        offsetY = (frameH - h) / 2;
        apply();
      };
      if (srcImg.complete && srcImg.naturalWidth) initOnLoad();
      else srcImg.addEventListener("load", initOnLoad, { once: true });

      // ---- Pan (single-finger / mouse drag) ----
      let dragging = false, startPX = 0, startPY = 0, startOX = 0, startOY = 0;
      const onDown = (e) => {
        if (pointers.size >= 2) return; // pinch path owns this gesture
        dragging = true;
        startPX = e.clientX; startPY = e.clientY;
        startOX = offsetX; startOY = offsetY;
        frame.style.cursor = "grabbing";
        frame.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e) => {
        if (!dragging || pointers.size >= 2) return;
        offsetX = startOX + (e.clientX - startPX);
        offsetY = startOY + (e.clientY - startPY);
        apply();
      };
      const onUp = () => { dragging = false; frame.style.cursor = "grab"; };

      // ---- Pinch zoom (two-finger) ----
      const pointers = new Map();
      let pinchStartDist = 0;
      let pinchStartZoom = 1;
      const pinchDist = () => {
        const pts = Array.from(pointers.values());
        if (pts.length < 2) return 0;
        const dx = pts[0].x - pts[1].x;
        const dy = pts[0].y - pts[1].y;
        return Math.hypot(dx, dy);
      };

      frame.addEventListener("pointerdown", (e) => {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) onDown(e);
        else if (pointers.size === 2) {
          dragging = false;
          pinchStartDist = pinchDist();
          pinchStartZoom = zoom;
        }
      });
      frame.addEventListener("pointermove", (e) => {
        if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2 && pinchStartDist > 0) {
          const ratio = pinchDist() / pinchStartDist;
          zoom = Math.max(1, Math.min(4, pinchStartZoom * ratio));
          zoomSlider.value = Math.round(zoom * 100);
          apply();
        } else {
          onMove(e);
        }
      });
      const releasePointer = (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchStartDist = 0;
        if (pointers.size === 0) onUp();
      };
      frame.addEventListener("pointerup", releasePointer);
      frame.addEventListener("pointercancel", releasePointer);
      frame.addEventListener("pointerleave", releasePointer);

      // ---- Wheel zoom (centered on cursor) ----
      frame.addEventListener("wheel", (e) => {
        e.preventDefault();
        const rect = frame.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const factor = Math.exp(-e.deltaY * 0.002); // gentle exponential
        const oldZoom = zoom;
        zoom = Math.max(1, Math.min(4, zoom * factor));
        // Keep the cursor's source-image point fixed under the cursor.
        const imgPxX = (cx - offsetX) / oldZoom;
        const imgPxY = (cy - offsetY) / oldZoom;
        offsetX = cx - imgPxX * zoom;
        offsetY = cy - imgPxY * zoom;
        zoomSlider.value = Math.round(zoom * 100);
        apply();
      }, { passive: false });

      // ---- Slider zoom (centered on frame middle) ----
      zoomSlider.addEventListener("input", () => {
        const newZoom = Math.max(1, Math.min(4, Number(zoomSlider.value) / 100));
        const cx = frameW / 2, cy = frameH / 2;
        const imgPxX = (cx - offsetX) / zoom;
        const imgPxY = (cy - offsetY) / zoom;
        zoom = newZoom;
        offsetX = cx - imgPxX * zoom;
        offsetY = cy - imgPxY * zoom;
        apply();
      });

      const close = () => overlay.remove();
      overlay.querySelector('[data-act="cancel"]').onclick = close;
      overlay.querySelector('[data-act="save"]').onclick = () => {
        if (!srcImg.naturalWidth) { close(); return; }
        clamp();
        // Source rect in image-pixel coords for the visible frame region.
        // Each frame pixel maps to (1 / (baseScale * zoom)) image pixels.
        const ratio = 1 / (baseScale * zoom);
        const sx = (0 - offsetX) * ratio;
        const sy = (0 - offsetY) * ratio;
        const sw = frameW * ratio;
        const sh = frameH * ratio;
        const canvas = document.createElement("canvas");
        canvas.width = outputW;
        canvas.height = outputH;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, outputW, outputH);
        const baked = canvas.toDataURL("image/jpeg", 0.85);
        close();
        onSave?.(baked);
      };

      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(); document.removeEventListener("keydown", onKey); }
      };
      document.addEventListener("keydown", onKey);
    };

    // Tap the avatar / banner image itself to change it.
    avatar?.addEventListener("click", () => fileInput?.click());

    // GIFs bypass the canvas pipeline — drawing one to a canvas always
    // flattens it to a single still frame, killing the animation. We
    // store the original bytes as a data URL and skip the crop editor
    // (re-encoding an animated GIF needs a heavy library; not worth it
    // for avatars). Size caps match the Firebase .validate caps for
    // the photo / banner fields — bump both ends together if changing.
    const PHOTO_GIF_MAX_CHARS = 500000;   // ~375 KB raw
    const BANNER_GIF_MAX_CHARS = 1000000; // ~750 KB raw
    const isGifFile = (file) => !!file && (file.type === "image/gif" || /\.gif$/i.test(file.name));
    const readDataUrl = (file) => new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = () => reject(new Error("Couldn't read that file."));
      r.onload = () => resolve(r.result);
      r.readAsDataURL(file);
    });
    // Friendly "your file is X KB, max is Y KB" message instead of a
    // bare "too large" hint, so the user knows exactly how much to trim.
    const formatGifSizeError = (dataUrlLen, capChars, label) => {
      const haveKB = Math.round(dataUrlLen * 0.75 / 1024); // base64 ≈ 1.33× raw
      const capKB = Math.round(capChars * 0.75 / 1024);
      return `${label} is ~${haveKB} KB — max is ~${capKB} KB. Try a smaller / more optimised GIF (fewer frames, smaller dimensions, or higher compression).`;
    };

    // GIFs skip the canvas-baked crop editor (the bake would freeze the
    // animation). Show a simple preview popup so the user has the same
    // visual "is this what I picked?" confirmation step the JPEG path
    // gets via the crop editor. The GIF is sized to the same frame
    // shape used by the crop editor (circle for photo, 3:1 for banner)
    // and plays live inside the frame.
    const openGifPreviewPopup = (opts) => {
      const { src, kind, sizeKB, onConfirm } = opts;
      document.getElementById("image-pos-editor")?.remove();
      const isPhoto = kind === "photo";
      const frameW = isPhoto ? 180 : 280;
      const frameH = isPhoto ? 180 : 93;
      const frameCss = isPhoto
        ? `width:${frameW}px;height:${frameH}px;border-radius:50%;`
        : `width:${frameW}px;height:${frameH}px;border-radius:8px;`;
      const overlay = document.createElement("div");
      overlay.id = "image-pos-editor";
      overlay.className = "popup-overlay";
      overlay.innerHTML = `
        <div class="popup-card" style="overflow:hidden;max-height:none;">
          <h2 class="popup-title">${isPhoto ? "Animated photo" : "Animated banner"}</h2>
          <p class="popup-text">GIFs skip the crop / zoom editor — animation would be lost. The full image is saved as-is.</p>
          <div class="image-pos-frame" style="${frameCss}margin:10px auto;overflow:hidden;background:#0d1117;position:relative;">
            <img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 50%;pointer-events:none;">
          </div>
          <p class="popup-text" style="font-size:0.78rem; margin-top:6px; text-align:center; opacity:.75;">~${sizeKB} KB</p>
          <div class="popup-actions">
            <button type="button" class="btn" data-act="use">Use this</button>
            <button type="button" class="btn popup-cancel" data-act="cancel">Cancel</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      const close = () => overlay.remove();
      overlay.querySelector('[data-act="cancel"]').onclick = close;
      overlay.querySelector('[data-act="use"]').onclick = () => { close(); onConfirm?.(); };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(); document.removeEventListener("keydown", onKey); }
      };
      document.addEventListener("keydown", onKey);
    };

    fileInput?.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = ""; // let the same file be re-picked later
      if (!file) return;
      if (isGifFile(file)) {
        setStatus("Processing GIF…", "pending");
        console.info("[profile] photo GIF picked:", file.name, file.size, "bytes,", file.type);
        readDataUrl(file).then(dataUrl => {
          if (dataUrl.length > PHOTO_GIF_MAX_CHARS) {
            throw new Error(formatGifSizeError(dataUrl.length, PHOTO_GIF_MAX_CHARS, "That GIF"));
          }
          openGifPreviewPopup({
            src: dataUrl,
            kind: "photo",
            sizeKB: Math.round(dataUrl.length * 0.75 / 1024),
            onConfirm: () => {
              pendingPhoto = dataUrl;
              pendingPhotoPos = "50% 50%";
              if (avatar) {
                avatar.src = dataUrl;
                avatar.style.objectPosition = "50% 50%";
              }
              setStatus("GIF ready — tap Save profile to keep it.", "ok");
            }
          });
          setStatus("", "");
        }).catch(e => {
          console.warn("[profile] photo GIF failed:", e);
          // The account-status text strip is below the fold on some
          // viewports — surface GIF failures as a real alert so they're
          // unmissable. Most common cause is the file being too big.
          alert(e.message || "Couldn't process that GIF.");
          setStatus(e.message || "Couldn't process that GIF.", "err");
        });
        return;
      }
      setStatus("Processing photo…", "pending");
      // Downscale generously — the editor crops INTO this image, so giving
      // it more pixels means the final baked crop stays sharp at the
      // chosen zoom level.
      downscale(file, 1024)
        .then(dataUrl => {
          openImageCropEditor({
            src: dataUrl,
            kind: "photo",
            onSave: (bakedUrl) => {
              // The crop / zoom is baked into bakedUrl — display stays a
              // plain object-fit:cover with centered position.
              pendingPhoto = bakedUrl;
              pendingPhotoPos = "50% 50%";
              if (avatar) {
                avatar.src = bakedUrl;
                avatar.style.objectPosition = "50% 50%";
              }
              setStatus("Photo ready — tap Save profile to keep it.", "ok");
            }
          });
          setStatus("", "");
        })
        .catch(e => setStatus(e.message || "Couldn't process that image.", "err"));
    });

    banner?.addEventListener("click", () => bannerFile?.click());

    bannerFile?.addEventListener("change", () => {
      const file = bannerFile.files && bannerFile.files[0];
      bannerFile.value = "";
      if (!file) return;
      if (isGifFile(file)) {
        setStatus("Processing GIF…", "pending");
        console.info("[profile] banner GIF picked:", file.name, file.size, "bytes,", file.type);
        readDataUrl(file).then(dataUrl => {
          if (dataUrl.length > BANNER_GIF_MAX_CHARS) {
            throw new Error(formatGifSizeError(dataUrl.length, BANNER_GIF_MAX_CHARS, "That banner GIF"));
          }
          openGifPreviewPopup({
            src: dataUrl,
            kind: "banner",
            sizeKB: Math.round(dataUrl.length * 0.75 / 1024),
            onConfirm: () => {
              pendingBanner = dataUrl;
              pendingBannerPos = "50% 50%";
              if (banner) {
                banner.src = dataUrl;
                banner.style.objectPosition = "50% 50%";
              }
              setStatus("GIF ready — tap Save profile to keep it.", "ok");
            }
          });
          setStatus("", "");
        }).catch(e => {
          console.warn("[profile] banner GIF failed:", e);
          alert(e.message || "Couldn't process that GIF.");
          setStatus(e.message || "Couldn't process that GIF.", "err");
        });
        return;
      }
      setStatus("Processing banner…", "pending");
      downscale(file, 2048)
        .then(dataUrl => {
          openImageCropEditor({
            src: dataUrl,
            kind: "banner",
            onSave: (bakedUrl) => {
              pendingBanner = bakedUrl;
              pendingBannerPos = "50% 50%";
              if (banner) {
                banner.src = bakedUrl;
                banner.style.objectPosition = "50% 50%";
              }
              setStatus("Banner ready — tap Save profile to keep it.", "ok");
            }
          });
          setStatus("", "");
        })
        .catch(e => setStatus(e.message || "Couldn't process that image.", "err"));
    });

    saveBtn?.addEventListener("click", () => {
      if (typeof window.saveUserProfile !== "function") return;
      const username = (nameInput?.value || "").trim();
      if (!username) { setStatus("Enter a username.", "err"); nameInput?.focus(); return; }
      setStatus("Saving…", "pending");
      saveBtn.disabled = true;
      window.saveUserProfile({
        username,
        photo: pendingPhoto,
        banner: pendingBanner,
        photoPos: pendingPhotoPos,
        bannerPos: pendingBannerPos,
        bio: (bioInput?.value || "").trim(),
        frame: pendingFrame
      })
        .then((saved) => {
          const frameFailed = !!(saved && saved.frameError);
          // Keep what was saved as the shown profile, then back to the view.
          lastFilledProfile = Object.assign({}, lastFilledProfile || {}, {
            username, photo: pendingPhoto, banner: pendingBanner,
            photoPos: pendingPhotoPos, bannerPos: pendingBannerPos,
            frame: frameFailed ? ((lastFilledProfile && lastFilledProfile.frame) || "") : pendingFrame,
            bio: (bioInput?.value || "").trim()
          });
          leaveEdit();
          if (frameFailed) setStatus("Profile saved, but the frame wasn\u2019t \u2014 the database rules need updating first.", "err");
          else setStatus("Profile saved ✓", "ok");
        })
        .catch(e => setStatus(e.message || "Couldn't save your profile.", "err"))
        .finally(() => { saveBtn.disabled = false; });
    });

    applyEditMode();
  })();

// Tester mode — Tester-tagged accounts only. On: see the new Rise:Up design
// (/beta/). Off: stay on the old X Optimizer design. Saved per device in
// xopt:testerMode; js/design-gate.js reads it. Switching also sets
// xopt:design so the page moves at once instead of after sign-in resolves.
(function initTesterModeSetting() {
  const row = document.getElementById("tester-mode-row");
  const btn = document.getElementById("tester-mode-btn");
  const status = document.getElementById("tester-mode-status");
  if (!row || !btn || !status) return; // not the settings page

  const KEY = "xopt:testerMode";
  function isOn() {
    try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; }
  }
  function paint() {
    const tester = typeof window.isTester === "function" && window.isTester();
    row.classList.toggle("hidden", !tester);
    status.classList.toggle("hidden", !tester);
    if (!tester) return;
    const on = isOn();
    btn.textContent = on ? "Turn off" : "Turn on";
    status.textContent = on
      ? "On — you see the new Rise:Up design."
      : "Off — you see the old X Optimizer design.";
  }
  btn.addEventListener("click", () => {
    const on = !isOn();
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
      localStorage.setItem("xopt:design", on ? "new" : "old");
    } catch (e) {}
    // Reload: the head snippet sends the page to the matching design.
    location.reload();
  });
  window.addEventListener("userprofilechange", paint);
  if (typeof window.onAuthChange === "function") window.onAuthChange(() => setTimeout(paint, 0));
  paint();

  // Guest Tester Mode — shown only to Testers with Tester mode on. Turning it
  // on goes to the start page as a guest would see it (auth.js does the rest).
  const gRow = document.getElementById("guest-preview-row");
  const gBtn = document.getElementById("guest-preview-btn");
  const gHint = document.getElementById("guest-preview-status");
  if (gRow && gBtn) {
    const paintGuest = () => {
      const show = typeof window.isTester === "function" && window.isTester() && isOn();
      gRow.classList.toggle("hidden", !show);
      gHint?.classList.toggle("hidden", !show);
    };
    gBtn.addEventListener("click", () => {
      if (typeof window.setGuestPreview !== "function") return;
      window.setGuestPreview(true);
      location.href = "./";
    });
    window.addEventListener("userprofilechange", paintGuest);
    if (typeof window.onAuthChange === "function") window.onAuthChange(() => setTimeout(paintGuest, 0));
    paintGuest();
  }
})();
