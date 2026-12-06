import { Link } from "react-router-dom";
import StatCard from "../Components/StatCard.jsx";
import Card from "../Components/Card.jsx";
import LoadState from "../Components/LoadState.jsx";
import useLoad from "../../../Hooks/useLoad.js";
import { getOverview } from "../../../services/adminService.js";
import { ADMIN_ROUTES } from "../adminRoutes.js";
import { changeText, egp } from "../../../utils/ownerUtils.js";

const ACTIVITY_LINKS = {
  stadium_submitted: { to: ADMIN_ROUTES.approvals, label: "Review" },
  booking: { to: ADMIN_ROUTES.bookings, label: "View bookings" },
  owner_joined: { to: ADMIN_ROUTES.users, label: "View account" },
};

const monthName = (month) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export default function Overview() {
  const { data, error, reload } = useLoad(getOverview);
  if (!data) return <LoadState error={error} onRetry={reload} />;

  const { cards, bookingActivity, actionRequired, recentActivity } = data;
  const stats = [
    {
      label: "Active players",
      value: cards.activePlayers.total,
      note: `+${cards.activePlayers.joinedThisMonth} joined this month`,
    },
    { label: "Stadium owners", value: cards.owners.total, note: `+${cards.owners.joinedThisMonth} joined this month` },
    { label: "Approved stadiums", value: cards.stadiums.approved, note: `${cards.stadiums.awaitingReview} awaiting review` },
    {
      label: "Bookings this month",
      value: cards.bookingsThisMonth.total,
      note: changeText(cards.bookingsThisMonth.changePercent),
    },
  ];
  const daysWithGames = Object.keys(bookingActivity.daily).length;

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Overview</h1>
      <p className="mt-1 text-sm text-slate-500">
        Platform health, moderation and growth at a glance.
      </p>

      <div className="mt-6 grid grid-cols-4 gap-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} value={stat.value} label={stat.label} note={stat.note} />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4">
        <Card className="col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Platform booking activity</h2>
          <p className="mt-4 text-3xl font-semibold text-slate-900">{egp(bookingActivity.grossBookingValue)}</p>
          <p className="mt-2 text-xs text-slate-500">
            Gross value of confirmed bookings · {monthName(bookingActivity.month)} · {daysWithGames} day
            {daysWithGames === 1 ? "" : "s"} with games
          </p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-slate-900">Action required</h2>
          <p className="mt-3 text-xs text-slate-600">
            {actionRequired.stadiumApprovals
              ? `${actionRequired.stadiumApprovals} stadium${actionRequired.stadiumApprovals > 1 ? "s" : ""} waiting for approval`
              : "No stadiums are waiting for approval."}
          </p>
          <Link
            to={ADMIN_ROUTES.approvals}
            className="mt-4 block w-full rounded-lg bg-blue-600 py-2 text-center text-xs font-medium text-white"
          >
            Review approvals
          </Link>
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="text-sm font-semibold text-slate-900">Recent platform activity</h2>

        <div className="mt-3">
          {recentActivity.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500">No activity yet.</p>
          )}
          {recentActivity.map((item) => (
            <div
              key={`${item.type}-${item.id}`}
              className="flex items-center justify-between border-b border-slate-200 py-3 text-xs last:border-b-0"
            >
              <div>
                <p className="text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-slate-600">
                  {item.name} · {item.detail} · {item.status} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </p>
              </div>
              <Link to={ACTIVITY_LINKS[item.type].to} className="font-medium text-blue-600 hover:underline">
                {ACTIVITY_LINKS[item.type].label}
              </Link>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
