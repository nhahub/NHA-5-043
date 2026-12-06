import { api, getAllPages } from "../api/client.js";
import { monthRange } from "../api/catalog.js";

export const getOverview = () => api.get("/admins/overview");

export const getAccounts = () => getAllPages("/admins/users", (data) => data.users);
export const suspendAccount = (id) => api.patch(`/admins/users/${id}/suspend`);
export const restoreAccount = (id) => api.patch(`/admins/users/${id}/restore`);

const VENUE_STATUSES = ["pending", "approved", "rejected"];

export async function getStadiums() {
  const lists = await Promise.all(
    VENUE_STATUSES.map((status) => getAllPages("/admins/venues", (data) => data.venues, { status })),
  );
  return lists.flat();
}

export const getStadium = async (id) => (await api.get(`/admins/venues/${id}`)).venue;
export const approveStadium = (id) => api.patch(`/admins/venues/${id}/approve`);
export const rejectStadium = (id, reason) => api.patch(`/admins/venues/${id}/reject`, { rejectionReason: reason });

export const getBookings = (month) =>
  getAllPages("/admins/bookings", (data) => data.bookings, monthRange(month));

export const getMessages = () => getAllPages("/admins/messages", (data) => data.messages);
export const setMessageStatus = (id, status) => api.patch(`/admins/messages/${id}`, { status });
export const deleteMessage = (id) => api.delete(`/admins/messages/${id}`);
