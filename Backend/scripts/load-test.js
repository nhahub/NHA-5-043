/**
 * Load test: how many users at the same time can the API serve?
 *
 * It sends traffic in steps (10 users, then 25, 50, ...). Each "user" is one open
 * connection that sends requests back to back, with no pause. A step passes when
 * the slowest 1% of requests (p99) is under --max-latency and almost nothing fails.
 * The last step that passes is the answer.
 *
 * Start the server first (npm run dev), then in another terminal:
 *   npm run load-test
 *   npm run load-test -- --scenario login
 *   npm run load-test -- --scenario all --steps 10,50,100,200 --duration 20
 *
 * Options:
 *   --url          server address                          (default http://localhost:5000)
 *   --scenario     browse | login | all                    (default browse)
 *   --steps        users per step, comma separated         (default 10,25,50,100,200,400,800)
 *   --duration     seconds per step                        (default 15)
 *   --max-latency  p99 limit in ms for a step to pass      (default 1000)
 *   --max-errors   failed requests limit in % to pass      (default 1)
 *   --think-time   seconds a real user waits between       (default 10)
 *                  requests, used to estimate real users
 *   --email, --password   account for the login scenario   (default the seed player)
 *
 * It only reads data, plus logins that change nothing, so it is safe to run on your
 * own database. Do not point it at a server you do not own.
 */
const autocannon = require("autocannon");

const SEED_EMAIL = "player@el3abha.test";
const SEED_PASSWORD = "Password123";

function readOptions(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) args[argv[i].slice(2)] = argv[i + 1];
  }
  return {
    url: (args.url || "http://localhost:5000").replace(/\/$/, ""),
    scenario: args.scenario || "browse",
    steps: (args.steps || "10,25,50,100,200,400,800").split(",").map(Number),
    duration: Number(args.duration || 15),
    maxLatency: Number(args["max-latency"] || 1000),
    maxErrors: Number(args["max-errors"] || 1),
    thinkTime: Number(args["think-time"] || 10),
    email: args.email || SEED_EMAIL,
    password: args.password || SEED_PASSWORD,
  };
}

async function getJson(url, options) {
  const res = await fetch(url, options);
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** Checks the server answers and finds real data to request. */
async function prepare(opts) {
  const api = `${opts.url}/api/v1`;

  try {
    await fetch(`${api}/health`);
  } catch {
    throw new Error(`The server does not answer at ${opts.url}. Start it first with: npm run dev`);
  }

  const { body } = await getJson(`${api}/venues?limit=1`);
  const venue = body?.data?.data?.venues?.[0];
  if (!venue && opts.scenario !== "login") {
    throw new Error("There are no approved venues to request. Fill the database first with: npm run seed");
  }

  // A wrong password is as slow as a right one (bcrypt runs either way),
  // so when the seed account is missing the test still measures the same work.
  const login = await getJson(`${api}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: opts.email, password: opts.password }),
  });

  return { venueId: venue?.id, loginWorks: login.status === 200 };
}

/** The requests each user sends, in a loop. */
function buildRequests(opts, { venueId }) {
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  const browse = [
    { method: "GET", path: "/api/v1/venues" },
    { method: "GET", path: `/api/v1/venues/${venueId}` },
    { method: "GET", path: `/api/v1/bookings/venues/${venueId}/slots?date=${today}` },
    { method: "GET", path: `/api/v1/reviews/venue/${venueId}` },
  ];
  const login = [
    {
      method: "POST",
      path: "/api/v1/auth/login",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: opts.email, password: opts.password }),
    },
  ];

  if (opts.scenario === "login") return login;
  if (opts.scenario === "all") return [...browse, ...login];
  return browse;
}

function runStep(opts, requests, connections) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(
      { url: opts.url, connections, duration: opts.duration, requests, timeout: 10 },
      (err, result) => (err ? reject(err) : resolve(result)),
    );
    process.once("SIGINT", () => instance.stop());
  });
}

/** Failed requests: network errors, timeouts, 5xx, and 4xx we did not expect. */
function countFailures(result, allow4xx) {
  return result.errors + result.timeouts + result["5xx"] + (allow4xx ? 0 : result["4xx"]);
}

const pad = (value, width) => String(value).padStart(width);

function printRow(users, result, failures, passed) {
  const total = result.requests.total || 1;
  const failRate = (failures / total) * 100;
  console.log(
    [
      pad(users, 6),
      pad(Math.round(result.requests.average), 9),
      pad(result.latency.p50, 8),
      pad(result.latency.p99, 8),
      pad(result.latency.max, 8),
      pad(`${failRate.toFixed(2)}%`, 8),
      passed ? "  ok" : "  too slow / failing",
    ].join(" "),
  );
  return failRate;
}

async function main() {
  const opts = readOptions(process.argv.slice(2));
  if (!["browse", "login", "all"].includes(opts.scenario)) {
    throw new Error("--scenario must be browse, login or all");
  }

  const data = await prepare(opts);
  const requests = buildRequests(opts, data);
  // Without the seed account every login answers 401, which is expected here.
  const allow4xx = opts.scenario !== "browse" && !data.loginWorks;

  console.log(`\nLoad test on ${opts.url}  (scenario: ${opts.scenario})`);
  console.log(`Each user sends, in a loop: ${requests.map((r) => `${r.method} ${r.path.split("?")[0]}`).join(", ")}`);
  if (opts.scenario !== "browse" && !data.loginWorks) {
    console.log(`Note: ${opts.email} cannot log in, so logins answer 401 (still the same bcrypt work).`);
  }
  console.log(`A step passes when p99 <= ${opts.maxLatency} ms and failures <= ${opts.maxErrors}%.`);
  console.log(`${opts.duration} s per step. Press Ctrl+C to stop.\n`);
  console.log(" users   req/sec  p50 ms   p99 ms   max ms   failed");

  let best = null;
  for (const users of opts.steps) {
    const result = await runStep(opts, requests, users);
    const failures = countFailures(result, allow4xx);
    const failRate = (failures / (result.requests.total || 1)) * 100;
    const passed = result.latency.p99 <= opts.maxLatency && failRate <= opts.maxErrors;
    printRow(users, result, failures, passed);

    if (!passed) break;
    best = { users, rps: result.requests.average, p99: result.latency.p99 };
  }

  console.log("");
  if (!best) {
    console.log(`Even ${opts.steps[0]} users at once were too slow. Try smaller --steps, like 1,2,5.`);
    return;
  }

  const realUsers = Math.round(best.rps * opts.thinkTime);
  console.log(`Result: the server kept up with ${best.users} users sending requests non-stop`);
  console.log(`        (${Math.round(best.rps)} requests/second, 99% answered within ${best.p99} ms).`);
  console.log(`Real people pause between clicks. If each one sends a request every ${opts.thinkTime} s,`);
  console.log(`that is roughly ${realUsers} people on the site at the same time.`);
  if (best.users === opts.steps.at(-1)) {
    console.log("It passed every step, so the real limit is higher: add bigger --steps.");
  }
}

main().catch((err) => {
  console.error(`\n${err.message}`);
  process.exit(1);
});
