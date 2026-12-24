// docs/js/calculator.js - calculator forms, renderers, lucky-button, settings, mode buttons
// --- Rendering ---
function renderStatTable(label, stats) {
  let rows = "";
  for (const [k, v] of Object.entries(stats)) {
    rows += `<tr><th>${k}</th><td>${v}</td></tr>`;
  }
  const title = label ? `<div class="section-title">${label}</div>` : "";
  return `${title}<table>${rows}</table>`;
}

function getBarColor(val) {
  const cls = document.body.classList;
  const yellow = (cls.contains("light-mode") || cls.contains("tropical-mode")) ? "#ffbd59" : "#d29922";
  if (val >= 100) return "#3fb950";
  if (val >= 50) return yellow;
  return "#f85149";
}

let statDisplayMode = "bar";

function renderStatBars(grandTotal) {
  if (statDisplayMode === "radar") return renderRadarChart(grandTotal);

  const stats = [
    { label: "ATK", value: grandTotal.ATK, max: 150 },
    { label: "DEF", value: grandTotal.DEF, max: 150 },
    { label: "STA", value: grandTotal.STA, max: 150 },
    { label: "DAS", value: grandTotal.Dash, max: 50 },
    { label: "BUR", value: grandTotal["Burst Res"], max: 100 },
  ];
  let html = '<div class="stat-bars">';
  for (const s of stats) {
    const isTBA = s.value === "TBA" || s.value == null;
    const val = isTBA ? 0 : Number(s.value);
    const color = isTBA ? "#484f58" : (s.label === "DAS" || s.label === "BUR") ? getRadarColor(s.label, val) : getBarColor(val);
    const pct = isTBA ? 0 : Math.min(val / s.max * 100, 100);
    html += `<div class="stat-bar-row">
      <span class="stat-bar-label">${s.label}</span>
      <div class="stat-bar-track">
        <div class="stat-bar-fill" style="width:${pct}%;background:${color}"></div>
      </div>
      <span class="stat-bar-value" style="color:${color}">${isTBA ? "TBA" : val}</span>
    </div>`;
  }
  html += '</div>';
  return html;
}

function getRadarColor(label, val) {
  const cls = document.body.classList;
  const yellow = (cls.contains("light-mode") || cls.contains("tropical-mode")) ? "#ffbd59" : "#d29922";
  if (label === "DAS") {
    if (val >= 35) return "#3fb950";
    if (val >= 20) return yellow;
    return "#f85149";
  }
  if (label === "BUR") {
    if (val >= 80) return "#3fb950";
    if (val >= 50) return yellow;
    return "#f85149";
  }
  return getBarColor(val);
}

function renderRadarChart(grandTotal) {
  const stats = [
    { label: "ATK", value: grandTotal.ATK },
    { label: "DEF", value: grandTotal.DEF },
    { label: "STA", value: grandTotal.STA },
    { label: "DAS", value: grandTotal.Dash },
    { label: "BUR", value: grandTotal["Burst Res"] },
  ];

  const count = stats.length;
  const cx = 160, cy = 150, r = 90;
  const maxVal = 150;
  const cls = document.body.classList;
  // Love and Forest have pale backgrounds too, without .light-mode.
  const isLight = cls.contains("light-mode") || cls.contains("love-mode") || cls.contains("forest-mode");
  const isTropical = cls.contains("tropical-mode");
  const gridColor = isTropical ? "#ffd8a8" : isLight ? "#c0c5cc" : "#30363d";
  const textColor = isTropical ? "#8a6d3b" : isLight ? "#1f2328" : "#e6edf3";

  // Evenly space angles starting from top
  const angles = stats.map((_, i) => -90 + (360 / count) * i);

  function polar(angle, radius) {
    const rad = angle * Math.PI / 180;
    return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
  }

  // Grid lines (3 levels)
  let grid = "";
  for (const level of [0.33, 0.66, 1]) {
    const pts = angles.map(a => polar(a, r * level).join(",")).join(" ");
    grid += `<polygon points="${pts}" fill="none" stroke="${gridColor}" stroke-width="1"/>`;
  }

  // Axis lines
  let axes = "";
  for (const a of angles) {
    const [x, y] = polar(a, r);
    axes += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>`;
  }

  // Data polygon
  const dataPoints = stats.map((s, i) => {
    const val = (s.value === "TBA" || s.value == null) ? 0 : Number(s.value);
    const ratio = Math.min(val / maxVal, 1);
    return polar(angles[i], r * Math.max(ratio, 0.02));
  });
  const dataPts = dataPoints.map(p => p.join(",")).join(" ");

  const allTBA = stats.every(s => s.value === "TBA" || s.value == null);
  // The theme's accent (published by core.js as --theme-accent); Tropical
  // keeps its teal, and a build with no stats yet stays grey.
  const accent = (getComputedStyle(document.documentElement).getPropertyValue("--theme-accent") || "").trim() || "#388bfd";
  const fillColor = allTBA ? "#484f58" : isTropical ? "#00b8a9" : accent;
  const strokeColor = allTBA ? "#484f58" : isTropical ? "#00b8a9" : accent;

  // Data points (dots)
  let dots = "";
  dataPoints.forEach(([x, y]) => {
    dots += `<circle cx="${x}" cy="${y}" r="3" fill="${strokeColor}"/>`;
  });

  // Labels
  let labels = "";
  stats.forEach((s, i) => {
    const angle = angles[i];
    const [x, y] = polar(angle, r + 30);
    const isTBA = s.value === "TBA" || s.value == null;
    const val = isTBA ? 0 : Number(s.value);
    const color = isTBA ? "#484f58" : getRadarColor(s.label, val);

    // Adjust vertical offset based on position
    let yOff = 0;
    if (angle === -90) yOff = -8;
    else if (angle > 90 && angle < 270) yOff = 8;

    labels += `<text x="${x}" y="${y + yOff}"
      text-anchor="middle" dominant-baseline="middle"
      fill="${textColor}" font-size="12" font-weight="600">${s.label}</text>`;
    labels += `<text x="${x}" y="${y + yOff + 14}"
      text-anchor="middle" dominant-baseline="middle"
      fill="${color}" font-size="11" font-weight="700">${isTBA ? "TBA" : val}</text>`;
  });

  return `<div class="stat-radar">
    <svg viewBox="0 0 320 300">
      ${grid}
      ${axes}
      <polygon points="${dataPts}" fill="${fillColor}" fill-opacity="${allTBA ? 0.3 : 0.25}" stroke="${strokeColor}" stroke-width="2"/>
      ${dots}
      ${labels}
    </svg>
  </div>`;
}

function renderResult(res) {
  const el = document.getElementById("result");
  el.classList.remove("hidden");

  if (res.status === "Failure") {
    el.innerHTML = `<h2 class="status-failure">${res.message}</h2>`;
    return;
  }

  // ❌ DON'T re-run typeLogo
  const typeHtml = res.type || "";

  let html = `<h2 class="status-success">${res.message}</h2>`;

  if (res.comboName) {
    const spin = res.grandTotal?.["Spin Direction"]
      ? ` ${res.grandTotal["Spin Direction"]}`
      : "";

    // CX / CX Expand hand over a ready .combo-header (name + icons); BX
    // hands over the bare name with the icons separately. Give both the
    // same shape so one set of styles lays them out: name on its own line,
    // icons in a row underneath.
    const header = /class="combo-header"/.test(res.comboName)
      ? `${res.comboName}${typeHtml}${spin}`
      : `<div class="combo-header"><span>${res.comboName}</span>${typeHtml}${spin}</div>`;
    html += `
      <div class="combo-name">
        ${header}
      </div>
    `;
  }

  // Stat graph first, right under the combo name; the parts follow it.
  html += renderStatBars(res.grandTotal);

  if (res.partImages && res.partImages.length > 0) {
    html += `<div class="result-parts">`;
    for (const p of res.partImages) {
      if (p.layers && p.layers.length) {
        // Combined part: several images stacked into one thumbnail.
        const layersHtml = p.layers.map(L =>
          `<img src="${L.src}" alt="${L.name || p.name}" data-part-name="${L.name || ""}"
                class="result-part-img result-part-layer ${L.cls}"
                onerror="this.style.display='none'">`
        ).join("");
        const wideCls = p.layers.length >= 4 ? " result-part-img-box-x4" : "";
        html += `<div class="result-part result-part-combined">
          <div class="result-part-img-box result-part-img-box-combined${wideCls}">
            ${layersHtml}
          </div>
          <span class="result-part-name">${p.name}</span>
        </div>`;
      } else {
        html += `<div class="result-part">
          <div class="result-part-img-box">
            <img src="${p.src}" alt="${p.name}" class="result-part-img"
                 onerror="this.closest('.result-part').style.display='none'">
          </div>
          <span class="result-part-name">${p.name}</span>
        </div>`;
      }
    }
    html += `</div>`;
  }


  const { ATK, DEF, STA, Type, "Spin Direction": _spin, ...grandTotalRest } =
    res.grandTotal;

  const { Dash: _d, "Burst Res": _b, ...filteredRest } = grandTotalRest;
  html += renderStatTable("", filteredRest);

  html += `<div class="download-row result-actions">
    <button type="button" class="btn btn-download" aria-label="Download as PNG" title="Download as PNG">
      <img src="assets/icons/download.png" alt=""
           onerror="this.style.display='none';">
      <span class="btn-label">Save image</span>
    </button>
    <button type="button" class="btn btn-share" aria-label="Share" title="Share">
      <img src="assets/icons/share.png" alt=""
           onerror="this.style.display='none';">
      <span class="btn-label">Share</span>
    </button>
    <button type="button" class="btn btn-add-deck" aria-label="Add to Deck" title="Add to Deck">
      <img src="assets/icons/cards.png" alt=""
           onerror="this.style.display='none';">
      <span class="btn-label">Add to deck</span>
    </button>
  </div>`;

  el.innerHTML = html;

  // Wire up action buttons
  el.querySelector(".btn-download")?.addEventListener("click", () => downloadResultPNG(el));
  el.querySelector(".btn-share")?.addEventListener("click", () => shareResult(el));
  el.querySelector(".btn-add-deck")?.addEventListener("click", () => addCurrentToDeck());
}

// Render the result element to a square PNG canvas off-screen and hand it
// to onReady(canvas, name). Shared by Download (saves it) and Share.
function renderResultCanvas(el, onReady) {
  // Temporarily hide the action buttons during capture
  const dlBtn = el.querySelector(".download-row");
  if (dlBtn) dlBtn.style.display = "none";

  // Flatten interactive affordances for the static image — the mode "chip"
  // and its ↻ cycle hint only make sense on the live page.
  el.classList.add("png-capturing");

  // Temporarily allow part images to wrap onto multiple rows for the capture
  const partsEl = el.querySelector(".result-parts");
  const origFlexWrap = partsEl?.style.flexWrap;
  const origOverflowX = partsEl?.style.overflowX;
  const origJustify = partsEl?.style.justifyContent;
  if (partsEl) {
    partsEl.style.flexWrap = "wrap";
    partsEl.style.overflowX = "visible";
    partsEl.style.justifyContent = "center";
  }
  const restoreParts = () => {
    if (!partsEl) return;
    partsEl.style.flexWrap = origFlexWrap;
    partsEl.style.overflowX = origOverflowX;
    partsEl.style.justifyContent = origJustify;
  };

  // Temporarily add footer for the screenshot (hidden from user view)
  const cls = document.body.classList;
  const isLove = cls.contains("love-mode");
  const isForest = cls.contains("forest-mode");
  const isLightLike = cls.contains("light-mode") || cls.contains("tropical-mode") || isLove || isForest;
  const isTropical = cls.contains("tropical-mode");
  const footerColor = isForest ? "#5a6a4b" : isLove ? "#9c4a5e" : isTropical ? "#8a6d3b" : isLightLike ? "#656d76" : "#8b949e";
  const footerBorder = isForest ? "#b5c89a" : isLove ? "#ffc1d2" : isTropical ? "#ffd8a8" : isLightLike ? "#d1d9e0" : "#21262d";
  const strongColor = isForest ? "#2d3e1f" : isLove ? "#4a1d2a" : isTropical ? "#2d3a3a" : isLightLike ? "#1f2328" : "#c9d1d9";
  const pageBg = isForest ? "#f0f4e8" : isLove ? "#fff0f5" : isTropical ? "#fff6e6" : cls.contains("light-mode") ? "#f6f8fa" : cls.contains("space-mode") ? "#0b0d1a" : cls.contains("stormy-mode") ? "#1e2330" : cls.contains("mono-mode") ? "#000000" : "#0d1117";
  const logoSrc = isLightLike ? "assets/icons/revoxNameLight.webp" : "assets/icons/revoxName.webp";

  const footer = document.createElement("div");
  footer.className = "png-footer";
  footer.style.cssText = `text-align:center;padding:12px 0 8px;font-size:12px;color:${footerColor};border-top:1px solid ${footerBorder};margin-top:12px;`;
  footer.innerHTML = `
    <div style="display:flex;justify-content:center;align-items:center;gap:6px;flex-wrap:wrap;width:100%;text-align:center;">
      <span style="display:flex;align-items:center;gap:4px;">X Optimizer</span>
      <span style="opacity:0.5;">•</span>
      <span style="display:flex;align-items:center;gap:4px;">Created by <strong style="color:${strongColor};">RvX Ashwolf</strong></span>
      <span style="display:flex;align-items:center;gap:4px;width:100%;justify-content:center;margin-top:6px;">Powered by <img src="${logoSrc}" alt="Revox" style="height:40px;width:auto;transform:translateY(-5px);"></span>
    </div>`;
  el.appendChild(footer);

  // Move element off-screen so the user doesn't see the footer flash
  const origPos = el.style.position;
  const origLeft = el.style.left;
  const origWidth = el.style.width;
  const captureWidth = el.offsetWidth;
  el.style.width = captureWidth + "px";
  el.style.position = "fixed";
  el.style.left = "-9999px";

  let savedSrcs = null;
  const restore = () => {
    el.style.position = origPos;
    el.style.left = origLeft;
    el.style.width = origWidth;
    if (dlBtn) dlBtn.style.display = "";
    el.classList.remove("png-capturing");
    footer.remove();
    restoreParts();
    if (savedSrcs) restoreImageSources(el, savedSrcs);
  };

  awaitImagesReady(el)
    .then(() => inlineImagesAsDataUrls(el))
    .then(originals => {
      savedSrcs = originals;
      return html2canvas(el, {
        backgroundColor: pageBg,
        scale: 2,
        useCORS: true,
        width: captureWidth
      });
    })
    .then(canvas => {
      restore();
      const side = Math.max(canvas.width, canvas.height);
      const square = document.createElement("canvas");
      square.width = side;
      square.height = side;
      const ctx = square.getContext("2d");
      ctx.fillStyle = pageBg;
      ctx.fillRect(0, 0, side, side);
      ctx.drawImage(canvas, Math.floor((side - canvas.width) / 2), Math.floor((side - canvas.height) / 2));

      // Use combo name for filename if available
      const comboEl = el.querySelector(".combo-name, .combo-header");
      const name = comboEl ? comboEl.textContent.trim().replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_") : "result";
      onReady(square, name || "result");
    })
    .catch(() => {
      restore();
      alert("Failed to generate image.");
    });
}

function downloadResultPNG(el) {
  renderResultCanvas(el, (square, name) => {
    const link = document.createElement("a");
    link.download = `${name}.png`;
    link.href = square.toDataURL("image/png");
    link.click();
  });
}

// Share the result image via the Web Share API. Falls back to a plain
// download when the browser can't share files (e.g. most desktop browsers).
function shareResult(el) {
  renderResultCanvas(el, (square, name) => {
    const fileName = `${name}.png`;
    const downloadFallback = () => {
      const link = document.createElement("a");
      link.download = fileName;
      link.href = square.toDataURL("image/png");
      link.click();
    };

    if (!square.toBlob || !navigator.share) {
      downloadFallback();
      return;
    }

    square.toBlob(blob => {
      if (!blob) { downloadFallback(); return; }
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        downloadFallback();
        return;
      }
      navigator.share({ files: [file], title: name }).catch(err => {
        // AbortError = user dismissed the share sheet; not a failure.
        if (err && err.name === "AbortError") return;
        downloadFallback();
      });
    }, "image/png");
  });
}

function formatWeight(val) {
  if (val === null || val === undefined || val === "TBA") return "TBA";
  return `${Number(val).toFixed(1)} g`;
}

function formatStat(val) {
  if (val === null || val === undefined || val === "TBA") return "TBA";
  return Number(val);
}

function formatHeight(val) {
  if (val === null || val === undefined || val === "TBA") return "TBA";
  return `${(Number(val) / 10).toFixed(1)} mm`;
}

// --- Standard calculation ---
function calcStandard(form) {
  console.log("calcStandard triggered");

  window.__activeForm = form;
  window.__activeCalc = "standard";

  const bladeIdx = form.querySelector('[name="blade"]')?.value;
  const ratchetIdx = form.querySelector('[name="ratchet"]')?.value;
  const bitIdx = form.querySelector('[name="bit"]')?.value;

  if (!bladeIdx) {
    return renderResult({
      status: "Failure",
      message: "Please select a blade."
    });
  }

  const blade = DATA?.blades?.[bladeIdx];
  const bitRaw = bitIdx !== "" && bitIdx != null ? DATA?.bits?.[bitIdx] : null;
  const isRB = !!(bitRaw && bitRaw.isRatchetBit);
  const isNoRatchet = ratchetIdx === NO_RATCHET;
  const ratchet = isRB || isNoRatchet ? null : (ratchetIdx ? DATA?.ratchets?.[ratchetIdx] : null);
  const bit = isRB ? null : bitRaw;
  const rb = isRB ? bitRaw : null;

  if (!blade) {
    return renderResult({
      status: "Failure",
      message: "Blade not found."
    });
  }

  // ================= STAT CHECK =================
  function hasZeroStat(...parts) {
    return parts.some(p =>
      p && (p.atk === 0 || p.def === 0 || p.sta === 0)
    );
  }

  // ================= MODE =================
  const bladeModes = blade?.modes?.length ? blade.modes : null;
  const rbModes = rb?.modes?.length ? rb.modes : null;

  if (bladeModes && blade._modeIndex == null) blade._modeIndex = 0;
  if (rbModes && rb._modeIndex == null) rb._modeIndex = 0;

  const applyMode = (base, mode) => {
    if (!base || !mode) return base;
    return { ...base, ...mode };
  };

  const bladeA = applyMode(
    blade,
    bladeModes ? bladeModes[blade._modeIndex] : null
  );

  const rbA = applyMode(
    rb,
    rbModes ? rbModes[rb._modeIndex] : null
  );

  // ================= BOTTOM =================
  let bAtk = 0, bDef = 0, bSta = 0, bWeight = 0, bHeight = null;

  if (isRB && rbA) {
    bAtk = rbA.atk || 0;
    bDef = rbA.def || 0;
    bSta = rbA.sta || 0;
    bWeight = rbA.weight || 0;
    bHeight = rbA.height || null;
  } else if (bit) {
    const r = ratchet || { atk: 0, def: 0, sta: 0, weight: 0 };

    bAtk = r.atk + (bit.atk || 0);
    bDef = r.def + (bit.def || 0);
    bSta = r.sta + (bit.sta || 0);
    bWeight = r.weight + (bit.weight || 0);
    bHeight = ratchet?.height || null;
  }

  // ================= GRAND TOTAL =================
  const gAtk = (bladeA.atk || 0) + bAtk;
  const gDef = (bladeA.def || 0) + bDef;
  const gSta = (bladeA.sta || 0) + bSta;

  // ================= STAT TBA =================
  const isStatTBA = hasZeroStat(bladeA, ratchet, bit, rbA);
  const barState = isStatTBA ? "grey" : "normal";

  const finalAtk = isStatTBA ? "TBA" : gAtk;
  const finalDef = isStatTBA ? "TBA" : gDef;
  const finalSta = isStatTBA ? "TBA" : gSta;

  // ================= WEIGHT TBA (FIXED) =================
  const selectedParts = [bladeA, ratchet, bit, rbA];

  const isWeightTBA = selectedParts.some(p => p?.weight === 0);

  const totalWeightRaw = (bladeA.weight || 0) + bWeight;

  const finalWeight = isWeightTBA
    ? "TBA"
    : `${totalWeightRaw.toFixed(1)} g`;

  // ================= TYPE =================
  const type = getType(gAtk, gDef, gSta, isRB);

  const comboName =
    (bladeA.codename || bladeA.name) +
    (isRB
      ? (rbA?.codename || "")
      : ((ratchet?.name || "") + (bit?.codename || "")));

  const headerId = "comboHeader";

  // ================= SAVE HISTORY =================
  saveHistory("BX", {
    comboName,
    modeData: {
      bladeMode: bladeModes
        ? bladeModes[blade._modeIndex]?.modeName
        : null,
      ratchetBitMode: rbModes
        ? rbModes[rb._modeIndex]?.modeName
        : null
    },

    top: {
      spinDirection: bladeA?.spindirection || "R"
    },

    parts: {
      blade: blade.name,
      ratchet: ratchet?.name || null,
      bit: (bit?.name) || (rb?.name) || null
    },
    partModes: {
      blade: bladeModes ? blade?._modeIndex ?? null : null,
      bit: isRB && rbModes ? rb?._modeIndex ?? null : null
    },

    grandTotal: {
      ATK: finalAtk,
      DEF: finalDef,
      STA: finalSta,

      Weight: finalWeight,

      ...(isExpandCxBlade(bladeA) ? {} : {
        Height: bHeight == null
          ? "TBA"
          : `${(Number(bHeight) / 10).toFixed(1)} mm`
      }),

      Dash: isRB ? rbA?.dash : bit?.dash,
      "Burst Res": isRB ? rbA?.burstRes : bit?.burstRes
    }
  });

  // ================= PART IMAGES =================
  const partImages = [
    { name: blade.name, src: partImgPath("blades", blade.name, bladeModes ? blade._modeIndex : null) },
  ];
  if (isRB && rb) {
    partImages.push({ name: rb.name, src: partImgPath(rb._folder || "ratchetBits", rb.name, rbModes ? rb._modeIndex : null) });
  } else {
    if (ratchet) partImages.push({ name: ratchet.name, src: partImgPath("ratchets", ratchet.name) });
    if (bit) partImages.push({ name: bit.name, src: partImgPath(bit._folder || "bits", bit.name) });
  }

  // ================= RESULT =================
  renderResult({
    status: "Success",
    message: "",
    barState,
    partImages,

    comboName: `
      <div id="${headerId}" class="combo-header">
        <div class="combo-inner">
          <span class="combo-name">${comboName}</span>
          ${typeLogo(type)}
          ${spinLogo(bladeA?.spindirection)}
        </div>
      </div>
    `,

    grandTotal: {
      ATK: finalAtk,
      DEF: finalDef,
      STA: finalSta,

      Weight: finalWeight,

      ...(isExpandCxBlade(bladeA) ? {} : {
        Height: bHeight == null
          ? "TBA"
          : `${(Number(bHeight) / 10).toFixed(1)} mm`
      }),

      Dash: isRB ? rbA?.dash : bit?.dash,
      "Burst Res": isRB ? rbA?.burstRes : bit?.burstRes,

      ...versionRows([["Blade", "blades", bladeIdx], ["Ratchet", "ratchets", ratchetIdx], ["Bit", "bits", bitIdx]]),

      ...(bladeModes
        ? {
          "Blade Mode": `
              <span class="clickable-mode" data-mode="blade">
                ${bladeModes[blade._modeIndex].modeName}
              </span>`
        }
        : {}),

      ...(rbModes
        ? {
          "Ratchet-Bit Mode": `
              <span class="clickable-mode" data-mode="rb">
                ${rbModes[rb._modeIndex].modeName}
              </span>`
        }
        : {})
    }
  });

  // ================= AUTO SCROLL =================
  requestAnimationFrame(() => {
    // The result opens in a popup (always in view), so no scroll is needed.
  });
}

// --- CX calculation ---
function calcCX(form) {
  console.log("calcCX triggered");

  window.__activeForm = form;
  window.__activeCalc = "cx";

  const lcIdx = form.querySelector('[name="lockChip"]')?.value;
  const mbIdx = form.querySelector('[name="mainBlade"]')?.value;
  const abIdx = form.querySelector('[name="assistBlade"]')?.value;
  const rIdx = form.querySelector('[name="ratchet"]')?.value;
  const bIdx = form.querySelector('[name="bit"]')?.value;

  if (!lcIdx || !mbIdx || !abIdx) {
    return renderResult({
      status: "Failure",
      message: "Please select all top components."
    });
  }

  const lc = DATA.lockChips[lcIdx];
  const mb = DATA.mainBlades[mbIdx];
  const ab = DATA.assistBlades[abIdx];
  const bitRaw = bIdx !== "" && bIdx != null ? DATA.bits[bIdx] : null;
  const isRB = !!(bitRaw && bitRaw.isRatchetBit);
  const isNoRatchet = rIdx === NO_RATCHET;
  const ratchet = isRB || isNoRatchet ? null : (rIdx ? DATA.ratchets[rIdx] : null);
  const bit = isRB ? null : bitRaw;
  const rb = isRB ? bitRaw : null;

  if (!lc || !mb || !ab) {
    return renderResult({
      status: "Failure",
      message: "One or more parts not found."
    });
  }

  // ================= MODE =================
  const mbModes = mb?.modes || null;
  const abModes = ab?.modes || null;
  const rbModes = rb?.modes || null;

  if (mbModes && mb._modeIndex == null) mb._modeIndex = 0;
  if (abModes && ab._modeIndex == null) ab._modeIndex = 0;
  if (rbModes && rb._modeIndex == null) rb._modeIndex = 0;

  const applyMode = (base, mode) =>
    !base || !mode ? base : { ...base, ...mode };

  const mbA = applyMode(mb, mbModes?.[mb._modeIndex]);
  const abA = applyMode(ab, abModes?.[ab._modeIndex]);
  const rbA = applyMode(rb, rbModes?.[rb?._modeIndex]);

  // ================= ZERO CHECK =================
  function hasZeroStat(...parts) {
    return parts.some(p => p && (p.atk === 0 || p.def === 0 || p.sta === 0));
  }

  function hasZeroWeight(...parts) {
    return parts.some(p => p && p.weight === 0);
  }

  const isStatTBA = hasZeroStat(mbA, abA, lc, ratchet, bit, rbA);
  const isWeightTBA = hasZeroWeight(mbA, abA, lc, ratchet, bit, rbA);

  const formatWeight = (v) =>
    v === null || v === undefined || v === "TBA"
      ? "TBA"
      : `${Number(v).toFixed(1)} g`;

  const formatHeight = (v) =>
    v === null || v === undefined || v === "TBA"
      ? "TBA"
      : `${(Number(v) / 10).toFixed(1)} mm`;

  // ================= TOP =================
  const topAtk = (mbA.atk || 0) + (abA.atk || 0);
  const topDef = (mbA.def || 0) + (abA.def || 0);
  const topSta = (mbA.sta || 0) + (abA.sta || 0);

  const topWeight =
    (lc.weight || 0) + (mbA.weight || 0) + (abA.weight || 0);

  const abHeight = abA?.height || 0;

  // ================= BOTTOM =================
  let bAtk = 0, bDef = 0, bSta = 0, bWeight = 0, bHeight = 0;

  if (isRB && rbA) {
    bAtk = rbA.atk || 0;
    bDef = rbA.def || 0;
    bSta = rbA.sta || 0;
    bWeight = rbA.weight || 0;
    bHeight = abHeight + (rbA.height || 0);
  } else if (bit) {
    const r = ratchet || { atk: 0, def: 0, sta: 0, weight: 0, height: 0 };

    bAtk = r.atk + (bit.atk || 0);
    bDef = r.def + (bit.def || 0);
    bSta = r.sta + (bit.sta || 0);
    bWeight = r.weight + (bit.weight || 0);
    bHeight = abHeight + (r.height || 0);
  }

  // ================= GRAND =================
  const gAtk = isStatTBA ? "TBA" : topAtk + bAtk;
  const gDef = isStatTBA ? "TBA" : topDef + bDef;
  const gSta = isStatTBA ? "TBA" : topSta + bSta;

  const gWeight = isWeightTBA ? "TBA" : topWeight + bWeight;
  const gHeight = bHeight;

  const type = isStatTBA ? null : getType(gAtk, gDef, gSta, isRB);

  const comboName =
    lc.codename +
    mbA.codename +
    abA.codename +
    (isRB
      ? rbA.codename
      : (ratchet?.name || "") + (bit?.codename || ""));

  // ================= HISTORY (FIXED + COMPLETE) =================
  saveHistory("CX", {
    comboName,

    modeData: {
      mainBladeMode: mbModes?.[mb._modeIndex]?.modeName || null,
      assistBladeMode: abModes?.[ab._modeIndex]?.modeName || null,
      ratchetBitMode: rbModes?.[rb?._modeIndex]?.modeName || null
    },

    top: {
      spinDirection: mbA?.spindirection || "R"
    },

    parts: {
      lockChip: lc.name,
      mainBlade: mbA.name,
      assistBlade: abA.name,
      ratchet: ratchet?.name || null,
      bit: (bit?.name) || (rb?.name) || null
    },
    partModes: {
      mainBlade: mbModes ? mb?._modeIndex ?? null : null,
      assistBlade: abModes ? ab?._modeIndex ?? null : null,
      bit: isRB && rbModes ? rb?._modeIndex ?? null : null
    },

    grandTotal: {
      ATK: gAtk,
      DEF: gDef,
      STA: gSta,
      Weight: formatWeight(gWeight),
      Height: formatHeight(gHeight),
      Dash: isRB ? rbA?.dash : bit?.dash,
      "Burst Res": isRB ? rbA?.burstRes : bit?.burstRes
    }
  });

  // ================= PART IMAGES =================
  // The lock chip, main blade and assist blade assemble into a single CX
  // blade, so show them stacked as one combined thumbnail (bottom -> top:
  // assist blade, main blade, lock chip).
  const partImages = [
    {
      // Lock chip + main blade in title case; assist blade code kept as-is.
      name: `${titleCaseName(lc.codename)} ${titleCaseName(mbA.codename)} ${abA.codename}`,
      layers: [
        { src: partImgPath("assistBlades", ab.name, abModes ? ab._modeIndex : null), cls: "result-layer-assist", name: ab.name },
        { src: partImgPath("mainBlades", mb.name, mbModes ? mb._modeIndex : null), cls: "result-layer-main", name: mb.name },
        { src: partImgPath("lockChips", lc.name), cls: "result-layer-lock", name: lc.name },
      ],
    },
  ];
  if (isRB && rb) {
    partImages.push({ name: rb.name, src: partImgPath(rb._folder || "ratchetBits", rb.name, rbModes ? rb._modeIndex : null) });
  } else {
    if (ratchet) partImages.push({ name: ratchet.name, src: partImgPath("ratchets", ratchet.name) });
    if (bit) partImages.push({ name: bit.name, src: partImgPath(bit._folder || "bits", bit.name) });
  }

  // ================= RESULT =================
  renderResult({
    status: "Success",
    message: "",
    barState: isStatTBA ? "grey" : "normal",
    partImages,

    comboName: `
      <div class="combo-header">
        <span>${comboName}</span>
        ${typeLogo(type)}
        ${spinLogo(mbA?.spindirection)}
      </div>
    `,

    grandTotal: {
      ATK: gAtk,
      DEF: gDef,
      STA: gSta,
      Weight: formatWeight(gWeight),
      Height: formatHeight(gHeight),

      Dash: isRB ? rbA?.dash : bit?.dash,
      "Burst Res": isRB ? rbA?.burstRes : bit?.burstRes,

      ...versionRows([["Lock Chip", "lockChips", lcIdx], ["Main Blade", "mainBlades", mbIdx], ["Assist Blade", "assistBlades", abIdx], ["Ratchet", "ratchets", rIdx], ["Bit", "bits", bIdx]]),

      ...(mbModes ? {
        "Main Blade Mode": `<span class="clickable-mode" data-mode="mb">${mbModes[mb._modeIndex].modeName}</span>`
      } : {}),

      ...(abModes ? {
        "Assist Blade Mode": `<span class="clickable-mode" data-mode="ab">${abModes[ab._modeIndex].modeName}</span>`
      } : {}),

      ...(rbModes ? {
        "Ratchet-Bit Mode": `<span class="clickable-mode" data-mode="rb">${rbModes[rb._modeIndex].modeName}</span>`
      } : {})
    }
  });

  // ================= AUTO SCROLL =================
  requestAnimationFrame(() => {
    // The result opens in a popup (always in view), so no scroll is needed.
  });
}

// --- CX Expand calculation ---
function calcCXExpand(form) {
  console.log("calcCXExpand triggered");

  // ================= STORE ACTIVE FORM (IMPORTANT FOR MODE CLICK) =================
  window.__activeForm = form;
  window.__activeCalc = "cxExpand";

  const lcIdx = form.querySelector('[name="lockChip"]')?.value;
  const mbIdx = form.querySelector('[name="metalBlade"]')?.value;
  const obIdx = form.querySelector('[name="overBlade"]')?.value;
  const abIdx = form.querySelector('[name="assistBlade"]')?.value;
  const rIdx = form.querySelector('[name="ratchet"]')?.value;
  const bIdx = form.querySelector('[name="bit"]')?.value;

  if (!lcIdx || !mbIdx || !abIdx) {
    return renderResult({
      status: "Failure",
      message: "Please select all required top components."
    });
  }

  const lc = DATA.lockChips[lcIdx];
  const mb = DATA.metalBlades[mbIdx];
  const ob = obIdx ? DATA.overBlades[obIdx] : null;
  const ab = DATA.assistBlades[abIdx];

  const bitRaw = bIdx !== "" && bIdx != null ? DATA.bits[bIdx] : null;
  const isRB = !!(bitRaw && bitRaw.isRatchetBit);
  const isNoRatchet = rIdx === NO_RATCHET;
  const ratchet = isRB || isNoRatchet ? null : (rIdx ? DATA.ratchets[rIdx] : null);
  const bit = isRB ? null : bitRaw;
  const rb = isRB ? bitRaw : null;

  if (!lc || !mb || !ab) {
    return renderResult({
      status: "Failure",
      message: "One or more components not found"
    });
  }

  // ================= ACTIVE MODE =================
  const getActive = (item) => {
    if (!item?.modes?.length) return item;
    if (item._modeIndex == null) item._modeIndex = 0;
    return { ...item, ...item.modes[item._modeIndex] };
  };

  const mbA = getActive(mb);
  const obA = getActive(ob);
  const abA = getActive(ab);
  const rbA = getActive(rb);

  const mbModes = mb?.modes || null;
  const obModes = ob?.modes || null;
  const abModes = ab?.modes || null;
  const rbModes = rb?.modes || null;

  // ================= TBA CHECK =================
  function hasZeroStat(...parts) {
    return parts.some(p =>
      p && (p.atk === 0 || p.def === 0 || p.sta === 0)
    );
  }

  function hasZeroWeight(...parts) {
    return parts.some(p => p && p.weight === 0);
  }

  function hasZeroHeight(...parts) {
    return parts.some(p => p && p.height === 0);
  }

  const isStatTBA = hasZeroStat(mbA, obA, abA, lc, ratchet, bit, rbA);
  const isWeightTBA = hasZeroWeight(mbA, obA, abA, lc, ratchet, bit, rbA);
  const isHeightTBA = hasZeroHeight(mbA, obA, abA, lc, ratchet, bit, rbA);

  // ================= TOP =================
  let topAtk = (mbA.atk || 0) + (abA.atk || 0) + (obA?.atk || 0);
  let topDef = (mbA.def || 0) + (abA.def || 0) + (obA?.def || 0);
  let topSta = (mbA.sta || 0) + (abA.sta || 0) + (obA?.sta || 0);

  let topWeight =
    (lc.weight || 0) +
    (mbA.weight || 0) +
    (abA.weight || 0) +
    (obA?.weight || 0);

  const abHeight = abA?.height || 0;
  const obHeight = obA?.height || 0;
  const topHeight = abHeight + obHeight;

  // ================= BOTTOM =================
  let bAtk = 0, bDef = 0, bSta = 0, bWeight = 0, bHeight = 0;

  if (isRB && rbA) {
    bAtk = rbA.atk || 0;
    bDef = rbA.def || 0;
    bSta = rbA.sta || 0;
    bWeight = rbA.weight || 0;
    bHeight = topHeight + (rbA.height || 0);
  } else if (bit) {
    const r = ratchet || { atk: 0, def: 0, sta: 0, weight: 0, height: 0 };

    bAtk = r.atk + (bit.atk || 0);
    bDef = r.def + (bit.def || 0);
    bSta = r.sta + (bit.sta || 0);
    bWeight = r.weight + (bit.weight || 0);
    bHeight = topHeight + (r.height || 0);
  }

  const bDash = isRB ? rbA?.dash : bit?.dash;
  const bBurstRes = isRB ? rbA?.burstRes : bit?.burstRes;

  // ================= GRAND =================
  const gAtk = isStatTBA ? "TBA" : (topAtk + bAtk);
  const gDef = isStatTBA ? "TBA" : (topDef + bDef);
  const gSta = isStatTBA ? "TBA" : (topSta + bSta);

  const gWeightRaw = topWeight + bWeight;

  const gWeight = isWeightTBA ? "TBA" : gWeightRaw;

  const gHeight = isHeightTBA
    ? "TBA"
    : (bHeight / 10).toFixed(1);

  const type = isStatTBA ? null : getType(gAtk, gDef, gSta, isRB);

  const comboName =
    lc.codename +
    mbA.codename +
    (obA?.codename || "") +
    abA.codename +
    (isRB
      ? rbA.codename
      : (ratchet?.name || "") + (bit?.codename || ""));

  const headerId = "comboHeader";

  // ================= MODE CLICK SYSTEM (FIXED - NO REBIND ISSUES) =================
  // (handled globally below)

  // ================= SAVE HISTORY =================
  saveHistory("CX_EXPAND", {
    comboName,
    modeData: {
      assistBlade: abModes?.[ab._modeIndex]?.modeName || null,
      ratchetBit: rbModes?.[rb?._modeIndex]?.modeName || null
    },

    parts: {
      lockChip: lc.name,
      metalBlade: mbA.name,
      overBlade: obA?.name || null,
      assistBlade: abA.name,
      ratchet: ratchet?.name || null,
      bit: (bit?.name) || (rb?.name) || null
    },
    partModes: {
      assistBlade: abModes ? ab?._modeIndex ?? null : null,
      bit: isRB && rbModes ? rb?._modeIndex ?? null : null
    },

    top: {
      ATK: topAtk,
      DEF: topDef,
      STA: topSta,
      Weight: topWeight,
      spinDirection: mbA?.spindirection || "R"
    },

    bottom: {
      ATK: bAtk,
      DEF: bDef,
      STA: bSta,
      Weight: bWeight,
      Height: isHeightTBA ? "TBA" : `${gHeight} mm`
    },

    grandTotal: {
      ATK: gAtk,
      DEF: gDef,
      STA: gSta,
      Weight: gWeight === "TBA" ? "TBA" : formatWeight(gWeight),
      Height: isHeightTBA ? "TBA" : `${gHeight} mm`,
      Dash: bDash,
      "Burst Res": bBurstRes
    }
  });

  // ================= PART IMAGES =================
  // Lock chip + over blade + metal blade + assist blade assemble into a
  // single CX-Expand blade, so show them stacked as one combined thumbnail.
  const assistSrc = partImgPath("assistBlades", ab.name, abModes ? (ab._modeIndex || 0) : null);
  const metalSrc = partImgPath("metalBlades", mb.name, mbModes ? (mb._modeIndex || 0) : null);
  const lockSrc = partImgPath("lockChips", lc.name);
  let blendLayers;
  if (ob) {
    // 4-part cascade left -> right: lock chip, over blade, metal blade,
    // assist blade (DOM bottom -> top: assist, metal, over, lock).
    const overSrc = partImgPath("overBlades", ob.name, obModes ? (ob._modeIndex || 0) : null);
    blendLayers = [
      { src: assistSrc, cls: "result-layer-x4-assist", name: ab.name },
      { src: metalSrc, cls: "result-layer-x4-metal", name: mb.name },
      { src: overSrc, cls: "result-layer-x4-over", name: ob.name },
      { src: lockSrc, cls: "result-layer-x4-lock", name: lc.name },
    ];
  } else {
    // No over blade: same 3-part layout as a plain CX blade.
    blendLayers = [
      { src: assistSrc, cls: "result-layer-assist", name: ab.name },
      { src: metalSrc, cls: "result-layer-main", name: mb.name },
      { src: lockSrc, cls: "result-layer-lock", name: lc.name },
    ];
  }

  const partImages = [
    {
      name: `${titleCaseName(lc.codename)} ${titleCaseName(mbA.codename)} ${ob ? obA.codename : ""}${abA.codename}`,
      layers: blendLayers,
    },
  ];
  if (isRB && rb) {
    partImages.push({ name: rb.name, src: partImgPath(rb._folder || "ratchetBits", rb.name, rbModes ? (rb._modeIndex || 0) : null) });
  } else {
    if (ratchet) partImages.push({ name: ratchet.name, src: partImgPath("ratchets", ratchet.name) });
    if (bit) partImages.push({ name: bit.name, src: partImgPath(bit._folder || "bits", bit.name) });
  }

  // ================= RESULT =================
  renderResult({
    status: "Success",
    message: "",
    partImages,

    comboName: `
      <div class="combo-header">
        <span>${comboName}</span>
        ${typeLogo(type)}
        ${spinLogo(mbA.spindirection)}
      </div>
    `,

    grandTotal: {
      ATK: gAtk,
      DEF: gDef,
      STA: gSta,
      Weight: gWeight === "TBA" ? "TBA" : formatWeight(gWeight),
      Height: isHeightTBA ? "TBA" : `${gHeight} mm`,
      Dash: bDash,
      "Burst Res": bBurstRes,

      ...versionRows([["Lock Chip", "lockChips", lcIdx], ["Metal Blade", "metalBlades", mbIdx], ["Over Blade", "overBlades", obIdx], ["Assist Blade", "assistBlades", abIdx], ["Ratchet", "ratchets", rIdx], ["Bit", "bits", bIdx]]),

      ...(mbModes ? {
        "Metal Blade Mode": `<span class="clickable-mode" data-mode="mb">${mbModes[mb._modeIndex || 0].modeName}</span>`
      } : {}),

      ...(obModes ? {
        "Over Blade Mode": `<span class="clickable-mode" data-mode="ob">${obModes[ob._modeIndex || 0].modeName}</span>`
      } : {}),

      ...(abModes ? {
        "Assist Blade Mode": `<span class="clickable-mode" data-mode="ab">${abModes[ab._modeIndex || 0].modeName}</span>`
      } : {}),

      ...(rbModes ? {
        "Ratchet-Bit Mode": `<span class="clickable-mode" data-mode="rb">${rbModes[rb._modeIndex || 0].modeName}</span>`
      } : {})
    }
  });

  // ================= AUTO SCROLL =================
  requestAnimationFrame(() => {
    // The result opens in a popup (always in view), so no scroll is needed.
  });
}

// ===== Part versions =====
// A part can list versions in data.js — versions: [{ verName, atk, def, ... }]
// with currentVer naming the default. The chosen version's numbers are written
// onto the part itself, so every calculation below reads them unchanged — the
// same way modes keep their choice on the part (_modeIndex). Each part starts
// on its currentVer at page load; the choice lasts for the visit.
function setPartVersion(part, i) {
  const v = part && part.versions && part.versions[i];
  if (!v) return;
  Object.keys(v).forEach(k => { if (k !== "verName") part[k] = v[k]; });
  part._verIndex = i;
}
function partVersionIndex(part) {
  if (!part || !Array.isArray(part.versions) || !part.versions.length) return null;
  if (part._verIndex == null) setPartVersion(part, Number.isInteger(part.currentVer) ? part.currentVer : 0);
  return part._verIndex;
}
// Apply every part's default version up front, so the first result already
// uses it even where the top-level numbers differ from currentVer.
(function initPartVersions() {
  if (typeof DATA === "undefined" || !DATA) return;
  Object.keys(DATA).forEach(list => {
    if (Array.isArray(DATA[list])) DATA[list].forEach(p => partVersionIndex(p));
  });
})();
// Result rows: a tappable "<Part> Version" for each versioned part picked.
// entries: [label, DATA list name, selected index]
function versionRows(entries) {
  const rows = {};
  entries.forEach(([label, list, idx]) => {
    const part = idx !== "" && idx != null ? DATA[list]?.[idx] : null;
    const i = partVersionIndex(part);
    if (i == null) return;
    const name = part.versions[i].verName || ("V" + (i + 1));
    rows[label + " Version"] =
      `<span class="clickable-mode clickable-ver" data-ver-list="${list}" data-ver-idx="${idx}" title="Tap to switch version">${name}</span>`;
  });
  return rows;
}
// Tapping a version steps to the next one and recalculates.
document.addEventListener("click", (e) => {
  const el = e.target.closest(".clickable-ver");
  if (!el) return;
  const part = DATA[el.dataset.verList]?.[el.dataset.verIdx];
  if (!part?.versions?.length) return;
  setPartVersion(part, ((part._verIndex || 0) + 1) % part.versions.length);
  const form = window.__activeForm;
  const calc = window.__activeCalc;
  if (!form) return;
  if (calc === "standard") calcStandard(form);
  else if (calc === "cx") calcCX(form);
  else if (calc === "cxExpand") calcCXExpand(form);
});

document.addEventListener("click", (e) => {
  const el = e.target.closest(".clickable-mode");
  if (!el) return;
  if (el.classList.contains("clickable-ver")) return; // versions handled above

  const form = window.__activeForm;
  const calc = window.__activeCalc;
  if (!form || !calc) return;

  const mode = el.dataset.mode;

  const cycle = (item) => {
    if (!item?.modes?.length) return;
    item._modeIndex = ((item._modeIndex || 0) + 1) % item.modes.length;
  };

  if (calc === "standard") {
    const blade = DATA.blades?.[form.querySelector('[name="blade"]')?.value];
    const bitSelected = DATA.bits?.[form.querySelector('[name="bit"]')?.value];
    const rb = bitSelected && bitSelected.isRatchetBit ? bitSelected : null;

    if (mode === "blade") cycle(blade);
    if (mode === "rb") cycle(rb);

    calcStandard(form);
  } else if (calc === "cx") {
    const mb = DATA.mainBlades?.[form.querySelector('[name="mainBlade"]')?.value];
    const ab = DATA.assistBlades?.[form.querySelector('[name="assistBlade"]')?.value];
    const bitSelected = DATA.bits?.[form.querySelector('[name="bit"]')?.value];
    const rb = bitSelected && bitSelected.isRatchetBit ? bitSelected : null;

    if (mode === "mb") cycle(mb);
    if (mode === "ab") cycle(ab);
    if (mode === "rb") cycle(rb);

    calcCX(form);
  } else if (calc === "cxExpand") {
    const mb = DATA.metalBlades?.[form.querySelector('[name="metalBlade"]')?.value];
    const ob = DATA.overBlades?.[form.querySelector('[name="overBlade"]')?.value];
    const ab = DATA.assistBlades?.[form.querySelector('[name="assistBlade"]')?.value];
    const bitSelected = DATA.bits?.[form.querySelector('[name="bit"]')?.value];
    const rb = bitSelected && bitSelected.isRatchetBit ? bitSelected : null;

    if (mode === "mb") cycle(mb);
    if (mode === "ob") cycle(ob);
    if (mode === "ab") cycle(ab);
    if (mode === "rb") cycle(rb);

    calcCXExpand(form);
  }
});

// --- Form handlers ---
document.getElementById("form-standard").addEventListener("submit", e => { e.preventDefault(); calcStandard(e.target); });
document.getElementById("form-cx").addEventListener("submit", e => { e.preventDefault(); calcCX(e.target); });
document.getElementById("form-cxExpand").addEventListener("submit", e => { e.preventDefault(); calcCXExpand(e.target); });

// --- Init ---
sortData();
initDropdowns();

// Line-switch sentinels -> calculator sub-mode. The sub-tab bar is hidden, so
// the user moves between lines via these synthetic choices at the top of each
// line's first dropdown. Returns true (and switches) if `value` is a switch.
const LINE_SWITCH_MODE = {
  [LINE_BX]: "standard",
  [SPLIT_BLADE]: "cx",
  [LINE_CXE]: "cxExpand",
};
// Focus (and thereby open) a form's first EMPTY dropdown — so after a switch the
// user lands on the next thing to pick (a carried-over Lock Chip isn't reopened).
function openFirstDropdown(form) {
  if (!form) return;
  const selects = [...form.querySelectorAll("select[name]")];
  const target = selects.find(s => s.value === "") || selects[0];
  const wrapper = target?.nextElementSibling;
  if (!wrapper) return;
  const input = wrapper.querySelector("input");
  requestAnimationFrame(() => {
    if (input) input.focus();   // needed on line switch (focus moves to the new form)
    if (wrapper._open) wrapper._open(); // open even when already focused (combine toggle)
  });
}

// Fields that mean the same part in both source and destination lines, so they
// carry across a switch (the switch resets the destination form first).
function carrySharedSelections(srcForm, destForm, skipSel) {
  if (!srcForm || !destForm) return;
  srcForm.querySelectorAll("select[name]").forEach(s => {
    if (s === skipSel || s.value === "") return; // skip the trigger / empties
    const name = s.getAttribute("name");
    const destWrapper = destForm.querySelector(`[name="${name}"]`)?.nextElementSibling;
    if (!destWrapper || !destWrapper._select) return; // field not in destination
    const num = Number(s.value);
    destWrapper._select(Number.isInteger(num) && String(num) === s.value ? num : s.value);
  });
}

function switchCalcLine(value, sourceSel) {
  const mode = LINE_SWITCH_MODE[value];
  if (!mode) return false;
  const srcForm = sourceSel?.closest("form");
  // Deferred so it runs after the dropdown's select() finishes re-stamping the
  // input text. Reuses the (now hidden) sub-tab's click path to switch + reset,
  // carries shared selections over, then opens the next empty dropdown.
  setTimeout(() => {
    document.querySelector(`.sub-tab[data-mode="${mode}"]`)?.click();
    const destForm = document.getElementById("form-" + mode);
    carrySharedSelections(srcForm, destForm, sourceSel);
    openFirstDropdown(destForm);
  }, 0);
  return true;
}

// CX / CX Expand first dropdown (Lock Chip) also carries line-switch choices.
["form-cx", "form-cxExpand"].forEach(id => {
  const sel = document.getElementById(id)?.querySelector('[name="lockChip"]');
  sel?.addEventListener("change", () => switchCalcLine(sel.value, sel));
});
// CX Main Blade offers "Split (Over Blade + Metal Blade)" -> CX Expand.
const cxMainBladeSel = document.getElementById("form-cx")?.querySelector('[name="mainBlade"]');
cxMainBladeSel?.addEventListener("change", () => switchCalcLine(cxMainBladeSel.value, cxMainBladeSel));
// CX Expand Metal Blade offers "Revert" -> back to CX.
const cxeMetalBladeSel = document.getElementById("form-cxExpand")?.querySelector('[name="metalBlade"]');
cxeMetalBladeSel?.addEventListener("change", () => switchCalcLine(cxeMetalBladeSel.value, cxeMetalBladeSel));

// --- Blade-specific restrictions (Standard) ---
(function () {
  const stdForm = document.getElementById("form-standard");
  const bladeSel = stdForm.querySelector('[name="blade"]');
  const bladeWrapper = bladeSel.nextElementSibling;
  const ratchetSel = stdForm.querySelector('[name="ratchet"]');
  const ratchetWrapper = ratchetSel.nextElementSibling;
  const ratchetInput = ratchetWrapper.querySelector("input");
  const ratchetLabel = ratchetSel.closest("label");
  const bitWrapper = stdForm.querySelector('[name="bit"]').nextElementSibling;
  const bitInput = bitWrapper.querySelector("input");

  // Blade-combine mode is identified by the Blade list being filtered to
  // expandCx blades (the Ratchet row is hidden in BOTH combine modes, so that
  // alone can't tell them apart). The toggle reads "Combine (Blade + Ratchet)"
  // when off and "Split (Blade + Ratchet)" once combined.
  const inCombineMode = () => bladeWrapper._filterFn === isExpandCxBlade;
  window.__inBladeCombineMode = inCombineMode; // so the bit coupling can tell modes apart
  // Once blade+ratchet are combined, the CX / CX Expand "Split" choices gain
  // "+ Ratchet" (the combined blade contains the ratchet) and the toggle reads
  // "Split (Blade + Ratchet)". All three flip together.
  function setCombineLabel(combined) {
    if (window.__combineChoice) {
      window.__combineChoice.label = combined
        ? "Revert"
        : "Combine (Blade + Ratchet)";
    }
    if (window.__lineCXChoice) {
      // Hide the CX split from the Blade dropdown while combined.
      window.__lineCXChoice.hidden = combined;
      window.__lineCXChoice.label = combined
        ? "Split (Lock Chip + Main Blade + Assist Blade + Ratchet)"
        : "Split (Lock Chip + Main Blade + Assist Blade)";
    }
    if (window.__lineCXEChoice) {
      window.__lineCXEChoice.label = combined
        ? "Split (Lock Chip + Over Blade + Metal Blade + Assist Blade + Ratchet)"
        : "Split (Lock Chip + Over Blade + Metal Blade + Assist Blade)";
    }
  }

  // Normal (not combined) Blade list excludes expandCx / "UX Expand" blades —
  // those are only offered after the user picks "Combine (Blade + Ratchet)".
  function applyDefaultBladeFilter() {
    bladeWrapper._filterFn = b => !isExpandCxBlade(b);
  }
  window.__applyDefaultBladeFilter = applyDefaultBladeFilter;

  // "Combine (Blade + Ratchet)" mode: the blade has its ratchet baked in
  // (an expandCx / "UX Expand" blade), so hide the Ratchet slot and restrict
  // the Blade list to expandCx blades only.
  function enterCombineMode() {
    ratchetLabel?.classList.add("hidden");
    // Set the Blade filter FIRST so the ratchet->bit coupling (fired by the
    // _select below) sees blade-combine mode and keeps the Bit "Revert" hidden.
    bladeWrapper._filterFn = isExpandCxBlade;
    // Ratchet behaves as "No Ratchet" so the build is treated as ratchet-less.
    ratchetWrapper._hidePrepend = false;
    ratchetWrapper._filterFn = null;
    ratchetWrapper._select(NO_RATCHET);
    ratchetInput.disabled = true;
    // Clear any non-expandCx selection in place — without re-dispatching a blade
    // change, which would otherwise run the default branch and undo this mode.
    const curNum = Number(bladeSel.value);
    const curBlade = Number.isInteger(curNum) ? DATA.blades[curNum] : null;
    if (!curBlade || !isExpandCxBlade(curBlade)) {
      bladeSel.value = "";
      const bInput = bladeWrapper.querySelector("input");
      if (bInput) bInput.value = "";
      bladeWrapper.querySelector(".dd-clear")?.classList.add("hidden");
    }
    // expandCx blades take a regular bit only.
    bitWrapper._setFilter(b => !b.isRatchetBit);
    bitInput.disabled = false;
    bitInput.placeholder = "-- Select --";
    setCombineLabel(true);
  }

  // "Split (Blade + Ratchet)" — undo combine mode: bring the Ratchet row back,
  // restore the full Blade list, and clear the combined selection.
  function exitCombineMode() {
    ratchetLabel?.classList.remove("hidden");
    ratchetInput.disabled = false;
    ratchetInput.placeholder = "-- Select --";
    ratchetWrapper._hidePrepend = false;
    bladeWrapper._clear && bladeWrapper._clear();
    applyDefaultBladeFilter(); // back to non-expandCx list (after _clear nulls it)
    ratchetWrapper._clear && ratchetWrapper._clear();
    applyBitFilter(stdForm);
    setCombineLabel(false);
  }
  // Reset / line-switch reset the toggle label back to "Combine".
  window.__resetCombineLabel = () => setCombineLabel(false);

  const toggleCombine = () => {
    if (inCombineMode()) exitCombineMode();
    else enterCombineMode();
    openFirstDropdown(stdForm); // reopen the Blade dropdown from the top
  };

  bladeSel.addEventListener("change", () => {
    const idx = bladeSel.value;

    // Line switch — "CX (Split Blade)" or "CX Expand" leave BX for that line.
    if (switchCalcLine(idx, bladeSel)) return;

    // Combine / Split toggle — enter combine mode (hide ratchet, expandCx
    // blades only) or undo it. Deferred for the same select() re-stamp reason.
    if (idx === COMBINE_BLADE_RATCHET) {
      setTimeout(toggleCombine, 0);
      return;
    }

    const blade = idx !== "" ? DATA.blades[idx] : null;
    const codename = blade ? blade.codename : "";

    if (codename === "CLOCKMIRAGE") {
      // Clock Mirage: filter ratchet to *5; bit list restricted to regular bits.
      // It must use a real "...5" ratchet, so don't offer the "No Ratchet" choice.
      ratchetWrapper._hidePrepend = true;
      ratchetWrapper._setFilter(r => r.name.endsWith("5"));
      ratchetInput.disabled = false;
      ratchetInput.placeholder = "-- Select --";
      bitWrapper._setFilter(b => !b.isRatchetBit);
      bitInput.disabled = false;
      bitInput.placeholder = "-- Select --";
    } else if (isExpandCxBlade(blade)) {
      // expandCx blade (e.g. Bullet Griffon, Glory Valkyrie): no ratchet slot —
      // force "No Ratchet" and restrict the bit list to regular (non-ratchet) bits.
      ratchetWrapper._hidePrepend = false;
      ratchetWrapper._filterFn = null;
      ratchetWrapper._select(NO_RATCHET);
      ratchetInput.disabled = true;
      bitWrapper._setFilter(b => !b.isRatchetBit);
      bitInput.disabled = false;
      bitInput.placeholder = "-- Select --";
    } else {
      // Default: clear ratchet filter; bit filter driven by ratchet selection.
      ratchetWrapper._hidePrepend = false;
      ratchetWrapper._filterFn = null;
      ratchetInput.disabled = false;
      ratchetInput.placeholder = "-- Select --";
      bitInput.disabled = false;
      bitInput.placeholder = "-- Select --";
      applyBitFilter(stdForm);
    }
  });

  // Hide expandCx blades from the normal list on load.
  applyDefaultBladeFilter();
})();

// --- Generic multi-mode item button ---
function setupModeButton(form, selectName, dataArray) {
  const sel = form.querySelector(`[name="${selectName}"]`);
  if (!sel) return;

  function getItem() {
    const idx = sel.value;
    if (idx === "") return null;
    return dataArray[idx] || null;
  }

  function applyMode(item) {
    if (!item?.modes || typeof item.currentMode !== "number") return item;
    const m = item.modes[item.currentMode];
    if (!m) return item;

    for (const k in m) {
      if (k !== "modeName") item[k] = m[k];
    }
  }

  function updateMode() {
    const item = getItem();
    if (!item || !item.modes) return;

    // reset mode when changed
    item.currentMode = item.currentMode ?? 0;
    applyMode(item);

    // auto re-calc if result visible
    const result = document.getElementById("result");
    if (result && !result.classList.contains("hidden")) {
      form.requestSubmit();
    }
  }

  // ================= CHANGE EVENT =================
  sel.addEventListener("change", () => {
    const item = getItem();
    if (item?.modes) {
      item.currentMode = 0;
      applyMode(item);
    }

    updateMode();
  });

  // ================= CLICK ANY ELEMENT WITH MODE =================
  sel.addEventListener("dblclick", () => {
    const item = getItem();
    if (!item?.modes) return;

    item.currentMode = (item.currentMode + 1) % item.modes.length;
    applyMode(item);

    updateMode();
  });
}

(function () {
  const stdForm = document.getElementById("form-standard");
  const cxForm = document.getElementById("form-cx");
  const cxeForm = document.getElementById("form-cxExpand");

  setupModeButton(stdForm, "blade", DATA.blades);
  setupModeButton(stdForm, "bit", DATA.bits);

  setupModeButton(cxForm, "mainBlade", DATA.mainBlades);
  setupModeButton(cxForm, "assistBlade", DATA.assistBlades);
  setupModeButton(cxForm, "bit", DATA.bits);

  setupModeButton(cxeForm, "assistBlade", DATA.assistBlades);
  setupModeButton(cxeForm, "bit", DATA.bits);
})();

// --- Ratchet -> Bit filter coupling ---
// Bit dropdown defaults to regular bits. Picking "Combine (Ratchet + Bit)"
// (NO_RATCHET sentinel) means the bit carries the ratchet, so the Bit list
// switches to ratchet-bit-flagged items only AND the Ratchet row is hidden.
// Reverts "Combine (Ratchet + Bit)": bring the Ratchet row back, clear the
// ratchet + bit, and switch the Bit list back to regular bits.
function revertRatchetBit(form) {
  const ratchetSel = form.querySelector('[name="ratchet"]');
  const ratchetWrapper = ratchetSel?.nextElementSibling;
  const bitWrapper = form.querySelector('[name="bit"]')?.nextElementSibling;
  ratchetSel?.closest("label")?.classList.remove("hidden");
  const rInput = ratchetWrapper?.querySelector("input");
  if (rInput) { rInput.disabled = false; rInput.placeholder = "-- Select --"; }
  ratchetWrapper?._clear?.();
  bitWrapper?._clear?.();
  applyBitFilter(form);                 // ratchet now "" -> regular bits
  if (window.__bitRevertChoices?.[form.id]) window.__bitRevertChoices[form.id].hidden = true;
  // Open the now-visible Ratchet dropdown so the user can pick a ratchet.
  requestAnimationFrame(() => {
    if (rInput) rInput.focus();
    if (ratchetWrapper?._open) ratchetWrapper._open();
  });
}

document.querySelectorAll(".calc-form").forEach(form => {
  const ratchetSel = form.querySelector('[name="ratchet"]');
  const bitSel = form.querySelector('[name="bit"]');
  if (!ratchetSel || !bitSel) return;

  function syncRatchetBitMode() {
    applyBitFilter(form);
    const combined = ratchetSel.value === NO_RATCHET;
    // Hide the Ratchet row when its ratchet is combined into the bit.
    ratchetSel.closest("label")?.classList.toggle("hidden", combined);
    // Show the Bit "Revert" only in combine-ratchet-bit mode — NOT in the
    // standard blade-combine mode (also NO_RATCHET, but reverted from the Blade
    // dropdown and listing regular bits).
    const bladeCombine = form.id === "form-standard" && window.__inBladeCombineMode && window.__inBladeCombineMode();
    const rc = window.__bitRevertChoices?.[form.id];
    if (rc) rc.hidden = !(combined && !bladeCombine);
  }

  ratchetSel.addEventListener("change", syncRatchetBitMode);
  bitSel.addEventListener("change", () => {
    if (bitSel.value === SPLIT_RATCHET_BIT) setTimeout(() => revertRatchetBit(form), 0);
  });

  // Initial state.
  syncRatchetBitMode();
});

// --- Reset handlers ---
document.querySelectorAll(".btn-reset").forEach(btn => {
  btn.addEventListener("click", () => {
    const form = btn.closest("form");

    form.querySelectorAll(".search-dropdown").forEach(w => w._clear());

    // Re-enable dropdowns
    const rInput = form.querySelector('[name="ratchet"]')?.nextElementSibling?.querySelector("input");
    if (rInput) {
      rInput.disabled = false;
      rInput.placeholder = "-- Select --";
    }

    // Restore the Ratchet row + the Combine/Split toggle label in case combine
    // mode left them changed, and re-hide expandCx blades from the Blade list.
    form.querySelector('[name="ratchet"]')?.closest("label")?.classList.remove("hidden");
    if (typeof window.__resetCombineLabel === "function") window.__resetCombineLabel();
    if (form.id === "form-standard" && typeof window.__applyDefaultBladeFilter === "function") {
      window.__applyDefaultBladeFilter();
    }
    if (typeof hideBitReverts === "function") hideBitReverts();

    const bInput = form.querySelector('[name="bit"]')?.nextElementSibling?.querySelector("input");
    if (bInput) {
      bInput.disabled = false;
      bInput.placeholder = "-- Select --";
    }

    // Restore the default "regular bits only" filter on the bit dropdown.
    applyBitFilter(form);

    form.querySelectorAll(".btn-mode").forEach(b => b.classList.add("hidden"));

    document.getElementById("result")?.classList.add("hidden");

    // Reset always returns to the BX / UX line.
    if (form.id !== "form-standard" && typeof switchToCalcMode === "function") {
      switchToCalcMode("standard");
    }

    // 🔽 AUTO SCROLL TO TOP (追加)
    requestAnimationFrame(() => {
      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });
    });
  });
});

// --- Calc button enable/disable ---
(function () {
  const COMBO_RULES = {
    "form-standard": {
      top: ["blade"]
    },
    "form-cx": {
      top: ["lockChip", "mainBlade", "assistBlade"]
    },
    "form-cxExpand": {
      top: ["lockChip", "metalBlade", "assistBlade"]
    }
  };

  function isComboComplete(form) {
    const rules = COMBO_RULES[form.id];
    if (!rules) return false;

    // Check all top parts are selected
    for (const name of rules.top) {
      const sel = form.querySelector(`[name="${name}"]`);
      if (!sel || sel.value === "") return false;
    }

    // Bottom: ratchet must be picked (real ratchet OR "No Ratchet" sentinel), and bit must be picked.
    const rSel = form.querySelector('[name="ratchet"]');
    const bSel = form.querySelector('[name="bit"]');
    if (!bSel || bSel.value === "") return false;
    if (!rSel || rSel.value === "") return false;
    return true;
  }

  function updateCalcBtn(form) {
    const btn = form.querySelector(".calc-btn");
    if (!btn) return;
    btn.disabled = !isComboComplete(form);
  }

  document.querySelectorAll(".calc-form").forEach(form => {
    // Disable on init
    const btn = form.querySelector(".calc-btn");
    if (btn) btn.disabled = true;

    // Listen to all selects in the form
    form.querySelectorAll("select").forEach(sel => {
      sel.addEventListener("change", () => updateCalcBtn(form));
    });
  });

  // Re-disable after reset
  document.querySelectorAll(".btn-reset").forEach(btn => {
    const form = btn.closest("form");
    if (form) {
      btn.addEventListener("click", () => {
        requestAnimationFrame(() => updateCalcBtn(form));
      });
    }
  });

  // Re-enable after lucky/random fills all fields
  window._updateCalcBtn = updateCalcBtn;
})();

// --- I'm Feeling Lucky ---
function isExclusive(item) { return !!(item && item.exclusive === true); }

function nonExclusiveIndices(arr) {
  const idxs = [];
  arr.forEach((item, i) => { if (!isExclusive(item)) idxs.push(i); });
  return idxs.length > 0 ? idxs : arr.map((_, i) => i);
}

function randIdx(arr) {
  const idxs = nonExclusiveIndices(arr);
  return idxs[Math.floor(Math.random() * idxs.length)];
}

function getModeWeight(item) {
  if (item.modes && item.modes.length > 0) {
    const mode = item.modes[item.currentMode || 0];
    if (mode && mode.weight != null) return mode.weight;
  }
  return item.weight || 0;
}

function heaviestIdx(arr) {
  let max = -1, idx = 0, found = false;
  arr.forEach((item, i) => {
    if (isExclusive(item)) return;
    const w = getModeWeight(item);
    if (!found || w > max) { max = w; idx = i; found = true; }
  });
  return idx;
}

function lightestIdx(arr) {
  let min = Infinity, idx = 0, found = false;
  arr.forEach((item, i) => {
    if (isExclusive(item)) return;
    const w = getModeWeight(item) || Infinity;
    if (!found || w < min) { min = w; idx = i; found = true; }
  });
  return idx;
}

function getModeStat(item, key) {
  if (item.modes && item.modes.length > 0) {
    const mode = item.modes[item.currentMode || 0];
    if (mode && mode[key] != null) return mode[key];
  }
  return item[key] || 0;
}

function highestStatIdx(arr, key) {
  let max = -Infinity, idx = 0, found = false;
  arr.forEach((item, i) => {
    if (isExclusive(item)) return;
    const v = getModeStat(item, key);
    if (!found || v > max) { max = v; idx = i; found = true; }
  });
  return idx;
}

function getWrapper(form, name) { return form.querySelector(`[name="${name}"]`).nextElementSibling; }

// --- Settings ---
function initSettingDropdown(id, storageKey, defaultVal, onChange) {
  const dropdown = document.getElementById(id);
  const btn = dropdown.querySelector(".setting-dropdown-btn");
  const menu = dropdown.querySelector(".setting-dropdown-menu");
  const text = dropdown.querySelector(".setting-dropdown-text");
  const options = dropdown.querySelectorAll(".setting-dropdown-option");

  let value = localStorage.getItem(storageKey) || defaultVal;

  // A value left in localStorage by an older build may no longer be a valid
  // option (e.g. retired Random-button modes like "minweight"). If it doesn't
  // match any menu entry, fall back to the default and re-persist — otherwise
  // the stale value keeps driving onChange even though it can't be re-selected.
  if (!dropdown.querySelector(`.setting-dropdown-option[data-value="${value}"]`)) {
    value = defaultVal;
    localStorage.setItem(storageKey, value);
  }

  // Init from saved value
  btn.dataset.value = value;
  const saved = dropdown.querySelector(`.setting-dropdown-option[data-value="${value}"]`);
  if (saved) {
    text.textContent = saved.textContent;
    options.forEach(o => o.classList.remove("active"));
    saved.classList.add("active");
  }

  let sized = false;
  btn.addEventListener("click", () => {
    menu.classList.toggle("hidden");
    if (!sized && !menu.classList.contains("hidden") && options.length > 4) {
      const h = options[0].getBoundingClientRect().height;
      if (h > 0) menu.style.maxHeight = (h * 4) + "px";
      sized = true;
    }
  });

  options.forEach(option => {
    option.addEventListener("click", () => {
      value = option.dataset.value;
      btn.dataset.value = value;
      text.textContent = option.textContent;
      options.forEach(o => o.classList.remove("active"));
      option.classList.add("active");
      menu.classList.add("hidden");
      localStorage.setItem(storageKey, value);
      onChange(value);
    });
  });

  document.addEventListener("click", (e) => {
    if (!dropdown.contains(e.target)) menu.classList.add("hidden");
  });

  onChange(value);

  // The returned getter also carries a `.set` so a value can be applied
  // programmatically (used by the Revox-Admin theme auto-default in auth.js).
  const getter = () => value;
  getter.set = (v) => {
    const opt = dropdown.querySelector(`.setting-dropdown-option[data-value="${v}"]`);
    if (!opt || v === value) return;
    value = v;
    btn.dataset.value = v;
    text.textContent = opt.textContent;
    options.forEach(o => o.classList.toggle("active", o === opt));
    localStorage.setItem(storageKey, v);
    onChange(v);
  };
  return getter;
}

// Theme setting — exposed so auth.js can apply the Revox-Admin default.
window.themeSetting = initSettingDropdown("setting-theme", "theme", "dark", (val) => {
  document.body.classList.remove("dark-mode", "light-mode", "space-mode", "tropical-mode", "stormy-mode", "mono-mode", "love-mode", "forest-mode", "revox-mode", "gold-mode", "silver-mode", "bronze-mode", "sorcerersupreme-mode", "deepsea-mode", "valkyrie-mode");
  // The default theme has its own class too, so its black-and-green look
  // can be styled without leaking into the other themes.
  if (val === "dark") document.body.classList.add("dark-mode");
  if (val === "light") document.body.classList.add("light-mode");
  if (val === "space") document.body.classList.add("space-mode");
  if (val === "tropical") document.body.classList.add("tropical-mode");
  if (val === "stormy") document.body.classList.add("stormy-mode");
  if (val === "mono") document.body.classList.add("mono-mode");
  if (val === "love") document.body.classList.add("love-mode");
  if (val === "forest") document.body.classList.add("forest-mode");
  if (val === "revox") document.body.classList.add("revox-mode");
  // Medal themes (unlocked by a top-3 ranking position) are dark-based.
  if (val === "gold") document.body.classList.add("gold-mode");
  if (val === "silver") document.body.classList.add("silver-mode");
  if (val === "bronze") document.body.classList.add("bronze-mode");
  // Achievement theme (unlocked by the Sorcerer Supreme title, awarded at
  // 100 wins). Dark-based, like the medal themes.
  if (val === "sorcerersupreme") document.body.classList.add("sorcerersupreme-mode");
  // Deep Sea — unlocked by the Deep Sea title (100 wins with Shark Scale).
  if (val === "deepsea") document.body.classList.add("deepsea-mode");
  // The Valkyrie — unlocked by The Valkyrie title (100 wins with Glory Valkyrie).
  if (val === "valkyrie") document.body.classList.add("valkyrie-mode", "light-mode"); // a light theme: Light's base + Valkyrie colours
  // #app-title-logo (the Rise Up wordmark) needs nothing here: style.css
  // picks the white or black artwork from the body theme class.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = val === "light" ? "#f6f8fa"
    : val === "space" ? "#0b0d1a"
    : val === "tropical" ? "#fff6e6"
    : val === "stormy" ? "#1e2330"
    : val === "mono" ? "#000000"
    : val === "love" ? "#fff0f5"
    : val === "forest" ? "#f0f4e8"
    : val === "revox" ? "#15151a"
    : val === "gold" ? "#1a1408"
    : val === "silver" ? "#14171a"
    : val === "bronze" ? "#1a1109"
    : val === "sorcerersupreme" ? "#111214"
    : val === "deepsea" ? "#0e0a28"
    : val === "valkyrie" ? "#eef2f7"
    : "#0a4797";
  document.querySelectorAll('img.footer-logo').forEach(img => {
    img.src = (val === "light" || val === "tropical" || val === "love" || val === "forest" || val === "valkyrie") ? "assets/icons/revoxNameLight.webp" : "assets/icons/revoxName.webp";
  });
});

// Stat display setting
initSettingDropdown("setting-stat-display", "statDisplay", "bar", (val) => {
  statDisplayMode = val;
});

// Scoreboard mode — always advanced
let scoreboardMode = "advanced";

// Random button mode setting
let randomModeValue;
const getRandomMode = initSettingDropdown("setting-random-mode", "randomMode", "random", (val) => {
  randomModeValue = val;
  updateLuckyButtons();
});

// The Additional button has just two modes: Random and Meta.
function updateLuckyButtons() {
  document.querySelectorAll(".btn-lucky").forEach(btn => {
    if (randomModeValue === "meta") {
      btn.innerHTML = '<img src="assets/icons/confrontation.png" alt="Meta" class="icon-meta"><span class="btn-label">Meta</span>';
      btn.setAttribute("aria-label", "Meta Combo");
      btn.title = "Meta Combo";
    } else {
      btn.innerHTML = '<img src="assets/icons/dice.png" alt="Random"><span class="btn-label">Random</span>';
      btn.setAttribute("aria-label", "Random Combo");
      btn.title = "Random Combo";
    }
  });
}

// ---- Bit-pool helpers for the lucky selectors ----
function bestIdxByPredicate(arr, predicate, scoreFn, compare) {
  // compare(newScore, bestScore) should return true when newScore is preferred
  let bestI = -1, bestS = null;
  arr.forEach((item, i) => {
    if (isExclusive(item)) return;
    if (!predicate(item)) return;
    const s = scoreFn(item);
    if (bestI < 0 || compare(s, bestS)) { bestI = i; bestS = s; }
  });
  return bestI;
}

const isNormalBit = b => !b.isRatchetBit;
const isRBBit = b => !!b.isRatchetBit;

function selectBottomByWeight(form, preferMin) {
  const cmp = preferMin ? ((a, b) => a < b) : ((a, b) => a > b);
  const score = preferMin
    ? (p) => (p.weight == null ? Infinity : p.weight)
    : (p) => (p.weight || 0);

  const bestRatchet = bestIdxByPredicate(DATA.ratchets, () => true, score, cmp);
  const bestRegBit = bestIdxByPredicate(DATA.bits, isNormalBit, score, cmp);
  const bestRBBit = bestIdxByPredicate(DATA.bits, isRBBit, score, cmp);

  const regularTotal = (DATA.ratchets[bestRatchet]?.weight || 0) + (DATA.bits[bestRegBit]?.weight || 0);
  const rbTotal = DATA.bits[bestRBBit]?.weight || 0;

  const pickRB = preferMin
    ? (bestRBBit >= 0 && rbTotal < regularTotal)
    : (bestRBBit >= 0 && rbTotal > regularTotal);

  if (pickRB) {
    getWrapper(form, "ratchet")._select(NO_RATCHET);
    getWrapper(form, "bit")._select(bestRBBit);
  } else {
    if (bestRatchet >= 0) getWrapper(form, "ratchet")._select(bestRatchet);
    if (bestRegBit >= 0) getWrapper(form, "bit")._select(bestRegBit);
  }
}

function selectBottomRegularByWeight(form, preferMin, ratchetFilter) {
  // Picks ratchet + regular bit (excludes ratchet-bit-flagged bits).
  const cmp = preferMin ? ((a, b) => a < b) : ((a, b) => a > b);
  const score = preferMin
    ? (p) => (p.weight == null ? Infinity : p.weight)
    : (p) => (p.weight || 0);
  const bestRatchet = bestIdxByPredicate(DATA.ratchets, ratchetFilter || (() => true), score, cmp);
  const bestRegBit = bestIdxByPredicate(DATA.bits, isNormalBit, score, cmp);
  if (bestRatchet >= 0) getWrapper(form, "ratchet")._select(bestRatchet);
  if (bestRegBit >= 0) getWrapper(form, "bit")._select(bestRegBit);
}

function selectHeaviestRBBit(form) {
  // Bullet Griffon: forces NO_RATCHET but its bit must be a normal (non-RB)
  // bit because the blade itself supplies the ratchet portion. Picking an
  // isRBBit here would produce an invalid combo per the form's filter at
  // bladeSel.change → bitWrapper._setFilter(b => !b.isRatchetBit).
  const idx = bestIdxByPredicate(DATA.bits, isNormalBit, b => b.weight || 0, (a, b) => a > b);
  if (idx >= 0) {
    getWrapper(form, "ratchet")._select(NO_RATCHET);
    getWrapper(form, "bit")._select(idx);
  }
}

function selectMaxWeight(form, mode) {
  if (mode === "standard") {
    const bladeIdx = heaviestIdx(DATA.blades);
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (isExpandCxBlade(DATA.blades[bladeIdx])) {
      selectHeaviestRBBit(form);
    } else if (codename === "CLOCKMIRAGE") {
      selectBottomRegularByWeight(form, false, r => r.name.endsWith("5"));
    } else {
      selectBottomByWeight(form, false);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(heaviestIdx(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(heaviestIdx(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(heaviestIdx(DATA.assistBlades));
    selectBottomByWeight(form, false);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(heaviestIdx(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(heaviestIdx(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(heaviestIdx(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(heaviestIdx(DATA.assistBlades));
    selectBottomByWeight(form, false);
  }
}

function selectMinWeight(form, mode) {
  if (mode === "standard") {
    const bladeIdx = lightestIdx(DATA.blades);
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (isExpandCxBlade(DATA.blades[bladeIdx])) {
      const idx = bestIdxByPredicate(DATA.bits, isNormalBit, b => b.weight ?? Infinity, (a, b) => a < b);
      if (idx >= 0) {
        getWrapper(form, "ratchet")._select(NO_RATCHET);
        getWrapper(form, "bit")._select(idx);
      }
    } else if (codename === "CLOCKMIRAGE") {
      selectBottomRegularByWeight(form, true, r => r.name.endsWith("5"));
    } else {
      selectBottomByWeight(form, true);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(lightestIdx(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(lightestIdx(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(lightestIdx(DATA.assistBlades));
    selectBottomByWeight(form, true);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(lightestIdx(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(lightestIdx(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(lightestIdx(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(lightestIdx(DATA.assistBlades));
    selectBottomByWeight(form, true);
  }
}

function selectBottomByStat(form, key) {
  const statOf = (item) => getModeStat(item, key);
  const cmp = (a, b) => a > b;

  const bestRatchet = bestIdxByPredicate(DATA.ratchets, () => true, statOf, cmp);
  const bestRegBit = bestIdxByPredicate(DATA.bits, isNormalBit, statOf, cmp);
  const bestRBBit = bestIdxByPredicate(DATA.bits, isRBBit, statOf, cmp);

  const regularTotal = statOf(DATA.ratchets[bestRatchet] || {}) + statOf(DATA.bits[bestRegBit] || {});
  const rbTotal = statOf(DATA.bits[bestRBBit] || {});

  if (bestRBBit >= 0 && rbTotal > regularTotal) {
    getWrapper(form, "ratchet")._select(NO_RATCHET);
    getWrapper(form, "bit")._select(bestRBBit);
  } else {
    if (bestRatchet >= 0) getWrapper(form, "ratchet")._select(bestRatchet);
    if (bestRegBit >= 0) getWrapper(form, "bit")._select(bestRegBit);
  }
}

function selectMaxStat(form, mode, key) {
  const pickIdx = (arr) => highestStatIdx(arr, key);
  const statOf = (item) => getModeStat(item, key);

  if (mode === "standard") {
    const bladeIdx = pickIdx(DATA.blades);
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (isExpandCxBlade(DATA.blades[bladeIdx])) {
      const idx = bestIdxByPredicate(DATA.bits, isNormalBit, statOf, (a, b) => a > b);
      if (idx >= 0) {
        getWrapper(form, "ratchet")._select(NO_RATCHET);
        getWrapper(form, "bit")._select(idx);
      }
    } else if (codename === "CLOCKMIRAGE") {
      const bestRatchet = bestIdxByPredicate(DATA.ratchets, r => r.name.endsWith("5"), statOf, (a, b) => a > b);
      const bestRegBit = bestIdxByPredicate(DATA.bits, isNormalBit, statOf, (a, b) => a > b);
      if (bestRatchet >= 0) getWrapper(form, "ratchet")._select(bestRatchet);
      if (bestRegBit >= 0) getWrapper(form, "bit")._select(bestRegBit);
    } else {
      selectBottomByStat(form, key);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(pickIdx(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(pickIdx(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(pickIdx(DATA.assistBlades));
    selectBottomByStat(form, key);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(pickIdx(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(pickIdx(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(pickIdx(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(pickIdx(DATA.assistBlades));
    selectBottomByStat(form, key);
  }
}

const selectMaxAtk = (form, mode) => selectMaxStat(form, mode, "atk");
const selectMaxDef = (form, mode) => selectMaxStat(form, mode, "def");
const selectMaxSta = (form, mode) => selectMaxStat(form, mode, "sta");

function randIdxFromPredicate(arr, predicate) {
  const idxs = [];
  arr.forEach((item, i) => { if (!isExclusive(item) && predicate(item)) idxs.push(i); });
  if (idxs.length === 0) return -1;
  return idxs[Math.floor(Math.random() * idxs.length)];
}

function selectRandomBottom(form) {
  // 5% chance to pick a ratchet-bit-flagged bit; otherwise regular ratchet + bit.
  if (Math.random() < 0.05) {
    const rbIdx = randIdxFromPredicate(DATA.bits, isRBBit);
    if (rbIdx >= 0) {
      getWrapper(form, "ratchet")._select(NO_RATCHET);
      getWrapper(form, "bit")._select(rbIdx);
      return;
    }
  }
  getWrapper(form, "ratchet")._select(randIdx(DATA.ratchets));
  const regIdx = randIdxFromPredicate(DATA.bits, isNormalBit);
  if (regIdx >= 0) getWrapper(form, "bit")._select(regIdx);
}

function selectRandom(form, mode) {
  if (mode === "standard") {
    // expandCx ("UX Expand") blades are only reachable via Combine mode, so
    // Random in the normal BX line excludes them too.
    const bladeIdx = randIdxFromPredicate(DATA.blades, b => !isExpandCxBlade(b));
    if (bladeIdx < 0) return;
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (codename === "CLOCKMIRAGE") {
      const valid = DATA.ratchets.map((r, i) => ({ r, i })).filter(x => x.r.name.endsWith("5"));
      getWrapper(form, "ratchet")._select(valid[Math.floor(Math.random() * valid.length)].i);
      const regIdx = randIdxFromPredicate(DATA.bits, isNormalBit);
      if (regIdx >= 0) getWrapper(form, "bit")._select(regIdx);
    } else {
      selectRandomBottom(form);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(randIdx(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(randIdx(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(randIdx(DATA.assistBlades));
    selectRandomBottom(form);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(randIdx(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(randIdx(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(randIdx(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(randIdx(DATA.assistBlades));
    selectRandomBottom(form);
  }
}

// --- Meta (random combo from parts flagged meta:true; falls back to full list) ---
function selectMeta(form, mode) {
  // `extraFilter` narrows the candidates before the meta preference is applied
  // (Clock Mirage restricts the ratchet slot to names ending in "5"), so the
  // meta-first-then-fallback rule still runs *inside* that narrowed pool.
  // Indices are always resolved against the original array.
  const pickMeta = (arr, extraFilter) => {
    const allowed = extraFilter ? arr.filter(p => p && extraFilter(p)) : arr;
    const eligible = allowed.filter(p => p && !isExclusive(p));
    const base = eligible.length > 0 ? eligible : allowed;
    const metas = base.filter(p => p.meta === true);
    const pool = metas.length > 0 ? metas : base;
    if (pool.length === 0) return -1;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return arr.indexOf(chosen);
  };

  // Meta bit = prefer meta-flagged *regular* bit (skip ratchet-bit items so ratchet slot is used).
  const pickMetaBit = () => {
    const eligible = DATA.bits.filter(b => !isExclusive(b) && isNormalBit(b));
    const metas = eligible.filter(b => b.meta === true);
    const pool = metas.length > 0 ? metas : eligible;
    if (pool.length === 0) return -1;
    return DATA.bits.indexOf(pool[Math.floor(Math.random() * pool.length)]);
  };

  if (mode === "standard") {
    const bladeIdx = pickMeta(DATA.blades);
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (isExpandCxBlade(DATA.blades[bladeIdx])) {
      const idx = randIdxFromPredicate(DATA.bits, isNormalBit);
      if (idx >= 0) {
        getWrapper(form, "ratchet")._select(NO_RATCHET);
        getWrapper(form, "bit")._select(idx);
      }
    } else if (codename === "CLOCKMIRAGE") {
      // Clock Mirage only accepts a ratchet whose name ends in "5" — and among
      // those, Meta should pick a meta-flagged one (7-55), falling back to the
      // rest of the -5 pool only if none are flagged. This previously picked
      // uniformly across every -5 ratchet on the grounds that none carried the
      // meta flag; that stopped being true, so Meta was handing out non-meta
      // ratchets like 3-85 and M-85.
      const rIdx = pickMeta(DATA.ratchets, r => r.name.endsWith("5"));
      if (rIdx >= 0) getWrapper(form, "ratchet")._select(rIdx);
      const bIdx = pickMetaBit();
      if (bIdx >= 0) getWrapper(form, "bit")._select(bIdx);
    } else {
      getWrapper(form, "ratchet")._select(pickMeta(DATA.ratchets));
      const bIdx = pickMetaBit();
      if (bIdx >= 0) getWrapper(form, "bit")._select(bIdx);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(randIdx(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(pickMeta(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(randIdx(DATA.assistBlades));
    getWrapper(form, "ratchet")._select(pickMeta(DATA.ratchets));
    const bIdx = pickMetaBit();
    if (bIdx >= 0) getWrapper(form, "bit")._select(bIdx);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(randIdx(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(pickMeta(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(randIdx(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(randIdx(DATA.assistBlades));
    getWrapper(form, "ratchet")._select(pickMeta(DATA.ratchets));
    const bIdx = pickMetaBit();
    if (bIdx >= 0) getWrapper(form, "bit")._select(bIdx);
  }
}

// --- Combo of the Day (date-seeded deterministic selection) ---
function dateSeededRng(seed) {
  let h = seed;
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function selectComboOfDay(form, mode) {
  const today = new Date();
  const dateStr = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}-${mode}`;
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) seed = ((seed << 5) - seed + dateStr.charCodeAt(i)) | 0;
  const rng = dateSeededRng(seed);
  const pick = (arr) => {
    const idxs = nonExclusiveIndices(arr);
    return idxs[Math.floor(rng() * idxs.length)];
  };
  const pickFromPredicate = (arr, predicate) => {
    const idxs = [];
    arr.forEach((item, i) => { if (!isExclusive(item) && predicate(item)) idxs.push(i); });
    if (idxs.length === 0) return -1;
    return idxs[Math.floor(rng() * idxs.length)];
  };
  const pickBottom = (form) => {
    // 5% chance (seeded) to pick a ratchet-bit bit
    if (rng() < 0.05) {
      const rbIdx = pickFromPredicate(DATA.bits, isRBBit);
      if (rbIdx >= 0) {
        getWrapper(form, "ratchet")._select(NO_RATCHET);
        getWrapper(form, "bit")._select(rbIdx);
        return;
      }
    }
    getWrapper(form, "ratchet")._select(pick(DATA.ratchets));
    const regIdx = pickFromPredicate(DATA.bits, isNormalBit);
    if (regIdx >= 0) getWrapper(form, "bit")._select(regIdx);
  };

  if (mode === "standard") {
    const bladeIdx = pick(DATA.blades);
    getWrapper(form, "blade")._select(bladeIdx);
    const codename = DATA.blades[bladeIdx].codename;

    if (isExpandCxBlade(DATA.blades[bladeIdx])) {
      const idx = pickFromPredicate(DATA.bits, isNormalBit);
      if (idx >= 0) {
        getWrapper(form, "ratchet")._select(NO_RATCHET);
        getWrapper(form, "bit")._select(idx);
      }
    } else if (codename === "CLOCKMIRAGE") {
      const valid = DATA.ratchets.map((r, i) => ({ r, i })).filter(x => x.r.name.endsWith("5"));
      getWrapper(form, "ratchet")._select(valid[Math.floor(rng() * valid.length)].i);
      const regIdx = pickFromPredicate(DATA.bits, isNormalBit);
      if (regIdx >= 0) getWrapper(form, "bit")._select(regIdx);
    } else {
      pickBottom(form);
    }
  } else if (mode === "cx") {
    getWrapper(form, "lockChip")._select(pick(DATA.lockChips));
    getWrapper(form, "mainBlade")._select(pick(DATA.mainBlades));
    getWrapper(form, "assistBlade")._select(pick(DATA.assistBlades));
    pickBottom(form);
  } else if (mode === "cxExpand") {
    getWrapper(form, "lockChip")._select(pick(DATA.lockChips));
    getWrapper(form, "metalBlade")._select(pick(DATA.metalBlades));
    getWrapper(form, "overBlade")._select(pick(DATA.overBlades));
    getWrapper(form, "assistBlade")._select(pick(DATA.assistBlades));
    pickBottom(form);
  }
}

document.querySelectorAll(".btn-lucky").forEach(btn => {
  btn.addEventListener("click", () => {
    // Random can land on any line, not just the current BX / UX one.
    const modes = ["standard", "cx", "cxExpand"];
    const mode = modes[Math.floor(Math.random() * modes.length)];
    // Switch to (and reset) that line, then fill + calculate.
    if (typeof switchToCalcMode === "function") switchToCalcMode(mode);
    const form = document.getElementById("form-" + mode);
    if (!form) return;

    if (randomModeValue === "meta") {
      selectMeta(form, mode);
    } else {
      selectRandom(form, mode);
    }

    form.requestSubmit();
  });
});


// ===== Result popup =====
// #result lives inside #result-popup. Every calculation shows it by removing
// .hidden (and Reset hides it), so the overlay simply follows that class. ×,
// a tap outside the card, or Esc closes it by hiding #result again.
(function resultPopup() {
  const pop = document.getElementById("result-popup");
  const result = document.getElementById("result");
  if (!pop || !result) return;
  const card = pop.querySelector(".result-popup-card");
  const sync = () => {
    const open = !result.classList.contains("hidden");
    const wasOpen = !pop.classList.contains("hidden");
    pop.classList.toggle("hidden", !open);
    document.body.classList.toggle("result-popup-open", open);
    if (open && !wasOpen && card) card.scrollTop = 0;
  };
  new MutationObserver(sync).observe(result, { attributes: true, attributeFilter: ["class"] });
  sync();
  const close = () => result.classList.add("hidden");
  pop.querySelector(".result-popup-close")?.addEventListener("click", close);
  pop.addEventListener("click", e => { if (e.target === pop) close(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !pop.classList.contains("hidden")) close();
  });
})();
