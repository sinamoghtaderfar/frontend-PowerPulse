import { Box, Stack, Typography } from "@mui/material";
import ModelLabel from "../common/ModelLabel";
import { getModelDisplayName } from "../../constants/models";
import { describeRelativeError } from "../../utils/format";
import { modelRoles } from "../../utils/forecastTransforms";

/** Plain-language summary of the API's backtest evidence and recommendation. */
export default function EvidenceSummary({ metadata, models }) {
  const { benchmarkModel, recommendedModel, evidence } = metadata;
  const benchmarkName = benchmarkModel ? getModelDisplayName(benchmarkModel) : null;
  const recommended = recommendedModel ? evidence[recommendedModel] : null;
  const reference = (benchmarkModel && evidence[benchmarkModel]) || models.map((m) => evidence[m]).find(Boolean);
  const nAt = (h) => reference?.byHorizon.find((row) => row.horizon === h)?.n;
  const others = models.filter((m) => m !== benchmarkModel);

  let lead;
  if (!recommendedModel || !benchmarkModel) {
    lead = "The API did not return a backtest-based recommendation for this request.";
  } else if (recommendedModel === benchmarkModel) {
    lead =
      `No model beat the ${benchmarkName} benchmark — repeating the last observed value — by more than the ` +
      "API's 2 % margin in backtests, so the benchmark is the recommended forecast.";
  } else if (!models.includes(benchmarkModel)) {
    // The API then recommends the best *available* model, which may still be worse than the benchmark.
    const diff = describeRelativeError(recommended?.meanRelativeMae);
    lead =
      `The ${benchmarkName} benchmark is unavailable, so the API recommends ` +
      `${getModelDisplayName(recommendedModel)}, the available model with the lowest backtest error` +
      (diff ? ` (on average ${diff} than the benchmark over horizons 1–10).` : ".");
  } else {
    const diff = describeRelativeError(recommended?.meanRelativeMae);
    lead =
      `${getModelDisplayName(recommendedModel)} had the lowest backtest error` +
      (diff ? `: on average ${diff} than the ${benchmarkName} benchmark over horizons 1–10.` : ".");
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2">{lead}</Typography>
      {benchmarkModel && others.length > 0 && (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: "none" }}>
          {others.map((model) => {
            const diff = describeRelativeError(evidence[model]?.meanRelativeMae);
            return (
              <Box component="li" key={model} sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
                <ModelLabel model={model} roles={modelRoles(metadata, model)} dotSize={8} />
                <Typography variant="body2" color="text.secondary">
                  {diff
                    ? `${diff} mean error than ${benchmarkName} (1–10 years ahead)`
                    : "no backtest evidence returned"}
                </Typography>
              </Box>
            );
          })}
        </Stack>
      )}
      {reference && (
        <Typography variant="caption" component="p">
          Out-of-sample forecasts from each year since {reference.firstOrigin ?? "2000"}
          {nAt(1) && nAt(10) ? ` (n = ${nAt(1)} at 1 year ahead, ${nAt(10)} at 10 years)` : ""}. Averages over
          overlapping windows, not significance tests.
        </Typography>
      )}
    </Stack>
  );
}
