import FilterTabs from "../../../Components/FilterTabs.jsx";
import { FormField } from "../../../Components/Fields/FormField.jsx";
import InputField from "../../../Components/Fields/InputFields.jsx";
import SelectField from "../../../Components/Fields/SelectField.jsx";
import Card from "../Components/Card.jsx";
import LoadState from "../Components/LoadState.jsx";
import BookingsLogic from "./BookingsLogic.jsx";
import { dayLabel, egp, slotText } from "../../../utils/ownerUtils.js";

const TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Awaiting owner" },
  { key: "upcoming", label: "Confirmed" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected" },
];
const STATUS_LABEL = { ...Object.fromEntries(TABS.map((t) => [t.key, t.label])), cancelled: "Cancelled" };

export default function Bookings() {
  const {
    months, month, setMonth, monthName,
    bookings, error, reload,
    activeTab, setActiveTab,
    search, setSearch,
    visibleBookings, count,
  } = BookingsLogic({ tabs: TABS });

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Bookings</h1>
      <p className="mt-1 text-sm text-slate-500">
        Platform-wide booking oversight and InstaPay deposit status.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-4">
        <FormField label="Search" htmlFor="admin-bookings-search" variant="compact">
          <InputField
            id="admin-bookings-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking ID, player, stadium or owner"
            className="w-full text-sm text-slate-700 outline-none"
          />
        </FormField>
        <SelectField label="Game month" variant="compact" value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </SelectField>
      </div>

      <FilterTabs
        items={TABS.map((tab) => ({ ...tab, count: bookings ? count(tab.key) : undefined }))}
        activeKey={activeTab}
        onChange={setActiveTab}
        className="mt-4"
        buttonClassName="h-[24px] px-3 text-xs font-medium"
      />

      <Card className="mt-4">
        <h2 className="text-sm font-semibold text-slate-900">All platform bookings</h2>

        {!bookings ? (
          <div className="mt-3">
            <LoadState error={error} onRetry={reload} />
          </div>
        ) : (
          <>
            <div className="mt-3">
              {visibleBookings.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-500">No bookings found.</p>
              )}
              {visibleBookings.map((b) => (
                <div key={b.id} className="border-b border-slate-200 py-3 text-xs last:border-b-0">
                  <p className="text-slate-900">
                    #{b.id} · {b.player.name}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {b.venue.name} · {b.owner.name} · {dayLabel(b.date)}, {slotText(b.startTime, b.endTime)} ·{" "}
                    {egp(b.totalPrice)} ({egp(b.depositPaid)} via InstaPay) · {STATUS_LABEL[b.status]}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Showing {visibleBookings.length} of {bookings.length} {monthName} bookings
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
