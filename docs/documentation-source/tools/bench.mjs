const BASE = "http://localhost:5000/api/v1";
const D = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const cases = [["GET /venues (list, 10 per page)", "/venues?limit=10"], ["GET /venues/:id (details)", "/venues/47"], ["GET /bookings/venues/:id/slots", `/bookings/venues/47/slots?date=${D}`], ["GET /reviews/venue/:id", "/reviews/venue/47"]];
const out = [];
for (const [name, path] of cases) {
  for (let i = 0; i < 5; i++) await fetch(BASE + path).then((r) => r.text());
  const t = [];
  for (let i = 0; i < 100; i++) { const s = performance.now(); const r = await fetch(BASE + path); await r.text(); t.push(performance.now() - s); if (r.status !== 200) throw new Error(name + " " + r.status); }
  t.sort((a, b) => a - b);
  const p = (q) => t[Math.min(t.length - 1, Math.floor(q * t.length))].toFixed(1);
  out.push({ name, n: t.length, p50: p(0.5), p95: p(0.95), max: t[t.length - 1].toFixed(1) });
}
console.table(out);

(await import("node:fs")).writeFileSync("../bench.json", JSON.stringify({ at: new Date().toISOString(), out }, null, 2));
