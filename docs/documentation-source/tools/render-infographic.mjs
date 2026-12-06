import puppeteer from "puppeteer-core";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [, , htmlArg, outArg, ...flags] = process.argv;
if (!htmlArg || !outArg) {
  console.error("usage: node render-infographic.mjs <index.html> <out.jpg> [--crops]");
  process.exit(1);
}
const html = path.resolve(htmlArg);
const out = path.resolve(outArg);

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(html).href, { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true);
await page.evaluate(() => document.fonts.ready);

const report = await page.evaluate(() => {
  const problems = [];
  const r = (el) => el.getBoundingClientRect();
  const name = (el) => el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent || "").trim().slice(0, 30)}"`;

  for (const el of document.querySelectorAll("[data-i]")) {
    if (!el.querySelector("svg")) problems.push(`missing icon: ${el.dataset.i}`);
  }
  for (const img of document.images) {
    if (!img.complete || img.naturalWidth === 0) problems.push(`image not loaded: ${img.src}`);
  }
  for (const card of document.querySelectorAll(".card")) {
    const c = r(card);
    for (const el of card.querySelectorAll("*")) {
      if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
      if (el.classList.contains("wm") || el.closest(".wm")) continue;
      const b = r(el);
      if (b.width === 0 && b.height === 0) continue;
      if (b.left < c.left - 0.5 || b.right > c.right + 0.5 || b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5) {
        problems.push(`${name(card)}: ${name(el)} outside card by L${(c.left - b.left).toFixed(1)} R${(b.right - c.right).toFixed(1)} T${(c.top - b.top).toFixed(1)} B${(b.bottom - c.bottom).toFixed(1)}`);
      }
    }
    for (const el of card.querySelectorAll("li, .cap, .l, .n, .s, span, .txt")) {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline") {
        problems.push(`${name(card)}: text overflow in ${name(el)} (${el.scrollWidth} > ${el.clientWidth})`);
      }
    }
  }
  const tops = ["#depi", "#logo", "#pill", "#tag", "#stadium", ...[...document.querySelectorAll(".card, #foot")].map((e) => "#" + e.id)];
  const rects = tops.map((s) => [s, document.querySelector(s)]).filter(([, e]) => e).map(([s, e]) => [s, r(e)]);
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const [sa, a] = rects[i], [sb, b] = rects[j];
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 0.5 && oy > 0.5) problems.push(`overlap ${sa} x ${sb}: ${ox.toFixed(1)} x ${oy.toFixed(1)}`);
    }
  }
  const geo = Object.fromEntries(rects.map(([s, b]) => [s, `${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`]));
  const texts = [...document.querySelectorAll("li, .cap, .l, .tech span, .box .n, .box .s, #pill, #tag, #depi .t1, #depi .t2, #foot, .hd, .tab, .rp")]
    .map((e) => parseFloat(getComputedStyle(e).fontSize));
  return { problems, geo, minFont: Math.min(...texts) };
});

await page.screenshot({ path: out, type: "jpeg", quality: 95 });
if (flags.includes("--crops")) {
  const base = out.replace(/\.jpe?g$/i, "");
  const crops = [
    ["tl", 0, 0, 660, 370], ["tr", 620, 0, 660, 370],
    ["bl", 0, 300, 660, 420], ["br", 620, 300, 660, 420],
  ];
  for (const [n, x, y, w, h] of crops) {
    await page.screenshot({ path: `${base}-${n}.png`, clip: { x, y, width: w, height: h } });
  }
}
await browser.close();

console.log("geometry:", JSON.stringify(report.geo, null, 1));
console.log("smallest text:", report.minFont, "css px =", report.minFont * 2, "px in output");
console.log(report.problems.length ? "PROBLEMS:\n  " + report.problems.join("\n  ") : "no layout problems found");
console.log("wrote", out);
