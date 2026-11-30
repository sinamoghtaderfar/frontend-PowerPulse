import { Box, Stack, Typography } from "@mui/material";
import { MODEL_KEYS, getModelDisplayName } from "../../constants/models";
import { formatShare, formatValue } from "../../utils/format";

// Backtested coverage this far below the nominal level is called out.
const SHORTFALL = 0.05;

const overallCoverage = (info) => info?.backtestCoverage.find((item) => item.range === "all") ?? null;

/**
 * Explains interval semantics from the API's own metadata
 * (`metadata.intervals`: method, volatility scale, backtested coverage).
 */
export default function IntervalNote({ metadata, model, models = MODEL_KEYS, lastObservedYear = null }) {
  const shown = model ? [model] : models;
  const infos = shown.map((m) => [m, metadata.intervals[m]]).filter(([, info]) => info);
  const first = infos[0]?.[1] ?? null;
  const nominal = first?.nominalCoverage ?? null;
  const horizons = infos.map(([, info]) => info.maxCalibratedHorizon).filter((h) => Number.isInteger(h) && h > 0);
  const maxHorizon = horizons.length ? Math.min(...horizons) : null;
  const target = nominal ? `${Math.round(nominal * 100)} %` : null;

  const coverageText = () => {
    const stats = infos.map(([m, info]) => [m, overallCoverage(info)]).filter(([, stat]) => stat);
    if (!stats.length) return null;
    if (model) {
      const [, stat] = stats[0];
      const low = nominal !== null && stat.coverage < nominal - SHORTFALL;
      return (
        `Re-checked without look-ahead, this model's intervals contained ${formatShare(stat.coverage)} of the ` +
        `actual outcomes (n = ${stat.n} past forecasts, 1–${maxHorizon ?? 10} years ahead)` +
        (low ? `, clearly below the ${target ?? "nominal"} target.` : ".")
      );
    }
    return (
      "Re-checked without look-ahead, the intervals contained " +
      stats.map(([m, stat]) => `${formatShare(stat.coverage)} (${getModelDisplayName(m)})`).join(", ") +
      " of the actual outcomes over 1–10 years ahead."
    );
  };

  const items = [
    `Values are annual electricity generation in TWh (not consumption).${
      lastObservedYear ? ` Observed values end in ${lastObservedYear}; later years are forecasts.` : ""
    }`,
    first
      ? `Shaded ranges are empirical intervals${target ? ` targeting ${target} coverage` : ""}, built from each model's own past forecast errors (split-conformal, pooled over horizons 1–${first.pooledHorizons ?? maxHorizon ?? 10}).`
      : "No prediction interval information was returned by the API.",
    first?.scaleTwh
      ? `Their width scales with recent volatility — the standard deviation of the last ${first.scaleWindowYears ?? 10} annual changes, currently ${formatValue(first.scaleTwh)} TWh — and grows with the square root of the horizon.`
      : null,
    coverageText(),
    "Coverage is not guaranteed: read the bands as indicative ranges, not bounds.",
    maxHorizon !== null
      ? `Intervals are only available up to ${maxHorizon} years ahead; later years show the point forecast only and are exploratory.`
      : null,
  ].filter(Boolean);

  return (
    <Stack spacing={1.25} component="ul" sx={{ m: 0, pl: 0, listStyle: "none" }}>
      {items.map((text) => (
        <Box component="li" key={text} sx={{ display: "flex", gap: 1.25 }}>
          <Box aria-hidden sx={{ width: 6, height: 6, mt: 1, borderRadius: "50%", bgcolor: "secondary.main", flexShrink: 0 }} />
          <Typography variant="body2" color="text.secondary">
            {text}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}
