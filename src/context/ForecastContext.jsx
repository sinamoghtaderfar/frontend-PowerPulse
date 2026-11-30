import { createContext, useContext, useMemo, useState } from "react";
import { DEFAULT_YEARS_AHEAD } from "../api/forecastApi";
import { useForecastData } from "../hooks/useForecastData";
import { useHealth } from "../hooks/useHealth";
import { useHistory } from "../hooks/useHistory";

const ForecastContext = createContext(null);

/**
 * Shares the selected horizon, forecast data, observed history and API
 * health across pages. History is fetched once (it does not depend on the
 * horizon).
 */
export function ForecastProvider({ children }) {
  const [yearsAhead, setYearsAhead] = useState(DEFAULT_YEARS_AHEAD);
  const { data, previousData, loading, error, refresh } = useForecastData(yearsAhead);
  const health = useHealth();
  const history = useHistory();

  const value = useMemo(
    () => ({ yearsAhead, setYearsAhead, data, previousData, loading, error, refresh, health, history }),
    [yearsAhead, data, previousData, loading, error, refresh, health, history]
  );
  return <ForecastContext.Provider value={value}>{children}</ForecastContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useForecast() {
  const context = useContext(ForecastContext);
  if (!context) throw new Error("useForecast must be used inside <ForecastProvider>");
  return context;
}
