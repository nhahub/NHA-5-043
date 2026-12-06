import { useState, useEffect, useCallback } from "react";
import { getFreeHours, getReviews, getStadium } from "../services/playerService.js";

const REVIEWS_PAGE_SIZE = 3;

export default function useStadiumDetails(id, date) {
  const [stadium, setStadium] = useState(null);
  const [loading, setLoading] = useState(true);

  const [freeHours, setFreeHours] = useState(null);
  const [hoursLoading, setHoursLoading] = useState(true);

  const [allReviews, setAllReviews] = useState([]);
  const [reviewsShown, setReviewsShown] = useState(REVIEWS_PAGE_SIZE);

  useEffect(() => {
    let active = true;

    async function load() {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      try {
        if (!id) throw new Error("No stadium id");
        const [found, reviews] = await Promise.all([getStadium(id), getReviews(id)]);
        if (active) {
          setStadium(found);
          setAllReviews(reviews);
          setReviewsShown(REVIEWS_PAGE_SIZE);
        }
      } catch {
        if (active) setStadium(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [id]);

  const refreshReviews = useCallback(async () => {
    const [found, reviews] = await Promise.all([getStadium(id), getReviews(id)]);
    setStadium(found);
    setAllReviews(reviews);
  }, [id]);

  const stadiumId = stadium?.id;
  useEffect(() => {
    if (!stadiumId || !date) return;
    let active = true;

    async function loadHours() {
      await Promise.resolve();
      if (!active) return;
      setHoursLoading(true);
      try {
        const hours = await getFreeHours(stadiumId, date);
        if (active) setFreeHours(hours);
      } catch {
        if (active) setFreeHours([]);
      } finally {
        if (active) setHoursLoading(false);
      }
    }

    loadHours();

    return () => {
      active = false;
    };
  }, [stadiumId, date]);

  return {
    stadium,
    freeHours,
    hoursLoading,
    allReviews,
    refreshReviews,
    reviews: allReviews.slice(0, reviewsShown),
    reviewsTotal: allReviews.length,
    loading,
    loadingMore: false,
    loadMoreReviews: () => setReviewsShown((n) => n + REVIEWS_PAGE_SIZE),
  };
}
