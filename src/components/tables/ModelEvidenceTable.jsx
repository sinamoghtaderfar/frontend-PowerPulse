import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { FORECAST_UNIT, getModelDisplayName } from "../../constants/models";
import { formatRatio, formatValue } from "../../utils/format";

const signed = (value) => (Number.isFinite(value) ? `${value > 0 ? "+" : ""}${formatValue(value)}` : "—");

/** One model's backtest MAE, bias and error relative to the benchmark per horizon. */
export default function ModelEvidenceTable({ model, evidence, isBenchmark, unit = FORECAST_UNIT }) {
  const name = getModelDisplayName(model);
  if (!evidence) {
    return (
      <Typography variant="body2" color="text.secondary">
        The API returned no backtest evidence for {name}.
      </Typography>
    );
  }
  return (
    <>
      <TableContainer sx={{ maxHeight: 440, border: 1, borderColor: "divider", borderRadius: 1.5 }}>
        <Table stickyHeader size="small" aria-label={`${name} backtest error by horizon`}>
          <TableHead>
            <TableRow>
              <TableCell>Years ahead</TableCell>
              <TableCell align="right">Forecasts (n)</TableCell>
              <TableCell align="right">MAE ({unit})</TableCell>
              <TableCell align="right">Bias ({unit})</TableCell>
              {!isBenchmark && <TableCell align="right">vs. benchmark</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {evidence.byHorizon.map((row) => (
              <TableRow key={row.horizon} hover>
                <TableCell component="th" scope="row" sx={{ fontWeight: 600 }}>
                  {row.horizon}
                </TableCell>
                <TableCell align="right" className="tabular-nums">
                  {row.n}
                </TableCell>
                <TableCell align="right" className="tabular-nums">
                  {formatValue(row.mae)}
                </TableCell>
                <TableCell align="right" className="tabular-nums">
                  {signed(row.bias)}
                </TableCell>
                {!isBenchmark && (
                  <TableCell align="right" className="tabular-nums">
                    {formatRatio(row.relativeMae)}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" component="p" sx={{ mt: 1.5 }}>
        Out-of-sample forecasts
        {Number.isInteger(evidence.firstOrigin) ? ` made from each year since ${evidence.firstOrigin}` : ""}. Bias =
        mean forecast − actual (positive: too high).
        {!isBenchmark && " ×1.25 = 25 % higher error than the benchmark on the same forecasts."}
      </Typography>
    </>
  );
}
