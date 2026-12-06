import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import useStadiums from "../../../Hooks/UseStadiums.jsx";
import { useAuth } from "../../../Context/Auth/AuthContext.js";
import { useFavorites } from "../../../Context/Favorites/FavoritesContext.js";

import { defaultFilters, removeChip } from "./Filters/filterData.jsx";
import { sportsList } from "../../../api/catalog.js";
import { getFreeHours } from "../../../services/playerService.js";

const PAGE_SIZE = 12;

export default function useStadiumsLogic() {
  const { user } = useAuth();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSearch = useMemo(
    () => ({
      name: searchParams.get("name") || "",
      date: searchParams.get("date") || "",
    }),
    [searchParams],
  );

  const initialFilters = useMemo(() => {
    const sport = searchParams.get("sport");
    const validSport = sport && sportsList.includes(sport) ? [sport] : [];
    return { ...defaultFilters, sports: validSport };
  }, [searchParams]);

  const paramsKey = searchParams.toString();
  const [prevParamsKey, setPrevParamsKey] = useState(paramsKey);
  const [search, setSearch] = useState(initialSearch);
  const [filters, setFilters] = useState(initialFilters);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [promptMessage, setPromptMessage] = useState(null);

  if (paramsKey !== prevParamsKey) {
    setPrevParamsKey(paramsKey);
    setSearch(initialSearch);
    setFilters(initialFilters);
    setVisible(PAGE_SIZE);
  }

  const { stadiums, loading } = useStadiums();

  const [freeOnDate, setFreeOnDate] = useState({ date: "", ids: null });
  useEffect(() => {
    if (!search.date || stadiums.length === 0) return;
    let active = true;
    Promise.all(
      stadiums.map((s) =>
        getFreeHours(s.id, search.date)
          .then((hours) => (hours.length > 0 ? s.id : null))
          .catch(() => null),
      ),
    ).then((ids) => active && setFreeOnDate({ date: search.date, ids: ids.filter(Boolean) }));
    return () => {
      active = false;
    };
  }, [search.date, stadiums]);
  const checkingDate = Boolean(search.date) && freeOnDate.date !== search.date;

  const filteredStadiums = useMemo(() => {
    return stadiums.filter((s) => {
      if (
        search.name &&
        !s.name.toLowerCase().includes(search.name.toLowerCase())
      ) {
        return false;
      }
      if (search.date && !freeOnDate.ids?.includes(s.id)) return false;
      if (filters.city && s.city !== filters.city) return false;
      if (filters.area && s.area !== filters.area) return false;
      if (filters.sports.length > 0 && !filters.sports.includes(s.sport)) {
        return false;
      }
      if (s.price < filters.priceRange[0] || s.price > filters.priceRange[1]) {
        return false;
      }
      if (filters.minRating > 0 && s.rating < filters.minRating) return false;
      if (
        filters.facilities.length > 0 &&
        !filters.facilities.every((f) => s.facilities.includes(f))
      ) {
        return false;
      }
      return true;
    });
  }, [stadiums, search.name, search.date, freeOnDate, filters]);

  const updateSearch = (patch) => setSearch((s) => ({ ...s, ...patch }));
  const updateFilters = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const handleRemoveChip = (chip) => setFilters((f) => removeChip(f, chip));

  const handleSearch = (e) => {
    e.preventDefault();
    setVisible(PAGE_SIZE);
  };

  const handleReset = () => {
    setFilters(defaultFilters);
    setVisible(PAGE_SIZE);
  };

  const handleShowMore = () => setVisible((v) => v + PAGE_SIZE);

  const isFavorite = (id) => Boolean(user) && favoriteIds.includes(id);

  const handleToggleFavorite = (id) => {
    if (!user) {
      setPromptMessage("Sign in to save stadiums to your favorites.");
      return;
    }
    toggleFavorite(id);
  };

  const handleViewDetails = (stadium) => {
    if (!user) {
      setPromptMessage(
        "Please sign in to view stadium details and book your game.",
      );
      return;
    }
    navigate(`/stadiums/${stadium.id}`);
  };

  const closePrompt = () => setPromptMessage(null);

  return {
    search,
    filters,
    visible,
    loading: loading || checkingDate,
    filteredStadiums,
    promptMessage,
    updateSearch,
    updateFilters,
    handleRemoveChip,
    handleSearch,
    handleReset,
    handleShowMore,
    isFavorite,
    handleToggleFavorite,
    handleViewDetails,
    closePrompt,
  };
}