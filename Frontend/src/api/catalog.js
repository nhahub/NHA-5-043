const toOptions = (labels) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const SPORT_LABELS = {
  football: "Football",
  padel: "Padel",
  basketball: "Basketball",
  tennis: "Tennis",
  squash: "Squash",
  volleyball: "Volleyball",
};

export const FACILITY_LABELS = {
  floodlights: "Floodlights",
  parking: "Parking",
  changing_rooms: "Changing rooms",
  showers: "Showers",
  water: "Water",
  ball_included: "Ball included",
};

export const PITCH_SIZE_LABELS = {
  five_a_side: "5-a-side",
  six_a_side: "6-a-side",
  seven_a_side: "7-a-side",
  nine_a_side: "9-a-side",
  eleven_a_side: "11-a-side",
};

export const SURFACE_LABELS = {
  artificial_turf: "Artificial turf",
  natural_grass: "Natural grass",
  indoor: "Indoor",
  concrete: "Concrete",
};

export const DURATION_LABELS = { 60: "1 hour", 90: "1.5 hours", 120: "2 hours" };

export const sportOptions = toOptions(SPORT_LABELS);
export const facilityOptions = toOptions(FACILITY_LABELS);
export const pitchSizeOptions = toOptions(PITCH_SIZE_LABELS);
export const surfaceOptions = toOptions(SURFACE_LABELS);
export const durationOptions = toOptions(DURATION_LABELS);

export const sportsList = Object.values(SPORT_LABELS);
export const facilitiesList = Object.values(FACILITY_LABELS);

export const sportLabel = (value) => SPORT_LABELS[value] ?? value;
export const facilityLabel = (value) => FACILITY_LABELS[value] ?? value;

export const PRICE_MIN = 0;
export const PRICE_MAX = 2000;
export const PRICE_STEP = 50;

export const DEPOSIT_PERCENT = 20;

export function timeToHour(time) {
  const [h, m] = time.split(":").map(Number);
  return h + m / 60;
}

export function hourToTime(hour) {
  const totalMinutes = Math.round(hour * 60) % (24 * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function timeLabel(time) {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const timeOptions = Array.from({ length: 24 }, (_, h) => {
  const value = `${String(h).padStart(2, "0")}:00`;
  return { value, label: timeLabel(value) };
});

export function lastMonths(count = 6, ahead = 0) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() + ahead - i, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      value,
      label: date.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      name: date.toLocaleDateString("en-US", { month: "long" }),
    };
  });
}

export function monthRange(month) {
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}
