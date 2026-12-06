import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const APP = process.argv[2] || "http://localhost:5173";
const OUT = process.argv[3];
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-first-run", "--hide-scrollbars"],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name, { full = false, clipHeight, clip } = {}) {
  if (ONLY.length && !ONLY.includes(name)) return;
  await sleep(1800);
  const file = path.join(OUT, name + ".png");
  if (clip) {
    await page.screenshot({ path: file, clip, captureBeyondViewport: true });
  } else if (clipHeight) {
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 1440, height: clipHeight } , captureBeyondViewport: true });
  } else {
    await page.screenshot({ path: file, fullPage: full });
  }
  console.log("saved", name, page.url());
}

async function go(page, url) {
  await page.goto(APP + url, { waitUntil: "networkidle0", timeout: 60000 });
}

async function login(page, email) {
  await go(page, "/login");
  await page.type('input[type="email"]', email);
  await page.type('input[type="password"]', "Password123");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 30000 }).catch(() => {}),
    page.click('button[type="submit"]'),
  ]);
  await sleep(6500);
  console.log("logged in as", email, "->", page.url());
}

async function newCtx() {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  return { ctx, page };
}

{
  const { ctx, page } = await newCtx();
  await go(page, "/");
  await shot(page, "guest_home", { clipHeight: 1500 });
  await go(page, "/stadiums");
  await shot(page, "guest_stadiums", { clipHeight: 1300 });
  await go(page, "/stadiums/47");
  await shot(page, "guest_details", { clipHeight: 1500 });
  await shot(page, "guest_details_top", { clipHeight: 800 });
  await shot(page, "guest_details_booking", { clip: { x: 1010, y: 805, width: 410, height: 680 } });
  await go(page, "/role");
  await shot(page, "auth_role");
  await go(page, "/login");
  await shot(page, "auth_login");
  await go(page, "/contact_us");
  await shot(page, "guest_contact", { clipHeight: 1100 });
  await ctx.close();
}

{
  const { ctx, page } = await newCtx();
  await login(page, "player@el3abha.test");
  await shot(page, "player_home", { clipHeight: 1300 });
  for (const [url, name, h] of [["/bookinghistory", "player_history", 1100], ["/favorites", "player_favorites", 1000], ["/profile", "player_profile", 1200]]) {
    await go(page, url);
    await shot(page, name, { clipHeight: h });
  }
  await ctx.close();
}

{
  const { ctx, page } = await newCtx();
  await login(page, "owner@el3abha.test");
  await shot(page, "owner_overview", { clipHeight: 1100 });
  for (const [url, name, h] of [["/owner/stadiums", "owner_stadiums", 1000], ["/owner/stadium-editor/new", "owner_editor", 1400], ["/owner/availability", "owner_availability", 1200], ["/owner/bookings", "owner_bookings", 1000], ["/owner/earnings", "owner_earnings", 1000]]) {
    await go(page, url);
    if (name === "owner_availability") {
      const v = await page.evaluate(() => {
        for (const sel of document.querySelectorAll("select")) {
          const o = [...sel.options].find((x) => x.textContent.includes("Nasr City Arena"));
          if (o) { sel.setAttribute("data-pick", "1"); return o.value; }
        }
        return null;
      });
      if (v !== null) { await page.select('select[data-pick="1"]', v); await sleep(2500); }
      console.log("picked stadium value", v);
    }
    await shot(page, name, { clipHeight: h });
  }
  await ctx.close();
}

{
  const { ctx, page } = await newCtx();
  await login(page, "admin@el3abha.test");
  await shot(page, "admin_overview", { clipHeight: 1100 });
  for (const [url, name, h] of [["/admin/users", "admin_users", 1000], ["/admin/approvals", "admin_approvals", 1100], ["/admin/bookings", "admin_bookings", 1000], ["/admin/messages", "admin_messages", 1000]]) {
    await go(page, url);
    await shot(page, name, { clipHeight: h });
  }
  await ctx.close();
}

await browser.close();
