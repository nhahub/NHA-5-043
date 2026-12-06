import { api, getAllPages } from "../api/client.js";
import { monthRange } from "../api/catalog.js";

export const getOverview = () => api.get("/owners/overview");

export const getMyStadiums = () => getAllPages("/owners/venues", (data) => data.venues);

export const getStadium = async (id) => (await api.get(`/owners/venues/${id}`)).venue;

export async function createStadium(fields, photos) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) value.forEach((item) => form.append(key, item));
    else if (value !== "" && value !== null && value !== undefined) form.append(key, value);
  }
  photos.forEach((photo) => form.append("images", photo));

  const { data } = await api.post("/owners/venues", form);
  return data.venue;
}

export const updateStadium = (id, fields) => api.patch(`/owners/venues/${id}`, fields);

export function addPhotos(id, files) {
  const form = new FormData();
  files.forEach((file) => form.append("images", file));
  return api.post(`/owners/venues/${id}/photos`, form);
}

export const deletePhoto = (id, photoId) => api.delete(`/owners/venues/${id}/photos/${photoId}`);
export const pauseStadium = (id) => api.patch(`/owners/venues/${id}/pause`);
export const resumeStadium = (id) => api.patch(`/owners/venues/${id}/resume`);

export const getBookings = (month) =>
  getAllPages("/owners/bookings", (data) => data.bookings, monthRange(month));

export const acceptBooking = (id) => api.patch(`/owners/bookings/${id}/status`, { status: "confirmed" });

export const rejectBooking = (id, reason) =>
  api.patch(`/owners/bookings/${id}/status`, { status: "rejected", rejectionReason: reason });

export const getAvailability = (venueId, from) => api.get("/owners/availability", { venueId, from });

export const blockTime = (venueId, block) => api.post(`/owners/venues/${venueId}/blocks`, block);
export const unblockTime = (blockId) => api.delete(`/owners/blocks/${blockId}`);

export async function getEarnings(month) {
  let page = 1;
  let totalPages;
  let summary;
  const transactions = [];
  do {
    const { data, meta } = await api.request("/owners/earnings", {
      query: { month, page, limit: 100 },
      withMeta: true,
    });
    summary = data;
    transactions.push(...data.transactions);
    totalPages = meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return { ...summary, transactions };
}
