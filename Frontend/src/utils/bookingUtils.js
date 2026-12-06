export function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function toHour12(hour) {
  const whole = Math.floor(hour) % 12;
  return whole === 0 ? 12 : whole;
}

function minutesOf(hour) {
  return String(Math.round((hour % 1) * 60)).padStart(2, "0");
}

function toAmPm(hour) {
  return Math.floor(hour) % 24 >= 12 ? "PM" : "AM";
}

export function formatHour(hour) {
  return `${toHour12(hour)}:${minutesOf(hour)} ${toAmPm(hour)}`;
}

export function formatTimeRange(startHour, endHour) {
  const samePeriod = toAmPm(startHour) === toAmPm(endHour);
  const startLabel = samePeriod
    ? `${toHour12(startHour)}:${minutesOf(startHour)}`
    : formatHour(startHour);
  return `${startLabel}–${formatHour(endHour)}`;
}

export function formatLongDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatShortDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMonthDay(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDuration(startHour, endHour) {
  const hours = endHour - startHour;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

export function formatDayWithWeekday(isoDate) {
  const dateObj = new Date(`${isoDate}T00:00:00`);
  const weekday = dateObj.toLocaleDateString("en-US", { weekday: "long" });
  const month = dateObj.toLocaleDateString("en-US", { month: "short" });
  return `${weekday}, ${dateObj.getDate()} ${month} ${dateObj.getFullYear()}`;
}

export function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRange(startHour, endHour) {
  if (endHour === undefined) {
    endHour = startHour + 1;
  }
  return formatTimeRange(startHour, endHour);
}

export function calculatePayment(price, depositPercent) {
  const deposit = Math.round((price * depositPercent) / 100);
  return {
    total: price,
    deposit,
    remaining: price - deposit,
  };
}

export function getGoogleMapsLinks(lat, lng, address = "") {
  const isNumber = (value) => value !== null && value !== "" && Number.isFinite(Number(value));
  const hasPin = isNumber(lat) && isNumber(lng);
  const parts = String(address)
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && part !== "undefined" && part !== "null");
  if (parts.length && !/egypt/i.test(parts.at(-1))) parts.push("Egypt");
  const target = encodeURIComponent(hasPin ? `${lat},${lng}` : parts.join(", "));
  return {
    place: `https://www.google.com/maps/search/?api=1&query=${target}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${target}`,
    embed: `https://maps.google.com/maps?q=${target}&z=${hasPin ? 16 : 14}&output=embed`,
  };
}

export function formatRating(rating, reviews) {
  if (!reviews) return "No reviews yet";
  return `★ ${Number(rating).toFixed(1)} (${reviews} ${reviews === 1 ? "review" : "reviews"})`;
}

export function getFirstName(fullName = "") {
  return fullName.split(" ")[0] ?? "";
}

function getBookingStartTime(booking) {
  const [year, month, day] = booking.date.split("-").map(Number);
  return new Date(year, month - 1, day, booking.start);
}

export function sortBookingsNewestFirst(bookings) {
  return [...bookings].sort(
    (first, second) => getBookingStartTime(second) - getBookingStartTime(first),
  );
}

export function getGamesThisMonth(bookings, now = new Date()) {
  return bookings.filter((booking) => {
    if (booking.status !== "completed") return false;
    const [year, month] = booking.date.split("-").map(Number);
    return year === now.getFullYear() && month === now.getMonth() + 1;
  }).length;
}