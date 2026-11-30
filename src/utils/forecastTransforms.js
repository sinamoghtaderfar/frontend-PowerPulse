import { MODEL_KEYS, getModelDisplayName } from "../constants/models";
import { isFiniteNumber } from "./format";

const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return null;
  }
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
};

const toStringOrNull = (value) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, 500) : null;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const toCountOrNull = (value) => {
  const number = toNumberOrNull(value);
  return number !== null && Number.isInteger(number) && number >= 0 ? number : null;
};

const toFractionOrNull = (value) => {
  const number = toNumberOrNull(value);
  return number !== null && number >= 0 && number <= 1 ? number : null;
};

const toModelKeyOrNull = (value) => (MODEL_KEYS.includes(value) ? value : null);

/**
 * Validate and normalise one model's forecast rows from the API.
 * Rows without a valid integer year or forecast value are dropped, bounds that
 * are missing or inconsistent become null, and rows are sorted by year.
 */
export function normalizeForecastRows(rows) {
  if (!Array.isArray(rows)) return [];
  const byYear = new Map();
  for (const row of rows) {
    if (!isPlainObject(row)) continue;
    const year = toNumberOrNull(row.year);
    const forecast = toNumberOrNull(row.forecast);
    if (year === null || !Number.isInteger(year) || forecast === null) continue;
    let lower = toNumberOrNull(row.lower);
    let upper = toNumberOrNull(row.upper);
    if (lower === null || upper === null || lower > upper) {
      lower = null;
      upper = null;
    }
    byYear.set(year, { year, forecast, lower, upper });
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}

/** Normalise a backend `ModelSummary` (null if missing or invalid). */
export function normalizeSummary(summary) {
  if (!isPlainObject(summary)) return null;
  const startValue = toNumberOrNull(summary.start_value);
  const endValue = toNumberOrNull(summary.end_value);
  if (startValue === null || endValue === null) return null;
  const periods = toNumberOrNull(summary.growth_periods);
  return {
    period: toStringOrNull(summary.period),
    startValue,
    endValue,
    growthPeriods: periods !== null && Number.isInteger(periods) && periods >= 0 ? periods : null,
    totalGrowthPercent: toNumberOrNull(summary.total_growth_percent),
    avgAnnualGrowth: toNumberOrNull(summary.avg_annual_growth),
    avgUncertaintyWidth: toNumberOrNull(summary.avg_uncertainty_width),
  };
}

/** Order of the backtest coverage ranges reported by the API. */
export const COVERAGE_RANGES = ["1-3", "4-5", "6-10", "all"];

function normalizeCoverage(coverage) {
  if (!isPlainObject(coverage)) return [];
  const known = COVERAGE_RANGES.filter((range) => range in coverage);
  const extra = Object.keys(coverage).filter((range) => !COVERAGE_RANGES.includes(range));
  return [...known, ...extra]
    .map((range) => {
      const stat = coverage[range];
      if (!isPlainObject(stat)) return null;
      const n = toCountOrNull(stat.n);
      const value = toFractionOrNull(stat.coverage);
      if (!n || value === null) return null;
      const width = toNumberOrNull(stat.mean_width);
      return {
        range: range.slice(0, 20),
        n,
        coverage: value,
        meanWidth: width !== null && width >= 0 ? width : null,
      };
    })
    .filter(Boolean);
}

function normalizeIntervalInfo(info) {
  if (!isPlainObject(info)) return null;
  const coverage = toNumberOrNull(info.nominal_coverage);
  const scale = toNumberOrNull(info.scale_twh);
  return {
    method: toStringOrNull(info.method),
    nominalCoverage: coverage !== null && coverage > 0 && coverage < 1 ? coverage : null,
    maxCalibratedHorizon: toCountOrNull(info.max_calibrated_horizon),
    scaleTwh: scale !== null && scale > 0 ? scale : null,
    scaleWindowYears: toCountOrNull(info.scale_window_years),
    pooledHorizons: toCountOrNull(info.pooled_horizons),
    backtestCoverage: normalizeCoverage(info.backtest_coverage),
    // The API never claims validated coverage; anything but `true` is false.
    validatedCoverage: info.validated_coverage === true,
  };
}

/**
 * Normalise a model's backtest evidence: `byHorizon` is sorted by horizon;
 * `relativeMae` is the MAE divided by the benchmark's MAE (< 1 = lower error).
 */
function normalizeEvidence(evidence) {
  if (!isPlainObject(evidence) || !isPlainObject(evidence.by_horizon)) return null;
  const byHorizon = Object.entries(evidence.by_horizon)
    .map(([key, stat]) => {
      const horizon = Number(key);
      if (!Number.isInteger(horizon) || horizon < 1 || !isPlainObject(stat)) return null;
      const n = toCountOrNull(stat.n);
      const mae = toNumberOrNull(stat.mae);
      if (!n || mae === null || mae < 0) return null;
      const relative = toNumberOrNull(stat.relative_mae);
      return {
        horizon,
        n,
        mae,
        bias: toNumberOrNull(stat.bias),
        relativeMae: relative !== null && relative >= 0 ? relative : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.horizon - b.horizon);
  if (!byHorizon.length) return null;
  const meanRelative = toNumberOrNull(evidence.mean_relative_mae_h1_10);
  const firstOrigin = toNumberOrNull(evidence.first_origin);
  return {
    firstOrigin: firstOrigin !== null && Number.isInteger(firstOrigin) ? firstOrigin : null,
    byHorizon,
    meanRelativeMae: meanRelative !== null && meanRelative >= 0 ? meanRelative : null,
  };
}

/** Order of the API's horizon guidance entries. */
const GUIDANCE_ORDER = ["near_term", "medium_term", "long_term", "exploratory"];

/**
 * Parse a guidance range such as "1-3", "6-10" or ">10" into inclusive
 * horizon bounds (`to` is Infinity for open ranges); null if unparseable.
 */
export function parseHorizonRange(text) {
  const range = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(text ?? "");
  if (range) return { from: Number(range[1]), to: Number(range[2]) };
  const open = /^\s*>\s*(\d+)\s*$/.exec(text ?? "");
  if (open) return { from: Number(open[1]) + 1, to: Infinity };
  return null;
}

function normalizeHorizonGuidance(guidance) {
  if (!isPlainObject(guidance)) return [];
  const keys = [
    ...GUIDANCE_ORDER.filter((key) => key in guidance),
    ...Object.keys(guidance).filter((key) => !GUIDANCE_ORDER.includes(key)),
  ];
  return keys
    .map((key) => {
      const item = guidance[key];
      if (!isPlainObject(item)) return null;
      const years = toStringOrNull(item.years);
      const evidence = toStringOrNull(item.evidence);
      const range = parseHorizonRange(years);
      if (!years || !evidence || !range) return null;
      return { key: key.slice(0, 40), years, evidence, ...range };
    })
    .filter(Boolean);
}

const EXOG_KEYS = ["population", "gdp", "renewables_share_energy"];

function normalizeAssumptions(assumptions) {
  if (!isPlainObject(assumptions)) return null;
  const lastYear = toNumberOrNull(assumptions.last_observed_year);
  const rates = isPlainObject(assumptions.exogenous_growth_rates) ? assumptions.exogenous_growth_rates : {};
  const carried = isPlainObject(assumptions.carried_forward_years) ? assumptions.carried_forward_years : {};
  const usingExog = Array.isArray(assumptions.models_using_exogenous) ? assumptions.models_using_exogenous : [];
  return {
    lastObservedYear: lastYear !== null && Number.isInteger(lastYear) ? lastYear : null,
    exogenousProjection: toStringOrNull(assumptions.exogenous_projection),
    exogenousGrowthRates: Object.fromEntries(
      EXOG_KEYS.map((key) => [key, toNumberOrNull(rates[key])]).filter(([, value]) => value !== null)
    ),
    carriedForwardYears: Object.fromEntries(
      EXOG_KEYS.filter((key) => Array.isArray(carried[key]))
        .map((key) => [key, carried[key].map(toNumberOrNull).filter((y) => Number.isInteger(y))])
        .filter(([, years]) => years.length)
    ),
    modelsUsingExogenous: MODEL_KEYS.filter((model) => usingExog.includes(model)),
  };
}

const MAX_WARNINGS = 20;

/** Normalise `/forecast/all` metadata, keeping only known fields. */
export function normalizeMetadata(metadata) {
  const meta = isPlainObject(metadata) ? metadata : {};
  const units = isPlainObject(meta.units) ? meta.units : {};
  const intervals = isPlainObject(meta.intervals) ? meta.intervals : {};
  const evidence = isPlainObject(meta.evidence) ? meta.evidence : {};
  const unavailable = Array.isArray(meta.unavailable_models) ? meta.unavailable_models : [];
  const warnings = Array.isArray(meta.warnings) ? meta.warnings : [];
  const years = toNumberOrNull(meta.years_ahead);
  return {
    yearsAhead: years !== null && Number.isInteger(years) ? years : null,
    units: {
      target: toStringOrNull(units.target),
      forecast: toStringOrNull(units.forecast),
      uncertainty: toStringOrNull(units.uncertainty),
    },
    intervals: Object.fromEntries(
      MODEL_KEYS.map((model) => [model, normalizeIntervalInfo(intervals[model])])
    ),
    unavailableModels: MODEL_KEYS.filter((model) => unavailable.includes(model)),
    benchmarkModel: toModelKeyOrNull(meta.benchmark_model),
    recommendedModel: toModelKeyOrNull(meta.recommended_model),
    evidence: Object.fromEntries(
      MODEL_KEYS.map((model) => [model, normalizeEvidence(evidence[model])])
    ),
    horizonGuidance: normalizeHorizonGuidance(meta.horizon_guidance),
    assumptions: normalizeAssumptions(meta.assumptions),
    warnings: warnings.map(toStringOrNull).filter(Boolean).slice(0, MAX_WARNINGS),
  };
}

/**
 * Normalise the `/forecast/all` forecasts object. Throws if the payload does
 * not contain a `forecasts` object; unknown models are ignored and missing
 * models become empty arrays.
 */
export function normalizeAllForecasts(payload) {
  const forecasts = payload?.forecasts;
  if (!isPlainObject(forecasts)) {
    throw new TypeError("Response does not contain forecasts");
  }
  return Object.fromEntries(
    MODEL_KEYS.map((model) => [model, normalizeForecastRows(forecasts[model])])
  );
}

/** Normalise the complete `/forecast/all` response. */
export function normalizeForecastResponse(payload) {
  const forecasts = normalizeAllForecasts(payload);
  const summaries = isPlainObject(payload.summaries) ? payload.summaries : {};
  return {
    forecasts,
    summaries: Object.fromEntries(
      MODEL_KEYS.map((model) => [model, normalizeSummary(summaries[model])])
    ),
    metadata: normalizeMetadata(payload.metadata),
  };
}

/**
 * Normalise `/history`: observed values sorted by year. Rows without an
 * integer year or a finite, positive value are dropped (never filled in).
 * Throws if the payload has no `observations` array.
 */
export function normalizeHistory(payload) {
  if (!isPlainObject(payload) || !Array.isArray(payload.observations)) {
    throw new TypeError("Response does not contain observations");
  }
  const byYear = new Map();
  for (const row of payload.observations) {
    if (!isPlainObject(row)) continue;
    const year = toNumberOrNull(row.year);
    const value = toNumberOrNull(row.value);
    if (year === null || !Number.isInteger(year) || value === null || value <= 0) continue;
    byYear.set(year, { year, value });
  }
  const observations = [...byYear.values()].sort((a, b) => a.year - b.year);
  const meta = isPlainObject(payload.metadata) ? payload.metadata : {};
  return {
    observations,
    metadata: {
      unit: toStringOrNull(meta.unit),
      region: toStringOrNull(meta.region),
      source: toStringOrNull(meta.source),
      imputed: typeof meta.imputed === "boolean" ? meta.imputed : null,
      firstYear: observations[0]?.year ?? null,
      lastYear: observations.at(-1)?.year ?? null,
    },
  };
}

/** Normalise `/health`. */
export function normalizeHealth(payload) {
  if (!isPlainObject(payload) || typeof payload.status !== "string") {
    throw new TypeError("Invalid health response");
  }
  const models = isPlainObject(payload.models) ? payload.models : {};
  return {
    status: payload.status === "healthy" ? "healthy" : "degraded",
    models: Object.fromEntries(MODEL_KEYS.map((model) => [model, models[model] === true])),
    apiVersion: toStringOrNull(payload.api_version),
  };
}

export const hasAnyForecast = (forecasts) =>
  MODEL_KEYS.some((model) => (forecasts?.[model]?.length ?? 0) > 0);

/** Models that returned at least one forecast row. */
export const availableModels = (forecasts) =>
  MODEL_KEYS.filter((model) => (forecasts?.[model]?.length ?? 0) > 0);

/** Add a `[lower, upper]` range (or null) per row for band charts. */
export const withBand = (rows) =>
  rows.map((row) => ({
    ...row,
    band: isFiniteNumber(row.lower) && isFiniteNumber(row.upper) ? [row.lower, row.upper] : null,
  }));

/**
 * Pivot per-model rows into one row per year for the comparison chart/table:
 * `{ year, prophet, prophet_lower, prophet_upper, prophet_band, ... }`.
 */
export function toComparisonRows(forecasts) {
  const rows = new Map();
  for (const model of MODEL_KEYS) {
    for (const point of forecasts?.[model] ?? []) {
      if (!rows.has(point.year)) {
        const empty = { year: point.year };
        for (const key of MODEL_KEYS) {
          empty[key] = null;
          empty[`${key}_lower`] = null;
          empty[`${key}_upper`] = null;
          empty[`${key}_band`] = null;
        }
        rows.set(point.year, empty);
      }
      const row = rows.get(point.year);
      const hasBand = isFiniteNumber(point.lower) && isFiniteNumber(point.upper);
      row[model] = isFiniteNumber(point.forecast) ? point.forecast : null;
      row[`${model}_lower`] = hasBand ? point.lower : null;
      row[`${model}_upper`] = hasBand ? point.upper : null;
      row[`${model}_band`] = hasBand ? [point.lower, point.upper] : null;
    }
  }
  return [...rows.values()].sort((a, b) => a.year - b.year);
}

/**
 * Rows for the history + forecast chart: one row per year from `fromYear`
 * (default: first observation) to the last forecast year, with `observed`
 * (null in forecast years) and the fields of `toComparisonRows` (null in
 * observed years). Years without an observation or a forecast are not created.
 */
export function toHistoryForecastRows(observations, forecasts, fromYear = null) {
  const emptyModels = Object.fromEntries(
    MODEL_KEYS.flatMap((m) => [[m, null], [`${m}_lower`, null], [`${m}_upper`, null], [`${m}_band`, null]])
  );
  const rows = new Map();
  for (const point of observations ?? []) {
    if (fromYear !== null && point.year < fromYear) continue;
    rows.set(point.year, { year: point.year, observed: point.value, ...emptyModels });
  }
  for (const row of toComparisonRows(forecasts)) {
    rows.set(row.year, { observed: rows.get(row.year)?.observed ?? null, ...row });
  }
  return [...rows.values()].sort((a, b) => a.year - b.year);
}

/**
 * Spread across models per year: min, max and range of the point forecasts
 * (only years where at least two models have a value).
 */
export function modelSpread(comparisonRows) {
  return comparisonRows
    .map((row) => {
      const values = MODEL_KEYS.map((m) => row[m]).filter(isFiniteNumber);
      if (values.length < 2) return null;
      const min = Math.min(...values);
      const max = Math.max(...values);
      return { year: row.year, min, max, range: max - min };
    })
    .filter(Boolean);
}

/** Last year that has an interval for the given rows (null if none). */
export function lastIntervalYear(rows) {
  const withBounds = rows.filter((r) => isFiniteNumber(r.lower) && isFiniteNumber(r.upper));
  return withBounds.length ? withBounds[withBounds.length - 1].year : null;
}

/**
 * Last observed year: from the API assumptions, else the year before the
 * earliest first forecast year of any model.
 */
export function lastObservedYear(metadata, forecasts) {
  const fromMeta = metadata?.assumptions?.lastObservedYear;
  if (Number.isInteger(fromMeta)) return fromMeta;
  const firstYears = MODEL_KEYS.map((m) => forecasts?.[m]?.[0]?.year).filter(Number.isInteger);
  return firstYears.length ? Math.min(...firstYears) - 1 : null;
}

/** Largest horizon with an interval across the given models (null if unknown). */
export function maxCalibratedHorizon(metadata, models = MODEL_KEYS) {
  const values = models
    .map((m) => metadata?.intervals?.[m]?.maxCalibratedHorizon)
    .filter((h) => Number.isInteger(h) && h > 0);
  return values.length ? Math.max(...values) : null;
}

/** Guidance entry from `metadata.horizonGuidance` covering horizon `h` (or null). */
export const guidanceFor = (guidance, h) =>
  Number.isInteger(h) ? ((guidance ?? []).find((item) => h >= item.from && h <= item.to) ?? null) : null;

/**
 * Role of a model according to the API: `benchmark` and/or `recommended`.
 * The recommendation is the API's rule (lowest mean backtest MAE relative to
 * the benchmark over horizons 1–10; the benchmark unless another model is
 * clearly better) — not a claim made by the frontend.
 */
export const modelRoles = (metadata, model) => ({
  benchmark: metadata?.benchmarkModel === model,
  recommended: metadata?.recommendedModel === model,
});

/** "prophet: text" → "Prophet: text" for API warnings that start with a model key. */
export function formatApiWarning(warning) {
  const match = /^([a-z_]+):\s*([\s\S]*)$/.exec(warning);
  if (match && MODEL_KEYS.includes(match[1])) return `${getModelDisplayName(match[1])}: ${match[2]}`;
  return warning;
}
