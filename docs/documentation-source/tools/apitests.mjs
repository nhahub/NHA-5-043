import fs from "node:fs";

const BASE = process.argv[2] || "http://localhost:5000/api/v1";
const OUT = process.argv[3];
const PASSWORD = "Password123";
const results = [];

const PNG = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
);

async function call(method, path, { token, json, form, headers = {}, cookie } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (cookie) h.Cookie = cookie;
  let body;
  if (json) { h["Content-Type"] = "application/json"; body = JSON.stringify(json); }
  if (form) body = form;
  const res = await fetch(BASE + path, { method, headers: h, body, redirect: "manual" });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

const msg = (r) => (r.data && r.data.error ? r.data.error.message : r.data && r.data.message) || "";
const details = () => null;
const firstArray = (o) => { if (Array.isArray(o)) return o; if (o && typeof o === "object") for (const v of Object.values(o)) { const a = firstArray(v); if (a) return a; } return null; };
const SKIP = new Set((process.env.SKIP || "").split(",").filter(Boolean));

async function tc(id, area, title, expected, fn) {
  if (SKIP.has(id)) return;
  try {
    const { pass, actual } = await fn();
    results.push({ id, area, title, expected, actual, pass });
    console.log(`${pass ? "PASS" : "FAIL"} ${id} ${title}\n      -> ${actual}`);
  } catch (e) {
    results.push({ id, area, title, expected, actual: "ERROR " + e.message, pass: false });
    console.log(`ERR  ${id} ${title}: ${e.stack}`);
  }
}

const login = async (email) => {
  const r = await call("POST", "/auth/login", { json: { email, password: PASSWORD } });
  return { r, token: r.data?.data?.token, cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};

const tomorrow = () => { const d = new Date(Date.now() + 86400000); return d.toISOString().slice(0, 10); };
const plusDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const admin = await login("admin@el3abha.test");
const owner = await login("owner@el3abha.test");
const owner2 = await login("owner2@el3abha.test");
const player = await login("player@el3abha.test");
const player2 = await login("player2@el3abha.test");

await tc("TC-01", "Auth", "Sign up with invalid data (bad email, short password, ADMIN role)", "400 + a message per field", async () => {
  const r = await call("POST", "/auth/signup", { json: { name: "A", email: "not-an-email", phone: "123", password: "short", role: "ADMIN" } });
  const m = msg(r);
  return { pass: r.status === 400 && m.includes("Invalid email") && m.includes("Role must be"), actual: `${r.status}: ${m}` };
});

await tc("TC-02", "Auth", "Sign up with an email that already exists", "409 Email already exists", async () => {
  const r = await call("POST", "/auth/signup", { json: { name: "Test Player", email: "player@el3abha.test", phone: "01012345678", password: "Password123", role: "PLAYER" } });
  return { pass: r.status === 409, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-03", "Auth", "Log in with valid credentials (player)", "200 + access token + httpOnly refresh cookie", async () => {
  const r = player.r;
  const c = r.headers.get("set-cookie") || "";
  const ok = r.status === 200 && !!player.token && /HttpOnly/i.test(c) && /SameSite=Strict/i.test(c) && /Path=\/api\/v1\/auth/i.test(c);
  return { pass: ok, actual: `${r.status}: token ${player.token ? "returned" : "missing"}; cookie: ${c.split(";").slice(1).map((s) => s.trim()).filter((s) => !/^Expires|^Max-Age/i.test(s)).join(", ")}` };
});

await tc("TC-04", "Auth", "Log in with a wrong password", "401 Invalid email or password", async () => {
  const r = await call("POST", "/auth/login", { json: { email: "player@el3abha.test", password: "Wrong12345" } });
  return { pass: r.status === 401, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-05", "Auth", "Log in with an email that does not exist", "401 with the same message as TC-04", async () => {
  const r = await call("POST", "/auth/login", { json: { email: "nobody@el3abha.test", password: "Wrong12345" } });
  return { pass: r.status === 401, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-06", "Auth", "Refresh the access token using the refresh cookie", "200 + new access token", async () => {
  const r = await call("POST", "/auth/refresh", { cookie: player.cookie });
  return { pass: r.status === 200 && !!r.data?.data?.token, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-07", "Auth", "Refresh without a cookie", "401 Refresh token not found", async () => {
  const r = await call("POST", "/auth/refresh");
  return { pass: r.status === 401, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-08", "Auth", "Verify a reset code that is not 6 digits", "400 Code must be 6 digits", async () => {
  const r = await call("POST", "/auth/verifyResetCode", { json: { resetCode: "12ab" } });
  const d = details(r);
  return { pass: r.status === 400, actual: `${r.status}: ${d ? Object.values(d).join("; ") : msg(r)}` };
});

await tc("TC-09", "Auth", "Verify a wrong 6-digit reset code", "400 Reset code is invalid or has expired", async () => {
  const r = await call("POST", "/auth/verifyResetCode", { json: { resetCode: "000000" } });
  return { pass: r.status === 400, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-09a", "Auth", "Forgot password with an email that has no account", "200 with the same generic message (no account enumeration, no email sent)", async () => {
  const r = await call("POST", "/auth/forgotPassword", { json: { email: "nobody-here@el3abha.test" } });
  return { pass: r.status === 200, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-10", "Access", "Open the profile without a token", "401", async () => {
  const r = await call("GET", "/users/profile");
  return { pass: r.status === 401, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-11", "Access", "Use a forged / invalid token", "401", async () => {
  const r = await call("GET", "/users/profile", { token: "abc.def.ghi" });
  return { pass: r.status === 401, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-12", "Access", "Player opens the admin overview", "403", async () => {
  const r = await call("GET", "/admins/overview", { token: player.token });
  return { pass: r.status === 403, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-13", "Access", "Owner tries to create a booking (players only)", "403", async () => {
  const r = await call("POST", "/bookings", { token: owner.token, json: {} });
  return { pass: r.status === 403, actual: `${r.status}: ${msg(r)}` };
});

let publicVenues;
await tc("TC-14", "Stadiums", "Public list shows approved & active stadiums only", "200; pending and rejected stadiums are not listed", async () => {
  const r = await call("GET", "/venues?limit=100");
  publicVenues = firstArray(r.data?.data) || [];
  const all = firstArray((await call("GET", "/venues/admin/all?limit=100", { token: admin.token })).data?.data) || [];
  const notPublic = all.filter((v) => v.status !== "approved" || !v.isActive);
  const leaked = notPublic.filter((v) => publicVenues.some((p) => p.id === v.id));
  return { pass: r.status === 200 && publicVenues.length > 0 && leaked.length === 0, actual: `${r.status}: ${publicVenues.length} stadiums listed; ${notPublic.length} not-approved/paused stadiums in the database, ${leaked.length} of them listed` };
});

await tc("TC-15", "Stadiums", "Filter by sport + sort by price + paginate", "200; only padel, highest price first, meta has page info", async () => {
  const r = await call("GET", "/venues?sportCategory=padel&sort=-hourlyPrice&limit=2&page=1");
  const list = firstArray(r.data?.data) || [];
  const meta = r.data?.meta;
  const onlyPadel = list.every((v) => v.sportCategory === "padel");
  const sorted = list.every((v, i) => i === 0 || list[i - 1].hourlyPrice >= v.hourlyPrice);
  return { pass: r.status === 200 && onlyPadel && sorted && !!meta, actual: `${r.status}: ${list.length} result(s), all padel: ${onlyPadel}, sorted: ${sorted}, meta: ${meta ? JSON.stringify(meta) : "missing"}` };
});

await tc("TC-16", "Stadiums", "Ask for more than 100 results per page", "200; page size capped at 100", async () => {
  const r = await call("GET", "/venues?limit=500");
  return { pass: r.status === 200 && r.data?.meta?.limit === 100, actual: `${r.status}: meta.limit = ${r.data?.meta?.limit}` };
});

await tc("TC-17", "Stadiums", "Open a stadium with a non-numeric id", "400", async () => {
  const r = await call("GET", "/venues/abc");
  return { pass: r.status === 400, actual: `${r.status}: ${msg(r)}` };
});

let pendingVenueId;
await tc("TC-18", "Stadiums", "Open a not-approved stadium from the public page", "404 (hidden until approved)", async () => {
  const all = await call("GET", "/venues/admin/all?limit=100", { token: admin.token });
  const list = firstArray(all.data?.data) || [];
  const notApproved = list.filter((v) => v.status !== "approved");
  const pending = notApproved.find((v) => ["Zamalek Padel Room", "Heliopolis Night League"].includes(v.name)) || notApproved[0];
  pendingVenueId = pending?.id;
  if (!pending) return { pass: false, actual: `no pending stadium found (${all.status})` };
  const r = await call("GET", `/venues/${pending.id}`);
  return { pass: r.status === 404, actual: `${r.status}: ${msg(r)} ("${pending.name}", ${pending.status})` };
});

await tc("TC-19", "Stadiums", "Owner submits a new stadium with missing fields", "400 + a message per field; nothing saved", async () => {
  const form = new FormData();
  form.append("name", "");
  const r = await call("POST", "/owners/venues", { token: owner.token, form });
  const m = msg(r);
  return { pass: r.status === 400, actual: `${r.status}: ${m.length > 160 ? m.slice(0, 160) + "..." : m}` };
});

await tc("TC-20", "Stadiums", "Owner opens another owner's stadium", "404", async () => {
  const mine = await call("GET", "/owners/venues?limit=100", { token: owner2.token });
  const list = firstArray(mine.data?.data) || [];
  const other = list[0];
  if (!other) return { pass: false, actual: `owner2 has no stadiums (${mine.status})` };
  const r = await call("GET", `/owners/venues/${other.id}`, { token: owner.token });
  return { pass: r.status === 404, actual: `${r.status}: ${msg(r)}` };
});

const nasr = () => publicVenues.find((v) => v.name === "Nasr City Arena");
let takenSlot;
await tc("TC-21", "Bookings", "Get the time slots of a stadium for a date", "200; each slot has start, end and available", async () => {
  const v = nasr();
  for (let d = 1; d <= 14 && !takenSlot; d++) {
    const r = await call("GET", `/bookings/venues/${v.id}/slots?date=${plusDays(d)}`);
    const s = (r.data?.data?.slots || []).find((x) => !x.available);
    if (s) takenSlot = { date: plusDays(d), ...s };
  }
  const r = await call("GET", `/bookings/venues/${v.id}/slots?date=${tomorrow()}`);
  const slots = r.data?.data?.slots || [];
  return { pass: r.status === 200 && slots.length > 0 && "available" in slots[0], actual: `${r.status}: ${slots.length} slots, e.g. ${slots[0]?.startTime}-${slots[0]?.endTime} available=${slots[0]?.available}` };
});

await tc("TC-22", "Bookings", "Get slots for a date in the past", "200; every slot is shown as not available", async () => {
  const r = await call("GET", `/bookings/venues/${nasr().id}/slots?date=2026-01-01`);
  const slots = r.data?.data?.slots || [];
  const anyFree = slots.some((x) => x.available);
  return { pass: r.status === 200 && slots.length > 0 && !anyFree, actual: `${r.status}: ${slots.length} slots, available: ${slots.filter((x) => x.available).length}` };
});

await tc("TC-23", "Bookings", "Submit a booking without a receipt", "400", async () => {
  const form = new FormData();
  form.append("venueId", String(nasr().id));
  form.append("date", tomorrow());
  form.append("startTime", "20:00");
  form.append("fullName", "Ahmed Player");
  form.append("phone", "01033333333");
  form.append("email", "player@el3abha.test");
  const r = await call("POST", "/bookings", { token: player.token, form });
  const d = details(r);
  return { pass: r.status === 400, actual: `${r.status}: ${d ? Object.values(d).join("; ") : msg(r)}` };
});

await tc("TC-24", "Bookings", "Book a slot that is already booked (double booking)", "409 This slot is already booked", async () => {
  if (!takenSlot) return { pass: false, actual: "no booked or blocked slot found in the next 14 days" };
  const v = nasr();
  const r = await call("GET", `/bookings/venues/${v.id}/slots?date=${takenSlot.date}`);
  const form = new FormData();
  form.append("venueId", String(v.id));
  form.append("date", takenSlot.date);
  form.append("startTime", takenSlot.startTime);
  form.append("fullName", "Sara Player");
  form.append("phone", "01244444444");
  form.append("email", "player2@el3abha.test");
  form.append("receipt", new Blob([PNG], { type: "image/png" }), "receipt.png");
  const b = await call("POST", "/bookings", { token: player2.token, form });
  return { pass: b.status === 409, actual: `${b.status}: ${msg(b)} (Nasr City Arena, ${takenSlot.date} ${takenSlot.startTime})` };
});

await tc("TC-25", "Bookings", "Booking a time outside opening hours", "400 Invalid time", async () => {
  const r = await call("GET", `/bookings/checkout?venueId=${nasr().id}&date=${tomorrow()}&startTime=07:13`, { token: player.token });
  const d = details(r);
  return { pass: r.status === 400, actual: `${r.status}: ${d ? Object.values(d).join("; ") : msg(r)}` };
});

await tc("TC-26", "Bookings", "Checkout shows the 20% deposit", "200; deposit = 20% of total, rest paid at the venue", async () => {
  const v = nasr();
  const r0 = await call("GET", `/bookings/venues/${v.id}/slots?date=${plusDays(3)}`);
  const free = (r0.data?.data?.slots || []).find((s) => s.available);
  const r = await call("GET", `/bookings/checkout?venueId=${v.id}&date=${plusDays(3)}&startTime=${free.startTime}`, { token: player.token });
  const txt = JSON.stringify(r.data?.data);
  const find = (o, k) => { if (o && typeof o === "object") { if (k in o && typeof o[k] === "number") return o[k]; for (const v of Object.values(o)) { const x = find(v, k); if (x !== undefined) return x; } } };
  const total = find(r.data?.data, "total"), deposit = find(r.data?.data, "depositToPayNow"), rest = find(r.data?.data, "payAtVenue");
  return { pass: r.status === 200 && total && deposit === Math.round(total * 0.2) && rest === total - deposit, actual: `${r.status}: total ${total}, deposit ${deposit}, pay at venue ${rest}${total ? "" : " " + txt.slice(0, 200)}` };
});

await tc("TC-27", "Reviews", "Review a stadium the player never played at", "403 You can only review a venue after playing there", async () => {
  const smouha = publicVenues.find((v) => v.name === "Smouha Tennis Center");
  const r = await call("POST", `/reviews/venue/${smouha.id}`, { token: player.token, json: { rating: 5, comment: "test" } });
  return { pass: r.status === 403, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-28", "Reviews", "Send a rating of 6", "400 rating must be 1-5", async () => {
  const r = await call("POST", `/reviews/venue/${nasr().id}`, { token: player.token, json: { rating: 6 } });
  const d = details(r);
  return { pass: r.status === 400, actual: `${r.status}: ${d ? Object.values(d).join("; ") : msg(r)}` };
});

await tc("TC-29", "Favorites", "Add a stadium that is already a favorite", "409", async () => {
  const favs = firstArray((await call("GET", "/favorites", { token: player.token })).data?.data?.favorites) || [];
  if (!favs.length) return { pass: false, actual: "player has no favorites to test with (skipped, nothing sent)" };
  const r = await call("POST", `/favorites/${favs[0].id}`, { token: player.token });
  return { pass: r.status === 409, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-30", "Owner", "Owner dashboard overview", "200 with stats", async () => {
  const r = await call("GET", "/owners/overview", { token: owner.token });
  const keys = Object.keys(r.data?.data || {});
  return { pass: r.status === 200 && keys.length > 0, actual: `${r.status}: sections ${keys.join(", ")}` };
});

await tc("TC-31", "Admin", "Admin overview", "200 with stats", async () => {
  const r = await call("GET", "/admins/overview", { token: admin.token });
  const keys = Object.keys(r.data?.data || {});
  return { pass: r.status === 200 && keys.length > 0, actual: `${r.status}: sections ${keys.join(", ")}` };
});

await tc("TC-32", "Admin", "Admin tries to suspend an admin account", "403 Admin accounts can't be suspended", async () => {
  const me = await call("GET", "/users/profile", { token: admin.token });
  const id = me.data?.data?.user?.id ?? me.data?.data?.id;
  const r = await call("PATCH", `/admins/users/${id}/suspend`, { token: admin.token });
  return { pass: r.status === 403, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-34", "Admin", "Reject a stadium without a reason", "400", async () => {
  const r = await call("PATCH", "/admins/venues/999999/reject", { token: admin.token, json: {} });
  const d = details(r);
  return { pass: r.status === 400, actual: `${r.status}: ${d ? Object.values(d).join("; ") : msg(r)}` };
});

await tc("TC-35", "Security", "Upload a text file as a profile picture", "400 (JPEG, PNG or WebP only)", async () => {
  const form = new FormData();
  form.append("profilePicture", new Blob(["hello"], { type: "text/plain" }), "note.txt");
  const r = await call("POST", "/users/profile/picture", { token: player.token, form });
  return { pass: r.status === 400, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-36", "Security", "Security headers are sent (helmet)", "CSP, X-Content-Type-Options, X-Frame-Options present", async () => {
  const r = await call("GET", "/venues?limit=1");
  const h = ["content-security-policy", "x-content-type-options", "x-frame-options", "strict-transport-security"].filter((k) => r.headers.get(k));
  return { pass: h.includes("content-security-policy") && h.includes("x-content-type-options"), actual: `present: ${h.join(", ")}` };
});

await tc("TC-37", "Security", "Request from a website that is not allowed (CORS)", "No Access-Control-Allow-Origin for that origin", async () => {
  const r = await call("GET", "/venues?limit=1", { headers: { Origin: "https://evil.example" } });
  const acao = r.headers.get("access-control-allow-origin");
  return { pass: acao !== "https://evil.example" && acao !== "*", actual: `${r.status}: Access-Control-Allow-Origin = ${acao ?? "(not sent)"}` };
});

await tc("TC-38", "Security", "Call a route that does not exist", "404 JSON error", async () => {
  const r = await call("GET", "/does-not-exist");
  return { pass: r.status === 404 && r.data?.success === false, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-39", "Contact", "Send a Contact us message with missing fields", "400 + a message per field", async () => {
  const r = await call("POST", "/contact", { json: { name: "", phone: "1", message: "" } });
  return { pass: r.status === 400, actual: `${r.status}: ${msg(r)}` };
});

await tc("TC-40", "Security", "Rate limit: more than 5 Contact us requests in 15 minutes", "6th request gets 429", async () => {
  const codes = [];
  for (let i = 0; i < 7; i++) {
    const r = await call("POST", "/contact", { json: { name: "", phone: "1", message: "" } });
    codes.push(r.status);
    if (r.status === 429) { codes.push(msg(r)); break; }
  }
  return { pass: codes.includes(429), actual: `status codes: ${codes.join(", ")}` };
});

if (OUT) fs.writeFileSync(OUT, JSON.stringify({ runAt: new Date().toISOString(), base: BASE, results }, null, 2));
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
