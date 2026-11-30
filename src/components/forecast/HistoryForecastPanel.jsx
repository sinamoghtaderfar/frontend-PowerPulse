import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import HistoryForecastChart from "../charts/HistoryForecastChart";
import SeriesLegend from "../charts/SeriesLegend";
import { MODEL_KEYS } from "../../constants/models";
import { formatValue } from "../../utils/format";
import { toHistoryForecastRows } from "../../utils/forecastTransforms";

const RECENT_YEARS = 15;

/**
 * Observed history + forecasts with model visibility, interval and range
 * controls, plus an accessible table of the observed values. Degrades to
 * forecasts only when `/history` is unavailable.
 */
export default function HistoryForecastPanel({
  history,
  forecasts,
  models,
  roles,
  unit,
  lastObservedYear,
  exploratoryFrom,
}) {
  const [hidden, setHidden] = useState([]);
  const [showIntervals, setShowIntervals] = useState(false);
  const [range, setRange] = useState("all");
  const [showTable, setShowTable] = useState(false);

  const observations = useMemo(() => history.data?.observations ?? [], [history.data]);
  const lastYear = lastObservedYear ?? observations.at(-1)?.year ?? null;
  const fromYear = range === "recent" && lastYear !== null ? lastYear - RECENT_YEARS + 1 : null;
  const rows = useMemo(() => toHistoryForecastRows(observations, forecasts, fromYear), [observations, forecasts, fromYear]);

  const visible = models.filter((m) => !hidden.includes(m));
  const toggle = (model) =>
    setHidden((prev) => {
      if (prev.includes(model)) return prev.filter((m) => m !== model);
      return visible.length > 1 ? [...prev, model] : prev;
    });
  const source = history.data?.metadata.source;
  const imputed = history.data?.metadata.imputed;

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ alignItems: { md: "center" }, justifyContent: "space-between" }}
      >
        <SeriesLegend
          models={MODEL_KEYS}
          visible={visible}
          onToggle={toggle}
          disabled={MODEL_KEYS.filter((m) => !models.includes(m))}
          roles={roles}
        />
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={range}
            aria-label="History range"
            onChange={(_, value) => value !== null && setRange(value)}
            disabled={history.status !== "ready"}
          >
            <ToggleButton value="all">Since {observations[0]?.year ?? "start"}</ToggleButton>
            <ToggleButton value="recent">Last {RECENT_YEARS} years</ToggleButton>
          </ToggleButtonGroup>
          <FormControlLabel
            control={<Switch checked={showIntervals} onChange={(e) => setShowIntervals(e.target.checked)} />}
            label="Show intervals"
          />
        </Stack>
      </Stack>

      {history.status === "loading" && (
        <Typography variant="caption" role="status">
          Loading observed history…
        </Typography>
      )}
      {history.status === "error" && (
        <Alert
          severity="info"
          variant="outlined"
          action={
            <Button color="inherit" size="small" onClick={history.retry}>
              Retry
            </Button>
          }
        >
          Observed history is unavailable ({history.error}) — showing forecasts only.
        </Alert>
      )}

      <HistoryForecastChart
        rows={rows}
        models={visible}
        bandModels={showIntervals ? visible : []}
        roles={roles}
        unit={unit}
        lastObservedYear={lastYear}
        exploratoryFrom={exploratoryFrom}
      />

      {observations.length > 0 && (
        <Box>
          <Button
            size="small"
            onClick={() => setShowTable((open) => !open)}
            aria-expanded={showTable}
            aria-controls="observed-data-table"
          >
            {showTable ? "Hide observed data" : "Show observed data"}
          </Button>
          <Collapse in={showTable} unmountOnExit>
            <TableContainer
              id="observed-data-table"
              sx={{ mt: 1, maxHeight: 360, border: 1, borderColor: "divider", borderRadius: 1.5 }}
            >
              <Table stickyHeader size="small" aria-label="Observed electricity generation by year">
                <TableHead>
                  <TableRow>
                    <TableCell>Year</TableCell>
                    <TableCell align="right">Observed ({unit})</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {observations.map((point) => (
                    <TableRow key={point.year} hover>
                      <TableCell component="th" scope="row" sx={{ fontWeight: 600 }}>
                        {point.year}
                      </TableCell>
                      <TableCell align="right" className="tabular-nums">
                        {formatValue(point.value)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Collapse>
          {source && (
            <Typography variant="caption" component="p" sx={{ mt: 1 }}>
              Observed values: {source}, as validated by the API
              {imputed === false ? " (every year is an observation; nothing interpolated)" : ""}.
            </Typography>
          )}
        </Box>
      )}
    </Stack>
  );
}
