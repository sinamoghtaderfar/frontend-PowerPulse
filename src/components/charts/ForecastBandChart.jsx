import { memo, useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMediaQuery, useTheme } from "@mui/material";
import ChartFigure from "./ChartFigure";
import ChartTooltip from "./ChartTooltip";
import { AXIS_STYLE, GRID_COLOR, chartA11yProps, niceScale } from "./chartUtils";
import MarkerDot from "./MarkerDot";
import {
  FORECAST_UNIT,
  OBSERVED_COLOR,
  OBSERVED_LABEL,
  TARGET_LABEL,
  getModelColor,
  getModelDash,
  getModelDisplayName,
} from "../../constants/models";
import { lastIntervalYear, withBand } from "../../utils/forecastTransforms";
import { formatAxisTick, formatValue } from "../../utils/format";
import { palette } from "../../theme/tokens";

const singleRow = (row) => ({ forecast: row.forecast, lower: row.lower, upper: row.upper });
const NO_OBSERVATIONS = [];
const NO_ROLES = {};

/**
 * One model's forecast line with its prediction interval band, preceded by
 * the last `contextYears` observed values when `observations` are given.
 */
function ForecastBandChart({
  model,
  rows,
  unit = FORECAST_UNIT,
  observations = NO_OBSERVATIONS,
  contextYears = 10,
  roles = NO_ROLES,
}) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));
  const first = rows[0];
  const last = rows.at(-1);
  const context = useMemo(
    () =>
      first
        ? observations
            .filter((p) => p.year < first.year && p.year >= first.year - contextYears)
            .map((p) => ({ year: p.year, observed: p.value, forecast: null, lower: null, upper: null, band: null }))
        : [],
    [observations, first, contextYears]
  );
  const data = useMemo(
    () => [...context, ...withBand(rows).map((row) => ({ observed: null, ...row }))],
    [context, rows]
  );
  const scale = useMemo(
    () => niceScale(data.flatMap((r) => [r.observed, r.forecast, r.lower, r.upper])),
    [data]
  );
  const color = getModelColor(model);
  const name = getModelDisplayName(model);
  const intervalEnd = lastIntervalYear(rows);
  const lastObserved = context.at(-1);

  const summary = first
    ? (lastObserved
        ? `Observed ${TARGET_LABEL.toLowerCase()} in ${lastObserved.year}: ${formatValue(lastObserved.observed)} ${unit}. `
        : "") +
      `${name} forecast from ${first.year} to ${last.year}: ` +
      `${formatValue(first.forecast)} ${unit} in ${first.year} and ${formatValue(last.forecast)} ${unit} in ${last.year}.`
    : "No data.";

  return (
    <ChartFigure
      label={`${name} forecast chart`}
      summary={summary}
      height={compact ? 280 : 360}
      caption={[
        context.length ? `Dark line: observed values up to ${lastObserved.year}.` : null,
        intervalEnd === null
          ? "No prediction interval is available for this horizon."
          : intervalEnd < last.year
            ? `Shaded band: prediction interval (available up to ${intervalEnd}). Later years have no calibrated interval and are exploratory.`
            : "Shaded band: prediction interval.",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 8, right: compact ? 8 : 16, bottom: 0, left: compact ? -8 : 0 }}
          {...chartA11yProps(`${name} forecast chart`)}
        >
          <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="year" tick={AXIS_STYLE} tickLine={false} axisLine={{ stroke: GRID_COLOR }} minTickGap={16} />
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
          <Tooltip
            cursor={{ stroke: GRID_COLOR }}
            content={
              <ChartTooltip
                models={[model]}
                unit={unit}
                getRow={singleRow}
                roles={roles}
                note={(row) =>
                  intervalEnd !== null && row.year > intervalEnd && row.forecast !== null
                    ? "Exploratory year: not validated, no interval"
                    : null
                }
              />
            }
          />
          <Area
            type="monotone"
            dataKey="band"
            stroke="none"
            fill={color}
            fillOpacity={0.14}
            isAnimationActive={false}
            name="Prediction interval"
            activeDot={false}
          />
          {lastObserved && (
            <ReferenceLine
              x={lastObserved.year}
              stroke={palette.borderStrong}
              strokeDasharray="4 4"
              label={{ value: "Last observation", position: "insideTopRight", fill: palette.textMuted, fontSize: 11 }}
            />
          )}
          {intervalEnd !== null && intervalEnd < last.year && (
            <ReferenceLine x={intervalEnd} stroke={GRID_COLOR} strokeDasharray="4 4" />
          )}
          {context.length > 0 && (
            <Line
              type="monotone"
              dataKey="observed"
              name={OBSERVED_LABEL}
              stroke={OBSERVED_COLOR}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4, stroke: OBSERVED_COLOR, fill: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          )}
          <Line
            type="monotone"
            dataKey="forecast"
            stroke={color}
            strokeDasharray={getModelDash(model)}
            strokeWidth={2.25}
            dot={(props) => <MarkerDot key={`${model}-${props.index}`} model={model} cx={props.cx} cy={props.cy} />}
            activeDot={{ r: 5, stroke: color, fill: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
            name={name}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFigure>
  );
}

export default memo(ForecastBandChart);
