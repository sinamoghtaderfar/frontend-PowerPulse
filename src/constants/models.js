/**
 * Model keys exactly as returned by the backend in `forecasts` / `summaries`.
 * `persistence` is the API's benchmark (added in API 1.2, additive).
 */
export const MODEL_KEYS = ["prophet", "random_forest", "xgboost", "persistence"];

/** Benchmark used when the API does not report `metadata.benchmark_model`. */
export const DEFAULT_BENCHMARK_MODEL = "persistence";

export const MODEL_NAMES = {
  prophet: "Prophet",
  random_forest: "Random Forest",
  xgboost: "XGBoost",
  persistence: "Persistence",
};

/**
 * Colour-blind-distinguishable series colours (also differ in marker shape;
 * the benchmark is additionally drawn dashed).
 */
export const MODEL_COLORS = {
  prophet: "#6E56CF",
  random_forest: "#0E8F6E",
  xgboost: "#D5580F",
  persistence: "#64748B",
};

export const MODEL_MARKERS = {
  prophet: "circle",
  random_forest: "square",
  xgboost: "diamond",
  persistence: "triangle",
};

/** SVG dash pattern per model (solid when absent). */
export const MODEL_DASHES = {
  persistence: "6 4",
};

export const MODEL_DESCRIPTIONS = {
  prophet:
    "Additive time-series model with a linear trend and population, GDP and renewables share as regressors.",
  random_forest:
    "Ensemble of decision trees on lagged generation, rolling statistics and economic features, forecast year by year.",
  xgboost:
    "Gradient-boosted trees on lagged generation, rolling statistics and economic features, forecast year by year.",
  persistence:
    "Benchmark: every future year equals the last observed value. No fitted parameters; ignores the population, GDP and renewables projections.",
};

/** URL slugs for model deep links (`/forecast?model=random-forest`). */
export const MODEL_SLUGS = {
  prophet: "prophet",
  random_forest: "random-forest",
  xgboost: "xgboost",
  persistence: "persistence",
};

export const modelFromSlug = (slug) =>
  MODEL_KEYS.find((key) => MODEL_SLUGS[key] === slug || key === slug) ?? null;

/**
 * Backend target column `electricity_generation` (OWID energy data, TWh).
 * The API reports units in `metadata.units`; this is the fallback.
 */
export const FORECAST_UNIT = "TWh";
export const TARGET_LABEL = "Electricity generation";
export const FORECAST_LABEL = `${TARGET_LABEL} (${FORECAST_UNIT})`;
export const REGION_LABEL = "Germany";

/** Observed (historical) series styling. */
export const OBSERVED_LABEL = "Observed";
export const OBSERVED_COLOR = "#0E1726";

export const getModelDisplayName = (model) => MODEL_NAMES[model] ?? model;
export const getModelColor = (model) => MODEL_COLORS[model] ?? "#000000";
export const getModelDash = (model) => MODEL_DASHES[model];
