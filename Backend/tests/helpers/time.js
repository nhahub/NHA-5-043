// Freezes only the clock (Date / Date.now). Timers, promises and nextTick keep running for real,
// so async code under test still resolves. The clock is restored after each test in setup/afterEnv.js.
const EVERYTHING_BUT_DATE = [
  "hrtime",
  "nextTick",
  "performance",
  "queueMicrotask",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "requestIdleCallback",
  "cancelIdleCallback",
  "setImmediate",
  "clearImmediate",
  "setInterval",
  "clearInterval",
  "setTimeout",
  "clearTimeout",
];

function freezeTime(iso) {
  jest.useFakeTimers({ now: new Date(iso), doNotFake: EVERYTHING_BUT_DATE });
}

module.exports = { freezeTime };
