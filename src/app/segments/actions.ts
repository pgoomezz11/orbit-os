"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { evaluateCriteria } from "@/lib/data";
import { CriteriaSchema } from "@/lib/segments/definitions";

export interface PreviewResult {
  ok: boolean; error?: string;
  eligible: number; matched: number; noConsent: number; noAddress: number; suppressed: number;
  preview: { contact_id: string; display_name: string | null; lifecycle_stage: string; total_spend: number; purchase_count: number }[];
}

export async function previewSegment(raw: unknown): Promise<PreviewResult> {
  try {
    const { result } = await evaluateCriteria(raw);
    return {
      ok: true, eligible: result.eligible.length, matched: result.matchedBeforeConsent,
      noConsent: result.excludedNoConsent, noAddress: result.excludedNoAddress, suppressed: result.excludedSuppressed,
      preview: result.eligible.slice(0, 8).map((p) => ({ contact_id: p.contact_id, display_name: p.display_name, lifecycle_stage: p.lifecycle_stage, total_spend: p.total_spend, purchase_count: p.purchase_count })),
    };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? "Invalid criteria" : "Database unavailable", eligible: 0, matched: 0, noConsent: 0, noAddress: 0, suppressed: 0, preview: [] };
  }
}

const SaveSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).default(""),
  criteria: CriteriaSchema,
});

/** Demo workspace writes: only user segments (is_system = false) can be created,
 * edited or deleted. System segments and all customer data are read-only. */
export async function saveSegment(raw: unknown): Promise<{ ok: boolean; id?: string; error?: string }> {
  const parsed = SaveSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Please give the segment a name (2–80 characters) and valid criteria." };
  const { id, name, description, criteria } = parsed.data;
  try {
    if (id) {
      const rows = await sql<{ segment_id: string }>(
        `update segment set name=$2, description=$3, criteria_json=$4, channel=$5, updated_at=now() where segment_id=$1 and is_system=false returning segment_id`,
        [id, name, description, JSON.stringify(criteria), criteria.channel]);
      if (!rows.length) return { ok: false, error: "System segments are read-only. Use “Save as new”." };
      revalidatePath("/segments");
      return { ok: true, id };
    }
    const count = (await sql<{ n: number }>("select count(*)::int n from segment where is_system = false"))[0].n;
    if (count >= 100) return { ok: false, error: "The demo workspace holds at most 100 custom segments." };
    const rows = await sql<{ segment_id: string }>(
      `insert into segment (name, description, criteria_json, channel, is_system) values ($1,$2,$3,$4,false) returning segment_id`,
      [name, description, JSON.stringify(criteria), criteria.channel]);
    revalidatePath("/segments");
    return { ok: true, id: rows[0].segment_id };
  } catch {
    return { ok: false, error: "Could not save — database unavailable." };
  }
}

export async function deleteSegment(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid id" };
  const rows = await sql("delete from segment where segment_id = $1 and is_system = false returning segment_id", [id]);
  revalidatePath("/segments");
  return rows.length ? { ok: true } : { ok: false, error: "System segments cannot be deleted." };
}
