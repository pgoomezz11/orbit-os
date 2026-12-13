import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the Data Quality page shows the SQL file it is computed from
  outputFileTracingIncludes: { "/data-quality": ["./supabase/schema.sql"] },
  poweredByHeader: false,
};

export default nextConfig;
