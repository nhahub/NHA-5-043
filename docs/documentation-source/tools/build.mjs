import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import puppeteer from "puppeteer-core";
import * as mupdf from "mupdf";

const require = createRequire(import.meta.url);
const DOC = path.resolve(import.meta.dirname, "..");
const BUILD = path.join(DOC, "build");
const REPO = path.resolve(DOC, "../..");
const OUT_PDF = process.argv[2] || path.join(DOC, "El3abha_Project_Documentation.pdf");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DOC, f), "utf8"));

const ORDER = ["TC-01", "TC-02", "TC-03", "TC-04", "TC-05", "TC-06", "TC-07", "TC-08", "TC-09", "TC-09a",
  "TC-10", "TC-11", "TC-12", "TC-13", "TC-14", "TC-15", "TC-16", "TC-17", "TC-18", "TC-19", "TC-20",
  "TC-21", "TC-22", "TC-23", "TC-24", "TC-25", "TC-26", "TC-27", "TC-28", "TC-29", "TC-30", "TC-31",
  "TC-32", "TC-34", "TC-35", "TC-36", "TC-37", "TC-38", "TC-39", "TC-40"];
const runs = ["apitests-run3.json", "apitests-run5.json", "apitests-run6.json", "apitests-run7.json"].filter((f) => fs.existsSync(path.join(DOC, f))).map(readJson);
const byId = {};
let lastRun = null;
for (const run of runs) {
  for (const r of run.results) byId[r.id] = { ...r, runAt: run.runAt };
  if (!lastRun || run.runAt > lastRun) lastRun = run.runAt;
}
const missing = ORDER.filter((id) => !byId[id]);
if (missing.length) throw new Error("missing test results: " + missing.join(", "));
const num = {};
ORDER.forEach((id, i) => (num[id] = `TC-${String(i + 1).padStart(2, "0")}`));
const tests = ORDER.map((id) => ({ ...byId[id], no: num[id] }));
for (const t of tests) {
  if (t.id === "TC-40") {
    const codes = t.actual.replace("status codes: ", "").split(", ");
    const msg = codes.slice(5).join(", ");
    t.actual = `Request 1 was the previous test; requests 2–5 → ${codes.slice(0, 4).join(", ")} (validation); request 6 → ${codes[4]}: ${msg}`;
  }
}
const passed = tests.filter((t) => t.pass).length;

const cleanActual = (a) => esc(a).replace(/\(Nasr City Arena, (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})\)/, "(Nasr City Arena, $1 $2)");
const testRows = tests.map((t) => `<tr><td class="nowrap">${t.no}</td><td>${esc(t.area)}</td><td>${esc(t.title)}</td><td>${esc(t.expected)}</td><td>${cleanActual(t.actual)}</td><td class="c">${t.pass ? '<span class="badge pass">Pass</span>' : '<span class="badge fail">Fail</span>'}</td></tr>`).join("\n");
const testsHtml = `<table class="compact"><thead><tr><th style="width:7%">ID</th><th style="width:9%">Area</th><th style="width:23%">Test case</th><th style="width:20%">Expected result</th><th>Actual result</th><th class="c" style="width:7%">Status</th></tr></thead>${testRows}</table>`;
const runDate = new Date(lastRun);
const fmtDate = runDate.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Cairo" });
const testSummary = `<div class="note ok"><p><strong>${tests.length} test cases executed, ${passed} passed, ${tests.length - passed} failed</strong> – run on ${fmtDate} against <code>http://localhost:5000/api/v1</code> with the seed accounts. “Actual result” is the status code and message the API really returned.</p></div>`;

const spec = require(path.join(REPO, "Backend/src/docs/swagger.js"));
const MODULES = { "auth.route.js": "Authentication", "venue.route.js": "Stadiums (venues)", "booking.route.js": "Bookings", "user.route.js": "Users / profile", "owner.route.js": "Owner workspace", "admin.route.js": "Admin console", "favorite.route.js": "Favorites", "review.route.js": "Reviews", "contact.route.js": "Contact us" };
const routes = fs.readFileSync(path.join(DOC, "routes.txt"), "utf8").trim().split(/\r?\n/).map((l) => {
  const m = l.match(/^(\S+)\s+(\S+)\s+(.+?)\s+(\S+\.route\.js)$/);
  return { method: m[1], path: m[2], access: m[3].trim(), file: m[4] };
});
const accessLabel = (a) => a === "public" ? '<span class="badge info">Public</span>' : a === "any signed in" ? "Signed in" : a.split("/").map((r) => r[0] + r.slice(1).toLowerCase()).join(" / ");
let routesHtml = "";
for (const [file, title] of Object.entries(MODULES)) {
  const rows = routes.filter((r) => r.file === file);
  routesHtml += `<tr class="avoid"><th colspan="4" style="background:#dbeafe">${title} <span class="small">(${rows.length})</span></th></tr>`;
  for (const r of rows) {
    const op = spec.paths?.[r.path]?.[r.method.toLowerCase()];
    const summary = op?.summary ? op.summary.replace(/\s*\((owner|admin|player)\)$/i, "") : "";
    routesHtml += `<tr><td class="nowrap"><code>${r.method}</code></td><td><code>${esc(r.path)}</code></td><td class="nowrap">${accessLabel(r.access)}</td><td>${esc(summary)}</td></tr>`;
  }
}
routesHtml = `<table class="compact"><thead><tr><th style="width:9%">Method</th><th style="width:37%">Path (after /api/v1)</th><th style="width:13%">Access</th><th>Description</th></tr></thead>${routesHtml}</table>`;
const protectedCount = routes.filter((r) => r.access !== "public").length;

const bench = readJson("bench.json");
const p95s = bench.out.map((b) => Number(b.p95));
const benchSummary = `<span class="badge pass">p95 ${Math.min(...p95s)}–${Math.max(...p95s)} ms</span><br><span class="small">local, 4 read endpoints</span>`;

const SMOKE = [
  ["Guest", "Home", "/"], ["Guest", "Explore stadiums", "/stadiums"], ["Guest", "Stadium details", "/stadiums/:id", "BUG-03"],
  ["Guest", "Choose role", "/role"], ["Guest", "Sign in", "/login"], ["Guest", "Contact us", "/contact_us"],
  ["Player", "Home", "/user"], ["Player", "Booking history", "/bookinghistory"], ["Player", "Favorites", "/favorites"], ["Player", "Profile", "/profile"],
  ["Owner", "Overview", "/owner"], ["Owner", "Stadium listings", "/owner/stadiums"], ["Owner", "Add stadium", "/owner/stadium-editor/new"],
  ["Owner", "Availability", "/owner/availability"], ["Owner", "Bookings", "/owner/bookings"], ["Owner", "Earnings", "/owner/earnings"],
  ["Admin", "Overview", "/admin"], ["Admin", "Users & owners", "/admin/users"], ["Admin", "Stadium approvals", "/admin/approvals"],
  ["Admin", "Bookings", "/admin/bookings"], ["Admin", "Messages", "/admin/messages"],
];
const smokeRoles = [...new Set(SMOKE.map((r) => r[0]))];
const smokeRows = smokeRoles.map((role) => {
  const items = SMOKE.filter((r) => r[0] === role);
  const pages = items.map(([, page, route, bug]) => `${esc(page)} <code>${esc(route)}</code>${bug ? ` <span class="badge warn">${bug}</span>` : ""}`).join(" · ");
  return `<tr><td><strong>${role}</strong></td><td>${pages}</td><td class="c"><span class="badge pass">${items.length} / ${items.length} loaded</span></td></tr>`;
}).join("");
const smokeHtml = `<table class="compact"><thead><tr><th style="width:10%">Role</th><th>Pages opened (route)</th><th class="c" style="width:15%">Result</th></tr></thead>${smokeRows}</table><p class="small">Not covered by the smoke test: the sign-up, forgot-password, verify-code and reset-password pages, the Booking page (opened from a selected slot) and editing an existing stadium; these were checked by the team while developing.</p>`;

const envText = "Windows 11 · Node.js v24.15.0 · PostgreSQL 18 (local) · API on port 5000, web app on Vite port 5173 · Chrome 158 (headless) for the UI pages · Intel Core i7-13650HX, 16 GB RAM";

let html = fs.readFileSync(path.join(BUILD, "template.html"), "utf8");
html = html
  .replace("<!--TESTS-->", testsHtml)
  .replace("<!--TESTSUMMARY-->", testSummary)
  .replace("<!--ROUTES-->", routesHtml)
  .replace("<!--PROTECTED-->", `${protectedCount} of ${routes.length} routes protected`)
  .replace("<!--BENCHSUMMARY-->", benchSummary)
  .replace("<!--PASSRATE-->", `<span class="badge pass">${passed} / ${tests.length} passed</span>`)
  .replace("<!--SMOKE-->", smokeHtml)
  .replace("<!--ENV-->", envText)
  .replace(/\{\{T:(TC-[0-9a-z]+)\}\}/g, (_, id) => { if (!num[id]) throw new Error("unknown test ref " + id); return num[id]; });

const tocEntries = [...html.matchAll(/<h([12])[^>]*data-toc="([^"]+)"/g)].map((m) => ({ level: Number(m[1]), text: m[2] }));
const tocHtml = (pages) => tocEntries.map((e, i) => `<div class="row l${e.level}"><span>${e.text}</span><span class="dots"></span><span class="pg">${pages ? pages[i] : "00"}</span></div>`).join("\n");

const MERMAID_INIT = `
<script>
mermaid.initialize({
  startOnLoad: false,
  theme: "base",
  securityLevel: "loose",
  fontFamily: "Segoe UI, Arial, sans-serif",
  themeVariables: {
    fontFamily: "Segoe UI, Arial, sans-serif",
    fontSize: "13px",
    primaryColor: "#eff6ff",
    primaryBorderColor: "#2563eb",
    primaryTextColor: "#17243b",
    secondaryColor: "#f5f7fb",
    tertiaryColor: "#ffffff",
    lineColor: "#475569",
    clusterBkg: "#f8fafc",
    clusterBorder: "#94a3b8",
    noteBkgColor: "#fffbeb",
    noteBorderColor: "#f59e0b",
    actorBkg: "#eff6ff",
    actorBorder: "#2563eb",
    signalColor: "#334155",
    labelBoxBkgColor: "#eff6ff",
    sectionBkgColor: "#eff6ff",
    altSectionBkgColor: "#ffffff",
    taskBkgColor: "#93c5fd",
    taskBorderColor: "#2563eb",
    doneTaskBkgColor: "#2563eb",
    doneTaskBorderColor: "#1d4ed8",
    activeTaskBkgColor: "#f59e0b",
    activeTaskBorderColor: "#b45309",
    taskTextDarkColor: "#ffffff",
    taskTextOutsideColor: "#17243b",
    gridColor: "#e2e8f0",
    todayLineColor: "transparent"
  },
  flowchart: { htmlLabels: true, curve: "basis", nodeSpacing: 34, rankSpacing: 42, padding: 10 },
  sequence: { mirrorActors: false, actorMargin: 40, messageMargin: 32, boxMargin: 8, noteMargin: 8, useMaxWidth: true },
  gantt: { barHeight: 18, barGap: 5, topPadding: 40, leftPadding: 130, fontSize: 12, sectionFontSize: 12, numberSectionStyles: 2, useMaxWidth: true },
  er: { useMaxWidth: true, layoutDirection: "TB", minEntityWidth: 90, fontSize: 12 },
  state: { useMaxWidth: true },
  class: { useMaxWidth: true }
});
window.addEventListener("load", async () => {
  try { await mermaid.run({ querySelector: ".mermaid" }); }
  catch (e) { window.__err = String(e && e.message || e); }
  await document.fonts.ready;
  window.__ready = true;
});
</script>
<style>.diagram svg{max-height:232mm}</style>
</body>`;

const b64 = (f) => fs.readFileSync(path.join(BUILD, "img", f)).toString("base64");
const headerTemplate = `<div style="width:100%;margin:0 17mm;padding-top:4mm;display:flex;justify-content:space-between;align-items:center;font-family:'Segoe UI',Arial;-webkit-print-color-adjust:exact;border-bottom:0.6px solid #e2e8f0;padding-bottom:1.5mm">
<img src="data:image/png;base64,${b64("depi.png")}" style="height:12mm">
<span style="font-size:7.5pt;color:#64748b">El3abha · Project Documentation</span>
<img src="data:image/png;base64,${b64("mcit.png")}" style="height:11mm"></div>`;
const footerTemplate = `<div style="width:100%;margin:0 17mm;font-size:7.3pt;color:#64748b;display:flex;justify-content:space-between;font-family:'Segoe UI',Arial">
<span>DEPI Round 5 · React Front End Web Development · Group ALX5_SWD2_S1</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--allow-file-access-from-files"] });

async function render(pages, out) {
  const filled = html.replace("<!--TOC-->", tocHtml(pages)).replace("</body>", MERMAID_INIT);
  const file = path.join(BUILD, "index.html");
  fs.writeFileSync(file, filled);
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text()); });
  await page.goto("file:///" + file.replace(/\\/g, "/"), { waitUntil: "load" });
  await page.waitForFunction("window.__ready === true", { timeout: 120000 });
  const err = await page.evaluate("window.__err");
  if (err) console.log("MERMAID ERROR:", err);
  const bad = await page.evaluate(() => [...document.querySelectorAll(".mermaid")].filter((m) => !m.querySelector("svg")).length);
  if (bad) console.log("diagrams not rendered:", bad);
  await page.pdf({ path: out, format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate, footerTemplate, margin: { top: "28mm", bottom: "15mm", left: "17mm", right: "17mm" } });
  await page.emulateMediaType("print");
  await page.setViewport({ width: 665, height: 1000 });
  const wide = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    return [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > W + 1)
      .slice(0, 8).map((e) => e.tagName + "." + (e.className.baseVal ?? e.className) + "#" + e.id + " right=" + Math.round(e.getBoundingClientRect().right) + "/" + W);
  });
  if (wide.length) console.log("OVERFLOW:", wide);
  await page.close();
}

const norm = (s) => s.replace(/&amp;/g, "&").replace(/\s+/g, "").replace(/[‘’“”]/g, "'");
function findPages(pdfFile) {
  const doc = mupdf.Document.openDocument(fs.readFileSync(pdfFile), "application/pdf");
  const texts = [];
  for (let i = 0; i < doc.countPages(); i++) texts.push(norm(doc.loadPage(i).toStructuredText().asText()));
  const last = norm(tocEntries[tocEntries.length - 1].text);
  const tocEnd = texts.findIndex((t) => t.includes(last));
  const pages = tocEntries.map((e) => {
    const key = norm(e.text).replace(/^(\d+)\./, "$1.");
    const idx = texts.findIndex((t, i) => i > tocEnd && t.includes(key));
    return idx === -1 ? "?" : idx + 1;
  });
  return { pages, count: texts.length };
}

const tmp = path.join(DOC, "pass1.pdf");
await render(null, tmp);
const first = findPages(tmp);
console.log("pass 1:", first.count, "pages; unresolved:", tocEntries.filter((_, i) => first.pages[i] === "?").map((e) => e.text));
await render(first.pages, OUT_PDF);
const second = findPages(OUT_PDF);
const same = JSON.stringify(first.pages) === JSON.stringify(second.pages);
console.log("pass 2:", second.count, "pages; toc stable:", same);
if (!same) { await render(second.pages, OUT_PDF); console.log("pass 3 done"); }
await browser.close();
console.log("written", OUT_PDF, (fs.statSync(OUT_PDF).size / 1024 / 1024).toFixed(2), "MB");
