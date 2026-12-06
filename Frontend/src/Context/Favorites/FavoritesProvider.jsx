import { useCallback, useEffect, useMemo, useState } from "react";
import { FavoritesContext } from "./FavoritesContext.js";
import { useAuth } from "../Auth/AuthContext.js";
import { useAlert } from "../Alert/AlertContext.js";
import * as playerService from "../../services/playerService.js";

export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const { showAlert } = useAlert();
  const isPlayer = user?.role === "user";
  const userId = isPlayer ? user.id : null;

  const [favoriteIds, setFavoriteIds] = useState([]);
  const [loadedForUserId, setLoadedForUserId] = useState(null);

  const loading = Boolean(userId) && loadedForUserId !== userId;

  useEffect(() => {
    let active = true;

    async function loadFavorites() {
      await Promise.resolve();
      if (!active) return;

      if (!userId) {
        setFavoriteIds([]);
        setLoadedForUserId(null);
        return;
      }

      const ids = await playerService.getFavoriteIds().catch(() => []);
      if (active) {
        setFavoriteIds(ids);
        setLoadedForUserId(userId);
      }
    }

    loadFavorites();

    return () => {
      active = false;
    };
  }, [userId]);

  const toggleFavorite = useCallback(
    async (stadiumId) => {
      if (!userId) return;

      const alreadySaved = favoriteIds.includes(stadiumId);
      setFavoriteIds((ids) =>
        alreadySaved ? ids.filter((id) => id !== stadiumId) : [...ids, stadiumId],
      );

      try {
        if (alreadySaved) await playerService.removeFavorite(stadiumId);
        else await playerService.addFavorite(stadiumId);
      } catch (error) {
        setFavoriteIds((ids) =>
          alreadySaved ? [...ids, stadiumId] : ids.filter((id) => id !== stadiumId),
        );
        showAlert(error.message, "error");
      }
    },
    [userId, favoriteIds, showAlert]
  );

  const value = useMemo(
    () => ({ favoriteIds, toggleFavorite, loading }),
    [favoriteIds, toggleFavorite, loading]
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}
