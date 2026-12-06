import placeholderImage from "../assets/images/staduim.png";
import { DEPOSIT_PERCENT, facilityLabel, sportLabel, timeToHour } from "./catalog.js";

const ROLE_FROM_API = { PLAYER: "user", OWNER: "owner", ADMIN: "admin" };
const ROLE_TO_API = { user: "PLAYER", owner: "OWNER" };

export const toApiRole = (role) => ROLE_TO_API[role] ?? "PLAYER";

export function toUser(apiUser) {
  return {
    id: apiUser.id,
    name: apiUser.name,
    email: apiUser.email,
    phone: apiUser.phone,
    role: ROLE_FROM_API[apiUser.role] ?? "user",
    isActive: apiUser.isActive,
    photo: apiUser.profilePicture ?? null,
    memberSince: apiUser.createdAt
      ? new Date(apiUser.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : "",
  };
}

export function toStadium(venue) {
  const photos = venue.photos?.map((p) => p.imageUrl) ?? [];
  const image = venue.imageUrl ?? photos[0] ?? placeholderImage;
  const duration = venue.bookingDuration ?? 60;

  return {
    id: venue.id,
    name: venue.name,
    sport: sportLabel(venue.sportCategory),
    city: venue.city,
    area: venue.neighborhood,
    address: venue.streetAddress,
    description: venue.description,
    price: venue.hourlyPrice,
    slotPrice: Math.round((venue.hourlyPrice * duration) / 60),
    durationHours: duration / 60,
    rating: venue.rating ?? 0,
    reviews: venue.reviewsCount ?? 0,
    facilities: (venue.facilities ?? []).map(facilityLabel),
    image,
    images: photos.length ? photos : [image],
    depositPercent: DEPOSIT_PERCENT,
    instapayAddress: venue.instapayAddress,
    lat: venue.latitude,
    lng: venue.longitude,
  };
}

function hoursOf(startTime, endTime) {
  const start = timeToHour(startTime);
  let end = timeToHour(endTime);
  if (end <= start) end += 24;
  return { start, end };
}

export function toBooking(row) {
  const { start, end } = hoursOf(row.startTime, row.endTime);
  return {
    id: row.id,
    code: `#${row.id}`,
    stadiumId: row.venue.id,
    stadiumName: row.venue.name,
    stadium: row.venue.name,
    sport: sportLabel(row.venue.sportCategory),
    area: row.venue.neighborhood,
    city: row.venue.city,
    address: row.venue.streetAddress,
    lat: row.venue.latitude,
    lng: row.venue.longitude,
    image: row.venue.imageUrl ?? placeholderImage,
    date: row.date,
    start,
    end,
    total: row.totalPrice,
    price: row.totalPrice,
    paid: row.paid,
    status: row.status,
  };
}

export function toReview(review) {
  return {
    id: review.id,
    userId: review.user?.id ?? null,
    userName: review.user?.name ?? "Player",
    date: String(review.createdAt).slice(0, 10),
    rating: review.rating,
    comment: review.comment ?? "",
  };
}

export function toOwnerStadium(venue) {
  return {
    id: venue.id,
    name: venue.name,
    sport: sportLabel(venue.sportCategory),
    neighborhood: venue.neighborhood,
    city: venue.city,
    price: venue.hourlyPrice,
    rating: venue.rating ?? 0,
    reviews: venue.reviewsCount ?? 0,
    status: venue.status,
    cardImage: venue.coverImage ?? placeholderImage,
    bookingsThisMonth: venue.bookingsThisMonth,
    rejectionReason: venue.rejectionReason,
  };
}
