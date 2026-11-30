import { memo, useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMediaQuery, useTheme } from "@mui/material";
import ChartFigure from "./ChartFigure";
import ChartTooltip from "./ChartTooltip";
import MarkerDot from "./MarkerDot";
import { AXIS_STYLE, GRID_COLOR, chartA11yProps, niceScale } from "./chartUtils";
import {
  FORECAST_UNIT,
  OBSERVED_COLOR,
  OBSERVED_LABEL,
  getModelColor,
  getModelDash,
  getModelDisplayName,
} from "../../constants/models";
import { formatAxisTick, formatValue } from "../../utils/format";
import { palette } from "../../theme/tokens";

const comparisonRow = (row, model) => ({
  forecast: row[model],
  lower: row[`${model}_lower`],
  upper: row[`${model}_upper`],
});

function yearTicks(minYear, maxYear, step) {
  const ticks = [];
  for (let year = Math.ceil(minYear / step) * step; year <= maxYear; year += step) ticks.push(year);
  return ticks;
}

/**
 * Observed history followed by the forecasts of several models on one axis.
 * `rows` come from `toHistoryForecastRows`. The forecast period (after
 * `lastObservedYear`) is shaded; years from `exploratoryFrom` on (beyond the
 * calibrated horizon) are shaded differently and flagged in the tooltip.
 */
function HistoryForecastChart({
  rows,
  models,
  bandModels = [],
  roles = {},
  unit = FORECAST_UNIT,
  lastObservedYear = null,
  exploratoryFrom = null,
}) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const hasObserved = rows.some((row) => row.observed !== null);
  const minYear = rows[0]?.year ?? 0;
  const maxYear = rows.at(-1)?.year ?? 1;

  const scale = useMemo(
    () =>
      niceScale(
        rows.flatMap((row) => [
          row.observed,
          ...models.flatMap((m) => [
            row[m],
            ...(bandModels.includes(m) ? [row[`${m}_lower`], row[`${m}_upper`]] : []),
          ]),
        ])
      ),
    [rows, models, bandModels]
  );
  const span = maxYear - minYear;
  const ticks = yearTicks(minYear, maxYear, span > 40 || (compact && span > 20) ? 10 : span > 12 ? 5 : 2);
  const forecastStart = lastObservedYear !== null ? lastObservedYear + 0.5 : null;
  const showExploratory = exploratoryFrom !== null && exploratoryFrom <= maxYear;

  const observedRows = rows.filter((row) => row.observed !== null);
  const lastRow = rows.at(-1);
  const summary =
    (observedRows.length
      ? `Observed electricity generation from ${observedRows[0].year} (${formatValue(observedRows[0].observed)} ${unit}) ` +
        `to ${observedRows.at(-1).year} (${formatValue(observedRows.at(-1).observed)} ${unit}). `
      : "Observed history is not available. ") +
    (lastRow && models.length
      ? `Forecasts for ${lastRow.year}: ` +
        models.map((m) => `${getModelDisplayName(m)} ${formatValue(lastRow[m])} ${unit}`).join(", ") +
        "."
      : "");

  return (
    <ChartFigure
      label="Observed history and model forecasts"
      summary={summary}
      height={compact ? 320 : 420}
      caption={[
        hasObserved ? `Solid dark line: observed values. Shaded: forecast period after ${lastObservedYear}.` : null,
        showExploratory ? `From ${exploratoryFrom}: exploratory years without interval or validation.` : null,
        bandModels.length ? "Coloured bands: prediction intervals of the visible models." : null,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={rows}
          margin={{ top: 20, right: compact ? 8 : 16, bottom: 0, left: compact ? -8 : 0 }}
          {...chartA11yProps("Observed history and model forecasts")}
        >
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
          {forecastStart !== null && (
            <ReferenceArea
              x1={forecastStart}
              x2={maxYear}
              ifOverflow="hidden"
              fill={palette.primaryLight}
              fillOpacity={0.55}
              label={{ value: "Forecast", position: "insideTopLeft", fill: palette.textMuted, fontSize: 11 }}
            />
          )}
          {showExploratory && (
            <ReferenceArea
              x1={exploratoryFrom - 0.5}
              x2={maxYear}
              ifOverflow="hidden"
              fill={palette.accentSoft}
              fillOpacity={0.9}
              label={{ value: "Exploratory", position: "insideTopRight", fill: "#7A4E0E", fontSize: 11 }}
            />
          )}
          <XAxis
            dataKey="year"
            type="number"
            domain={[minYear, maxYear]}
            ticks={ticks}
            allowDecimals={false}
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={{ stroke: GRID_COLOR }}
          />
          <YAxis
            domain={scale.domain}
            ticks={scale.ticks}
            tick={AXIS_STYLE}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatAxisTick}
            width={compact ? 44 : 56}
            label={
              compact
                ? undefined
                : { value: unit, angle: -90, position: "insideLeft", offset: 10, style: AXIS_STYLE }
            }
          />
          {forecastStart !== null && <ReferenceLine x={forecastStart} stroke={palette.borderStrong} strokeDasharray="4 4" />}
          <Tooltip
            cursor={{ stroke: GRID_COLOR }}
            content={
              <ChartTooltip
                models={models}
                unit={unit}
                getRow={comparisonRow}
                roles={roles}
                note={(row) =>
                  showExploratory && row.year >= exploratoryFrom ? "Exploratory year: not validated, no interval" : null
                }
              />
            }
          />
          {bandModels
            .filter((m) => models.includes(m))
            .map((model) => (
              <Area
                key={`${model}-band`}
                type="linear"
                dataKey={`${model}_band`}
                stroke="none"
                fill={getModelColor(model)}
                fillOpacity={0.1}
                isAnimationActive={false}
                activeDot={false}
              />
            ))}
          {hasObserved && (
            <Line
              type="linear"
              dataKey="observed"
              name={OBSERVED_LABEL}
              stroke={OBSERVED_COLOR}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4, stroke: OBSERVED_COLOR, fill: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          )}
          {models.map((model) => (
            <Line
              key={model}
              type="linear"
              dataKey={model}
              name={getModelDisplayName(model)}
              stroke={getModelColor(model)}
              strokeDasharray={getModelDash(model)}
              strokeWidth={roles[model]?.recommended ? 2.75 : 2.25}
              dot={(props) => <MarkerDot key={`${model}-${props.index}`} model={model} cx={props.cx} cy={props.cy} />}
              activeDot={{ r: 5, stroke: getModelColor(model), fill: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}

export default memo(HistoryForecastChart);
