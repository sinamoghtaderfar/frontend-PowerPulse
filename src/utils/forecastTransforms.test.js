import { describe, expect, it } from "vitest";
import {
  availableModels,
  formatApiWarning,
  guidanceFor,
  hasAnyForecast,
  lastIntervalYear,
  lastObservedYear,
  maxCalibratedHorizon,
  modelRoles,
  modelSpread,
  normalizeAllForecasts,
  normalizeForecastResponse,
  normalizeForecastRows,
  normalizeHealth,
  normalizeHistory,
  normalizeMetadata,
  normalizeSummary,
  parseHorizonRange,
  toComparisonRows,
  toHistoryForecastRows,
  withBand,
} from "./forecastTransforms";
import {
  describeRelativeError,
  formatInterval,
  formatPercent,
  formatRatio,
  formatShare,
  formatValue,
  formatWithUnit,
} from "./format";
import { niceScale } from "../components/charts/chartUtils";
import { backendResponse } from "../test/fixtures";

describe("normalizeForecastRows", () => {
  it("drops invalid rows, sorts by year and dedupes years", () => {
    const rows = normalizeForecastRows([
      { year: 2027, forecast: 2 },
      null,
      { year: "x", forecast: 1 },
      { year: 2026.5, forecast: 1 },
      { year: 2026, forecast: null },
      { year: 2026, forecast: 1, lower: "0.5", upper: 1.5 },
      { year: 2028, forecast: Number.NaN },
      { year: true, forecast: 3 },
    ]);
    expect(rows).toEqual([
      { year: 2026, forecast: 1, lower: 0.5, upper: 1.5 },
      { year: 2027, forecast: 2, lower: null, upper: null },
    ]);
  });

  it("drops inconsistent or one-sided bounds and keeps zero values", () => {
    expect(normalizeForecastRows([{ year: 2026, forecast: 5, lower: 9, upper: 1 }])[0].lower).toBeNull();
    expect(normalizeForecastRows([{ year: 2026, forecast: 5, lower: 1, upper: null }])[0].lower).toBeNull();
    expect(normalizeForecastRows([{ year: 2026, forecast: 0, lower: 0, upper: 0 }])[0]).toEqual({
      year: 2026,
      forecast: 0,
      lower: 0,
      upper: 0,
    });
  });

  it("returns [] for non-arrays", () => {
    expect(normalizeForecastRows(undefined)).toEqual([]);
    expect(normalizeForecastRows({})).toEqual([]);
  });
});

describe("response normalisation", () => {
  it("handles the real backend shape, including null bounds beyond the calibrated horizon", () => {
    const data = normalizeForecastResponse(backendResponse(13));
    expect(data.forecasts.prophet).toHaveLength(13);
    expect(data.forecasts.prophet.at(-1)).toMatchObject({ lower: null, upper: null });
    expect(lastIntervalYear(data.forecasts.prophet)).toBe(2035);
  });

  it("fills missing models and ignores unknown ones", () => {
    const data = normalizeAllForecasts({ forecasts: { prophet: [{ year: 2026, forecast: 1 }], other: [] } });
    expect(data.random_forest).toEqual([]);
    expect(hasAnyForecast(data)).toBe(true);
    expect(availableModels(data)).toEqual(["prophet"]);
    expect(hasAnyForecast({ prophet: [], random_forest: [], xgboost: [] })).toBe(false);
  });

  it("throws without a forecasts object", () => {
    expect(() => normalizeAllForecasts(null)).toThrow();
    expect(() => normalizeAllForecasts({ forecasts: [] })).toThrow();
  });

  it("validates summaries and metadata defensively", () => {
    expect(normalizeSummary(null)).toBeNull();
    expect(normalizeSummary({ start_value: "x", end_value: 1 })).toBeNull();
    expect(normalizeSummary({ start_value: 1, end_value: 2, growth_periods: -1, avg_annual_growth: "bad" })).toMatchObject({
      growthPeriods: null,
      avgAnnualGrowth: null,
    });
    const meta = normalizeMetadata({
      units: { forecast: 5 },
      intervals: { prophet: { nominal_coverage: 7, max_calibrated_horizon: 2.5 } },
      unavailable_models: ["xgboost", "<script>"],
    });
    expect(meta.units.forecast).toBeNull();
    expect(meta.intervals.prophet).toMatchObject({ nominalCoverage: null, maxCalibratedHorizon: null });
    expect(meta.unavailableModels).toEqual(["xgboost"]);
    expect(normalizeMetadata(undefined).unavailableModels).toEqual([]);
  });

  it("normalises health", () => {
    expect(normalizeHealth({ status: "healthy", models: { prophet: true } }).models).toEqual({
      prophet: true,
      random_forest: false,
      xgboost: false,
      persistence: false,
    });
    expect(() => normalizeHealth({})).toThrow();
  });
});

describe("chart transforms", () => {
  it("pivots models per year and keeps zero values", () => {
    const rows = toComparisonRows({
      prophet: [{ year: 2027, forecast: 0, lower: 0, upper: 1 }],
      xgboost: [{ year: 2026, forecast: 3, lower: null, upper: null }],
    });
    expect(rows.map((r) => r.year)).toEqual([2026, 2027]);
    expect(rows[1]).toMatchObject({ prophet: 0, prophet_band: [0, 1], xgboost: null });
    expect(rows[0]).toMatchObject({ xgboost: 3, xgboost_band: null, random_forest: null });
  });

  it("builds bands only where both bounds exist", () => {
    expect(withBand([{ year: 1, forecast: 2, lower: 1, upper: 3 }, { year: 2, forecast: 2, lower: null, upper: null }])
      .map((r) => r.band)).toEqual([[1, 3], null]);
  });

  it("computes the spread across models", () => {
    const rows = toComparisonRows({
      prophet: [{ year: 2026, forecast: 400 }],
      random_forest: [{ year: 2026, forecast: 520 }, { year: 2027, forecast: 1 }],
    });
    expect(modelSpread(rows)).toEqual([{ year: 2026, min: 400, max: 520, range: 120 }]);
  });

  it("creates round axis ticks that cover the data without forcing zero", () => {
    const { domain, ticks } = niceScale([321.5, 536.8, 601.5]);
    expect(domain[0]).toBeLessThanOrEqual(321.5);
    expect(domain[1]).toBeGreaterThanOrEqual(601.5);
    expect(domain[0]).toBeGreaterThan(0);
    expect(ticks.every((t) => t % 50 === 0)).toBe(true);
    expect(niceScale([]).domain).toEqual([0, 1]);
    expect(niceScale([500, 500]).ticks.length).toBeGreaterThan(1);
  });
});

describe("format", () => {
  it("formats values, units, percentages and intervals", () => {
    expect(formatValue(1234.567)).toBe("1,234.6");
    expect(formatValue(0)).toBe("0.0");
    expect(formatValue(null)).toBe("—");
    expect(formatWithUnit(5, "TWh")).toBe("5.0 TWh");
    expect(formatPercent(-4.69)).toBe("-4.69 %");
    expect(formatPercent(0.34)).toBe("+0.34 %");
    expect(formatPercent(null)).toBe("—");
    expect(formatInterval(1, 2)).toBe("1.0 – 2.0");
    expect(formatInterval(null, 2)).toBe("—");
  });
});

describe("API 1.3 metadata", () => {
  const meta = normalizeForecastResponse(backendResponse(12)).metadata;

  it("keeps benchmark, recommendation and evidence sorted by horizon", () => {
    expect(meta.benchmarkModel).toBe("persistence");
    expect(meta.recommendedModel).toBe("persistence");
    const prophet = meta.evidence.prophet;
    expect(prophet.byHorizon.map((r) => r.horizon)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(prophet.byHorizon[0]).toMatchObject({ n: 25, mae: 20.26, relativeMae: 1.2516 });
    expect(prophet.meanRelativeMae).toBeCloseTo(1.258, 3);
    expect(meta.evidence.persistence.meanRelativeMae).toBe(1);
  });

  it("orders coverage ranges and never claims validated coverage", () => {
    const info = meta.intervals.prophet;
    expect(info.backtestCoverage.map((c) => c.range)).toEqual(["1-3", "4-5", "6-10", "all"]);
    expect(info.backtestCoverage.at(-1)).toMatchObject({ n: 185, coverage: 0.8 });
    expect(info).toMatchObject({ maxCalibratedHorizon: 10, scaleWindowYears: 10, validatedCoverage: false });
    expect(info.scaleTwh).toBeCloseTo(22.897, 3);
  });

  it("parses horizon guidance and finds the entry for a horizon", () => {
    expect(meta.horizonGuidance.map((g) => [g.key, g.from, g.to])).toEqual([
      ["near_term", 1, 3],
      ["medium_term", 4, 5],
      ["long_term", 6, 10],
      ["exploratory", 11, Infinity],
    ]);
    expect(guidanceFor(meta.horizonGuidance, 7).key).toBe("long_term");
    expect(guidanceFor(meta.horizonGuidance, 40).key).toBe("exploratory");
    expect(guidanceFor(meta.horizonGuidance, null)).toBeNull();
    expect(parseHorizonRange("12")).toBeNull();
  });

  it("keeps assumptions and derives the last observed year", () => {
    expect(meta.assumptions).toMatchObject({
      lastObservedYear: 2025,
      carriedForwardYears: { gdp: [2023, 2024, 2025], renewables_share_energy: [2025] },
      modelsUsingExogenous: ["prophet", "random_forest", "xgboost"],
    });
    expect(lastObservedYear(meta, {})).toBe(2025);
    expect(lastObservedYear({}, { xgboost: [{ year: 2031 }], prophet: [{ year: 2030 }] })).toBe(2029);
    expect(maxCalibratedHorizon(meta, ["prophet"])).toBe(10);
    expect(maxCalibratedHorizon({ intervals: {} })).toBeNull();
  });

  it("rejects unknown model keys, malformed evidence and unsafe warnings", () => {
    const bad = normalizeMetadata({
      benchmark_model: "<script>",
      recommended_model: "drift",
      evidence: { prophet: { by_horizon: { x: { n: 1, mae: 1 }, 2: { n: 0, mae: 1 }, 3: { n: 2, mae: -1 } } } },
      intervals: { xgboost: { validated_coverage: "yes", backtest_coverage: { all: { n: 3, coverage: 1.5 } } } },
      horizon_guidance: { near_term: { years: "soon", evidence: "x" } },
      warnings: ["a".repeat(900), 42, null, ...Array.from({ length: 30 }, (_, i) => `w${i}`)],
    });
    expect(bad.benchmarkModel).toBeNull();
    expect(bad.recommendedModel).toBeNull();
    expect(bad.evidence.prophet).toBeNull();
    expect(bad.intervals.xgboost).toMatchObject({ validatedCoverage: false, backtestCoverage: [] });
    expect(bad.horizonGuidance).toEqual([]);
    expect(bad.warnings).toHaveLength(20);
    expect(bad.warnings[0]).toHaveLength(500);
    expect(normalizeMetadata(undefined)).toMatchObject({ evidence: { prophet: null }, warnings: [], assumptions: null });
  });

  it("formats API warnings and role flags", () => {
    expect(formatApiWarning("prophet: forecast reached 0 TWh")).toBe("Prophet: forecast reached 0 TWh");
    expect(formatApiWarning("other: text")).toBe("other: text");
    expect(modelRoles(meta, "persistence")).toEqual({ benchmark: true, recommended: true });
    expect(modelRoles(meta, "xgboost")).toEqual({ benchmark: false, recommended: false });
  });
});

describe("history", () => {
  it("normalises observations without filling gaps", () => {
    const history = normalizeHistory({
      observations: [
        { year: 2012, value: 3 },
        { year: 2010, value: 1 },
        { year: 2013, value: null },
        { year: 2014, value: -5 },
        { year: 2015.5, value: 4 },
        { year: 2016, value: "NaN" },
        "x",
      ],
      metadata: { unit: "TWh", source: "OWID", imputed: false },
    });
    expect(history.observations).toEqual([
      { year: 2010, value: 1 },
      { year: 2012, value: 3 },
    ]);
    expect(history.metadata).toMatchObject({ unit: "TWh", source: "OWID", imputed: false, firstYear: 2010, lastYear: 2012 });
    expect(() => normalizeHistory({})).toThrow();
    expect(() => normalizeHistory(null)).toThrow();
  });

  it("joins observed history and forecasts without overlapping or invented years", () => {
    const rows = toHistoryForecastRows(
      [
        { year: 2023, value: 503.7 },
        { year: 2024, value: 493 },
        { year: 2025, value: 497.4 },
      ],
      { persistence: [{ year: 2026, forecast: 497.4, lower: 437.6, upper: 557.3 }], prophet: [{ year: 2027, forecast: 480 }] },
      2024
    );
    expect(rows.map((r) => r.year)).toEqual([2024, 2025, 2026, 2027]);
    expect(rows[1]).toMatchObject({ observed: 497.4, persistence: null, prophet: null });
    expect(rows[2]).toMatchObject({ observed: null, persistence: 497.4, persistence_band: [437.6, 557.3], prophet: null });
    expect(rows[3]).toMatchObject({ observed: null, prophet: 480, persistence: null });
    expect(toHistoryForecastRows([], {})).toEqual([]);
  });
});

describe("evidence formatting", () => {
  it("describes ratios relative to the benchmark", () => {
    expect(describeRelativeError(1.258)).toBe("26 % higher");
    expect(describeRelativeError(0.95)).toBe("5 % lower");
    expect(describeRelativeError(1.002)).toBe("equal");
    expect(describeRelativeError(null)).toBeNull();
    expect(formatRatio(1.2579)).toBe("×1.26");
    expect(formatShare(0.8)).toBe("80 %");
    expect(formatShare(undefined)).toBe("—");
  });
});
