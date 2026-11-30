import { Box, Stack, Typography } from "@mui/material";
import ModelDot from "../common/ModelDot";
import { OBSERVED_COLOR, OBSERVED_LABEL, getModelDisplayName } from "../../constants/models";
import { formatInterval, formatValue, isFiniteNumber } from "../../utils/format";
import { palette } from "../../theme/tokens";

const roleSuffix = (roles) =>
  [roles?.benchmark && "benchmark", roles?.recommended && "recommended"].filter(Boolean).join(", ");

/**
 * Tooltip for the hovered (or keyboard-selected) year: the observed value in
 * historical years; each model's forecast and interval in forecast years.
 * Reads values from the hovered row so bands and lines stay consistent.
 * `note(row)` may return an extra line (e.g. "Exploratory year").
 */
export default function ChartTooltip({ active, payload, label, models, unit, getRow, roles = {}, note }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const observed = isFiniteNumber(row.observed) ? row.observed : null;
  const forecastModels = models.filter((model) => isFiniteNumber(getRow(row, model).forecast));
  const extra = note?.(row);

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: `1px solid ${palette.border}`,
        borderRadius: 1.5,
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)",
        p: 1.5,
        minWidth: 200,
        maxWidth: "min(320px, calc(100vw - 32px))",
      }}
    >
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {label}
        {observed === null && forecastModels.length > 0 ? " · forecast" : ""}
      </Typography>
      <Stack spacing={1}>
        {observed !== null && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Box aria-hidden sx={{ width: 10, height: 3, borderRadius: 1, bgcolor: OBSERVED_COLOR, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
              {OBSERVED_LABEL}
            </Typography>
            <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
              {formatValue(observed)} {unit}
            </Typography>
          </Stack>
        )}
        {forecastModels.map((model) => {
          const { forecast, lower, upper } = getRow(row, model);
          const suffix = roleSuffix(roles[model]);
          return (
            <Box key={model}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <ModelDot model={model} size={8} />
                <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
                  {getModelDisplayName(model)}
                  {suffix && (
                    <Typography component="span" variant="caption" sx={{ ml: 0.5 }}>
                      ({suffix})
                    </Typography>
                  )}
                </Typography>
                <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                  {formatValue(forecast)} {unit}
                </Typography>
              </Stack>
              <Typography variant="caption" component="p" className="tabular-nums" sx={{ pl: 2 }}>
                Interval: {formatInterval(lower, upper)}
              </Typography>
            </Box>
          );
        })}
        {extra && (
          <Typography variant="caption" component="p" sx={{ color: "warning.dark", fontWeight: 600 }}>
            {extra}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
