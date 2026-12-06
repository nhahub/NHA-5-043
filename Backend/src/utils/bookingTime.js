function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function toTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function getSlots(venue) {
  if (!(venue.bookingDuration > 0)) return [];

  const open = toMinutes(venue.openingTime);
  let close = toMinutes(venue.closingTime);
  if (close <= open) close += 24 * 60;

  const slots = [];
  for (
    let start = open;
    start + venue.bookingDuration <= close;
    start += venue.bookingDuration
  ) {
    slots.push({
      start,
      startTime: toTime(start),
      endTime: toTime(start + venue.bookingDuration),
    });
  }
  return slots;
}

function getBookingTimes(booking) {
  const day = new Date(booking.date).toISOString().slice(0, 10);
  let startMinutes = toMinutes(booking.startTime);
  let endMinutes = toMinutes(booking.endTime);
  if (startMinutes < toMinutes(booking.venue.openingTime))
    startMinutes += 24 * 60;
  if (endMinutes <= startMinutes) endMinutes += 24 * 60;

  const start = new Date(`${day}T00:00:00`);
  start.setMinutes(startMinutes);
  const end = new Date(`${day}T00:00:00`);
  end.setMinutes(endMinutes);
  return { start, end };
}

function getPageStatus(booking) {
  if (booking.status !== "confirmed") return booking.status;
  return getBookingTimes(booking).end < new Date() ? "completed" : "upcoming";
}

function venueMinutes(time, venue) {
  let minutes = toMinutes(time);
  if (minutes < toMinutes(venue.openingTime)) minutes += 24 * 60;
  return minutes;
}

function isSlotBlocked(slot, blocks, venue) {
  return blocks.some((block) => {
    const blockStart = venueMinutes(block.startTime, venue);
    let blockEnd = venueMinutes(block.endTime, venue);
    if (blockEnd <= blockStart) blockEnd += 24 * 60;
    const slotEnd = slot.start + venue.bookingDuration;
    return slot.start < blockEnd && slotEnd > blockStart;
  });
}

module.exports = {
  toMinutes,
  toTime,
  getSlots,
  getBookingTimes,
  getPageStatus,
  venueMinutes,
  isSlotBlocked,
};
