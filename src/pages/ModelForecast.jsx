import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Grid, Stack, Typography } from "@mui/material";
import PageHeader from "../components/common/PageHeader";
import Section from "../components/common/Section";
import StatCard from "../components/common/StatCard";
import HorizonControl from "../components/forecast/HorizonControl";
import ModelSelector from "../components/forecast/ModelSelector";
import ForecastGate from "../components/forecast/ForecastGate";
import IntervalNote from "../components/forecast/IntervalNote";
import ForecastBandChart from "../components/charts/ForecastBandChart";
import ForecastTable from "../components/tables/ForecastTable";
import ModelEvidenceTable from "../components/tables/ModelEvidenceTable";
import { EmptyState } from "../components/common/StateViews";
import { RoleTags } from "../components/common/ModelLabel";
import {
  FORECAST_UNIT,
  MODEL_DESCRIPTIONS,
  MODEL_SLUGS,
  getModelColor,
  getModelDisplayName,
  modelFromSlug,
} from "../constants/models";
import { describeRelativeError, formatInterval, formatPercent, formatValue } from "../utils/format";
import { lastObservedYear, modelRoles } from "../utils/forecastTransforms";
import { useForecast } from "../context/ForecastContext";
import { usePageTitle } from "../hooks/usePageTitle";

function roleSentence(metadata, model, benchmarkAvailable) {
  const roles = modelRoles(metadata, model);
  const benchmark = metadata.benchmarkModel ? getModelDisplayName(metadata.benchmarkModel) : null;
  const diff = describeRelativeError(metadata.evidence[model]?.meanRelativeMae);
  if (roles.benchmark && roles.recommended) {
    return "The API's benchmark. No other model beat it by more than 2 % in backtests, so it is also the recommended forecast.";
  }
  if (roles.benchmark) return "The API's benchmark: the reference every other model is compared with.";
  if (roles.recommended) {
    const scope = benchmarkAvailable ? "lowest backtest error" : `lowest backtest error of the available models (${benchmark ?? "the benchmark"} is unavailable)`;
    return `Recommended by the API: ${scope}${diff && benchmark ? `, on average ${diff} than ${benchmark} (1–10 years ahead)` : ""}.`;
  }
  return diff && benchmark ? `In backtests: on average ${diff} error than the ${benchmark} benchmark (1–10 years ahead).` : null;
}

function ModelContent({ view, model }) {
  const { forecasts, summaries, metadata } = view;
  const { history } = useForecast();
  const unit = metadata.units.forecast ?? FORECAST_UNIT;
  const rows = forecasts[model];
  const summary = summaries[model];
  const name = getModelDisplayName(model);
  const caption = useMemo(() => `${name} forecast values by year`, [name]);

  if (!rows.length) {
    return (
      <EmptyState
        title={`${name} is currently unavailable`}
        description="The API did not return a forecast for this model. Choose another model or try again later."
      />
    );
  }
  const first = rows[0];
  const last = rows.at(-1);
  const info = metadata.intervals[model];
  const roles = modelRoles(metadata, model);
  const sentence = roleSentence(metadata, model, (forecasts[metadata.benchmarkModel]?.length ?? 0) > 0);
  const usesExogenous = metadata.assumptions?.modelsUsingExogenous.includes(model);

  return (
    <Stack spacing={3}>
      {sentence && (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <RoleTags roles={roles} size="medium" />
          <Typography variant="body2" color="text.secondary">
            {sentence}
          </Typography>
        </Stack>
      )}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={`Forecast ${first.year}`}
            value={formatValue(first.forecast)}
            unit={unit}
            accent={getModelColor(model)}
            caption={`Interval ${formatInterval(first.lower, first.upper)}`}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={`Forecast ${last.year}`}
            value={formatValue(last.forecast)}
            unit={unit}
            caption={`Interval ${formatInterval(last.lower, last.upper)}`}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Total change"
            value={formatPercent(summary?.totalGrowthPercent)}
            caption={
              summary?.growthPeriods
                ? `${summary.period}, over ${summary.growthPeriods} ${summary.growthPeriods === 1 ? "year" : "years"}`
                : "Needs a horizon of at least 2 years"
            }
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label="Average annual growth"
            value={formatPercent(summary?.avgAnnualGrowth)}
            caption="Compound annual growth rate (CAGR)"
          />
        </Grid>
      </Grid>

      <Section id="model-chart" title={`${name} forecast`} description={`Electricity generation in ${unit}`}>
        <ForecastBandChart
          model={model}
          rows={rows}
          unit={unit}
          observations={history.data?.observations}
          roles={{ [model]: roles }}
        />
      </Section>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Section id="model-table" title="Year-by-year values">
            <ForecastTable rows={rows} unit={unit} caption={caption} />
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Section id="model-about" title={`About ${name}`} sx={{ height: "100%" }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {MODEL_DESCRIPTIONS[model]}
            </Typography>
            {usesExogenous && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Uses projected population, GDP and renewables share
                {metadata.assumptions?.exogenousProjection ? ` (${metadata.assumptions.exogenousProjection})` : ""}.
              </Typography>
            )}
            {info?.method && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Interval method: {info.method}.
              </Typography>
            )}
            <IntervalNote metadata={metadata} model={model} lastObservedYear={lastObservedYear(metadata, forecasts)} />
          </Section>
        </Grid>
      </Grid>

      <Section
        id="model-evidence"
        title="Backtest evidence"
        description={`Errors of ${name} when it forecast past years using only the data available at the time.`}
      >
        <ModelEvidenceTable
          model={model}
          evidence={metadata.evidence[model]}
          isBenchmark={roles.benchmark}
          unit={unit}
        />
      </Section>
    </Stack>
  );
}

export default function ModelForecast() {
  const [params, setParams] = useSearchParams();
  const model = modelFromSlug(params.get("model")) ?? "prophet";
  const { data } = useForecast();
  usePageTitle(`${getModelDisplayName(model)} forecast`);

  const selectModel = (next) => setParams({ model: MODEL_SLUGS[next] }, { replace: true });

  return (
    <>
      <PageHeader
        eyebrow="Model forecasts"
        title={`${getModelDisplayName(model)} forecast`}
        description="Point forecast, prediction interval and year-by-year values for a single model."
        actions={
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
            <ModelSelector
              value={model}
              onChange={selectModel}
              unavailable={data?.metadata.unavailableModels ?? []}
            />
            <HorizonControl />
          </Stack>
        }
      />
      <ForecastGate>{(view) => <ModelContent view={view} model={model} />}</ForecastGate>
    </>
  );
}
