import { vi } from "vitest";
import metadataV13 from "./data/metadata-v1.3.json";
import historyV13 from "./data/history-v1.3.json";

/**
 * Responses shaped exactly like api-Forecast-PowerPulse 1.3.0
 * (`AllForecastsResponse`, `HistoryResponse`, `HealthResponse`). Metadata and
 * history are captured from the real API (see `data/*.json`); forecast rows
 * are synthetic so tests can assert exact values.
 */
const MODELS = { prophet: "Prophet", random_forest: "Random Forest", xgboost: "XGBoost", persistence: "Persistence" };
const LAST_OBSERVED = historyV13.observations.at(-1).value; // 2025: 497.44 TWh
const BASE = { prophet: 495.5, random_forest: 520.9, xgboost: 514.7, persistence: LAST_OBSERVED };
const SLOPE = { prophet: -15, random_forest: 1.5, xgboost: -0.5, persistence: 0 };
export const MAX_CALIBRATED = 10;

function rowsFor(model, years) {
  return Array.from({ length: years }, (_, i) => {
    const forecast = BASE[model] + SLOPE[model] * i;
    const half = i < MAX_CALIBRATED ? 70 + 8 * i : null;
    const row = {
      year: 2026 + i,
      forecast,
      lower: half === null ? null : forecast - half,
      upper: half === null ? null : forecast + half,
    };
    if (model === "random_forest") {
      row.uncertainty_width = half === null ? null : 2 * half;
      row.growth_rate = 0.5;
    }
    if (model === "xgboost") row.growth_from_previous = -0.1;
    return row;
  });
}

function summaryFor(rows, name) {
  const start = rows[0].forecast;
  const end = rows.at(-1).forecast;
  const periods = rows.length - 1;
  return {
    model: name,
    period: `${rows[0].year}-${rows.at(-1).year}`,
    start_value: start,
    end_value: end,
    growth_periods: periods,
    total_growth_percent: periods ? Number(((end / start - 1) * 100).toFixed(2)) : null,
    avg_annual_growth: periods ? Number((((end / start) ** (1 / periods) - 1) * 100).toFixed(2)) : null,
    avg_uncertainty_width: 150,
  };
}

export function backendResponse(years = 10, { unavailable = [], warnings = [], recommended } = {}) {
  const forecasts = {};
  const summaries = {};
  for (const [model, name] of Object.entries(MODELS)) {
    const rows = unavailable.includes(model) ? [] : rowsFor(model, years);
    forecasts[model] = rows;
    summaries[model] = rows.length ? summaryFor(rows, name) : null;
  }
  const { _comment, ...meta } = structuredClone(metadataV13);
  return {
    forecasts,
    summaries,
    metadata: {
      ...meta,
      years_ahead: years,
      models: Object.keys(MODELS),
      intervals: Object.fromEntries(
        Object.keys(MODELS).map((m) => [m, unavailable.includes(m) ? null : meta.intervals[m]])
      ),
      unavailable_models: unavailable,
      recommended_model: recommended === undefined ? meta.recommended_model : recommended,
      warnings,
    },
  };
}

export const historyResponse = () => structuredClone(historyV13);

export const healthResponse = (models = {}) => {
  const all = { prophet: true, random_forest: true, xgboost: true, persistence: true, ...models };
  const healthy = Object.values(all).every(Boolean);
  return { status: healthy ? "healthy" : "degraded", models_loaded: healthy, models: all, api_version: "1.3.0" };
};

export const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * fetch mock that routes `/health`, `/history` and `/forecast/all` like the
 * backend. `handlers.forecast(url)` / `handlers.history()` / `handlers.health()`
 * may return a Response / Promise to override.
 */
export function createBackendFetch(handlers = {}) {
  return vi.fn((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/health") {
      return Promise.resolve(handlers.health ? handlers.health() : jsonResponse(healthResponse()));
    }
    if (url.pathname === "/history") {
      return Promise.resolve(handlers.history ? handlers.history() : jsonResponse(historyResponse()));
    }
    if (url.pathname === "/forecast/all") {
      if (handlers.forecast) return Promise.resolve(handlers.forecast(url));
      const years = Number(url.searchParams.get("years_ahead"));
      return Promise.resolve(jsonResponse(backendResponse(years)));
    }
    return Promise.resolve(jsonResponse({ detail: "Not Found" }, 404));
  });
}
