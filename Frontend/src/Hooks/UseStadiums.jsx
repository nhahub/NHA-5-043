import { useState, useEffect } from "react";
import { getStadiums } from "../services/playerService.js";

export default function useStadiums() {
  const [stadiums, setStadiums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    getStadiums()
      .then((list) => active && setStadiums(list))
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  return { stadiums, loading, error };
}
