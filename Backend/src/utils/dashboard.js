function toDay(value) {
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function today() {
  return new Date().toLocaleDateString("en-CA");
}

function monthOf(day) {
  return day.slice(0, 7);
}

function previousMonth(month) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
}

function lastDayOf(month) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function percentChange(now, before) {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 1000) / 10;
}

module.exports = {
  toDay,
  today,
  monthOf,
  previousMonth,
  lastDayOf,
  addDays,
  percentChange,
};
