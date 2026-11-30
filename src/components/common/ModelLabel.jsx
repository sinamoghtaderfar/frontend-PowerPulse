import { Box, Chip, Stack } from "@mui/material";
import ModelDot from "./ModelDot";
import { getModelDisplayName } from "../../constants/models";

/**
 * Tags for the roles the API assigns: `benchmark_model` (the reference
 * forecast) and `recommended_model` (the API's evidence-based rule).
 */
export function RoleTags({ roles, size = "small" }) {
  if (!roles?.benchmark && !roles?.recommended) return null;
  const sx = { height: size === "small" ? 20 : 24, fontSize: "0.6875rem", fontWeight: 600 };
  return (
    <Stack direction="row" spacing={0.5} component="span" sx={{ display: "inline-flex", flexWrap: "wrap" }}>
      {roles.benchmark && <Chip component="span" label="Benchmark" size="small" variant="outlined" sx={sx} />}
      {roles.recommended && (
        <Chip
          component="span"
          label="Recommended"
          size="small"
          color="success"
          variant="outlined"
          sx={sx}
        />
      )}
    </Stack>
  );
}

/** Model colour dot, name and role tags. */
export default function ModelLabel({ model, roles, dotSize = 10 }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
      <ModelDot model={model} size={dotSize} />
      <Box component="span" sx={{ fontWeight: 600 }}>
        {getModelDisplayName(model)}
      </Box>
      <RoleTags roles={roles} />
    </Box>
  );
}
