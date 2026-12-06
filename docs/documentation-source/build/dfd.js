const DFD = { INK: "#17243b", BLUE: "#2563eb", LINE: "#475569", LABEL: "#334155" };

function dfdCanvas(el, W, H, key) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("width", W);
  const add = (tag, attrs, text, parent = svg) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    parent.appendChild(n);
    return n;
  };
  el.appendChild(svg);
  const marker = `dfd-arr-${key}`;
  add("defs", {}).innerHTML = `<marker id="${marker}" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
    <path d="M0.5,0.8 L9.5,5 L0.5,9.2 z" fill="${DFD.LINE}"/></marker>`;
  const flows = [];
  const c = {
    svg, add,
    flow(pts, arrow, label) { flows.push({ pts, arrow, label }); },
    drawFlows() {
      for (const fl of flows) {
        const d = fl.pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
        const a = { d, fill: "none", stroke: DFD.LINE, "stroke-width": 1.25, "stroke-linejoin": "round" };
        if (fl.arrow === "end" || fl.arrow === "both") a["marker-end"] = `url(#${marker})`;
        if (fl.arrow === "both") a["marker-start"] = `url(#${marker})`;
        add("path", a);
      }
    },
    drawLabels() {
      for (const fl of flows) {
        if (!fl.label) continue;
        const L = fl.label;
        L.t.forEach((ln, i) => add("text", {
          x: L.x, y: L.y + i * 12.5, "text-anchor": L.a || "middle", "font-size": 10.5, "font-style": "italic", fill: DFD.LABEL,
          stroke: "#fff", "stroke-width": 3, "paint-order": "stroke", "stroke-linejoin": "round",
        }, ln));
      }
    },
    entity(e) {
      add("rect", { x: e.x, y: e.y, width: e.w, height: e.h, fill: "#e8eef8", stroke: DFD.INK, "stroke-width": 1.4 });
      const cy = e.y + e.h / 2;
      e.t.forEach((ln, i) => add("text", { x: e.x + e.w / 2, y: cy + 4.5 + (i - (e.t.length - 1) / 2) * 14, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: DFD.INK }, ln));
    },
    process(p, r) {
      add("circle", { cx: p.x, cy: p.y, r, fill: "#eff6ff", stroke: DFD.BLUE, "stroke-width": 1.5 });
      const lines = [p.n, ...p.t];
      lines.forEach((ln, i) => add("text", { x: p.x, y: p.y + 4.5 + (i - (lines.length - 1) / 2) * 13.5, "text-anchor": "middle", "font-size": i ? 11.5 : 11, "font-weight": i ? 400 : 700, fill: i ? DFD.INK : DFD.BLUE }, ln));
    },
    store(x, w, s) {
      const y0 = s.y - 16, y1 = s.y + 16;
      add("rect", { x, y: y0, width: w, height: 32, fill: "#f8fafc", stroke: "none" });
      add("path", { d: `M${x + w},${y0} L${x},${y0} L${x},${y1} L${x + w},${y1}`, fill: "none", stroke: DFD.INK, "stroke-width": 1.4 });
      add("line", { x1: x + 30, y1: y0, x2: x + 30, y2: y1, stroke: DFD.INK, "stroke-width": 1.2 });
      add("text", { x: x + 15, y: s.y + 4.5, "text-anchor": "middle", "font-size": 11.5, "font-weight": 700, fill: DFD.BLUE }, s.id);
      add("text", { x: x + 38, y: s.y + 4.5, "font-size": 12, fill: DFD.INK }, s.t);
    },
    legend(x, y, withStore) {
      const lg = add("g", { transform: `translate(${x} ${y})` });
      const items = [];
      let cx = 10;
      const put = (w, draw, text) => { draw(cx); const t = add("text", { x: cx + w + 5, y: 19, "font-size": 10.5, fill: DFD.INK }, text, lg); cx += w + 5 + t.getComputedTextLength() + 14; };
      put(16, (x0) => add("circle", { cx: x0 + 8, cy: 15, r: 8, fill: "#eff6ff", stroke: DFD.BLUE, "stroke-width": 1.3 }, undefined, lg), "Process");
      put(18, (x0) => add("rect", { x: x0, y: 8, width: 18, height: 13, fill: "#e8eef8", stroke: DFD.INK, "stroke-width": 1.2 }, undefined, lg), "External entity");
      if (withStore) put(16, (x0) => add("path", { d: `M${x0 + 16},8 L${x0},8 L${x0},22 L${x0 + 16},22`, fill: "none", stroke: DFD.INK, "stroke-width": 1.2 }, undefined, lg), "Data store");
      put(20, (x0) => add("path", { d: `M${x0},15 L${x0 + 20},15`, stroke: DFD.LINE, "stroke-width": 1.25, "marker-end": `url(#${marker})` }, undefined, lg), "Data flow");
      if (withStore) put(21, (x0) => add("path", { d: `M${x0},15 L${x0 + 21},15`, stroke: DFD.LINE, "stroke-width": 1.25, "marker-end": `url(#${marker})`, "marker-start": `url(#${marker})` }, undefined, lg), "Read & write");
      lg.insertBefore(add("rect", { x: 0, y: 0, width: cx - 6, height: 30, rx: 5, fill: "#fff", stroke: "#cbd5e1" }, undefined, lg), lg.firstChild);
      return cx - 6;
    },
    finish() {},
  };
  return c;
}

function drawDfdContext(el) {
  const W = 800, H = 340;
  const c = dfdCanvas(el, W, H, "ctx");
  const SYS = { x: 400, y: 170, n: "0", t: ["El3abha", "System"] }, R = 62;
  const E = {
    player: { x: 20, y: 140, w: 120, h: 60, t: ["Player /", "Guest"] },
    owner: { x: 660, y: 100, w: 120, h: 60, t: ["Stadium", "Owner"] },
    admin: { x: 660, y: 180, w: 120, h: 60, t: ["Admin"] },
    cloud: { x: 340, y: 10, w: 120, h: 36, t: ["Cloudinary"] },
    resend: { x: 340, y: 290, w: 120, h: 36, t: ["Resend"] },
  };
  const atY = (y, side) => [SYS.x + (side === "L" ? -1 : 1) * Math.sqrt(R * R - (y - SYS.y) ** 2), y];
  const atX = (x, side) => [x, SYS.y + (side === "T" ? -1 : 1) * Math.sqrt(R * R - (x - SYS.x) ** 2)];

  c.flow([[140, 160], atY(160, "L")], "end", { t: ["credentials, filters, booking", "details, receipt, reviews,", "favorites, messages"], x: 240, y: 117 });
  c.flow([atY(180, "L"), [140, 180]], "end", { t: ["stadiums, free slots, checkout,", "booking status, tokens"], x: 240, y: 197 });
  c.flow([[660, 120], atY(120, "R")], "end", { t: ["credentials, stadium data, photos,", "hours, blocks, booking decisions"], x: 552, y: 96 });
  c.flow([atY(140, "R"), [660, 140]], "end", { t: ["listings, requests, receipts, earnings"], x: 556, y: 154 });
  c.flow([atY(200, "R"), [660, 200]], "end", { t: ["queues, statistics, messages"], x: 556, y: 194 });
  c.flow([[660, 220], atY(220, "R")], "end", { t: ["credentials, approvals, suspensions,", "message status"], x: 552, y: 236 });
  c.flow([atX(388, "T"), [388, 46]], "end", { t: ["files"], x: 380, y: 82, a: "end" });
  c.flow([[412, 46], atX(412, "T")], "end", { t: ["file URLs"], x: 420, y: 82, a: "start" });
  c.flow([atX(400, "B"), [400, 290]], "end", { t: ["reset codes, contact alerts"], x: 408, y: 268, a: "start" });

  c.drawFlows();
  for (const e of Object.values(E)) c.entity(e);
  c.process(SYS, R);
  c.drawLabels();
  c.legend(20, 296, false);
  c.finish();
}

function drawDfdLevel1(el) {
  const W = 800, H = 806;
  const c = dfdCanvas(el, W, H, "l1");
  const R = 40, LX = 245, RX = 560;
  const P = {
    p3: { x: LX, y: 160, n: "3.0", t: ["Check slots", "& book"] },
    p2: { x: LX, y: 290, n: "2.0", t: ["Search", "stadiums"] },
    p4: { x: LX, y: 400, n: "4.0", t: ["Rate &", "favorite"] },
    p8: { x: LX, y: 510, n: "8.0", t: ["Contact us"] },
    p1: { x: LX, y: 665, n: "1.0", t: ["Manage", "account"] },
    p5: { x: RX, y: 150, n: "5.0", t: ["Manage", "stadiums"] },
    p6: { x: RX, y: 320, n: "6.0", t: ["Handle", "bookings"] },
    p7: { x: RX, y: 500, n: "7.0", t: ["Moderate", "platform"] },
  };
  const SX = 335, SW = 140;
  const S = {
    d4: { y: 115, id: "D4", t: "Blocked slots" },
    d2: { y: 202, id: "D2", t: "Venues & photos" },
    d3: { y: 302, id: "D3", t: "Bookings" },
    d5: { y: 400, id: "D5", t: "Reviews & favorites" },
    d6: { y: 500, id: "D6", t: "Contact messages" },
    d1: { y: 668, id: "D1", t: "Users" },
  };
  const E = {
    player: { x: 20, y: 375, w: 100, h: 50, t: ["Player /", "Guest"] },
    owner: { x: 690, y: 210, w: 100, h: 50, t: ["Stadium", "Owner"] },
    admin: { x: 690, y: 475, w: 100, h: 50, t: ["Admin"] },
    cloud: { x: 345, y: 22, w: 120, h: 36, t: ["Cloudinary"] },
    resend: { x: 345, y: 567, w: 120, h: 36, t: ["Resend"] },
  };

  const atY = (p, y, side) => { const q = P[p]; const dx = Math.sqrt(R * R - (y - q.y) ** 2); return [q.x + (side === "L" ? -dx : dx), y]; };
  const atX = (p, x, side) => { const q = P[p]; const dy = Math.sqrt(R * R - (x - q.x) ** 2); return [x, q.y + (side === "T" ? -dy : dy)]; };
  const toward = (p, x, y) => { const q = P[p]; const dx = x - q.x, dy = y - q.y, l = Math.hypot(dx, dy); return [q.x + (dx / l) * R, q.y + (dy / l) * R]; };
  const sL = (s, dy = 0) => [SX, S[s].y + dy];
  const sR = (s, dy = 0) => [SX + SW, S[s].y + dy];
  const f = c.flow;

  f([[40, 375], [40, 152], atY("p3", 152, "L")], "end", { t: ["date, slot, receipt"], x: 128, y: 147 });
  f([atY("p3", 168, "L"), [52, 168], [52, 375]], "end", { t: ["free slots, checkout, status"], x: 130, y: 181 });
  f([[64, 375], [64, 282], atY("p2", 282, "L")], "end", { t: ["filters"], x: 138, y: 277 });
  f([atY("p2", 298, "L"), [76, 298], [76, 375]], "end", { t: ["stadiums, details,", "reviews"], x: 140, y: 311 });
  f([[120, 400], atY("p4", 400, "L")], "end", { t: ["review, favorite"], x: 162, y: 394 });
  f([[64, 425], [64, 510], atY("p8", 510, "L")], "end", { t: ["message"], x: 136, y: 505 });
  f([[40, 425], [40, 657], atY("p1", 657, "L")], "end", { t: ["credentials, profile"], x: 126, y: 652 });
  f([atY("p1", 673, "L"), [52, 673], [52, 425]], "end", { t: ["tokens, profile"], x: 128, y: 686 });

  f([sL("d4"), toward("p3", ...sL("d4"))], "end");
  f([sL("d2", -4), toward("p3", ...sL("d2", -4))], "end");
  f([toward("p3", ...sL("d3", -4)), sL("d3", -4)], "both");
  f([sL("d2", 4), toward("p2", ...sL("d2", 4))], "end");
  f([sL("d5", -6), toward("p2", ...sL("d5", -6))], "end");
  f([sL("d3", 4), toward("p4", ...sL("d3", 4))], "end");
  f([atY("p4", 404, "R"), sL("d5", 4)], "both");
  f([toward("p8", ...sL("d6")), sL("d6")], "end");
  f([toward("p8", 345, 578), [345, 578]], "end", { t: ["contact alert"], x: 312, y: 547, a: "start" });
  f([toward("p1", 345, 593), [345, 593]], "end", { t: ["reset code"], x: 316, y: 632, a: "start" });
  f([toward("p1", ...sL("d1")), sL("d1")], "both");

  f([toward("p5", ...sR("d4")), sR("d4")], "both");
  f([toward("p5", ...sR("d2", -5)), sR("d2", -5)], "both");
  f([toward("p6", ...sR("d3", -6)), sR("d3", -6)], "both");
  f([sR("d3", 6), [490, S.d3.y + 6], [490, 480], atY("p7", 480, "L")], "end");
  f([sR("d2", 7), [505, S.d2.y + 7], [505, 436], [RX, 436], atX("p7", RX, "T")], "both");
  f([atY("p7", 500, "L"), sR("d6")], "both");
  f([atX("p7", RX, "B"), [RX, S.d1.y], sR("d1")], "both");

  f([atX("p3", LX, "T"), [LX, 46], [345, 46]], "both", { t: ["receipt"], x: 251, y: 90, a: "start" });
  f([atX("p5", RX, "T"), [RX, 40], [465, 40]], "both", { t: ["photos"], x: 566, y: 80, a: "start" });
  f([atX("p1", 233, "B"), [233, 748], [10, 748], [10, 32], [345, 32]], "both", { t: ["profile picture"], x: 120, y: 26 });

  f([[760, 210], [760, 142], atY("p5", 142, "R")], "end", { t: ["stadium data, photos,", "hours, blocks"], x: 680, y: 113 });
  f([atY("p5", 158, "R"), [720, 158], [720, 210]], "end", { t: ["listings, availability"], x: 657, y: 171 });
  f([atY("p6", 312, "R"), [720, 312], [720, 260]], "end", { t: ["requests,", "receipts, earnings"], x: 657, y: 291 });
  f([[760, 260], [760, 328], atY("p6", 328, "R")], "end", { t: ["confirm / reject"], x: 670, y: 341 });
  f([[690, 492], atY("p7", 492, "R")], "end", { t: ["approve / reject,", "suspend / restore,", "message status"], x: 645, y: 451 });
  f([atY("p7", 508, "R"), [690, 508]], "end", { t: ["queues, statistics,", "messages"], x: 645, y: 521 });
  f([[740, 525], [740, 762], [262, 762], atX("p1", 262, "B")], "end", { t: ["credentials"], x: 500, y: 757 });
  f([[790, 235], [796, 235], [796, 776], [250, 776], atX("p1", 250, "B")], "end", { t: ["credentials"], x: 500, y: 790 });

  c.drawFlows();
  for (const e of Object.values(E)) c.entity(e);
  for (const s of Object.values(S)) c.store(SX, SW, s);
  for (const p of Object.values(P)) c.process(p, R);
  c.drawLabels();
  c.legend(292, 704, true);
  c.finish();
}

window.addEventListener("DOMContentLoaded", () => {
  const a = document.getElementById("dfd-ctx");
  if (a) drawDfdContext(a);
  const b = document.getElementById("dfd-l1");
  if (b) drawDfdLevel1(b);
});
