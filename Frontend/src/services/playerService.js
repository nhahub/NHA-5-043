import { api, getAllPages } from "../api/client.js";
import { hourToTime, timeToHour } from "../api/catalog.js";
import { toBooking, toReview, toStadium } from "../api/mappers.js";

export async function getStadiums() {
  const venues = await getAllPages("/venues", (d) => d.data.venues);
  return venues.map(toStadium);
}

export async function getStadium(id) {
  const { data } = await api.get(`/venues/${id}`);
  return toStadium(data.venue);
}

export async function getFreeHours(stadiumId, date) {
  const { slots } = await api.get(`/bookings/venues/${stadiumId}/slots`, { date });
  const first = slots[0] ? timeToHour(slots[0].startTime) : 0;
  return slots
    .filter((slot) => slot.available)
    .map((slot) => {
      const hour = timeToHour(slot.startTime);
      return hour < first ? hour + 24 : hour;
    });
}

export async function getReviews(stadiumId) {
  const reviews = await getAllPages(`/reviews/venue/${stadiumId}`, (d) => d.reviews);
  return reviews.map(toReview);
}

export async function submitReview(stadiumId, { rating, comment }) {
  const { review } = await api.post(`/reviews/venue/${stadiumId}`, {
    rating,
    comment: comment?.trim() || undefined,
  });
  return review;
}

export async function getMyBookings() {
  const rows = await getAllPages("/bookings/my", (d) => d.bookings);
  return rows.map(toBooking);
}

export async function createBooking({ stadiumId, date, hour, playerDetails, receipt }) {
  const form = new FormData();
  form.append("venueId", stadiumId);
  form.append("date", date);
  form.append("startTime", hourToTime(hour));
  form.append("fullName", playerDetails.name.trim());
  form.append("phone", playerDetails.phone.replace(/[\s-]/g, ""));
  form.append("email", playerDetails.email.trim());
  if (playerDetails.note?.trim()) form.append("notes", playerDetails.note.trim());
  form.append("receipt", receipt);

  const { booking } = await api.post("/bookings", form);
  return booking;
}

export async function getFavoriteIds() {
  const favorites = await getAllPages("/favorites", (d) => d.favorites);
  return favorites.map((f) => f.id);
}

export const addFavorite = (stadiumId) => api.post(`/favorites/${stadiumId}`);
export const removeFavorite = (stadiumId) => api.delete(`/favorites/${stadiumId}`);
