import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import ModelLabel from "../common/ModelLabel";
import { formatShare } from "../../utils/format";
import { COVERAGE_RANGES, modelRoles } from "../../utils/forecastTransforms";

const RANGE_LABELS = { "1-3": "1–3 years", "4-5": "4–5 years", "6-10": "6–10 years", all: "All (1–10)" };
// Coverage this far below the nominal level is flagged.
const SHORTFALL = 0.05;

/**
 * Backtested interval coverage per model and horizon range
 * (`metadata.intervals[model].backtestCoverage`).
 */
export default function CoverageTable({ metadata, models }) {
  const shown = models.filter((m) => metadata.intervals[m]?.backtestCoverage.length);
  if (!shown.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        The API returned no interval coverage evidence for the available models.
      </Typography>
    );
  }
  return (
    <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1.5 }}>
      <Table size="small" aria-label="Backtested interval coverage by model and horizon" sx={{ minWidth: 560 }}>
        <TableHead>
          <TableRow>
            <TableCell>Model</TableCell>
            {COVERAGE_RANGES.map((range) => (
              <TableCell key={range} align="right">
                {RANGE_LABELS[range]}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {shown.map((model) => {
            const info = metadata.intervals[model];
            return (
              <TableRow key={model} hover>
                <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>
                  <ModelLabel model={model} roles={modelRoles(metadata, model)} />
                </TableCell>
                {COVERAGE_RANGES.map((range) => {
                  const stat = info.backtestCoverage.find((item) => item.range === range);
                  const low =
                    stat && info.nominalCoverage !== null && stat.coverage < info.nominalCoverage - SHORTFALL;
                  return (
                    <TableCell key={range} align="right">
                      <Typography
                        variant="body2"
                        className="tabular-nums"
                        sx={{ fontWeight: 600, color: low ? "warning.dark" : "text.primary" }}
                      >
                        {formatShare(stat?.coverage)}
                        {low ? " · below target" : ""}
                      </Typography>
                      {stat && (
                        <Typography variant="caption" component="span" className="tabular-nums">
                          n = {stat.n}
                        </Typography>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
