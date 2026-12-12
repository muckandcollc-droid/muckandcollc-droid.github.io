/* Guided by the Grain — Free Live-Edge Studio Calculators
 * Muck & Co. Press · White Lake, Michigan
 * Formulas match the book exactly (Ch. 3, 11, 12, Build 6 Cost Box, Appendix A).
 * No tracking, no cookies, no external requests.
 */

/* ======================================================================
 * 1) BOOK LINKS — paste the live Amazon URLs here when KDP goes live.
 *    Leave a value as "" and its button shows the "Launching" notice.
 * ==================================================================== */
var BOOK_LINKS = {
  hardcover: "",            // e.g. "https://www.amazon.com/dp/XXXXXXXXXX"
  paperback: "",            // e.g. "https://www.amazon.com/dp/XXXXXXXXXX"
  googleBooks: "",          // optional Google Books preview URL
  hardcoverPrice: "$49.99",
  paperbackPrice: "$29.99",
  hardcoverIsbn: "979-8-1515-0745-5",
  pendingLabel: "Launching on Amazon KDP — Hardcover ISBN 979-8-1515-0745-5"
};

/* ======================================================================
 * 2) PURE MATH (also exported for the Node unit tests)
 * ==================================================================== */
var GBTG = (function () {
  // USDA Wood Handbook, FPL-GTR-190 (2010), Table 13-5, tangential Ct
  var SPECIES = {
    walnut:   { name: "Black walnut",            ct: 0.00274 },
    maple:    { name: "Sugar (hard) maple",      ct: 0.00353 },
    whiteoak: { name: "White oak (commercial)",  ct: 0.00365 },
    cherry:   { name: "Black cherry",            ct: 0.00248 },
    redcedar: { name: "Western redcedar",        ct: 0.00234 }
  };
  var IN3_PER_GAL = 231, L_PER_GAL = 3.785411784, SCREW_CLEARANCE = 1 / 32;

  function ceil16(x) { return Math.ceil(x * 16 - 1e-9) / 16; }
  function round16(x) { return Math.round(x * 16) / 16; }
  function fraction(x) {
    // nearest 1/16 inch as a reduced fraction string
    var n = Math.round(x * 16), whole = Math.floor(n / 16), rem = n % 16, d = 16;
    while (rem && rem % 2 === 0) { rem /= 2; d /= 2; }
    if (!rem) return whole + "";
    return (whole ? whole + " " : "") + rem + "/" + d;
  }

  function woodMovement(speciesKey, widthIn, mcSwingPct) {
    var sp = SPECIES[speciesKey];
    var dW = widthIn * sp.ct * mcSwingPct;               // ΔW = W × Ct × ΔMC
    var slotTravel = ceil16(dW + SCREW_CLEARANCE);        // total cross-grain travel at outermost fastener
    return {
      species: sp.name, ct: sp.ct, width: widthIn, mcSwing: mcSwingPct,
      movement: dW, movementFrac: fraction(dW), perSide: dW / 2,
      slotTravel: slotTravel, slotTravelFrac: fraction(slotTravel)
    };
  }

  function epoxyVolume(lengthIn, widthIn, depthIn, allowancePct, layerMaxIn, pricePerGal) {
    var in3 = lengthIn * widthIn * depthIn;
    var baseGal = in3 / IN3_PER_GAL;
    var factor = 1 + (allowancePct || 0) / 100;
    var gal = baseGal * factor;
    var out = {
      cubicInches: in3, cubicInchesWithAllowance: in3 * factor,
      baseGallons: baseGal, gallons: gal, liters: gal * L_PER_GAL, flOz: gal * 128,
      layers: layerMaxIn > 0 ? Math.ceil(depthIn / layerMaxIn - 1e-9) : null,
      cost: pricePerGal > 0 ? gal * pricePerGal : null
    };
    return out;
  }

  function commissionPrice(i) {
    var materials = i.boardFeet * i.pricePerBF + i.otherMaterials;
    var labor = i.hours * i.rate;
    var overhead = (materials + labor) * i.overheadPct / 100;
    var fullCost = materials + labor + overhead;
    var divisor = 1 - i.marginPct / 100;
    var exact = fullCost / divisor;
    var retail = Math.round(exact / 10) * 10;             // nearest $10
    return {
      materials: materials, labor: labor, overhead: overhead, fullCost: fullCost,
      exactPrice: exact, retail: retail, profit: retail - fullCost,
      marginActual: retail > 0 ? (retail - fullCost) / retail : 0,
      deposit: Math.round(retail / 2), balance: retail - Math.round(retail / 2)
    };
  }

  function outsourceFeeFromSize(lengthIn, widthIn, sides, ratePerSqFtPerSide) {
    return lengthIn * widthIn / 144 * sides * ratePerSqFtPerSide;   // book formula
  }

  function flattenBreakEven(i) {
    var outsourcePerSlab = i.fee + (i.extraOutsource || 0);
    var inHousePerSlab = i.hours * i.rate + (i.consumables || 0);
    var savingsPerSlab = outsourcePerSlab - inHousePerSlab;
    var annualOutsource = i.slabsPerYear * outsourcePerSlab;
    var annualInHouseRunning = i.slabsPerYear * inHousePerSlab;
    var yearOneInHouse = i.equipment + annualInHouseRunning;
    var breakEven = savingsPerSlab > 0 ? i.equipment / savingsPerSlab : Infinity;
    var bookBreakEven = outsourcePerSlab > 0 ? i.equipment / outsourcePerSlab : Infinity; // equipment ÷ outsourced cost (Ch. 3)
    var paybackMonths = (savingsPerSlab > 0 && i.slabsPerYear > 0) ? breakEven / (i.slabsPerYear / 12) : Infinity;
    return {
      outsourcePerSlab: outsourcePerSlab, inHousePerSlab: inHousePerSlab, savingsPerSlab: savingsPerSlab,
      annualOutsource: annualOutsource, annualInHouseRunning: annualInHouseRunning, yearOneInHouse: yearOneInHouse,
      breakEvenSlabs: breakEven, bookBreakEvenSlabs: bookBreakEven, paybackMonths: paybackMonths,
      annualSavingsAfterPayback: savingsPerSlab * i.slabsPerYear
    };
  }

  function slabReadiness(mc, stable, pairDiff) {
    var level, title, notes = [];
    if (!(mc > 0)) return { level: "na", title: "Enter a moisture reading", notes: [] };
    if (mc < 5) { level = "warn"; title = "Drier than most homes — acclimate before building"; notes.push("Below the 6–8% build range. Let it sit stickered in your 40–55% RH shop until readings settle near the client's home."); }
    else if (mc <= 8) { level = "ok"; title = "In the 6–8% build range"; notes.push("6–8% is the common target for interior furniture in climate-controlled homes."); }
    else if (mc <= 10) { level = "warn"; title = "Borderline — match it to the client's home"; notes.push("Interior slabs are dried to about 6–8%, and up to 10% depending on where the piece will live. Confirm the client's home before you commit."); }
    else { level = "stop"; title = "Not ready — keep drying"; notes.push("Above 10% is wetter than interior furniture targets. Finish drying (kiln partner) and acclimate before flattening, resin or finish."); }
    if (stable === "no") { if (level === "ok") level = "warn"; notes.push("Readings still changing: leave it on aligned stickers, air on both faces. One dealer advises 1–2 weeks; thick or freshly kilned stock can need longer."); }
    if (pairDiff !== null && pairDiff > 1) { if (level === "ok") level = "warn"; notes.push("Matched halves differ by more than about 1 point. Let them rest until readings match before jointing the seam or casting resin."); }
    notes.push("Measure again after flattening and before finishing or resin casting — fresh surfaces can read differently.");
    return { level: level, title: title, notes: notes };
  }

  // Finish selector (Ch. 13 finish table): Hardwax oil · Polyurethane (waterborne) · Conversion varnish
  function finishPick(use, sheen, priority, booth) {
    var s = { oil: 0, poly: 0, cv: 0 };
    var useMap = {
      dining:     { oil: 3, poly: 2, cv: 1 },
      family:     { oil: 1, poly: 3, cv: 1 },
      desk:       { oil: 2, poly: 3, cv: 1 },
      coffee:     { oil: 3, poly: 2, cv: 1 },
      resin:      { oil: 3, poly: 2, cv: 1 },
      commercial: { oil: 0, poly: 2, cv: 4 }
    };
    var u = useMap[use] || useMap.dining; s.oil += u.oil; s.poly += u.poly; s.cv += u.cv;
    if (sheen === "matte") { s.oil += 2; s.cv += 1; }
    if (sheen === "satin") { s.oil += 1; s.poly += 1; s.cv += 1; }
    if (sheen === "gloss") { s.poly += 2; s.cv += 2; s.oil -= 3; }
    if (priority === "repair") { s.oil += 3; s.cv -= 1; }
    if (priority === "spill") { s.poly += 2; s.cv += 2; }
    if (booth === "no") { s.cv -= 10; }
    var ranked = Object.keys(s).sort(function (a, b) { return s[b] - s[a]; });
    return { scores: s, ranked: ranked };
  }

  return {
    SPECIES: SPECIES, fraction: fraction, ceil16: ceil16, round16: round16,
    woodMovement: woodMovement, epoxyVolume: epoxyVolume, commissionPrice: commissionPrice,
    outsourceFeeFromSize: outsourceFeeFromSize, flattenBreakEven: flattenBreakEven,
    slabReadiness: slabReadiness, finishPick: finishPick
  };
})();

if (typeof module !== "undefined" && module.exports) { module.exports = { GBTG: GBTG, BOOK_LINKS: BOOK_LINKS }; }

/* ======================================================================
 * 3) UI
 * ==================================================================== */
if (typeof document !== "undefined") (function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (id) { var v = parseFloat(($("#" + id) || {}).value); return isFinite(v) ? v : 0; };
  var usd = function (n, dec) { return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 }); };
  var fix = function (n, d) { return Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  var set = function (id, txt) { var el = $("#" + id); if (el) el.textContent = txt; };

  /* ---------- Book buttons ---------- */
  function wireBookLinks() {
    $$("[data-book]").forEach(function (a) {
      var fmt = a.getAttribute("data-book"), url = BOOK_LINKS[fmt];
      var price = fmt === "hardcover" ? BOOK_LINKS.hardcoverPrice : BOOK_LINKS.paperbackPrice;
      var label = a.querySelector(".btn-label"), sub = a.querySelector(".btn-sub");
      if (url) {
        a.href = url; a.rel = "noopener"; a.target = "_blank"; a.classList.remove("is-pending");
        if (label) label.textContent = (fmt === "hardcover" ? "Hardcover" : "Paperback") + " on Amazon · " + price;
        if (sub) sub.textContent = fmt === "hardcover" ? "ISBN " + BOOK_LINKS.hardcoverIsbn : "8.25 × 11 in · premium color";
      } else {
        a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.classList.add("is-pending");
        if (label) label.textContent = (fmt === "hardcover" ? "Hardcover" : "Paperback") + " · " + price;
        if (sub) sub.textContent = fmt === "hardcover" ? "Launching on Amazon KDP" : "Launching on Amazon KDP";
      }
    });
    $$("[data-book-status]").forEach(function (el) {
      el.textContent = (BOOK_LINKS.hardcover || BOOK_LINKS.paperback) ? "Available on Amazon" : BOOK_LINKS.pendingLabel;
    });
  }

  /* ---------- Tabs (with #hash deep links) ---------- */
  function initTabs() {
    var tabs = $$("[role=tab]");
    function activate(id, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute("aria-controls") === id;
        t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      $$(".tool-panel").forEach(function (p) { p.hidden = p.id !== id; });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { var id = t.getAttribute("aria-controls"); activate(id); history.replaceState(null, "", "#" + id); });
      t.addEventListener("keydown", function (e) {
        var k = e.key, n = null;
        if (k === "ArrowRight") n = (i + 1) % tabs.length; if (k === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
        if (n !== null) { e.preventDefault(); activate(tabs[n].getAttribute("aria-controls"), true); }
      });
    });
    $$("[data-open-tool]").forEach(function (a) {
      a.addEventListener("click", function () { activate(a.getAttribute("data-open-tool")); });
    });
    var h = (location.hash || "").slice(1);
    activate($("#" + h + ".tool-panel") ? h : tabs[0].getAttribute("aria-controls"));
    if ($("#" + h + ".tool-panel")) { var c = $("#calculators"); if (c) c.scrollIntoView(); }
  }

  /* ---------- Print one tool ---------- */
  function initPrint() {
    $$("[data-print]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-print");
        document.body.setAttribute("data-printing", id);
        set("print-date", new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
        window.print();
      });
    });
    window.addEventListener("afterprint", function () { document.body.removeAttribute("data-printing"); });
  }

  /* ---------- 1. Wood movement + live SVG ---------- */
  function drawMovementSVG(r) {
    var svg = $("#wm-svg"); if (!svg) return;
    var W = 720, H = 222, cx = W / 2, slabW = 520, slabT = 54, top = 70;
    var halfPx = slabW / 2;
    // exaggerate movement so it is visible; state the factor honestly
    var realHalf = r.perSide, targetPx = 26;
    var pxPerIn = slabW / r.width;
    var rawPx = realHalf * pxPerIn;
    var exag = rawPx > 0 ? Math.max(1, Math.round(targetPx / rawPx)) : 1;
    var mPx = Math.min(rawPx * exag, 60);
    var x0 = cx - halfPx, x1 = cx + halfPx;
    var ns = "http://www.w3.org/2000/svg";
    var rings = "";
    for (var k = 1; k <= 7; k++) {
      var ry = 40 + k * 26, y = top + slabT + ry - 18 - k * 1.5;
      rings += '<ellipse cx="' + cx + '" cy="' + (top + slabT + 150) + '" rx="' + (120 + k * 70) + '" ry="' + (150 + k * 8) + '" />';
    }
    var slotLenPx = Math.max(14, Math.min(46, r.slotTravel * pxPerIn * exag + 10));
    var fx = [x0 + 46, cx, x1 - 46];
    var railY = top + slabT;
    var s = "";
    s += '<defs><clipPath id="wm-clip"><rect x="' + x0 + '" y="' + top + '" width="' + slabW + '" height="' + slabT + '" rx="3"/></clipPath>' +
         '<marker id="wm-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#B8934A"/></marker>' +
         '<linearGradient id="wm-wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8A5A3B"/><stop offset="1" stop-color="#5E3B25"/></linearGradient></defs>';
    // ghost states
    s += '<rect class="wm-ghost wm-ghost-wide" x="' + (x0 - mPx) + '" y="' + (top - 2) + '" width="' + (slabW + 2 * mPx) + '" height="' + (slabT + 4) + '" rx="4"/>';
    s += '<rect class="wm-ghost wm-ghost-narrow" x="' + (x0 + mPx) + '" y="' + (top + 4) + '" width="' + (slabW - 2 * mPx) + '" height="' + (slabT - 8) + '" rx="3"/>';
    // slab body with end-grain rings
    s += '<g clip-path="url(#wm-clip)"><rect x="' + x0 + '" y="' + top + '" width="' + slabW + '" height="' + slabT + '" fill="url(#wm-wood)"/>' +
         '<g class="wm-rings">' + rings + '</g>' +
         '<path d="M' + x0 + ' ' + top + ' q 14 6 0 14 q -10 10 4 22 q 8 10 -4 18" class="wm-edge"/>' +
         '<path d="M' + x1 + ' ' + top + ' q -14 8 0 16 q 10 9 -4 20 q -8 10 4 18" class="wm-edge"/></g>';
    // apron / rail
    s += '<rect x="' + (x0 + 20) + '" y="' + railY + '" width="' + (slabW - 40) + '" height="16" class="wm-rail"/>';
    // fasteners: center fixed, outer slotted
    fx.forEach(function (x, i) {
      if (i === 1) {
        s += '<circle cx="' + x + '" cy="' + (railY + 8) + '" r="5.5" class="wm-fixed"/>';
      } else {
        s += '<rect x="' + (x - slotLenPx / 2) + '" y="' + (railY + 3) + '" width="' + slotLenPx + '" height="10" rx="5" class="wm-slot"/>' +
             '<circle cx="' + x + '" cy="' + (railY + 8) + '" r="3.6" class="wm-screw"/>';
      }
    });
    // figure-8 icon under the rail near the right
    // arrows
    var ay = top - 28;
    s += '<line x1="' + (x0 - 2) + '" y1="' + ay + '" x2="' + (x0 - mPx - 22) + '" y2="' + ay + '" class="wm-arrow" marker-end="url(#wm-ar)"/>';
    s += '<line x1="' + (x1 + 2) + '" y1="' + ay + '" x2="' + (x1 + mPx + 22) + '" y2="' + ay + '" class="wm-arrow" marker-end="url(#wm-ar)"/>';
    s += '<line x1="' + x0 + '" y1="' + (ay + 10) + '" x2="' + x0 + '" y2="' + (top - 6) + '" class="wm-tick"/><line x1="' + x1 + '" y1="' + (ay + 10) + '" x2="' + x1 + '" y2="' + (top - 6) + '" class="wm-tick"/>';
    s += '<text x="' + (x0 + 8) + '" y="' + (ay - 10) + '" class="wm-lab">± ' + GBTG.fraction(r.perSide) + ' in (' + fix(r.perSide, 3) + ')</text>';
    s += '<text x="' + (x1 - 8) + '" y="' + (ay - 10) + '" text-anchor="end" class="wm-lab">± ' + GBTG.fraction(r.perSide) + ' in (' + fix(r.perSide, 3) + ')</text>';
    s += '<text x="' + cx + '" y="' + (ay - 10) + '" text-anchor="middle" class="wm-lab wm-lab-strong">' + r.width + ' in across the grain · total ' + fix(r.movement, 2) + ' in</text>';
    // callouts
    var cy2 = railY + 46;
    s += '<line x1="' + cx + '" y1="' + (railY + 15) + '" x2="' + cx + '" y2="' + (cy2 - 12) + '" class="wm-lead"/>';
    s += '<text x="' + cx + '" y="' + cy2 + '" text-anchor="middle" class="wm-cap">Fixed center screw</text>';
    s += '<line x1="' + fx[2] + '" y1="' + (railY + 15) + '" x2="' + fx[2] + '" y2="' + (cy2 - 12) + '" class="wm-lead"/>';
    s += '<text x="' + fx[2] + '" y="' + cy2 + '" text-anchor="middle" class="wm-cap">Slot ≥ ' + r.slotTravelFrac + ' in travel</text>';
    s += '<line x1="' + fx[0] + '" y1="' + (railY + 15) + '" x2="' + fx[0] + '" y2="' + (cy2 - 12) + '" class="wm-lead"/>';
    s += '<text x="' + fx[0] + '" y="' + cy2 + '" text-anchor="middle" class="wm-cap">Screw centered in slot</text>';
    // legend
    var ly = railY + 84;
    s += '<rect x="' + (x0) + '" y="' + (ly - 9) + '" width="16" height="10" class="wm-ghost wm-ghost-wide"/><text x="' + (x0 + 22) + '" y="' + ly + '" class="wm-leg">Humid season (swells)</text>';
    s += '<rect x="' + (x0 + 190) + '" y="' + (ly - 9) + '" width="16" height="10" class="wm-ghost wm-ghost-narrow"/><text x="' + (x0 + 212) + '" y="' + ly + '" class="wm-leg">Dry winter (shrinks)</text>';
    s += '<text x="' + x1 + '" y="' + ly + '" text-anchor="end" class="wm-leg wm-leg-note">' + (exag > 1 ? "Movement drawn ×" + exag + " for clarity" : "Drawn to scale") + '</text>';
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = s;
    svg.setAttribute("aria-label", "End-grain cross-section of a " + r.width + " inch " + r.species + " slab moving about " + fix(r.movement, 2) + " inches total, " + GBTG.fraction(r.perSide) + " inch each edge, with a fixed center screw and slotted outer fasteners allowing " + r.slotTravelFrac + " inch of travel.");
  }
  function calcWood() {
    var r = GBTG.woodMovement($("#wm-species").value, num("wm-width"), num("wm-mc"));
    set("wm-total", fix(r.movement, 2) + " in");
    set("wm-total-frac", "≈ " + r.movementFrac + " in");
    set("wm-side", "± " + fix(r.perSide, 3) + " in (≈ " + GBTG.fraction(r.perSide) + ")");
    set("wm-slot", r.slotTravelFrac + " in");
    set("wm-ct", "Ct " + r.ct + " · ΔW = " + r.width + " × " + r.ct + " × " + r.mcSwing + " = " + fix(r.movement, 3) + " in");
    set("wm-advice", "Fix the center screw. Every outer fastener needs at least " + r.slotTravelFrac + " in of cross-grain travel (screw centered in the slot so the top can grow or shrink ± " + GBTG.fraction(r.perSide) + " in). Slot length = travel + screw diameter. Figure-8s and Z-clips pivot or slide; never pin a top with screws through round holes.");
    drawMovementSVG(r);
  }

  /* ---------- 2. Epoxy ---------- */
  function calcEpoxy() {
    var r = GBTG.epoxyVolume(num("ep-l"), num("ep-w"), num("ep-d"), num("ep-waste"), num("ep-layer"), num("ep-price"));
    set("ep-in3", fix(r.cubicInches, 0) + " in³");
    set("ep-gal", fix(r.gallons, 2) + " gal");
    set("ep-gal-base", "before allowance: " + fix(r.baseGallons, 2) + " gal");
    set("ep-l-out", fix(r.liters, 1) + " L");
    set("ep-oz", fix(r.flOz, 0) + " fl oz");
    set("ep-layers", r.layers ? r.layers + (r.layers === 1 ? " pour" : " pours") + " of ≤ " + num("ep-layer") + " in" : "Enter your resin's max layer depth");
    set("ep-cost", r.cost ? usd(r.cost) : "—");
  }

  /* ---------- 3. Pricing + client quote ---------- */
  var lastQuote = "";
  function calcPrice() {
    var i = { boardFeet: num("pr-bf"), pricePerBF: num("pr-ppbf"), otherMaterials: num("pr-other"), hours: num("pr-hours"), rate: num("pr-rate"), overheadPct: num("pr-oh"), marginPct: num("pr-margin") };
    var r = GBTG.commissionPrice(i);
    set("pr-mat", usd(r.materials)); set("pr-lab", usd(r.labor)); set("pr-ovh", usd(r.overhead));
    set("pr-full", usd(r.fullCost)); set("pr-retail", usd(r.retail)); set("pr-profit", usd(r.profit));
    set("pr-formula", usd(r.fullCost) + " ÷ " + fix(1 - i.marginPct / 100, 2) + " = " + usd(r.exactPrice, 2) + " → rounded to " + usd(r.retail));
    set("pr-dep", usd(r.deposit)); set("pr-bal", usd(r.balance));
    var client = ($("#q-client").value || "").trim(), piece = ($("#q-piece").value || "").trim(), studio = ($("#q-studio").value || "").trim();
    var today = new Date(), valid = new Date(today.getTime() + 30 * 864e5);
    var d = function (x) { return x.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); };
    var studioCost = r.retail - r.materials;
    var lines = [];
    lines.push((studio || "Studio") + " — Commission Estimate");
    lines.push("Date: " + d(today) + "    Valid until: " + d(valid));
    if (client) lines.push("Prepared for: " + client);
    lines.push("Piece: " + (piece || "Custom live-edge furniture piece"));
    lines.push("");
    var row = function (l, v, w) { w = w || 58; var dots = w - l.length - v.length - 2; return l + " " + (dots > 2 ? new Array(dots + 1).join(".") : "..") + " " + v; };
    lines.push(row("Materials, hardware & finish", usd(r.materials)));
    lines.push(row("Shop labor & studio (" + fix(i.hours, i.hours % 1 ? 1 : 0) + " shop hours)", usd(studioCost)));
    lines.push(new Array(59).join("-"));
    lines.push(row("TOTAL PRICE", usd(r.retail)));
    lines.push("");
    lines.push("Payment schedule");
    lines.push(row("  50% deposit to start (reserves slab & shop time)", usd(r.deposit)));
    lines.push(row("  50% balance on delivery", usd(r.balance)));
    lines.push("");
    lines.push("Slab approval: you approve the actual slab by photo or visit before work begins.");
    lines.push("Wood movement & care: Solid wood moves with the seasons. Keep the piece in a home held at 35–55% relative humidity (about 45% is ideal), away from heat vents and direct sun. Seasonal movement across the grain is natural and is allowed for in the construction; it is not a defect. Wipe spills promptly and use coasters and trivets.");
    lines.push("Delivery, crating and sales tax are quoted separately unless listed above.");
    lastQuote = lines.join("\n");
    var pre = $("#q-preview"); if (pre) pre.textContent = lastQuote;
  }
  function copyText(t, btn) {
    var done = function () { var o = btn.getAttribute("data-label") || btn.textContent; btn.setAttribute("data-label", o); btn.textContent = "Copied ✓"; btn.classList.add("is-done"); setTimeout(function () { btn.textContent = o; btn.classList.remove("is-done"); }, 1800); };
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t).then(done, fallback); } else fallback();
    function fallback() { var ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} document.body.removeChild(ta); }
  }

  /* ---------- 4. Flatten vs outsource ---------- */
  function calcFlatten() {
    var r = GBTG.flattenBreakEven({ slabsPerYear: num("fl-slabs"), fee: num("fl-fee"), equipment: num("fl-equip"), hours: num("fl-hours"), rate: num("fl-rate"), consumables: num("fl-cons"), extraOutsource: num("fl-drive") });
    set("fl-out-annual", usd(r.annualOutsource)); set("fl-in-annual", usd(r.yearOneInHouse));
    set("fl-in-running", "then " + usd(r.annualInHouseRunning) + "/yr in hours & consumables");
    set("fl-save", (r.savingsPerSlab >= 0 ? usd(r.savingsPerSlab) : "−" + usd(-r.savingsPerSlab)) + " per slab");
    set("fl-be", isFinite(r.breakEvenSlabs) ? fix(Math.ceil(r.breakEvenSlabs - 1e-9), 0) + " slabs" : "Never at these numbers");
    set("fl-be-exact", isFinite(r.breakEvenSlabs) ? "exact " + fix(r.breakEvenSlabs, 1) + " · counting your hours" : "Your hours cost more than the outsourcing fee");
    set("fl-book", isFinite(r.bookBreakEvenSlabs) ? "≈ " + fix(Math.round(r.bookBreakEvenSlabs), 0) + " slabs (" + fix(r.bookBreakEvenSlabs, 1) + ")" : "—");
    set("fl-pay", isFinite(r.paybackMonths) ? fix(r.paybackMonths, 1) + " months" : "No payback");
    var verdict = !isFinite(r.paybackMonths) ? "Outsource. At these numbers your own hours cost more than the shop's fee." :
      r.paybackMonths <= 12 ? "Buy the equipment — it pays back inside a year." :
      r.paybackMonths <= 36 ? "Close call. In-house pays back in " + fix(r.paybackMonths, 1) + " months; weigh space, noise and dust." :
      "Outsource for now. Payback takes " + fix(r.paybackMonths / 12, 1) + " years at this volume.";
    set("fl-verdict", verdict);
    var bar = $("#fl-bars");
    if (bar) {
      var mx = Math.max(r.annualOutsource, r.yearOneInHouse, 1);
      $("#fl-bar-out").style.width = (r.annualOutsource / mx * 100) + "%";
      $("#fl-bar-in").style.width = (r.yearOneInHouse / mx * 100) + "%";
    }
  }

  /* ---------- 5. Slab & finish quick-check ---------- */
  var FINISH = {
    oil:  { name: "Hardwax oil", eg: "Rubio Monocoat Oil Plus 2C, Osmo Polyx-Oil", sheen: "Matte–satin", spill: "Good — wipe spills promptly", repair: "Spot repair; client can refresh at home", best: "Dining tables, desks, wood/resin tops", note: "One-coat Rubio is 0% VOC and spot-repairable. Wine or juice left for an hour is the classic failure, so set expectations on the care card. Don't topcoat Rubio Oil Plus 2C with another product." },
    poly: { name: "Polyurethane (waterborne)", eg: "Water-based or oil-based film finish", sheen: "Satin–gloss", spill: "High", repair: "Sand and recoat the area", best: "Desks, consoles, rental and family use", note: "A tough film with good spill resistance. Waterborne versions are lower-odor and stay clearer than oil-based. Repairs mean sanding and recoating a whole area." },
    cv:   { name: "Conversion varnish", eg: "Catalyzed, sprayed film", sheen: "Many sheens", spill: "Very high", repair: "Shop only", best: "Commercial and boardroom tables, harsh cleaners", note: "Very durable against harsh cleaners. Needs a ventilated spray booth and a respirator, and it can't be repaired at home." }
  };
  function calcCheck() {
    var mc = parseFloat($("#ck-mc").value), pd = $("#ck-pair").value === "" ? null : parseFloat($("#ck-pair").value);
    var r = GBTG.slabReadiness(mc, $("#ck-stable").value, pd);
    var box = $("#ck-ready"); box.setAttribute("data-level", r.level);
    set("ck-ready-title", r.title);
    $("#ck-ready-notes").innerHTML = r.notes.map(function (n) { return "<li>" + n + "</li>"; }).join("");
    var f = GBTG.finishPick($("#ck-use").value, $("#ck-sheen").value, $("#ck-priority").value, $("#ck-booth").value);
    var top = FINISH[f.ranked[0]];
    set("ck-finish", top.name); set("ck-finish-eg", top.eg); set("ck-finish-note", top.note);
    var rows = f.ranked.map(function (k, idx) {
      var x = FINISH[k], off = (k === "cv" && $("#ck-booth").value === "no");
      return '<tr class="' + (idx === 0 ? "is-top" : "") + (off ? " is-off" : "") + '"><th scope="row">' + (idx === 0 ? "★ " : "") + x.name + (off ? " <small>(needs spray booth)</small>" : "") + "</th><td>" + x.sheen + "</td><td>" + x.spill + "</td><td>" + x.repair + "</td><td>" + x.best + "</td></tr>";
    }).join("");
    $("#ck-table tbody").innerHTML = rows;
  }

  function bind(panelId, fn) {
    var p = $("#" + panelId); if (!p) return;
    p.addEventListener("input", fn); p.addEventListener("change", fn); fn();
  }

  document.addEventListener("DOMContentLoaded", function () {
    wireBookLinks(); initTabs(); initPrint();
    set("print-date", new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
    bind("wood-movement", calcWood); bind("epoxy-river", calcEpoxy); bind("commission-pricing", calcPrice);
    bind("flatten-vs-outsource", calcFlatten); bind("slab-finish-check", calcCheck);
    $$("[data-mc]").forEach(function (b) { b.addEventListener("click", function () { $("#wm-mc").value = b.getAttribute("data-mc"); calcWood(); }); });
    var b6 = $("#pr-build6"); if (b6) b6.addEventListener("click", function () {
      var v = { "pr-bf": 16.25, "pr-ppbf": 20, "pr-other": 438, "pr-hours": 26, "pr-rate": 90, "pr-oh": 20, "pr-margin": 35 };
      Object.keys(v).forEach(function (k) { $("#" + k).value = v[k]; }); $("#q-piece").value = "Smoked-resin walnut river coffee table, 48 × 24 in"; calcPrice();
    });
    var cq = $("#q-copy"); if (cq) cq.addEventListener("click", function () { calcPrice(); copyText(lastQuote, cq); });
    var fz = $("#fl-size-apply"); if (fz) fz.addEventListener("click", function () {
      $("#fl-fee").value = Math.round(GBTG.outsourceFeeFromSize(num("fl-sl"), num("fl-sw"), num("fl-sides"), num("fl-sr")));
      calcFlatten();
    });
    var y = $("#year"); if (y) y.textContent = new Date().getFullYear();
  });
})();
