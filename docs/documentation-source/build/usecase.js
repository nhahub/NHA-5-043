function drawUseCase(el, d) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${d.width} ${d.height}`);
  svg.setAttribute("width", d.width);
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    svg.appendChild(n);
    return n;
  };

  const defs = add("defs", {});
  defs.innerHTML = `
    <marker id="tri-${d.id}" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" orient="auto">
      <path d="M1,1 L11,6 L1,11 z" fill="#fff" stroke="#17243b" stroke-width="1.2"/></marker>
    <marker id="arr-${d.id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
      <path d="M1,1 L9,5 L1,9" fill="none" stroke="#475569" stroke-width="1.3"/></marker>`;

  const b = d.boundary;
  add("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 10, fill: "#f8fafc", stroke: "#94a3b8", "stroke-width": 1.4 });
  add("text", { x: b.x + 12, y: b.y + 20, "font-size": 13, "font-weight": 700, fill: "#17243b" }, d.title);

  const cases = {};
  for (const c of d.cases) cases[c.id] = { ry: 21, rx: 132, ...c };
  const actors = {};
  for (const a of d.actors) actors[a.id] = a;

  const edge = (c, px, py) => {
    const dx = px - c.cx, dy = py - c.cy;
    const t = 1 / Math.sqrt((dx * dx) / (c.rx * c.rx) + (dy * dy) / (c.ry * c.ry));
    return [c.cx + dx * t, c.cy + dy * t];
  };

  for (const [aid, cid] of d.links) {
    const a = actors[aid], c = cases[cid];
    const sx = a.x + (c.cx > a.x ? 16 : -16), sy = a.y - 14;
    const [ex, ey] = edge(c, sx, sy);
    add("line", { x1: sx, y1: sy, x2: ex, y2: ey, stroke: "#475569", "stroke-width": 1.2 });
  }

  for (const [from, to] of d.gens || []) {
    const a = actors[from], t = actors[to];
    add("line", { x1: a.x, y1: a.y - 52, x2: t.x, y2: t.y + 62, stroke: "#17243b", "stroke-width": 1.3, "marker-end": `url(#tri-${d.id})` });
  }

  for (const [from, to, label] of d.includes || []) {
    const f = cases[from], t = cases[to];
    const sx = f.cx + f.rx * 0.55, sy = f.cy - f.ry * 0.85;
    const ex = t.cx + t.rx * 0.55, ey = t.cy + t.ry * 0.85;
    const mx = Math.max(sx, ex) + 110;
    add("path", { d: `M${sx},${sy} C${mx},${sy - 10} ${mx},${ey + 10} ${ex},${ey}`, fill: "none", stroke: "#475569", "stroke-width": 1.2, "stroke-dasharray": "5 4", "marker-end": `url(#arr-${d.id})` });
    add("text", { x: mx - 22, y: (sy + ey) / 2 + 4, "font-size": 11, fill: "#475569", "font-style": "italic", "text-anchor": "start" }, label);
  }

  for (const c of Object.values(cases)) {
    add("ellipse", { cx: c.cx, cy: c.cy, rx: c.rx, ry: c.ry, fill: c.shared ? "#dbeafe" : "#eff6ff", stroke: "#2563eb", "stroke-width": 1.3 });
    const lines = c.text.split("\n");
    lines.forEach((ln, i) => add("text", { x: c.cx, y: c.cy + 4.5 + (i - (lines.length - 1) / 2) * 14, "font-size": 12.2, "text-anchor": "middle", fill: "#17243b" }, ln));
  }

  for (const a of d.actors) {
    const g = { stroke: "#17243b", "stroke-width": 1.8, fill: "none" };
    add("circle", { cx: a.x, cy: a.y - 40, r: 11, ...g, fill: "#fff" });
    add("line", { x1: a.x, y1: a.y - 29, x2: a.x, y2: a.y + 6, ...g });
    add("line", { x1: a.x - 17, y1: a.y - 17, x2: a.x + 17, y2: a.y - 17, ...g });
    add("line", { x1: a.x, y1: a.y + 6, x2: a.x - 13, y2: a.y + 28, ...g });
    add("line", { x1: a.x, y1: a.y + 6, x2: a.x + 13, y2: a.y + 28, ...g });
    add("text", { x: a.x, y: a.y + 48, "font-size": 13, "font-weight": 700, "text-anchor": "middle", fill: "#17243b" }, a.name);
  }

  el.appendChild(svg);
}

window.addEventListener("DOMContentLoaded", () => {
  const A = document.getElementById("uc-player");
  if (A) drawUseCase(A, {
    id: "a", width: 820, height: 640, title: "El3abha: Guest & Player",
    boundary: { x: 190, y: 14, w: 600, h: 612 },
    actors: [{ id: "guest", name: "Guest", x: 80, y: 170 }, { id: "player", name: "Player", x: 80, y: 455 }],
    cases: [
      { id: "browse", text: "Browse, search & filter stadiums", cx: 440, cy: 70 },
      { id: "details", text: "View stadium details & free slots", cx: 440, cy: 125 },
      { id: "contact", text: "Send a Contact us message", cx: 440, cy: 180 },
      { id: "signup", text: "Sign up (Player or Owner)", cx: 440, cy: 235 },
      { id: "login", text: "Log in / reset password", cx: 440, cy: 320, shared: true },
      { id: "book", text: "Book a slot (20% InstaPay\ndeposit + receipt)", cx: 440, cy: 385, ry: 25 },
      { id: "history", text: "View booking history & status", cx: 440, cy: 445 },
      { id: "fav", text: "Manage favorite stadiums", cx: 440, cy: 500 },
      { id: "review", text: "Rate & review a stadium", cx: 440, cy: 555 },
      { id: "profile", text: "Manage profile & password", cx: 440, cy: 605, ry: 18 },
    ],
    links: [["guest", "browse"], ["guest", "details"], ["guest", "contact"], ["guest", "signup"],
      ["player", "login"], ["player", "book"], ["player", "history"], ["player", "fav"], ["player", "review"], ["player", "profile"]],
    gens: [["player", "guest"]],
    includes: [["book", "details", "«include»"]],
  });

  const B = document.getElementById("uc-admin");
  if (B) drawUseCase(B, {
    id: "b", width: 900, height: 470, title: "El3abha: Stadium Owner & Admin",
    boundary: { x: 160, y: 14, w: 580, h: 444 },
    actors: [{ id: "owner", name: "Stadium Owner", x: 70, y: 330 }, { id: "admin", name: "Admin", x: 830, y: 330 }],
    cases: [
      { id: "add", text: "Add / edit stadium & photos", cx: 300, cy: 70, rx: 122 },
      { id: "pause", text: "Pause / resume / delete stadium", cx: 300, cy: 125, rx: 122 },
      { id: "hours", text: "Set hours & block time ranges", cx: 300, cy: 180, rx: 122 },
      { id: "decide", text: "Confirm / reject bookings", cx: 300, cy: 235, rx: 122 },
      { id: "earn", text: "View overview & earnings (CSV)", cx: 300, cy: 290, rx: 122 },
      { id: "approve", text: "Approve / reject stadiums", cx: 600, cy: 70, rx: 122 },
      { id: "suspend", text: "Suspend / restore accounts", cx: 600, cy: 125, rx: 122 },
      { id: "allbook", text: "Monitor all bookings", cx: 600, cy: 180, rx: 122 },
      { id: "messages", text: "Handle Contact us messages", cx: 600, cy: 235, rx: 122 },
      { id: "overview", text: "View platform overview", cx: 600, cy: 290, rx: 122 },
      { id: "login", text: "Log in / reset password", cx: 450, cy: 405, rx: 120, shared: true },
    ],
    links: [["owner", "add"], ["owner", "pause"], ["owner", "hours"], ["owner", "decide"], ["owner", "earn"], ["owner", "login"],
      ["admin", "approve"], ["admin", "suspend"], ["admin", "allbook"], ["admin", "messages"], ["admin", "overview"], ["admin", "login"]],
  });
});
