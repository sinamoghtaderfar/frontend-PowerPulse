const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const isFiniteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

/** Format a forecast value with one decimal; "—" for missing values. */
export function formatValue(value) {
  return isFiniteNumber(value) ? numberFormatter.format(value) : "—";
}

/** Format a lower/upper interval; "—" if either bound is missing. */
export function formatInterval(lower, upper) {
  return isFiniteNumber(lower) && isFiniteNumber(upper)
    ? `${formatValue(lower)} – ${formatValue(upper)}`
    : "—";
}

const percentFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

const axisFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Value with unit, e.g. "512.3 TWh"; "—" for missing values. */
export function formatWithUnit(value, unit) {
  return isFiniteNumber(value) ? `${formatValue(value)} ${unit}` : "—";
}

/** Signed percentage with two decimals, e.g. "+1.25 %"; "—" if missing. */
export function formatPercent(value) {
  return isFiniteNumber(value) ? `${percentFormatter.format(value)} %` : "—";
}

/** Share in [0, 1] as a whole percentage, e.g. 0.8 → "80 %"; "—" if missing. */
export function formatShare(value) {
  return isFiniteNumber(value) ? `${Math.round(value * 100)} %` : "—";
}

/**
 * Describe an error ratio relative to the benchmark (model MAE / benchmark
 * MAE): 1.25 → "25 % higher", 0.9 → "10 % lower", ≈1 → "equal". Purely
 * descriptive of the backtest numbers; it is not a significance test.
 */
export function describeRelativeError(ratio) {
  if (!isFiniteNumber(ratio)) return null;
  const pct = Math.round((ratio - 1) * 100);
  if (pct === 0) return "equal";
  return `${Math.abs(pct)} % ${pct > 0 ? "higher" : "lower"}`;
}

/** Ratio with two decimals and a multiplication sign, e.g. "×1.25"; "—" if missing. */
export function formatRatio(value) {
  return isFiniteNumber(value) ? `×${value.toFixed(2)}` : "—";
}

/** Integer axis tick label. */
export function formatAxisTick(value) {
  return isFiniteNumber(value) ? axisFormatter.format(value) : "";
}
