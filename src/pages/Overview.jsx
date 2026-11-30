import { useMemo } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Card, CardActionArea, Grid, Stack, Typography } from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import PageHeader from "../components/common/PageHeader";
import Section from "../components/common/Section";
import StatCard from "../components/common/StatCard";
import ModelDot from "../components/common/ModelDot";
import { RoleTags } from "../components/common/ModelLabel";
import HorizonControl from "../components/forecast/HorizonControl";
import ForecastGate from "../components/forecast/ForecastGate";
import HistoryForecastPanel from "../components/forecast/HistoryForecastPanel";
import EvidenceSummary from "../components/forecast/EvidenceSummary";
import IntervalNote from "../components/forecast/IntervalNote";
import {
  FORECAST_UNIT,
  MODEL_DESCRIPTIONS,
  MODEL_SLUGS,
  REGION_LABEL,
  getModelColor,
  getModelDisplayName,
} from "../constants/models";
import {
  availableModels,
  lastObservedYear,
  maxCalibratedHorizon,
  modelRoles,
  modelSpread,
  toComparisonRows,
} from "../utils/forecastTransforms";
import { formatPercent, formatValue } from "../utils/format";
import { useForecast } from "../context/ForecastContext";
import { usePageTitle } from "../hooks/usePageTitle";

function OverviewContent({ view }) {
  const { forecasts, summaries, metadata } = view;
  const { history } = useForecast();
  const unit = metadata.units.forecast ?? FORECAST_UNIT;
  const models = availableModels(forecasts);
  const rows = useMemo(() => toComparisonRows(forecasts), [forecasts]);
  const spread = useMemo(() => modelSpread(rows), [rows]);
  const lastSpread = spread.at(-1);
  const roles = useMemo(
    () => Object.fromEntries(models.map((m) => [m, modelRoles(metadata, m)])),
    [metadata, models]
  );
  const lastYear = lastObservedYear(metadata, forecasts);
  const maxH = maxCalibratedHorizon(metadata, models);
  const exploratoryFrom = lastYear !== null && maxH !== null ? lastYear + maxH + 1 : null;

  return (
    <Stack spacing={3}>
      <Grid container spacing={2} columns={{ xs: 12, lg: 15 }}>
        {models.map((model) => {
          const s = summaries[model];
          const last = forecasts[model].at(-1);
          return (
            <Grid key={model} size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                label={`${getModelDisplayName(model)} · ${last.year}`}
                value={formatValue(last.forecast)}
                unit={unit}
                accent={getModelColor(model)}
                badge={<RoleTags roles={roles[model]} />}
                caption={
                  s?.avgAnnualGrowth != null
                    ? `${formatPercent(s.avgAnnualGrowth)} per year (CAGR, ${s.period})`
                    : `Forecast for ${last.year}`
                }
              />
            </Grid>
          );
        })}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            label={lastSpread ? `Model spread · ${lastSpread.year}` : "Model spread"}
            value={lastSpread ? formatValue(lastSpread.range) : "—"}
            unit={unit}
            caption={
              lastSpread
                ? `Lowest ${formatValue(lastSpread.min)} – highest ${formatValue(lastSpread.max)} ${unit}`
                : "Needs at least two models"
            }
          />
        </Grid>
      </Grid>

      <Section
        id="overview-chart"
        title="Observed history and forecasts"
        description={`Annual electricity generation, ${REGION_LABEL}, in ${unit}. Observed values up to ${lastYear ?? "the last data year"}, model forecasts afterwards.`}
        actions={
          <Button component={RouterLink} to="/compare" endIcon={<ArrowForwardRoundedIcon />} size="small">
            Compare in detail
          </Button>
        }
      >
        <HistoryForecastPanel
          history={history}
          forecasts={forecasts}
          models={models}
          roles={roles}
          unit={unit}
          lastObservedYear={lastYear}
          exploratoryFrom={exploratoryFrom}
        />
      </Section>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Section
            id="overview-evidence"
            title="What the backtests show"
            sx={{ height: "100%" }}
            actions={
              <Button component={RouterLink} to="/compare" endIcon={<ArrowForwardRoundedIcon />} size="small">
                Full evidence
              </Button>
            }
          >
            <EvidenceSummary metadata={metadata} models={models} />
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Section id="overview-intervals" title="How to read these forecasts" sx={{ height: "100%" }}>
            <IntervalNote metadata={metadata} models={models} lastObservedYear={lastYear} />
          </Section>
        </Grid>
      </Grid>

      <Section id="overview-models" title="Explore a model">
        <Grid container spacing={1.5}>
          {models.map((model) => (
            <Grid key={model} size={{ xs: 12, md: 6 }}>
              <Card sx={{ height: "100%" }}>
                <CardActionArea
                  component={RouterLink}
                  to={`/forecast?model=${MODEL_SLUGS[model]}`}
                  sx={{ p: 2, display: "flex", alignItems: "center", gap: 2, height: "100%" }}
                >
                  <ModelDot model={model} size={12} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                      <Typography variant="subtitle2" component="p">
                        {getModelDisplayName(model)}
                      </Typography>
                      <RoleTags roles={roles[model]} />
                    </Stack>
                    <Typography variant="caption" component="p">
                      {MODEL_DESCRIPTIONS[model]}
                    </Typography>
                  </Box>
                  <ArrowForwardRoundedIcon aria-hidden sx={{ color: "text.secondary" }} />
                </CardActionArea>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Section>
    </Stack>
  );
}

export default function Overview() {
  usePageTitle("Overview");
  return (
    <>
      <PageHeader
        eyebrow={`${REGION_LABEL} · annual electricity generation`}
        title="Generation outlook"
        description="Observed generation and forecasts from three models and a persistence benchmark served by the PowerPulse API."
        actions={<HorizonControl />}
      />
      <ForecastGate>{(view) => <OverviewContent view={view} />}</ForecastGate>
    </>
  );
}
