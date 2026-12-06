import { PRICE_MIN, PRICE_MAX } from "../../../../api/catalog.js";

export const defaultFilters = {
  city: "",
  area: "",
  sports: [],
  priceRange: [PRICE_MIN, PRICE_MAX],
  minRating: 0,
  facilities: [],
};

export const toggleIn = (list, value) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export const buildChips = (f) => {
  const chips = [];
  if (f.city) chips.push({ key: "city", label: f.city });
  if (f.area) chips.push({ key: "area", label: f.area });
  f.sports.forEach((s) => chips.push({ key: "sports", value: s, label: s }));
  if (f.priceRange[0] !== PRICE_MIN || f.priceRange[1] !== PRICE_MAX) {
    chips.push({
      key: "priceRange",
      label: `EGP ${f.priceRange[0]} - ${f.priceRange[1]}`,
    });
  }
  if (f.minRating) {
    chips.push({
      key: "minRating",
      label: `${f.minRating} ${f.minRating > 1 ? "stars" : "star"} and up`,
    });
  }
  f.facilities.forEach((s) =>
    chips.push({ key: "facilities", value: s, label: s }),
  );
  return chips;
};
export const removeChip = (filters, { key, value }) => {
  const next = { ...filters };
  if (key === "sports" || key === "facilities") {
    next[key] = filters[key].filter((v) => v !== value);
  } else if (key === "city") {
    next.city = "";
    next.area = "";
  } else {
    next[key] = defaultFilters[key];
  }
  return next;
};
