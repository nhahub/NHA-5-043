import * as mupdf from "mupdf";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const [, , file, outDir, perRow = "3", rows = "2", scale = "0.62"] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
const n = doc.countPages();
const imgs = [];
for (let i = 0; i < n; i++) {
  const png = doc.loadPage(i).toPixmap(mupdf.Matrix.scale(+scale, +scale), mupdf.ColorSpace.DeviceRGB, false, true).asPNG();
  imgs.push("data:image/png;base64," + Buffer.from(png).toString("base64"));
}
const per = +perRow * +rows;
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage();
for (let s = 0; s * per < n; s++) {
  const cells = imgs.slice(s * per, s * per + per).map((src, k) => `<div class="c"><img src="${src}"><b>p${s * per + k + 1}</b></div>`).join("");
  await page.setContent(`<html><body style="margin:0;background:#888"><div id="g" style="display:grid;grid-template-columns:repeat(${perRow},auto);gap:6px;padding:6px;width:max-content">${cells}</div>
<style>.c{position:relative;background:#fff}.c img{display:block}.c b{position:absolute;top:2px;left:4px;font:bold 13px Arial;color:#c00}</style></body></html>`);
  const el = await page.$("#g");
  await el.screenshot({ path: path.join(outDir, `sheet${String(s + 1).padStart(2, "0")}.png`) });
}
await browser.close();
console.log(n, "pages,", Math.ceil(n / per), "sheets");
