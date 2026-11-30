import { Box, Typography } from "@mui/material";
import { visuallyHidden } from "../../utils/a11y";
import { palette } from "../../theme/tokens";

/**
 * Accessible figure wrapper: visible caption plus a screen-reader summary.
 * The chart itself is exposed as a labelled image (see `chartA11yProps`) that
 * keyboard users can focus to step through the tooltip with the arrow keys.
 */
export default function ChartFigure({ label, summary, caption, height, children }) {
  return (
    <Box component="figure" role="figure" aria-label={label} sx={{ m: 0 }}>
      <Box
        sx={{
          width: "100%",
          height,
          minWidth: 0,
          "& .recharts-surface:focus": { outline: "none" },
          "& .recharts-surface:focus-visible": {
            outline: `2px solid ${palette.primary}`,
            outlineOffset: 2,
            borderRadius: 1,
          },
        }}
      >
        {children}
      </Box>
      <Box component="figcaption">
        {summary && <Box sx={visuallyHidden}>{summary}</Box>}
        {caption && (
          <Typography variant="caption" component="p" sx={{ mt: 1.5 }}>
            {caption}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
