import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../../Context/Auth/AuthContext.js";
import { useFavorites } from "../../../Context/Favorites/FavoritesContext.js";
import { useBookings } from "../../../Context/Booking/BookingContext.js";
import { UPCOMING_STATUSES } from "../../../Components/GamesPlayed/GamesPlayedLogic.jsx";
import { formatMonthDay, getFirstName, getGamesThisMonth } from "../../../utils/bookingUtils.js";

export default function useBookingHistoryLogic() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { favoriteIds } = useFavorites();
  const { bookings, loading } = useBookings();

  const [detailsTarget, setDetailsTarget] = useState(null);
  const [dismissedRouteId, setDismissedRouteId] = useState(null);

  const goStadiums = () => navigate("/stadiums");
  const goAgain = (b) =>
    navigate(b.stadiumId ? `${"/stadiums"}/${b.stadiumId}` : "/stadiums");

  const routeBookingId = location.state?.bookingId;
  const routeBooking =
    routeBookingId && dismissedRouteId !== routeBookingId
      ? bookings.find((b) => b.id === routeBookingId) ?? null
      : null;
  const activeDetails = detailsTarget ?? routeBooking;

  const closeDetails = () => {
    setDetailsTarget(null);
    if (routeBookingId) setDismissedRouteId(routeBookingId);
  };

  const isFutureBooking = (booking) => {
    const [year, month, day] = String(booking.date).split("-").map(Number);
    return new Date(year, month - 1, day, booking.end ?? 24) > new Date();
  };

  const upcoming = bookings
    .filter((b) => UPCOMING_STATUSES.includes(b.status) && isFutureBooking(b))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const completedCount = bookings.filter((b) => b.status === "completed").length;

  const stats = [
    {
      value: upcoming.length,
      label: "Upcoming games",
      sub: upcoming[0]
        ? `Next game · ${formatMonthDay(upcoming[0].date)}`
        : "No games booked",
    },
    {
      value: completedCount,
      label: "Games played",
      sub: `${getGamesThisMonth(bookings)} games this month`,
    },
    {
      value: favoriteIds.length,
      label: "Favorite stadiums",
      sub: "Your saved spaces",
    },
  ];

  return {
    user,
    firstName: getFirstName(user?.name),
    loading,
    bookings,
    stats,
    activeDetails,
    goStadiums,
    goAgain,
    openDetails: setDetailsTarget,
    closeDetails,
  };
}