import { Box, Button, CircularProgress, Grid, Link, Stack, Typography } from "@mui/material";
import PageHeader from "../components/common/PageHeader";
import Section from "../components/common/Section";
import ModelDot from "../components/common/ModelDot";
import EvidenceTable from "../components/tables/EvidenceTable";
import CoverageTable from "../components/tables/CoverageTable";
import { MODEL_DESCRIPTIONS, MODEL_KEYS, getModelDisplayName } from "../constants/models";
import { availableModels } from "../utils/forecastTransforms";
import { useForecast } from "../context/ForecastContext";
import { usePageTitle } from "../hooks/usePageTitle";

const API_REPO = "https://github.com/sinamoghtaderfar/api-Forecast-PowerPulse";
const EXOG_LABELS = { population: "Population", gdp: "GDP", renewables_share_energy: "Renewables share" };

function Paragraphs({ items }) {
  return (
    <Stack spacing={1.5}>
      {items.filter(Boolean).map((text) => (
        <Typography key={text} variant="body2" color="text.secondary">
          {text}
        </Typography>
      ))}
    </Stack>
  );
}

/** Renders `children(view)` once forecast metadata is available from the API. */
function LiveEvidence({ children }) {
  const { data, previousData, error, refresh } = useForecast();
  const view = data ?? previousData;
  if (view) return children(view);
  if (error) {
    return (
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
        <Typography variant="body2" color="text.secondary">
          Live evidence could not be loaded from the API: {error}
        </Typography>
        <Button size="small" onClick={refresh}>
          Retry
        </Button>
      </Stack>
    );
  }
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }} role="status">
      <CircularProgress size={16} thickness={5} />
      <Typography variant="body2" color="text.secondary">
        Loading evidence from the API…
      </Typography>
    </Stack>
  );
}

const percent = (rate) => `${rate >= 0 ? "+" : ""}${(rate * 100).toFixed(2)} % per year`;

export default function Methodology() {
  usePageTitle("Methodology");
  const { history } = useForecast();
  const meta = history.data?.metadata;
  const span = meta?.firstYear && meta?.lastYear ? `${meta.firstYear}–${meta.lastYear}` : "1985–2025";
  const count = history.data?.observations.length;

  return (
    <>
      <PageHeader
        eyebrow="Methodology"
        title="Data, models and limitations"
        description="What the forecasts are based on and how much they can be trusted."
      />
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Section id="method-data" title="Data" sx={{ height: "100%" }}>
            <Paragraphs
              items={[
                "Target: Germany's annual total electricity generation in terawatt-hours (TWh) — not consumption or demand.",
                `Source: Our World in Data energy dataset, ${span}${count ? ` (${count} consecutive years)` : ""}, with population, GDP and the renewables share of primary energy as explanatory variables.`,
                "The observed series shown in the charts comes from the API's /history endpoint: the same validated dataset the models are trained on. Every year has an observation; nothing is interpolated.",
                "GDP is missing in the source for 2023–2025 and the renewables share for 2025; the API carries the last observed value forward instead of inventing values.",
              ]}
            />
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Section id="method-models" title="Models" sx={{ height: "100%" }}>
            <Stack spacing={2}>
              {MODEL_KEYS.map((model) => (
                <Box key={model} sx={{ display: "flex", gap: 1.5 }}>
                  <Box sx={{ pt: 0.75 }}>
                    <ModelDot model={model} />
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" component="h3">
                      {getModelDisplayName(model)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {MODEL_DESCRIPTIONS[model]}
                    </Typography>
                  </Box>
                </Box>
              ))}
              <LiveEvidence>
                {(view) => {
                  const a = view.metadata.assumptions;
                  const rates = Object.entries(a?.exogenousGrowthRates ?? {});
                  return (
                    <Typography variant="body2" color="text.secondary">
                      {a?.exogenousProjection
                        ? `Future explanatory variables: ${a.exogenousProjection}.`
                        : "Future explanatory variables are projected from recent growth; these projections are assumptions, not data."}
                      {rates.length > 0 &&
                        ` Current rates: ${rates.map(([k, r]) => `${EXOG_LABELS[k] ?? k} ${percent(r)}`).join(", ")}.`}
                    </Typography>
                  );
                }}
              </LiveEvidence>
            </Stack>
          </Section>
        </Grid>
        <Grid size={12}>
          <Section
            id="method-evaluation"
            title="Backtest accuracy and recommendation"
            description="Mean absolute error (TWh) of recursive forecasts made from past years with an expanding training window, as reported live by the API."
          >
            <Stack spacing={2}>
              <LiveEvidence>
                {(view) => <EvidenceTable metadata={view.metadata} models={availableModels(view.forecasts)} />}
              </LiveEvidence>
              <Paragraphs
                items={[
                  "Recommendation rule (applied by the API): the model with the lowest mean error relative to the persistence benchmark over horizons 1–10 is recommended, but the benchmark is kept unless another model is more than 2 % better.",
                  `In the published evaluation none of the models clearly beats simply repeating the last observed value; with ${count ?? "about 40"} annual observations and overlapping backtest windows the differences are not statistically conclusive.`,
                ]}
              />
              <Typography variant="body2" color="text.secondary">
                Full evaluation, further candidate models and limitations:{" "}
                <Link href={`${API_REPO}/blob/main/docs/FORECAST_ACCURACY_REPORT.md`} target="_blank" rel="noopener noreferrer">
                  forecast accuracy report
                </Link>
                .
              </Typography>
            </Stack>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Section id="method-horizons" title="How far ahead to trust" sx={{ height: "100%" }}>
            <LiveEvidence>
              {(view) =>
                view.metadata.horizonGuidance.length ? (
                  <Stack component="dl" spacing={1.5} sx={{ m: 0 }}>
                    {view.metadata.horizonGuidance.map((item) => (
                      <Box key={item.key}>
                        <Typography component="dt" variant="subtitle2">
                          {item.years} years ahead
                        </Typography>
                        <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}>
                          {item.evidence[0].toUpperCase() + item.evidence.slice(1)}.
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    The API returned no horizon guidance.
                  </Typography>
                )
              }
            </LiveEvidence>
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Section id="method-uncertainty" title="Prediction intervals" sx={{ height: "100%" }}>
            <Paragraphs
              items={[
                "Intervals target 95 % coverage and come from each model's own past forecast errors (split-conformal, pooled over horizons 1–10).",
                "Each past error is divided by the volatility at its forecast origin — the standard deviation of the last 10 annual changes — and by √h. The 95 % quantile of these scores, multiplied by today's volatility and √h, gives the half-width. Wider bands therefore reflect the larger annual changes since 2018.",
                "Beyond 10 years ahead there is no evidence to calibrate against, so the API returns no interval and those years are exploratory.",
                "Coverage is re-checked without look-ahead (below). It is not guaranteed; ranges marked “below target” covered clearly less than 95 %.",
              ]}
            />
          </Section>
        </Grid>
        <Grid size={12}>
          <Section
            id="method-coverage"
            title="Backtested interval coverage"
            description="Share of actual outcomes that fell inside the interval in sequential backtests (only errors known at each origin were used)."
          >
            <LiveEvidence>
              {(view) => <CoverageTable metadata={view.metadata} models={availableModels(view.forecasts)} />}
            </LiveEvidence>
          </Section>
        </Grid>
      </Grid>
    </>
  );
}
