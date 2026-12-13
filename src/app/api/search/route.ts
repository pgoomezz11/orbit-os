import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ results: [] });
  const digits = q.replace(/\D/g, "");
  try {
    const results = await sql(`
      select p.contact_id, p.display_name, p.email_norm, p.lifecycle_stage from v_contact_profile p
      where p.display_name ilike $1 or p.email_norm ilike $1 or p.contact_id::text ilike $2
         or ($3 <> '' and length($3) >= 4 and p.phone_norm like '%' || $3 || '%')
         or replace(lower(p.contact_id::text),'-','') like lower($4)
      order by p.total_spend desc limit 8`,
      [`%${q}%`, `${q.replace(/^orb-/i, "")}%`, digits, `${q.replace(/^orb-/i, "").replace(/-/g, "")}%`]);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [], error: "Database unavailable" }, { status: 503 });
  }
}
