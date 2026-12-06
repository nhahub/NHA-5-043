import { useCallback, useEffect, useState } from "react";
import { BookingContext } from "./BookingContext.js";
import { useAuth } from "../Auth/AuthContext.js";
import * as playerService from "../../services/playerService.js";
import { sortBookingsNewestFirst } from "../../utils/bookingUtils.js";

export function BookingProvider({ children }) {
  const { user } = useAuth();
  const isPlayer = user?.role === "user";
  const userId = user?.id ?? null;

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    setBookings(sortBookingsNewestFirst(await playerService.getMyBookings()));
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      await Promise.resolve();
      if (!active) return;
      if (!isPlayer) {
        setBookings([]);
        return;
      }
      setLoading(true);
      try {
        const list = await playerService.getMyBookings();
        if (active) setBookings(sortBookingsNewestFirst(list));
      } catch {
        if (active) setBookings([]);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [isPlayer, userId]);

  async function addBooking({ stadium, date, hour, playerDetails, receipt }) {
    const booking = await playerService.createBooking({
      stadiumId: stadium.id,
      date,
      hour,
      playerDetails,
      receipt,
    });
    await reload().catch(() => {});
    return booking;
  }

  return (
    <BookingContext.Provider value={{ bookings, loading, addBooking }}>
      {children}
    </BookingContext.Provider>
  );
}
