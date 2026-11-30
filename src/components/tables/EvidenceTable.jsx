import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import ModelLabel from "../common/ModelLabel";
import { FORECAST_UNIT } from "../../constants/models";
import { describeRelativeError, formatRatio, formatValue } from "../../utils/format";
import { modelRoles } from "../../utils/forecastTransforms";

const EVIDENCE_HORIZONS = [1, 3, 5, 10];

const at = (evidence, h) => evidence?.byHorizon.find((row) => row.horizon === h) ?? null;

/**
 * Out-of-sample backtest accuracy reported by the API (`metadata.evidence`):
 * MAE per horizon and MAE relative to the benchmark on the same forecasts.
 */
export default function EvidenceTable({ metadata, models, unit = FORECAST_UNIT, horizons = EVIDENCE_HORIZONS }) {
  const shown = models.filter((m) => metadata.evidence[m]);
  if (!shown.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        The API returned no backtest evidence for the available models.
      </Typography>
    );
  }
  const reference = metadata.evidence[metadata.benchmarkModel] ?? metadata.evidence[shown[0]];
  const firstOrigin = shown.map((m) => metadata.evidence[m].firstOrigin).find(Number.isInteger);

  return (
    <>
      <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1.5 }}>
        <Table size="small" aria-label="Backtest error by model and horizon" sx={{ minWidth: 640 }}>
          <TableHead>
            <TableRow>
              <TableCell>Model</TableCell>
              {horizons.map((h) => {
                const n = at(reference, h)?.n;
                return (
                  <TableCell key={h} align="right">
                    {h} {h === 1 ? "year" : "years"} ahead
                    {n ? (
                      <Typography variant="caption" component="span" sx={{ display: "block" }}>
                        n = {n}
                      </Typography>
                    ) : null}
                  </TableCell>
                );
              })}
              <TableCell align="right">Mean vs. benchmark (1–10 years)</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((model) => {
              const evidence = metadata.evidence[model];
              const roles = modelRoles(metadata, model);
              const relative = describeRelativeError(evidence.meanRelativeMae);
              return (
                <TableRow key={model} hover>
                  <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>
                    <ModelLabel model={model} roles={roles} />
                  </TableCell>
                  {horizons.map((h) => {
                    const row = at(evidence, h);
                    return (
                      <TableCell key={h} align="right">
                        <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                          {formatValue(row?.mae)}
                        </Typography>
                        {!roles.benchmark && row?.relativeMae != null && (
                          <Typography variant="caption" component="span" className="tabular-nums">
                            {formatRatio(row.relativeMae)}
                          </Typography>
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {roles.benchmark ? "Reference" : relative ? `${relative} error` : "—"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" component="p" sx={{ mt: 1.5 }}>
        Mean absolute error ({unit}) of out-of-sample, recursive forecasts made
        {Number.isInteger(firstOrigin) ? ` from each year since ${firstOrigin}` : ""} with only the data available at that
        time, as reported by the API. ×1.25 means a 25 % higher error than the benchmark on the same forecasts. These
        are averages over few, overlapping forecast origins (n), not tests of statistical significance.
      </Typography>
    </>
  );
}
