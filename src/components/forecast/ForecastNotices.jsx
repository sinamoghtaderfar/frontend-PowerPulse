import { Alert, AlertTitle, Stack } from "@mui/material";
import {
  availableModels,
  formatApiWarning,
  guidanceFor,
  lastObservedYear,
  maxCalibratedHorizon,
} from "../../utils/forecastTransforms";

const capitalize = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);

/**
 * Warnings that depend on the selected horizon and the API metadata:
 * exploratory years beyond the calibrated horizon, weak long-horizon
 * evidence, and `metadata.warnings` (e.g. a forecast reaching 0 TWh).
 */
export default function ForecastNotices({ view }) {
  const { forecasts, metadata } = view;
  const models = availableModels(forecasts);
  const lastYear = lastObservedYear(metadata, forecasts);
  const horizon = Math.max(0, ...models.map((m) => forecasts[m].length));
  const maxH = maxCalibratedHorizon(metadata, models);
  const guidance = metadata.horizonGuidance;
  const notices = [];

  if (maxH !== null && horizon > maxH) {
    const exploratory = guidanceFor(guidance, maxH + 1);
    notices.push({
      key: "exploratory",
      severity: "warning",
      title: `Years after ${lastYear !== null ? lastYear + maxH : `horizon ${maxH}`} are exploratory`,
      text: exploratory
        ? `${capitalize(exploratory.evidence)}.`
        : "Beyond the calibrated horizon the API provides no prediction interval and no validation evidence.",
    });
  }
  const longTerm = guidance.find((item) => item.key === "long_term");
  if (longTerm && horizon >= longTerm.from) {
    notices.push({
      key: "long-term",
      severity: "info",
      title: `Limited evidence ${longTerm.years} years ahead`,
      text: `Backtest evidence for this range is ${longTerm.evidence}.`,
    });
  }

  if (!notices.length && !metadata.warnings.length) return null;
  return (
    <Stack spacing={1.5} sx={{ mb: 3 }} data-testid="forecast-notices">
      {notices.map((notice) => (
        <Alert key={notice.key} severity={notice.severity} variant="outlined" sx={{ bgcolor: "background.paper" }}>
          <AlertTitle sx={{ mb: 0.25 }}>{notice.title}</AlertTitle>
          {notice.text}
        </Alert>
      ))}
      {metadata.warnings.length > 0 && (
        <Alert severity="warning" variant="outlined" sx={{ bgcolor: "background.paper" }}>
          <AlertTitle sx={{ mb: 0.25 }}>Warnings from the forecast API</AlertTitle>
          <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2 }}>
            {metadata.warnings.map((warning) => (
              <li key={warning}>{formatApiWarning(warning)}</li>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  );
}
