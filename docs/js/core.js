// docs/js/core.js - gesture blockers, utilities, dropdowns, tab handlers, shared helpers
// --- Block pinch/gesture zoom (iOS Safari ignores user-scalable=no) ---
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("gesturechange", e => e.preventDefault());
document.addEventListener("gestureend", e => e.preventDefault());
document.addEventListener("touchmove", e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
let _lastTouchEnd = 0;
document.addEventListener("touchend", e => {
  const now = Date.now();
  if (now - _lastTouchEnd <= 300) e.preventDefault();
  _lastTouchEnd = now;
}, { passive: false });

// --- Part image path helper ---
function partImgNormalize(str) {
  return (str || "").trim().replace(/\s+/g, "").replace(/-/g, "");
}

function partImgPath(folder, name, modeIndex) {
  const base = partImgNormalize(name);
  const suffix = modeIndex != null ? `${base}${modeIndex}.webp` : `${base}.webp`;
  return `assets/${folder}/${suffix}`;
}

// Wait for every <img> inside `el` to be loaded AND fully decoded. iOS Safari
// is much stricter than other browsers — it considers an image "loaded"
// before it has decoded the bitmap into canvas-readable memory, so html2canvas
// captures it as blank. Call this before any html2canvas() to avoid that.
function awaitImagesReady(el) {
  const imgs = [...el.querySelectorAll("img")];
  return Promise.all(imgs.map(img => {
    const decode = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());
    if (img.complete && img.naturalWidth > 0) return decode();
    return new Promise(resolve => {
      const done = () => decode().then(resolve);
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  }));
}

// iOS Safari + html2canvas often draws WebP-source <img> elements as blanks
// (especially when they're positioned off-screen), even after decode(). The
// reliable workaround: re-encode every image as a same-origin PNG data URL
// before the capture, then restore the originals afterwards. Returns the
// originals so the caller can call restoreImageSources() when done.
function inlineImagesAsDataUrls(el) {
  const imgs = [...el.querySelectorAll("img")];
  const originals = imgs.map(img => img.src);
  return Promise.all(imgs.map(img => convertOneImageToPngDataUrl(img))).then(() => originals);
}

function convertOneImageToPngDataUrl(img) {
  const src = img.src;
  if (!src || src.startsWith("data:")) return Promise.resolve();
  return fetch(src, { credentials: "omit" })
    .then(r => r.ok ? r.blob() : null)
    .then(blob => {
      if (!blob) return;
      const objUrl = URL.createObjectURL(blob);
      const tmp = new Image();
      return new Promise(resolve => {
        tmp.onerror = () => { URL.revokeObjectURL(objUrl); resolve(); };
        tmp.onload = () => {
          const finish = () => {
            try {
              const c = document.createElement("canvas");
              c.width = tmp.naturalWidth || tmp.width;
              c.height = tmp.naturalHeight || tmp.height;
              c.getContext("2d").drawImage(tmp, 0, 0);
              img.src = c.toDataURL("image/png");
              const after = img.decode ? img.decode().catch(() => {}) : Promise.resolve();
              after.then(() => { URL.revokeObjectURL(objUrl); resolve(); });
            } catch (e) {
              URL.revokeObjectURL(objUrl);
              resolve();
            }
          };
          if (tmp.decode) tmp.decode().then(finish, finish);
          else finish();
        };
        tmp.src = objUrl;
      });
    })
    .catch(() => {});
}

function restoreImageSources(el, originals) {
  if (!originals) return;
  const imgs = [...el.querySelectorAll("img")];
  imgs.forEach((img, i) => { if (originals[i] != null) img.src = originals[i]; });
}

// --- Title case ("HELLS" -> "Hells", "GEAR BALL" -> "Gear Ball") ---
function titleCaseName(str) {
  return (str || "").toLowerCase().replace(/(^|\s)\w/g, c => c.toUpperCase());
}

// Resolve a part's (mode-aware) codename from DATA.
function partRecordCodename(folder, name, modeIndex) {
  const rec = (typeof DATA !== "undefined" && DATA[folder] || []).find(p => p.name === name) || null;
  if (!rec) return name || "";
  if (modeIndex != null && Array.isArray(rec.modes) && rec.modes[modeIndex]) {
    return rec.modes[modeIndex].codename || rec.codename || name;
  }
  return rec.codename || name;
}

// --- Combined CX / CX Expand blade tile -------------------------------
// CX and CX Expand combos assemble several parts into one blade, so the
// lock chip + blade(s) + assist blade are shown as a single stacked
// thumbnail. Shared by the calculator, history, deck and dashboard.
// `parts` is a { key: name } map; `resolvePart(key, name)` must return
// { src, codename }. Returns null when `parts` isn't a CX/CX Expand combo,
// otherwise { html, usedKeys } — usedKeys are the part keys it consumed.
function combinedBladeTileHTML(parts, resolvePart, extraImgClass) {
  if (!parts) return null;
  const lc = parts.lockChip;
  const ab = parts.assistBlade;
  const hasMain = !!parts.mainBlade;
  const hasMetal = !!parts.metalBlade;
  if (!lc || !ab || (!hasMain && !hasMetal)) return null;

  const extra = extraImgClass ? " " + extraImgClass : "";
  const lcP = resolvePart("lockChip", lc);
  const abP = resolvePart("assistBlade", ab);
  const usedKeys = new Set(["lockChip", "assistBlade"]);

  let layers, label;
  if (hasMetal && parts.overBlade) {
    // CX Expand: lock chip + over blade + metal blade + assist blade.
    usedKeys.add("metalBlade");
    usedKeys.add("overBlade");
    const mbP = resolvePart("metalBlade", parts.metalBlade);
    const obP = resolvePart("overBlade", parts.overBlade);
    layers = [
      { src: abP.src, cls: "result-layer-x4-assist", name: ab },
      { src: mbP.src, cls: "result-layer-x4-metal", name: parts.metalBlade },
      { src: obP.src, cls: "result-layer-x4-over", name: parts.overBlade },
      { src: lcP.src, cls: "result-layer-x4-lock", name: lc },
    ];
    label = `${titleCaseName(lcP.codename)} ${titleCaseName(mbP.codename)} ${obP.codename}${abP.codename}`;
  } else {
    // CX (or CX Expand with no over blade): lock chip + blade + assist blade.
    const bladeKey = hasMetal ? "metalBlade" : "mainBlade";
    usedKeys.add(bladeKey);
    const mbP = resolvePart(bladeKey, parts[bladeKey]);
    layers = [
      { src: abP.src, cls: "result-layer-assist", name: ab },
      { src: mbP.src, cls: "result-layer-main", name: parts[bladeKey] },
      { src: lcP.src, cls: "result-layer-lock", name: lc },
    ];
    label = `${titleCaseName(lcP.codename)} ${titleCaseName(mbP.codename)} ${abP.codename}`;
  }

  const wideCls = layers.length >= 4 ? " result-part-img-box-x4" : "";
  const layersHtml = layers.map(L =>
    `<img src="${L.src}" alt="${L.name}" data-part-name="${L.name}"`
    + ` class="result-part-img result-part-layer ${L.cls}${extra}"`
    + ` onerror="this.style.display='none'">`
  ).join("");

  return {
    usedKeys,
    html: `<div class="result-part result-part-combined">`
      + `<div class="result-part-img-box result-part-img-box-combined${wideCls}">${layersHtml}</div>`
      + `<span class="result-part-name">${label}</span>`
      + `</div>`
  };
}

// --- Utility ---
function getType(totalAtk, totalDef, totalSta, isRatchetBit) {
  if (isRatchetBit) {
    if (totalAtk >= 100 && totalDef >= 100 && totalSta >= 100) return "Ultimate Balance";
    if ((totalAtk >= 100 && totalDef >= 100) || (totalAtk >= 100 && totalSta >= 100) || (totalDef >= 100 && totalSta >= 100)) return "Perfect Balance";
    if (totalAtk >= 100) return "Attack";
    if (totalDef >= 100) return "Defense";
    if (totalSta >= 100) return "Stamina";
    return "Balance";
  }
  if (totalAtk >= 100 && totalDef >= 100 && totalSta >= 100) return "Balance III";
  if ((totalAtk >= 100 && totalDef >= 100) || (totalAtk >= 100 && totalSta >= 100) || (totalDef >= 100 && totalSta >= 100)) return "Balance II";
  if (totalAtk >= 100) return "Attack";
  if (totalDef >= 100) return "Defense";
  if (totalSta >= 100) return "Stamina";
  return "Balance";
}

function tbaOrVal(val, hasZero) { return hasZero ? "TBA" : val; }
function weightStr(w, hasZero) { return hasZero ? "TBA" : w.toFixed(2) + " g"; }

function typeLogo(type) {
  if (!type || type === "TBA") return "";

  let file;

  if (type === "Attack") file = "Attack_logo_Beyblade_X.webp";
  else if (type === "Defense") file = "Defense_logo_Beyblade_X.webp";
  else if (type === "Stamina") file = "Stamina_logo_Beyblade_X.webp";
  else file = "Balance_logo_Beyblade_X.webp";

  return `<img src="assets/type/${file}" alt="${type}" title="${type}" class="type-logo">`;
}

function spinLogo(dir) {
  const isLeft = dir === "L" || dir === "Left";
  const file = isLeft ? "Left-Spin_logo_Beyblade_X.webp" : "Right-Spin_logo_Beyblade_X.webp";
  const label = isLeft ? "Left Spin" : "Right Spin";
  return `<img src="assets/spin/${file}" alt="${label}" title="${label}" class="spin-logo">`;
}

// Sentinel selected in the Ratchet dropdown to signal "use a ratchet-bit bit".
const NO_RATCHET = "__NO_RATCHET__";

// Sentinel offered at the top of the Standard Blade dropdown. Picking it splits
// the single blade into a CX build (Lock Chip + Main Blade + Assist Blade) by
// switching to the CX line.
const SPLIT_BLADE = "__SPLIT_BLADE__";

// Sentinel offered in the Standard Blade and Ratchet dropdowns. Picking it
// enters "combine" mode: the blade has its ratchet baked in (an expandCx blade),
// so the Ratchet slot is hidden and the Blade list is filtered to expandCx
// ("UX Expand") blades only.
const COMBINE_BLADE_RATCHET = "__COMBINE_BR__";

// Line-switch sentinels offered at the top of each line's first dropdown so the
// user can move between the three calculator lines without a sub-tab bar:
//   LINE_BX     -> BX / UX (single blade)        [form-standard]
//   SPLIT_BLADE -> CX (lock chip + main + assist)[form-cx]
//   LINE_CXE    -> CX Expand                     [form-cxExpand]
const LINE_BX = "__LINE_BX__";
const LINE_CXE = "__LINE_CXE__";

// Sentinel offered in the Bit dropdown only while in "Combine (Ratchet + Bit)"
// mode — picking it reverts the combine (brings the Ratchet row back).
const SPLIT_RATCHET_BIT = "__SPLIT_RB__";

// A blade flagged `expandCx` has no ratchet slot — it's built blade + bit only
// (a regular bit, never a ratchet-bit), the same way Bullet Griffon works
// (which carries this flag too). Shared so the calculator, deck editor,
// dashboard and Bey Check all treat these blades identically.
function isExpandCxBlade(blade) {
  return !!(blade && blade.expandCx === true);
}

function applyBitFilter(form) {
  const ratchetSel = form.querySelector('[name="ratchet"]');
  const bitWrapper = form.querySelector('[name="bit"]')?.nextElementSibling;
  if (!ratchetSel || !bitWrapper) return;
  if (ratchetSel.value === NO_RATCHET) {
    bitWrapper._setFilter(b => !!b.isRatchetBit);
  } else {
    bitWrapper._setFilter(b => !b.isRatchetBit);
  }
}

// --- Merge ratchetBits into a combined bit pool ---
// allBits exposes a unified dropdown list; isRatchetBit items already include
// ratchet-portion stats and their own height, so they skip the ratchet slot.
function mergeBits() {
  if (DATA._bitsMerged) return;
  const rbTagged = (DATA.ratchetBits || []).map(rb => ({
    ...rb,
    isRatchetBit: true,
    _folder: "ratchetBits"
  }));
  (DATA.bits || []).forEach(b => { b._folder = "bits"; });
  DATA.bits = [...(DATA.bits || []), ...rbTagged];
  DATA._bitsMerged = true;
}
mergeBits();

// --- Sort all DATA arrays alphabetically by name ---
function sortData() {
  Object.keys(DATA).forEach(key => {
    if (key === "_bitsMerged") return;
    DATA[key].sort((a, b) => a.name.localeCompare(b.name));
  });
}

// --- Auto-advance flow: map which dropdown to focus after the current one ---
// "__BOTTOM__" = scroll to Bottom fieldset and focus the first enabled field.
const NEXT_DROPDOWN = {
  "form-standard": {
    blade: "__BOTTOM__",
    ratchet: "bit",
    bit: null
  },
  "form-cx": {
    lockChip: "mainBlade",
    mainBlade: "assistBlade",
    assistBlade: "__BOTTOM__",
    ratchet: "bit",
    bit: null
  },
  "form-cxExpand": {
    lockChip: "metalBlade",
    metalBlade: "overBlade",
    overBlade: "assistBlade",
    assistBlade: "__BOTTOM__",
    ratchet: "bit",
    bit: null
  }
};

function advanceToNext(sel) {
  const form = sel.closest("form");
  if (!form) return;

  // Line-switch / combine choices aren't real parts — they re-render the form,
  // so don't auto-advance to the next field; the user starts from the top again.
  if ([SPLIT_BLADE, LINE_BX, LINE_CXE, COMBINE_BLADE_RATCHET].includes(sel.value)) {
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    return;
  }

  // Skip auto-advance / popup once a result is displayed (i.e. after calculate or random).
  // User is tweaking existing selections, not walking the initial flow.
  const result = document.getElementById("result");
  if (result && !result.classList.contains("hidden")) return;

  const map = NEXT_DROPDOWN[form.id];
  if (!map) return;
  const next = map[sel.getAttribute("name")];
  if (next == null) return;

  if (next === "__BOTTOM__") {
    // Auto-focus the first enabled bottom field: ratchet, then bit, then ratchet-bit.
    requestAnimationFrame(() => {
      const candidates = ["ratchet", "bit"];
      for (const name of candidates) {
        const wrapper = form.querySelector(`[name="${name}"]`)?.nextElementSibling;
        const input = wrapper?.querySelector("input");
        if (input && !input.disabled) {
          wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
          input.focus();
          return;
        }
      }
    });
    return;
  }

  const nextSel = form.querySelector(`[name="${next}"]`);
  const wrapper = nextSel?.nextElementSibling;
  const nextInput = wrapper?.querySelector("input");
  if (!nextInput || nextInput.disabled) return;

  requestAnimationFrame(() => {
    wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
    nextInput.focus();
  });
}

// --- Searchable dropdown ---
// `prependChoices`: optional [{ value: string, label: string }] rendered before
// the real items (e.g. a "No Ratchet" synthetic choice with a sentinel value).
// `folder`: optional assets subfolder used to show a part thumbnail next to each
// real item (e.g. "blades"). Items may override it with their own `_folder`.
function makeSearchable(sel, items, labelFn, prependChoices = [], folder = null) {
  sel.innerHTML = '<option value="">-- Select --</option>';
  prependChoices.forEach(ch => {
    const opt = document.createElement("option");
    opt.value = ch.value;
    opt.textContent = ch.label;
    sel.appendChild(opt);
  });
  items.forEach((item, i) => {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = labelFn(item);
    sel.appendChild(opt);
  });

  const wrapper = document.createElement("div");
  wrapper.className = "search-dropdown";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "-- Select --";
  input.autocomplete = "off";

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "dd-clear hidden";
  clearBtn.textContent = "\u00d7";
  clearBtn.setAttribute("aria-label", "Clear selection");

  const list = document.createElement("div");
  list.className = "dd-list";

  wrapper.appendChild(input);
  wrapper.appendChild(clearBtn);
  wrapper.appendChild(list);
  sel.parentNode.insertBefore(wrapper, sel.nextSibling);

  let activeIdx = -1;

  function buildList(filter) {
    list.innerHTML = "";
    activeIdx = -1;
    const query = filter.toLowerCase();
    let count = 0;
    prependChoices.forEach(ch => {
      // Some contexts suppress synthetic choices entirely (e.g. Clock Mirage
      // must use a real "...5" ratchet, so "No Ratchet" is not offered).
      if (wrapper._hidePrepend) return;
      // A single choice can be hidden on its own (e.g. the CX split is dropped
      // from the Blade list while in combine mode).
      if (ch.hidden) return;
      if (query && !ch.label.toLowerCase().includes(query)) return;
      const div = document.createElement("div");
      div.className = "dd-item dd-item-synthetic";
      div.textContent = ch.label;
      div.addEventListener("mousedown", e => {
        e.preventDefault();
        select(ch.value, ch.label);
      });
      list.appendChild(div);
      count++;
    });
    items.forEach((item, i) => {
      const label = labelFn(item);
      if (wrapper._filterFn && !wrapper._filterFn(item)) return;
      if (query && !label.toLowerCase().includes(query)) return;
      const div = document.createElement("div");
      div.className = "dd-item";
      const itemFolder = item._folder || folder;
      if (itemFolder) {
        const img = document.createElement("img");
        img.className = "dd-item-img";
        // Multi-mode parts store images with a mode-index suffix (name0.webp),
        // so there's no plain name.webp — use mode 0 for the thumbnail.
        const thumbMode = item.modes && item.modes.length ? 0 : null;
        img.src = partImgPath(itemFolder, item.name, thumbMode);
        img.alt = "";
        img.loading = "lazy";
        img.onerror = function () { this.style.display = "none"; };
        div.appendChild(img);
      }
      const text = document.createElement("span");
      text.className = "dd-item-label";
      text.textContent = label;
      div.appendChild(text);
      div.addEventListener("mousedown", e => {
        e.preventDefault();
        select(i, label);
      });
      list.appendChild(div);
      count++;
    });
    if (count === 0) {
      list.innerHTML = '<div class="dd-empty">No results</div>';
    }
  }

  function select(idx, label) {
    sel.value = idx;
    sel.dispatchEvent(new Event("change"));
    input.value = label;
    clearBtn.classList.remove("hidden");
    close();
    advanceToNext(sel);
  }

  function open() {
    buildList(input.value);
    wrapper.classList.add("open");
  }

  function close() {
    wrapper.classList.remove("open");
    activeIdx = -1;
  }

  input.addEventListener("focus", open);
  input.addEventListener("input", () => {
    buildList(input.value);
    wrapper.classList.add("open");
  });
  input.addEventListener("blur", () => {
    close();
    if (sel.value === "") input.value = "";
  });
  input.addEventListener("keydown", e => {
    const items = list.querySelectorAll(".dd-item");
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, items.length - 1);
      items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      items[activeIdx]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, 0);
      items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      items[activeIdx]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIdx >= 0 && items[activeIdx]) items[activeIdx].dispatchEvent(new MouseEvent("mousedown"));
    } else if (e.key === "Escape") {
      close();
      input.blur();
    }
  });

  // Clear button click — clear the selection and reopen the list so the user
  // can immediately pick a new value.
  clearBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
    sel.value = "";
    input.value = "";
    clearBtn.classList.add("hidden");
    sel.dispatchEvent(new Event("change"));
    input.focus();
    open();
  });

  // Allow clearing
  wrapper._hidePrepend = false;
  wrapper._open = open; // open the list programmatically (focus alone is a no-op if already focused)
  wrapper._clear = () => { sel.value = ""; input.value = ""; clearBtn.classList.add("hidden"); wrapper._filterFn = null; wrapper._hidePrepend = false; };

  // Allow programmatic selection (numeric idx into items, or a prepend-choice value string)
  wrapper._select = (idx) => {
    sel.value = idx;
    if (typeof idx === "number") {
      input.value = labelFn(items[idx]);
    } else {
      const ch = prependChoices.find(c => c.value === idx);
      input.value = ch ? ch.label : "";
    }
    clearBtn.classList.remove("hidden");
    sel.dispatchEvent(new Event("change"));
  };

  // Allow external filtering
  wrapper._filterFn = null;
  wrapper._setFilter = (fn) => {
    wrapper._filterFn = fn;
    const curIdx = sel.value;
    const numIdx = Number(curIdx);
    const curItem = (curIdx !== "" && Number.isInteger(numIdx)) ? items[numIdx] : null;
    const keep = !!curItem && (!fn || fn(curItem));
    if (!keep) {
      sel.value = "";
      input.value = "";
      clearBtn.classList.add("hidden");
      sel.dispatchEvent(new Event("change"));
    }
  };
}

function initDropdowns() {
  // "Combine (Ratchet + Bit)" = the bit carries the ratchet (a ratchet-bit), so
  // there's no separate ratchet. Selecting it hides the Ratchet row (handled in
  // the ratchet→bit coupling) and switches the Bit list to ratchet-bits.
  const noRatchetChoice = [{ value: NO_RATCHET, label: "Combine (Ratchet + Bit)" }];

  // Line-switch choices shown at the top of each line's first dropdown (the
  // sub-tab bar is hidden). Each line offers the OTHER two lines.
  const lineBX = { value: LINE_BX, label: "Revert" };
  // CX / CX Expand split labels gain "+ Ratchet" only once the blade+ratchet are
  // combined (the combined blade then contains the ratchet). The calculator
  // flips all three labels as it enters/exits combine mode.
  const lineCX = { value: SPLIT_BLADE, label: "Split (Lock Chip + Main Blade + Assist Blade)" };
  const lineCXE = { value: LINE_CXE, label: "Split (Lock Chip + Over Blade + Metal Blade + Assist Blade)" };
  const combineChoice = { value: COMBINE_BLADE_RATCHET, label: "Combine (Blade + Ratchet)" };
  window.__combineChoice = combineChoice;
  window.__lineCXChoice = lineCX;
  window.__lineCXEChoice = lineCXE;

  // Bit "Revert" — shown only while combine-ratchet-bit mode is active (toggled
  // by the ratchet→bit coupling). One per form so each toggles independently.
  const mkBitRevert = () => ({ value: SPLIT_RATCHET_BIT, label: "Revert", hidden: true });
  const stdBitRevert = mkBitRevert(), cxBitRevert = mkBitRevert(), cxeBitRevert = mkBitRevert();
  window.__bitRevertChoices = {
    "form-standard": stdBitRevert, "form-cx": cxBitRevert, "form-cxExpand": cxeBitRevert
  };

  // Standard. The Ratchet dropdown only offers "Combine (Ratchet + Bit)" —
  // "Combine (Blade + Ratchet)" lives in the Blade dropdown.
  const bladePrepend = [lineCX, combineChoice];
  const stdForm = document.getElementById("form-standard");
  makeSearchable(stdForm.querySelector('[name="blade"]'), DATA.blades, b => b.name, bladePrepend, "blades");
  makeSearchable(stdForm.querySelector('[name="ratchet"]'), DATA.ratchets, r => r.name, noRatchetChoice, "ratchets");
  makeSearchable(stdForm.querySelector('[name="bit"]'), DATA.bits, b => b.name, [stdBitRevert], "bits");

  // CX
  const cxForm = document.getElementById("form-cx");
  makeSearchable(cxForm.querySelector('[name="lockChip"]'), DATA.lockChips, lc => lc.name, [lineBX], "lockChips");
  // CX Main Blade offers a switch to CX Expand — splitting the single main
  // blade into Over Blade + Metal Blade.
  const mainBladeSplit = { value: LINE_CXE, label: "Split (Over Blade + Metal Blade)" };
  makeSearchable(cxForm.querySelector('[name="mainBlade"]'), DATA.mainBlades, mb => mb.name, [mainBladeSplit], "mainBlades");
  makeSearchable(cxForm.querySelector('[name="assistBlade"]'), DATA.assistBlades, ab => ab.name, [], "assistBlades");
  makeSearchable(cxForm.querySelector('[name="ratchet"]'), DATA.ratchets, r => r.name, noRatchetChoice, "ratchets");
  makeSearchable(cxForm.querySelector('[name="bit"]'), DATA.bits, b => b.name, [cxBitRevert], "bits");

  // CX Expand
  const cxeForm = document.getElementById("form-cxExpand");
  makeSearchable(cxeForm.querySelector('[name="lockChip"]'), DATA.lockChips, lc => lc.name, [], "lockChips");
  // CX Expand Metal Blade "Revert" goes back to CX (re-merging Over + Metal
  // into a single Main Blade). Value SPLIT_BLADE routes to the CX line.
  const metalBladeRevert = { value: SPLIT_BLADE, label: "Revert" };
  makeSearchable(cxeForm.querySelector('[name="metalBlade"]'), DATA.metalBlades, mb => mb.name, [metalBladeRevert], "metalBlades");
  makeSearchable(cxeForm.querySelector('[name="overBlade"]'), DATA.overBlades, ob => ob.name, [], "overBlades");
  makeSearchable(cxeForm.querySelector('[name="assistBlade"]'), DATA.assistBlades, ab => ab.name, [], "assistBlades");
  makeSearchable(cxeForm.querySelector('[name="ratchet"]'), DATA.ratchets, r => r.name, noRatchetChoice, "ratchets");
  makeSearchable(cxeForm.querySelector('[name="bit"]'), DATA.bits, b => b.name, [cxeBitRevert], "bits");
}

// Reset all bit "Revert" choices to hidden (combine-ratchet-bit is off).
function hideBitReverts() {
  if (window.__bitRevertChoices) {
    Object.values(window.__bitRevertChoices).forEach(c => { c.hidden = true; });
  }
}

// --- Helper: switch to a calculator sub-mode ---
const subTabs = document.getElementById("sub-tabs");
const calcModes = ["standard", "cx", "cxExpand"];

function switchToCalcMode(mode) {
  // ================= SWITCH FORM =================
  document.querySelectorAll(".calc-form").forEach(f => f.classList.add("hidden"));

  const form = document.getElementById("form-" + mode);

  if (form) {
    form.classList.remove("hidden");

    // ================= RESET FORM =================
    form.querySelectorAll("select, input").forEach(el => {
      if (el.tagName === "SELECT") {
        el.selectedIndex = 0;
      } else {
        el.value = "";
      }
    });

    // ================= dropdown clear =================
    form.querySelectorAll(".search-dropdown").forEach(w => {
      if (w._clear) w._clear();
    });

    // ================= re-enable inputs =================
    const rInput = form.querySelector('[name="ratchet"]')?.nextElementSibling?.querySelector("input");
    if (rInput) {
      rInput.disabled = false;
      rInput.placeholder = "-- Select --";
    }

    // Restore the Ratchet row + the Combine/Split toggle label in case combine
    // mode left them changed, and re-hide expandCx blades from the Blade list.
    form.querySelector('[name="ratchet"]')?.closest("label")?.classList.remove("hidden");
    if (typeof window.__resetCombineLabel === "function") window.__resetCombineLabel();
    if (mode === "standard" && typeof window.__applyDefaultBladeFilter === "function") {
      window.__applyDefaultBladeFilter();
    }
    hideBitReverts();

    const bInput = form.querySelector('[name="bit"]')?.nextElementSibling?.querySelector("input");
    if (bInput) {
      bInput.disabled = false;
      bInput.placeholder = "-- Select --";
    }

    // Restore the default "regular bits only" filter on the bit dropdown.
    applyBitFilter(form);

    // ================= hide mode buttons =================
    form.querySelectorAll(".btn-mode").forEach(b => {
      b.classList.add("hidden");
    });
  }

  // ================= HIDE RESULT =================
  document.getElementById("result")?.classList.add("hidden");

  // ================= FIX CALCULATE BUTTON =================
  document.querySelectorAll(".calc-btn").forEach(btn => {
    btn.classList.add("hidden");
    btn.style.display = "none";
  });

  const activeBtn = document.querySelector(`.calc-btn[data-mode="${mode}"]`);
  if (activeBtn) {
    activeBtn.classList.remove("hidden");
    activeBtn.style.display = "inline-block";
  }

  // Re-check calc button state for the active form
  const activeForm = document.querySelector(`#form-${mode}`);
  if (activeForm && window._updateCalcBtn) window._updateCalcBtn(activeForm);
}

// --- Sub-tabs (standard / cx / cxExpand) ---
document.querySelectorAll(".sub-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".sub-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    switchToCalcMode(tab.dataset.mode);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
});

// --- Per-page tab init (multi-page mode) ---
// Tabs are now anchor links — clicking them does a real page navigation, so
// the in-page show/hide router is gone. Instead we read which tab the
// current page hosts (from `.tab.active` set in the HTML) and fire that
// tab's render. Wait for DOMContentLoaded because the per-tab render
// functions (renderDeck, renderSwiss, renderHistory, renderTournamentRanking,
// etc.) live in scripts that load *after* core.js — they don't exist yet
// when this file finishes parsing.
// Preserve the .mode-tabs horizontal scroll position across page navigations.
// Runs synchronously when core.js executes — since the script tag sits at the
// end of <body>, the .mode-tabs element is already parsed and we can set
// scrollLeft before the first paint, so there's no visible "reset then snap"
// jump on each tab click.
// --- Tier bucketing ---
// Shared by the Library's stat tier list and the Dashboard's usage tier list,
// so the two can't drift into ranking things differently.
//
// Each tier takes a fixed share of the pool: the shape stays put and the parts
// fall into it, rather than the rows being sized by wherever the raw numbers
// happen to cluster. A tier list that renders as one enormous C row tells you
// nothing.
const TIER_KEYS = ["S", "A", "B", "C", "D", "F"];
const TIER_SHARES = [0.08, 0.15, 0.20, 0.22, 0.20, 0.15];

// `entries` must already be sorted best-first, each carrying a numeric
// `score`. Returns one row per tier, always all six, in TIER_KEYS order.
function buildTierRows(entries) {
  const rows = TIER_KEYS.map(t => ({ tier: t, parts: [] }));
  const list = entries || [];
  const n = list.length;
  if (!n) return rows;

  // Turn each share into a cumulative cut-off index. S is forced to hold at
  // least one entry so the top row is never empty on a small pool, and every
  // boundary is clamped monotonic so a rounding step can't run backwards.
  const bounds = [];
  let cum = 0, prev = 0;
  TIER_SHARES.forEach((share, i) => {
    cum += share;
    let b = Math.round(cum * n);
    if (i === 0) b = Math.max(1, b);
    if (i === TIER_SHARES.length - 1) b = n;
    b = Math.max(prev, Math.min(n, b));
    bounds.push(b);
    prev = b;
  });
  const tierAt = (idx) => {
    for (let i = 0; i < bounds.length; i++) if (idx < bounds[i]) return i;
    return bounds.length - 1;
  };

  // Entries with identical scores must land in the same tier — otherwise two
  // parts carrying the same number could straddle a cut-off and sit a tier
  // apart, which reads as a bug. Each score takes the tier of its highest-
  // ranked holder, so a run of ties can push a row past its nominal share.
  const tierForScore = new Map();
  list.forEach((e, idx) => {
    if (!tierForScore.has(e.score)) tierForScore.set(e.score, tierAt(idx));
    rows[tierForScore.get(e.score)].parts.push(e);
  });
  return rows;
}

// ===== Battle Royale tiers =====
//
// Lives here, not in battleroyale.js, because more than one page needs it: the
// Profile tab and the desktop sidebar card both show a player's tier beside
// their win rate, and core.js is the only file all of them already load (and
// it loads first). battleroyale.js reads these same two names rather than
// keeping its own copy — two tier tables that could drift apart would be a
// nasty bug, since the table decides who may challenge whom.
//
// Ordered best-first, so the INDEX is the rank: 0 = S, 3 = C.
window.BR_TIERS = [
  { key: "S", short: "S-Tier", name: "Grand Sovereign Tier", minGames: 30, minWinRate: 70 },
  { key: "A", short: "A-Tier", name: "Vanguard Tier",        minGames: 15, minWinRate: 60 },
  { key: "B", short: "B-Tier", name: "Circuit Tier",         minGames: 5,  minWinRate: 50 },
  { key: "C", short: "C-Tier", name: "Challenger Tier",      minGames: 0,  minWinRate: 0 },
];

// A tier needs BOTH a win rate and a number of games — a 100% record over two
// matches is not S-Tier. Falls through to C, the floor.
window.brTierForRecord = function brTierForRecord(rec) {
  const n = (v) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);
  const wins = n(rec && rec.wins), losses = n(rec && rec.losses), ties = n(rec && rec.ties);
  const games = wins + losses + ties;
  const wr = games ? (wins / games) * 100 : 0;
  for (const t of window.BR_TIERS) {
    if (games >= t.minGames && wr >= t.minWinRate) return t;
  }
  return window.BR_TIERS[window.BR_TIERS.length - 1];
};

// The chip markup used beside a win rate. Returns "" for a player with no
// record at all, so a new account shows nothing rather than a bottom-tier
// badge it has not earned.
window.brTierChipHtml = function brTierChipHtml(rec) {
  const n = (v) => Number(v) || 0;
  const games = n(rec && rec.wins) + n(rec && rec.losses) + n(rec && rec.ties);
  if (!games) return "";
  const t = window.brTierForRecord(rec);
  return `<span class="br-tier br-tier-${t.key}" title="${t.name}">${t.short}</span>`;
};

// Lets a vertical mouse wheel scroll a horizontal-only row sideways. A
// horizontal wheel / trackpad swipe already scrolls it natively, so that's
// left alone, and the page wheel is only hijacked when the row can scroll.
function enableHorizontalWheelScroll(el) {
  if (!el || el.dataset.wheelScrollBound) return;
  el.dataset.wheelScrollBound = "1";
  el.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;     // horizontal input
    if (el.scrollWidth <= el.clientWidth) return;             // nothing to scroll
    el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // line vs pixel
    e.preventDefault();
  }, { passive: false });
}

// Repaint a card without losing where its horizontal rails were scrolled.
//
// innerHTML replaces the rails with new elements, and a new element starts
// at scrollLeft 0. For a row of chips you pick FROM, that means choosing
// one near the right-hand end scrolls the row back to the start and you
// have to find your place again to pick the next.
//
// Matched by position among the rails that `selector` finds, which holds
// because the repaint emits the same rails in the same order. Rails whose
// CONTENT changes wholesale — the tier rows, when the part type changes —
// are deliberately not included by the callers: putting those back where
// they were would be restoring an offset into a different list.
window.withRailScroll = function withRailScroll(host, selector, repaint) {
  if (typeof repaint !== "function") return;
  if (!host || !host.querySelectorAll) { repaint(); return; }
  const before = [];
  host.querySelectorAll(selector).forEach(r => before.push(r.scrollLeft || 0));
  repaint();
  host.querySelectorAll(selector).forEach((r, i) => {
    const x = before[i];
    // A rail that was at the start needs nothing doing, and writing 0 to a
    // not-yet-laid-out element is a no-op anyway.
    if (x) r.scrollLeft = x;
  });
};

// ===== Drag one item onto another to trade places =====
//
// Used by the deck tab's combo slots and the registration popup's. Both are
// lists whose items are <button>s, which rules out HTML5 drag-and-drop (it
// never fires on touch, so on a phone the feature would not exist) and
// rules out making the item itself the drag target (a button inside a
// button is invalid and unfocusable).
//
// So: a HANDLE inside each item. That also settles the touch problem —
// these lists sit on a vertically scrolling page, and a drag that starts
// anywhere on the item competes with the page scroll on every touch. The
// handle carries touch-action: none and claims the gesture; everywhere else
// still scrolls.
//
//   container  the list. One listener set, guarded, so a re-render cannot
//              leave stale handlers behind.
//   item       selector for one draggable item
//   handle     data-attribute marking the grip inside it
//   indexOf    item element -> its position
//   onSwap     (a, b) -> trade them and re-render
//
window.enableSwapDrag = function enableSwapDrag(container, opts) {
  const o = opts || {};
  if (!container || !o.item || !o.handle || typeof o.onSwap !== "function") return;
  const flag = o.flag || "swapDragBound";

  // Replaced on EVERY call, even though the listeners below are bound once.
  //
  // These containers outlive the thing they show. The registration popup's
  // slot host is a static element in the page, so each open hands us a new
  // draft deck and a new re-render. Keeping the first call's closures meant
  // a drag on the second open rearranged the PREVIOUS popup's array: the
  // slots moved on screen and the deck that got saved never changed.
  container.__swapDrag = o;
  if (container.dataset[flag] === "1") return;
  container.dataset[flag] = "1";

  const cfg = () => container.__swapDrag || o;
  const itemSel = () => cfg().item;
  const handleSel = () => "[" + cfg().handle + "]";
  const indexOf = (el) => (cfg().indexOf || ((x) => Number(x.dataset.index)))(el);
  const onSwap = (a, b) => cfg().onSwap(a, b);

  const SLOP = 5;                 // a tap on the handle stays a tap
  let id = null, fromIdx = -1, startY = 0, card = null, dragging = false, target = null;

  const clearTarget = () => {
    if (target) target.classList.remove("is-swap-target");
    target = null;
  };
  const stop = () => {
    if (card) {
      card.classList.remove("is-dragging");
      card.style.transform = "";
    }
    clearTarget();
    card = null; id = null; fromIdx = -1; dragging = false;
  };

  container.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest && e.target.closest(handleSel());
    if (!grip || !container.contains(grip)) return;
    if (e.button != null && e.button !== 0) return;
    card = grip.closest(itemSel());
    if (!card) return;
    id = e.pointerId;
    fromIdx = indexOf(card);
    startY = e.clientY;
    dragging = false;
    // Captured on the handle, so a release outside the list still ends it.
    if (grip.setPointerCapture) grip.setPointerCapture(id);
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onUp);
  });

  function onMove(e) {
    if (e.pointerId !== id || !card) return;
    const dy = e.clientY - startY;
    if (!dragging) {
      if (Math.abs(dy) < SLOP) return;
      dragging = true;
      card.classList.add("is-dragging");
    }
    card.style.transform = "translateY(" + dy + "px)";
    // .is-dragging sets pointer-events: none, which is what lets this see
    // the item UNDERNEATH rather than the one in hand.
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const hit = under && under.closest ? under.closest(itemSel()) : null;
    const next = (hit && hit !== card && container.contains(hit)) ? hit : null;
    if (next !== target) {
      clearTarget();
      target = next;
      if (target) target.classList.add("is-swap-target");
    }
  }

  function onUp(e) {
    if (e.pointerId !== id) return;
    const grip = e.currentTarget;
    grip.removeEventListener("pointermove", onMove);
    grip.removeEventListener("pointerup", onUp);
    grip.removeEventListener("pointercancel", onUp);
    if (grip.releasePointerCapture && grip.hasPointerCapture && grip.hasPointerCapture(id)) {
      grip.releasePointerCapture(id);
    }
    // A cancel is not a drop. The system takes the pointer for its own
    // gestures — a swipe-back, the notification shade, a palm on the glass
    // — and committing there would rearrange a deck nobody touched.
    const cancelled = e.type === "pointercancel";
    const from = fromIdx;
    const to = (dragging && target && !cancelled) ? indexOf(target) : -1;
    const wasDragging = dragging;
    stop();
    // Last, because onSwap re-renders and throws these elements away.
    if (wasDragging && to >= 0) onSwap(from, to);
  }

  // The handle is a real button, so moving an item should not need a
  // pointer at all.
  container.addEventListener("keydown", (e) => {
    const grip = e.target.closest && e.target.closest(handleSel());
    if (!grip) return;
    const dir = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const item = grip.closest(itemSel());
    if (!item) return;
    const from = indexOf(item);
    const to = from + dir;
    if (onSwap(from, to) === false) return;
    // Focus follows the item that moved, so a second press carries on with
    // the same one instead of grabbing whatever landed in the old place.
    const moved = Array.prototype.find.call(
      container.querySelectorAll(handleSel()),
      g => { const it = g.closest(itemSel()); return it && indexOf(it) === to; });
    if (moved && moved.focus) moved.focus();
  });
};

// Grab-and-drag panning for the same horizontal-only rows. Touch already pans
// natively, so this only takes over for mouse / pen — otherwise a row whose
// scrollbar is hidden has no mouse affordance at all. Buttons inside the row
// keep working: a press only becomes a drag past DRAG_SLOP px, and the click
// that trails a real drag is swallowed so nothing fires under the cursor.
function enableHorizontalDragScroll(el) {
  if (!el || el.dataset.dragScrollBound) return;
  el.dataset.dragScrollBound = "1";

  const DRAG_SLOP = 4;
  let pointerId = null, startX = 0, startScroll = 0, dragging = false, swallowClick = false;

  el.addEventListener("pointerdown", (e) => {
    swallowClick = false;
    if (e.pointerType === "touch" || e.button !== 0) return;
    if (el.scrollWidth <= el.clientWidth) return;
    pointerId = e.pointerId;
    startX = e.clientX;
    startScroll = el.scrollLeft;
    dragging = false;
  });

  el.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pointerId) return;
    // A release outside the row can leave pointerId set with no pointerup;
    // without this, a later hover would pan with no button held.
    if (!(e.buttons & 1)) { pointerId = null; dragging = false; el.classList.remove("is-drag-scrolling"); return; }
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(dx) < DRAG_SLOP) return;
      dragging = true;
      el.setPointerCapture(pointerId);
      el.classList.add("is-drag-scrolling");
    }
    el.scrollLeft = startScroll - dx;
  });

  const endDrag = (e) => {
    if (e.pointerId !== pointerId) return;
    if (dragging) {
      swallowClick = true;
      el.classList.remove("is-drag-scrolling");
      if (el.hasPointerCapture && el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    }
    pointerId = null;
    dragging = false;
  };
  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", endDrag);

  // Capture phase so the button's own handler never sees the post-drag click.
  el.addEventListener("click", (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  // Native image/text dragging would otherwise hijack the gesture mid-pan.
  el.addEventListener("dragstart", (e) => { if (dragging) e.preventDefault(); });
}

(function restoreModeTabsScrollSync() {
  const tabs = document.querySelector(".mode-tabs");
  if (!tabs) return;
  const stored = sessionStorage.getItem("modeTabsScrollLeft");
  if (stored !== null) tabs.scrollLeft = parseInt(stored, 10) || 0;
  // Reveal once we've positioned it (CSS hides .mode-tabs by default to
  // guarantee no scrollLeft=0 frame ever paints).
  tabs.classList.add("mode-tabs-ready");

  let scrollSaveTimer = null;
  tabs.addEventListener("scroll", () => {
    if (scrollSaveTimer) clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      sessionStorage.setItem("modeTabsScrollLeft", String(tabs.scrollLeft));
    }, 80);
  }, { passive: true });

  // Vertical mouse wheel scrolls the tab row horizontally.
  enableHorizontalWheelScroll(tabs);

  // Final snapshot at the moment of click, in case the user clicked
  // immediately after scrolling and the debounced save hasn't fired yet.
  tabs.querySelectorAll(".tab").forEach(t => {
    t.addEventListener("click", () => {
      sessionStorage.setItem("modeTabsScrollLeft", String(tabs.scrollLeft));
    });
  });
})();

// --- "More" tab (burger menu) ---
// Home for the sign-in-gated tabs, so the row doesn't grow a tab every time
// an account unlocks something. The panel lives outside .mode-tabs — that row
// is an overflow scroller and would clip a nested dropdown — which is why its
// position is pinned to the trigger by hand rather than by CSS.
//
// The entries keep their `.tab[data-mode]` markup, so auth.js goes on showing
// and hiding them exactly as it did when they sat in the row; this only
// watches the result to keep the trigger in sync.
(function setupMoreMenu() {
  const btn = document.getElementById("tab-more-btn");
  const menu = document.getElementById("tab-more-menu");
  if (!btn || !menu) return;
  const hint = document.getElementById("tab-more-hint");
  // Scoreboard — opens the board by hand (js/scoreboard.js), for when the
  // phone isn't turned sideways or Auto Scoreboard is off in Settings.
  if (document.getElementById("scoreboard-overlay") && !menu.querySelector('[data-mode="scoreboard"]')) {
    const sb = document.createElement("a");
    sb.className = "tab tab-more-item";
    sb.setAttribute("role", "menuitem");
    sb.setAttribute("tabindex", "0");
    sb.setAttribute("aria-label", "Scoreboard");
    sb.dataset.mode = "scoreboard";
    sb.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style="width:18px;height:18px;"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h7V7H4zm9 0v10h7V7h-7zM6 10h3v4H6v-4zm9 0h3v4h-3v-4z"/></svg><span class="tab-label">Scoreboard</span>';
    const go = e => {
      e.preventDefault();
      menu.classList.add("hidden");
      btn.setAttribute("aria-expanded", "false");
      if (typeof window.openScoreboardManual === "function") window.openScoreboardManual();
    };
    sb.addEventListener("click", go);
    sb.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") go(e); });
    (hint ? hint.after(sb) : menu.prepend(sb));
  }
  const items = Array.from(menu.querySelectorAll(".tab-more-item"));
  const visibleItems = () => items.filter(i => !i.classList.contains("hidden"));

  const isOpen = () => !menu.classList.contains("hidden");

  function position() {
    const r = btn.getBoundingClientRect();
    const w = menu.offsetWidth;
    // Hangs from the trigger's right edge, but never past a viewport edge —
    // "More" is the last tab, so on narrow screens it sits hard against the
    // right and an un-clamped panel would overflow the page.
    const margin = 8;
    const left = Math.max(margin, Math.min(r.right - w, window.innerWidth - w - margin));
    menu.style.top = (r.bottom + 6) + "px";
    menu.style.left = left + "px";
  }

  function open() {
    // Signed-out visitors get the panel too: it carries the "sign in to
    // unlock" hint, which is the only reason to leave the trigger visible.
    menu.classList.remove("hidden");
    btn.setAttribute("aria-expanded", "true");
    position();
  }

  function close() {
    menu.classList.add("hidden");
    btn.setAttribute("aria-expanded", "false");
  }

  function toggle() { isOpen() ? close() : open(); }

  btn.addEventListener("click", e => {
    e.preventDefault();
    toggle();
  });

  // The trigger is an <a> with no href (it navigates nowhere), so Enter and
  // Space have to be wired up by hand to match a real button.
  btn.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
    e.preventDefault();
    toggle();
    if (isOpen()) visibleItems()[0]?.focus();
  });

  document.addEventListener("click", e => {
    if (isOpen() && !menu.contains(e.target) && !btn.contains(e.target)) close();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen()) {
      close();
      btn.focus();
    }
  });

  // A fixed panel doesn't follow the trigger, and the trigger moves whenever
  // the tab row scrolls sideways or the page scrolls under the sticky header.
  const reposition = () => { if (isOpen()) position(); };
  window.addEventListener("resize", reposition);
  window.addEventListener("scroll", reposition, { passive: true });
  document.querySelector(".mode-tabs")?.addEventListener("scroll", reposition, { passive: true });

  // auth.js unhides entries once a profile resolves, which can land well after
  // this runs. Watching each entry's class (rather than the whole menu) keeps
  // the hint toggle below from re-triggering the observer.
  function paint() {
    const any = visibleItems().length > 0;
    btn.classList.toggle("tab-more-empty", !any);
    hint?.classList.toggle("hidden", any);
  }

  paint();
  items.forEach(item => {
    new MutationObserver(paint).observe(item, {
      attributes: true,
      attributeFilter: ["class"],
    });
  });
})();

// The tab row scrolls sideways on mobile, so a tab carrying an unread badge
// (the More button's count) can sit off-screen with nothing telling you it's
// there — or that the row slides at all. This pins a small pulsing counter to
// whichever edge the badge is past; tap it to scroll straight to that tab.
// Built in JS so no page markup has to change.
(function tabBarAlertPointer() {
  const tabs = document.querySelector(".mode-tabs");
  if (!tabs) return;

  const make = (side) => {
    const el = document.createElement("button"); // <button>, so the `.tab:last-of-type`
    el.type = "button";                          // centering rule (which targets <a>) still holds
    el.className = `mode-tabs-alert-pointer is-${side} hidden`;
    el.innerHTML = `<span class="mode-tabs-alert-arrow"></span><span class="mode-tabs-alert-count"></span>`;
    return el;
  };
  const left = make("left");
  const right = make("right");
  left.querySelector(".mode-tabs-alert-arrow").textContent = "‹";
  right.querySelector(".mode-tabs-alert-arrow").textContent = "›";
  tabs.prepend(left);
  tabs.appendChild(right);

  const targets = { left: null, right: null };

  // Only touch the DOM when something actually changed — the observer below
  // watches this same subtree, and unconditional writes would loop forever.
  const setText = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
  const setHidden = (el, hide) => { if (el.classList.contains("hidden") !== hide) el.classList.toggle("hidden", hide); };

  function update() {
    // Compared as viewport rects rather than offsetLeft/scrollLeft: the row
    // carries 16px of horizontal padding, so offsets don't line up with the
    // scroll position.
    const view = tabs.getBoundingClientRect();
    const found = { left: { total: 0, tab: null }, right: { total: 0, tab: null } };

    tabs.querySelectorAll(".tab").forEach(tab => {
      const badge = tab.querySelector(".tab-alert, .tab-count");
      if (!badge) return;
      const box = tab.getBoundingClientRect();
      // 8px of slack so a tab flush with the edge doesn't count as hidden.
      const side = box.right <= view.left + 8 ? "left"
        : (box.left >= view.right - 8 ? "right" : null);
      if (!side) return;
      const n = parseInt((badge.textContent || "").trim(), 10);
      found[side].total += isNaN(n) ? 0 : n;
      if (!found[side].tab) found[side].tab = tab;
    });

    [["left", left], ["right", right]].forEach(([side, el]) => {
      const hit = found[side];
      targets[side] = hit.tab;
      setHidden(el, !hit.tab);
      if (!hit.tab) return;
      setText(el.querySelector(".mode-tabs-alert-count"), hit.total > 99 ? "99+" : String(hit.total || ""));
      const name = hit.tab.getAttribute("aria-label") || "more tabs";
      el.setAttribute("aria-label", `Scroll to ${name}`);
      el.setAttribute("title", `${name} needs attention — tap to scroll`);
    });
  }

  [["left", left], ["right", right]].forEach(([side, el]) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      targets[side]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    });
  });

  tabs.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  // Badges appear long after load (auth + Firebase), so watch for them rather
  // than reading once.
  new MutationObserver(update).observe(tabs, {
    childList: true, subtree: true, characterData: true
  });
  update();
})();

// ===== Close a modal when its backdrop is clicked =====
//
// Only when the gesture both STARTED and ENDED on the backdrop.
//
// A plain `click` listener is not enough, and the way it fails is invisible
// until someone hits it. If a press begins inside the card and the pointer
// moves before release — dragging to scroll an image grid, a thumb sliding a
// few pixels on a touchscreen — the click event fires on the nearest common
// ancestor of press and release, which is the overlay. The modal then closes
// on what the user experienced as a scroll, throwing away whatever they had
// filled in.
//
// It bit the Deck part picker hardest: that card deliberately overflows so
// its dropdown's image grid is not clipped, which leaves a tall scrollable
// grid sitting directly over the backdrop.
//
// pointerdown is the real signal; mousedown and touchstart are there for
// browsers that skip it, and all three write the same answer, so firing
// several times is harmless. A click with no press before it — a keyboard
// Enter — leaves the flag false and does NOT close, which is right: the
// overlay is not focusable, so such a click is not a backdrop dismissal.
window.closeOnBackdrop = function closeOnBackdrop(overlay, close) {
  if (!overlay || typeof close !== "function") return;
  let startedOnBackdrop = false;
  const mark = (e) => { startedOnBackdrop = e.target === overlay; };
  overlay.addEventListener("pointerdown", mark);
  overlay.addEventListener("mousedown", mark);
  overlay.addEventListener("touchstart", mark, { passive: true });
  overlay.addEventListener("click", (e) => {
    const ok = e.target === overlay && startedOnBackdrop;
    startedOnBackdrop = false;
    if (ok) close();
  });
};

// ===== Rows that scroll sideways with no visible scrollbar =====
//
// These rows all hide their scrollbar (scrollbar-width: none and friends) so a
// phone gets a clean strip it can swipe. On desktop that leaves NO affordance
// at all: no scrollbar to drag, and a vertical wheel scrolls the page instead
// of the row, so anything past the right edge is simply unreachable. The Judge
// picker in a Battle Royale challenge was the case that showed it — with four
// judges the last one sat off-screen with no way to get to it.
//
// Each row was previously wired up (or not) at its own call site, which is why
// some worked and most didn't. Listing them in one place means a new row only
// has to match the pattern to behave.
//
// Deliberately NOT included:
//   .dashboard-carousel-track  — runs its own pointer drag and snap; a second
//                                drag handler would fight it.
//   .calling-monitor-overlay   — a full-screen projector view, not a chip row.
const HIDDEN_SCROLLER_SELECTOR = [
  ".account-tags",
  ".bey-check-slot-parts",
  ".br-judge-picker",
  ".deck-slot-stats",
  ".deck-toolbar",
  ".developer-db-tabs",
  ".developer-user-tags",
  ".library-filter",
  ".library-sort",
  ".mode-tabs",
  ".profile-view-tags",
  ".revox-history-tags",
  ".swiss-banned-section",
  ".swiss-reg-format",
  ".swiss-reg-host-actions",
  ".swiss-reg-paidfilter",
  ".swiss-room-badges",
  ".swiss-rooms-actions",
  ".swiss-toolbar-actions",
  ".swiss-toolbar-pills",
  ".tier-chips",
  ".tier-items",
].join(",");

// Both helpers are no-ops on a row already bound, and both bail when the row
// has nothing to scroll, so calling this repeatedly is free.
function bindHiddenScrollers(root) {
  const node = root || document;
  try {
    if (node.matches && node.matches(HIDDEN_SCROLLER_SELECTOR)) {
      enableHorizontalWheelScroll(node);
      enableHorizontalDragScroll(node);
    }
    if (node.querySelectorAll) {
      node.querySelectorAll(HIDDEN_SCROLLER_SELECTOR).forEach(el => {
        enableHorizontalWheelScroll(el);
        enableHorizontalDragScroll(el);
      });
    }
  } catch (e) { /* a selector a very old browser can't parse — skip */ }
}

bindHiddenScrollers(document);

// Most of these rows are rendered long after load — popups, tab repaints, the
// Judge list that fills in from an async fetch. Binding once at load would
// miss every one of them, so new subtrees get picked up as they arrive.
if (window.MutationObserver) {
  new MutationObserver(records => {
    records.forEach(rec => {
      rec.addedNodes.forEach(n => { if (n.nodeType === 1) bindHiddenScrollers(n); });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
}

document.addEventListener("DOMContentLoaded", function initActiveTabRender() {
  // Skip the "More" trigger: on the pages it stands in for (Battle Royale /
  // Friends / Achievement / Judge / Revox / Developer) it carries .active *and* sits
  // earlier in the DOM than the real entry inside the menu — matching it here
  // would hand us an element with no data-mode and skip the page's render.
  const activeTab = document.querySelector(".tab.active:not(.tab-more-btn)");
  if (!activeTab) return;
  const mode = activeTab.dataset.mode;

  if (mode === "calculator") {
    const activeSubTab = subTabs?.querySelector(".sub-tab.active");
    const subMode = activeSubTab ? activeSubTab.dataset.mode : "standard";
    switchToCalcMode(subMode);
    return;
  }

  if (mode === "history") {
    const activeSub = document.querySelector(".history-sub-tab.active");
    const view = activeSub ? activeSub.dataset.historyView : "combos";
    if (view === "tournaments") {
      if (typeof renderTournamentHistory === "function") renderTournamentHistory();
    } else if (typeof renderHistory === "function") {
      renderHistory();
    }
  }

  if (mode === "deck") {
    if (typeof renderDeck === "function") renderDeck();
  }

  if (mode === "dashboard") {
    if (typeof renderDashboard === "function") renderDashboard();
  }

  if (mode === "swiss") {
    if (typeof renderSwiss === "function") renderSwiss();
    const activeTournamentSub = document.querySelector(".tournament-sub-tab.active");
    const view = activeTournamentSub?.dataset.tournamentView;
    if (view === "ranking" && typeof renderTournamentRanking === "function") renderTournamentRanking();
  }

  if (mode === "revox") {
    if (typeof renderRevoxRanking === "function") renderRevoxRanking();
  }

  if (mode === "battleroyale") {
    if (typeof renderBattleRoyale === "function") renderBattleRoyale();
  }

  if (mode === "friends") {
    if (typeof renderFriends === "function") renderFriends();
  }

  if (mode === "judge") {
    if (typeof renderJudge === "function") renderJudge();
  }
});

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function resolveSpinDirection(data) {
  const top = data?.top || {};
  const direct = top.spinDirection || top["Spin Direction"];
  if (direct) return direct;
  const parts = data?.parts || {};
  const findIn = (arr, name) => arr?.find(p => p.name === name);
  const src =
    findIn(DATA.blades, parts.blade) ||
    findIn(DATA.mainBlades, parts.mainBlade) ||
    findIn(DATA.metalBlades, parts.metalBlade);
  return src?.spindirection || "R";
}

// ===== Spinner colour follows the theme =====
// The loading spinner reads --theme-accent. Take it from the selected tab,
// which every theme colours, and redo it when the theme changes.
(function themeAccentForSpinner() {
  function apply() {
    const tab = document.querySelector(".mode-tabs .tab.active:not(.tab-more-btn)") || document.querySelector(".tab.active");
    if (!tab) return;
    const cs = getComputedStyle(tab);
    const pick = [cs.backgroundColor, cs.borderTopColor].find(c => c && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/.test(c));
    if (pick) document.documentElement.style.setProperty("--theme-accent", pick);
  }
  apply();
  new MutationObserver(apply).observe(document.body, { attributes: true, attributeFilter: ["class"] });
})();
