// docs/js/charts.js — the small chart kit shared by the Admin and Organizer
// pages. Plain HTML (no library):
//   XCharts.columns(...)  a month-by-month column chart, optional measure tabs,
//                         a hover/tap tooltip and a "Show table" view;
//   XCharts.bars(...)     labelled horizontal bars, largest first;
//   XCharts.wire(root, onTab) hooks up the tooltips and tabs after render.
// Bars are one hue (magnitude). The greens are validated against each
// surface — see the ADMIN DASHBOARD block in style.css.
(function () {
  "use strict";

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  function plural(n, one, many) { return fmt(n) + " " + (n === 1 ? one : many); }

  function monthKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  }
  function monthDate(key) {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1);
  }
  function monthShort(key) { return monthDate(key).toLocaleDateString("en-US", { month: "short" }); }
  function monthLong(key) { return monthDate(key).toLocaleDateString("en-US", { month: "long", year: "numeric" }); }
  // The last n month keys, oldest first, ending this month.
  function lastMonths(n) {
    const now = new Date();
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    return out;
  }

  function niceMax(v) {
    if (v <= 4) return 4;
    const step = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) { if (m * step >= v) return m * step; }
    return 10 * step;
  }

  // opts: { title, sub, months, values, unit: [one, many], tabs: [{id, label}],
  //         active, table: { head: [...], rows: [[...]] } }
  function columns(opts) {
    const months = opts.months;
    const values = opts.values;
    const unit = opts.unit || ["", ""];
    const top = niceMax(Math.max(1, ...values));
    const last = months.length - 1;
    const cols = months.map((k, i) => {
      const v = values[i] || 0;
      const h = v ? Math.max(2, (v / top) * 100) : 0;
      const label = monthLong(k) + ": " + plural(v, unit[0], unit[1]);
      const yr = (i === 0 || k.endsWith("-01")) ? `<em>${k.slice(2, 4)}</em>` : "";
      return `
        <button type="button" class="adm-col${i === last ? " is-current" : ""}" data-tip="${esc(label)}" aria-label="${esc(label)}">
          <span class="adm-col-track">
            <span class="adm-col-bar" style="height:${h}%">${i === last && v ? `<b class="adm-col-value">${fmt(v)}</b>` : ""}</span>
          </span>
          <span class="adm-col-label">${esc(monthShort(k))}${yr}</span>
        </button>`;
    }).join("");
    const tabs = (opts.tabs || []).map(t =>
      `<button type="button" class="org-sort${opts.active === t.id ? " is-active" : ""}" data-metric="${esc(t.id)}">${esc(t.label)}</button>`).join("");
    const table = opts.table ? `
        <details class="adm-table"><summary>Show table</summary>
          <table><thead><tr>${opts.table.head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
          <tbody>${opts.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>
        </details>` : "";
    return `
      <section class="adm-card">
        <div class="adm-card-head">
          <h3>${esc(opts.title)}</h3>
          ${tabs ? `<div class="adm-tabs" role="group" aria-label="Measure">${tabs}</div>` : ""}
        </div>
        ${opts.sub ? `<p class="adm-sub">${esc(opts.sub)}</p>` : ""}
        <div class="adm-columns">
          <div class="adm-grid" aria-hidden="true">
            ${[top, top / 2, 0].map(t => `<span><i>${fmt(t)}</i></span>`).join("")}
          </div>
          <div class="adm-cols">${cols}</div>
          <div class="adm-tip hidden" role="status"></div>
        </div>
        ${table}
      </section>`;
  }

  // items: [{ label, value }]; valueText(item) -> the text at the bar's end.
  function bars(title, sub, items, valueText, emptyText) {
    if (!items.length) {
      return `<section class="adm-card"><div class="adm-card-head"><h3>${esc(title)}</h3></div>
        <p class="adm-empty">${esc(emptyText || "Nothing yet.")}</p></section>`;
    }
    const max = Math.max(...items.map(i => i.value), 1);
    const rows = items.map(i => `
      <li class="adm-bar" title="${esc(i.label + ": " + valueText(i))}">
        <span class="adm-bar-label">${esc(i.label)}</span>
        <span class="adm-bar-track"><span class="adm-bar-fill" style="width:${i.value ? Math.max(1.5, (i.value / max) * 100) : 0}%"></span></span>
        <span class="adm-bar-value">${esc(valueText(i))}</span>
      </li>`).join("");
    return `
      <section class="adm-card">
        <div class="adm-card-head"><h3>${esc(title)}</h3></div>
        ${sub ? `<p class="adm-sub">${esc(sub)}</p>` : ""}
        <ul class="adm-bars">${rows}</ul>
      </section>`;
  }

  // After the HTML is in the page: column tooltips, and the measure tabs.
  function wire(root, onTab) {
    root.querySelectorAll("[data-metric]").forEach(b => b.addEventListener("click", () => onTab && onTab(b.dataset.metric)));
    root.querySelectorAll(".adm-columns").forEach(box => {
      const tip = box.querySelector(".adm-tip");
      if (!tip) return;
      const cols = box.querySelectorAll(".adm-col");
      const show = col => {
        tip.textContent = col.dataset.tip;
        tip.classList.remove("hidden");
        const b = box.getBoundingClientRect();
        const c = col.getBoundingClientRect();
        const w = tip.offsetWidth;
        tip.style.left = Math.max(0, Math.min(b.width - w, c.left - b.left + c.width / 2 - w / 2)) + "px";
        cols.forEach(o => o.classList.toggle("is-hover", o === col));
      };
      const hide = () => { tip.classList.add("hidden"); cols.forEach(o => o.classList.remove("is-hover")); };
      cols.forEach(col => {
        col.addEventListener("pointerenter", () => show(col));
        col.addEventListener("focus", () => show(col));
        col.addEventListener("click", () => show(col));
        col.addEventListener("blur", hide);
      });
      box.addEventListener("pointerleave", hide);
    });
  }

  window.XCharts = { esc, fmt, plural, monthKey, monthShort, monthLong, lastMonths, columns, bars, wire };
})();
