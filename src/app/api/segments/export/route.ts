import { evaluateCriteria, getSegment } from "@/lib/data";
import { csvCell } from "@/lib/pipeline/csv";
import { EXPORT_COLUMNS, exportRows } from "@/lib/segments/engine";

export const dynamic = "force-dynamic";

/** CSV of the CURRENT eligible audience: re-evaluated at download time, consent
 * enforced server-side, minimum columns only, formula-injection safe. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("segment");
  const encoded = url.searchParams.get("criteria");
  let raw: unknown;
  let name = "segment";
  try {
    if (id) {
      const seg = await getSegment(id);
      if (!seg) return new Response("Segment not found", { status: 404 });
      raw = seg.criteria_json;
      name = seg.slug ?? seg.name;
    } else if (encoded) {
      raw = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    } else return new Response("Missing segment or criteria", { status: 400 });
    const { criteria, result, cfg } = await evaluateCriteria(raw);
    const header = EXPORT_COLUMNS[criteria.channel];
    const lines = [header.join(","), ...exportRows(result.eligible, criteria.channel).map((r) => r.map(csvCell).join(","))];
    const file = `orbit_${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}_${cfg.reference_date}.csv`;
    return new Response(lines.join("\n") + "\n", {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${file}"`,
        "x-orbit-row-count": String(result.eligible.length),
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response("Invalid criteria or database unavailable", { status: 400 });
  }
}
