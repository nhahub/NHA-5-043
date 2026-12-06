import { useMemo, useState } from "react";
import { useFavorites } from "../Context/Favorites/FavoritesContext.js";
import useStadiums from "./UseStadiums.jsx";

export default function useFavoriteStadiums() {
  const { favoriteIds, toggleFavorite, loading: idsLoading } = useFavorites();
  const { stadiums, loading: stadiumsLoading } = useStadiums();
  const [activeFilter, setActiveFilter] = useState("All");

  const favorites = useMemo(
    () => stadiums.filter((s) => favoriteIds.includes(s.id)),
    [stadiums, favoriteIds]
  );

  const sports = useMemo(
    () => [...new Set(favorites.map((s) => s.sport))],
    [favorites]
  );

  const currentFilter =
    activeFilter === "All" || sports.includes(activeFilter)
      ? activeFilter
      : "All";

  const visible =
    currentFilter === "All"
      ? favorites
      : favorites.filter((s) => s.sport === currentFilter);

  const tabItems = [
    { key: "All", label: `All favorites (${favorites.length})` },
    ...sports.map((s) => ({ key: s, label: s })),
  ];

  return {
    loading: idsLoading || stadiumsLoading,
    hasNoFavorites: favorites.length === 0,
    visible,
    tabItems,
    currentFilter,
    setActiveFilter,
    toggleFavorite,
  };
}
