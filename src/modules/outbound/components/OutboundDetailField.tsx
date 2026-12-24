import type { ReactNode } from "react";
import { Box, Grid } from "@/shared/ui";

export function OutboundDetailField({
  label,
  value,
  size,
}: {
  label: ReactNode;
  value: ReactNode;
  size?: { xs?: number; sm?: number };
}) {
  return (
    <Grid
      className="hn-outbound-detail__field"
      size={size ?? { xs: 12, sm: 6 }}
    >
      <Box
        sx={{
          typography: "caption",
          color: "text.secondary",
          display: "block",
        }}
      >
        {label}
      </Box>
      <Box sx={{ typography: "body2" }}>{value}</Box>
    </Grid>
  );
}
