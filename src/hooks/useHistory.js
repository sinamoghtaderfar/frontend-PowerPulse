import { useCallback, useEffect, useMemo, useState } from "react";
import { getHistory, isAbortError } from "../api/forecastApi";

const toErrorMessage = (error) =>
  error instanceof Error && error.name === "ApiError" ? error.message : "Failed to load historical data.";

/**
 * Observed history from `/history`, loaded once per session (it does not
 * depend on the forecast horizon). `retry` reloads after a failure.
 *
 * Returns `{ status: "loading" | "ready" | "error", data, error, retry }`.
 */
export function useHistory() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ attempt: -1, data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    getHistory({ signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ attempt, data, error: null });
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setState({ attempt, data: null, error: toErrorMessage(error) });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const settled = state.attempt === attempt;
  const status = !settled ? "loading" : state.data ? "ready" : "error";
  const data = settled ? state.data : null;
  const error = settled ? state.error : null;
  return useMemo(() => ({ status, data, error, retry }), [status, data, error, retry]);
}
