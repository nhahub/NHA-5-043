// The booking and dashboard code builds dates with local time (`new Date("2026-12-15T00:00:00")`,
// `toLocaleDateString("en-CA")`). Pinning the timezone keeps the expected values the same on every machine.
module.exports = () => {
  process.env.TZ = "UTC";
};
