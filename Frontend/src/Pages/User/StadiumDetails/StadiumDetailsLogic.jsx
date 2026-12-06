import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../../Context/Auth/AuthContext.js";
import { useFavorites } from "../../../Context/Favorites/FavoritesContext.js";
import { useBookings } from "../../../Context/Booking/BookingContext.js";
import { useAlert } from "../../../Context/Alert/AlertContext.js";
import { submitReview } from "../../../services/playerService.js";
import useStadiumDetails from "../../../Hooks/UseStadiumDetails.jsx";
import {
  calculatePayment,
  getGoogleMapsLinks,
  todayISO,
} from "../../../utils/bookingUtils.js";


export default function useStadiumDetailsLogic() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { bookings } = useBookings();
  const { showAlert } = useAlert();

  const [date, setDate] = useState(todayISO);
  const [pickedHour, setPickedHour] = useState(null);
  const [promptMessage, setPromptMessage] = useState(null);

  const {
    stadium,
    freeHours,
    hoursLoading,
    reviews,
    allReviews,
    refreshReviews,
    reviewsTotal,
    loading,
    loadingMore,
    loadMoreReviews,
  } = useStadiumDetails(id, date);

  const isPlayer = user?.role === "user";
  const myReview = isPlayer ? allReviews.find((r) => r.userId === user.id) ?? null : null;
  const hasPlayedHere =
    Boolean(stadium) &&
    bookings.some((b) => b.stadiumId === stadium.id && b.status === "completed");

  const handleSubmitReview = async ({ rating, comment }) => {
    if (!user) {
      setPromptMessage("Sign in to rate this stadium.");
      return false;
    }
    await submitReview(stadium.id, { rating, comment });
    await refreshReviews().catch(() => {});
    showAlert(myReview ? "Your review was updated." : "Thanks! Your review was added.", "success");
    return true;
  };

  const isFavorite = Boolean(user) && Boolean(stadium) && favoriteIds.includes(stadium.id);
  const links = stadium
    ? getGoogleMapsLinks(stadium.lat, stadium.lng, `${stadium.address}, ${stadium.area}, ${stadium.city}`)
    : null;
  const payment = stadium ? calculatePayment(stadium.slotPrice, stadium.depositPercent) : null;

  const slotsLoading = hoursLoading || freeHours === null;
  const slots = stadium && !slotsLoading ? freeHours : [];
  const hour = slots.includes(pickedHour) ? pickedHour : (slots[0] ?? null);

  const handleToggleFavorite = () => {
    if (!user) {
      setPromptMessage("Sign in to save stadiums to your favorites.");
      return;
    }
    toggleFavorite(stadium.id);
  };

  const handleContinue = () => {
    if (!user) {
      setPromptMessage("Please sign in to complete your booking.");
      return;
    }
    const params = new URLSearchParams({ stadium: stadium.id, date, hour });
    navigate(`/booking?${params.toString()}`);
  };

  return {
    loading,
    stadium,
    isFavorite,
    links,
    payment,
    handleToggleFavorite,

    date,
    setDate,
    slots,
    slotsLoading,
    hour,
    setPickedHour,
    handleContinue,

    reviews,
    reviewsTotal,
    loadingMore,
    loadMoreReviews,
    canWriteReview: !user || isPlayer,
    hasPlayedHere,
    myReview,
    handleSubmitReview,

    promptMessage,
    closePrompt: () => setPromptMessage(null),
    goToStadiums: () => navigate("/stadiums"),
  };
}