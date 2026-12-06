import { useCallback, useState } from "react";
import useLoad from "../../../Hooks/useLoad.js";
import { getBookings } from "../../../services/adminService.js";
import { lastMonths } from "../../../api/catalog.js";

const MONTHS = lastMonths(8, 2);
const THIS_MONTH = lastMonths(1)[0].value;

export default function useBookings({ tabs }) {
  const [month, setMonth] = useState(THIS_MONTH);
  const [activeTab, setActiveTab] = useState(tabs[0].key);
  const [search, setSearch] = useState("");

  const load = useCallback(() => getBookings(month), [month]);
  const { data: bookings, error, reload } = useLoad(load);

  const term = search.trim().toLowerCase().replace("#", "");
  const matches = (bookings ?? []).filter((b) =>
    `${b.id} ${b.player.name} ${b.venue.name} ${b.owner.name}`.toLowerCase().includes(term),
  );
  const visibleBookings = activeTab === "all" ? matches : matches.filter((b) => b.status === activeTab);
  const count = (key) => (key === "all" ? matches.length : matches.filter((b) => b.status === key).length);

  return {
    months: MONTHS,
    month,
    setMonth,
    monthName: MONTHS.find((m) => m.value === month).name,
    bookings,
    error,
    reload,
    activeTab,
    setActiveTab,
    search,
    setSearch,
    visibleBookings,
    count,
  };
}
