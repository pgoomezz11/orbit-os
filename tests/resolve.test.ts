import { describe, expect, it } from "vitest";
import { prepare, type Prepared } from "@/lib/pipeline/prepare";
import { resolve, type ExistingState } from "@/lib/pipeline/resolve";

let n = 0;
const ids = () => `c${String(++n).padStart(3, "0")}`;
const empty = (): ExistingState => ({ links: new Map(), contacts: [], identifiers: [] });
const aca = (id: string, o: Partial<Record<string, string>>): Prepared => prepare("academy", {
  academy_record_id: id, full_name: "Lucía Gil", email: "", phone: "", city: "Madrid", record_type: "purchase",
  course_name: "AI Fundamentals", course_category: "AI", registration_date: "01/02/2026", purchase_date: "02/02/2026",
  amount_eur: "49", consent_email: "yes", consent_date: "01/02/2026", ...o,
});
const con = (id: string, o: Partial<Record<string, string>>): Prepared => prepare("connect", {
  event_registration_id: id, attendee_name: "Lucía Gil", mobile: "", city: "Madrid", event_name: "Founder Meetup",
  event_category: "Meetup", event_date: "2026-03-01", attendance_status: "attended", ticket_price_eur: "19", consent_sms: "Y", consent_date: "2026-03-01", ...o,
});
const too = (id: string, o: Partial<Record<string, string>>): Prepared => prepare("tools", {
  billing_record_id: id, customer_email: "", product_name: "ORBIT Workspace", subscription_id: "SUB-1",
  billing_date: "2026-04-01T10:00:00Z", billing_status: "paid", amount_eur: "12.00", subscription_status: "active", ...o,
});

describe("identity resolution", () => {
  it("pass 1 + 2: joins three sources into one contact via email and phone", () => {
    const rows = [
      aca("A1", { email: "Lucia.Gil@example.com ", phone: "07700 900111" }),
      con("C1", { mobile: "+44 7700 900111", attendee_name: "LUCIA GIL" }),
      too("T1", { customer_email: "lucia.gil@EXAMPLE.com" }),
    ];
    const r = resolve(rows, empty(), ids);
    expect(new Set(r.links.map((l) => l.contactId)).size).toBe(1);
    expect(r.links.find((l) => l.rowId === "C1")!.method).toBe("phone_exact");
    expect(r.links.find((l) => l.rowId === "T1")!.method).toBe("email_exact");
    expect(r.stats.pass5_new_contacts).toBe(1);
  });

  it("pass 3: same phone + same name + different emails merges, with an audit trail", () => {
    const rows = [
      aca("A1", { email: "lucia@example.com", phone: "07700 900222", purchase_date: "01/01/2026" }),
      aca("A2", { email: "lucia.work@example.org", phone: "+447700900222", full_name: "LUCÍA  GIL", purchase_date: "05/01/2026" }),
    ];
    const r = resolve(rows, empty(), ids);
    expect(r.merges).toHaveLength(1);
    const active = r.contacts.filter((c) => c.status === "active");
    expect(active).toHaveLength(1);
    expect(active[0].emails.sort()).toEqual(["lucia.work@example.org", "lucia@example.com"]);
    const l2 = r.links.find((l) => l.rowId === "A2")!;
    expect([l2.method, l2.confidence, l2.status]).toEqual(["phone_conflict", "medium", "merged_flagged"]);
    const merged = r.contacts.find((c) => c.status === "merged")!;
    expect(merged.mergedInto).toBe(active[0].id);
  });

  it("pass 3: same phone but different names is escalated, never merged", () => {
    const rows = [
      aca("A1", { email: "ana@example.com", phone: "07700 900333", full_name: "Ana Ruiz" }),
      aca("A2", { email: "pedro@example.com", phone: "07700 900333", full_name: "Pedro Ruiz" }),
      con("C1", { mobile: "07700 900333", attendee_name: "Ruiz" }),
    ];
    const r = resolve(rows, empty(), ids);
    expect(r.merges).toHaveLength(0);
    expect(r.reviews.map((x) => x.reason).sort()).toEqual(["phone_matches_multiple_contacts", "shared_phone_different_names"]);
    expect(r.links.find((l) => l.rowId === "C1")).toBeUndefined(); // cannot be attributed
  });

  it("pass 4: same name and city without a shared identifier goes to review, not merged", () => {
    const rows = [
      aca("A1", { email: "javier1@example.com", full_name: "Javier García" }),
      aca("A2", { email: "javier2@example.net", full_name: "JAVIER GARCIA" }),
    ];
    const r = resolve(rows, empty(), ids);
    expect(r.contacts.filter((c) => c.status === "active")).toHaveLength(2);
    expect(r.reviews).toHaveLength(1);
    expect(r.reviews[0].reason).toBe("same_name_city");
    expect(r.links.every((l) => l.status === "pending_review" && l.pass === 4)).toBe(true);
  });

  it("exact duplicate rows link to the same contact and produce no second interaction", () => {
    const a = aca("A1", { email: "dup@example.com" });
    const b = aca("A2", { email: "dup@example.com" });
    const r = resolve([a, b], empty(), ids);
    expect(r.links.find((l) => l.rowId === "A2")!.status).toBe("duplicate");
    expect(r.rowContact.has("academy:A2")).toBe(false);
  });

  it("a row with no usable identifier is left unresolved and counted", () => {
    const r = resolve([too("T1", { customer_email: "not-an-email" })], empty(), ids);
    expect(r.links).toHaveLength(0);
    expect(r.stats.unresolved_rows).toBe(1);
    expect(r.reviews[0].reason).toBe("no_usable_identifier");
  });

  it("is idempotent: already linked rows are never reconsidered", () => {
    const rows = [aca("A1", { email: "x@example.com", phone: "07700 900444" }), con("C1", { mobile: "07700 900444" })];
    const first = resolve(rows, empty(), ids);
    const existing: ExistingState = {
      links: new Map(first.links.map((l) => [l.key, l.contactId])),
      contacts: first.contacts.map((c) => ({ contact_id: c.id, name_key: c.nameKey, city_key: c.cityKey, display_name: null, city: null, seed_key: c.seedKey })),
      identifiers: first.identifiers.map((i) => ({ contact_id: i.contactId, kind: i.kind, value: i.value })),
    };
    const second = resolve(rows, existing, ids);
    expect(second.links).toHaveLength(0);
    expect(second.contacts.filter((c) => c.isNew)).toHaveLength(0);
    // a new row for the same person attaches to the existing contact
    const third = resolve([...rows, too("T9", { customer_email: "X@example.com" })], existing, ids);
    expect(third.links).toHaveLength(1);
    expect(third.links[0].contactId).toBe(first.links[0].contactId);
  });

  it("failed billing is neither revenue nor engagement", () => {
    const p = too("T1", { customer_email: "a@example.com", billing_status: "failed", amount_eur: "0.00" });
    expect(p.interaction!.is_purchase).toBe(false);
    expect(p.interaction!.is_meaningful).toBe(false);
  });
});
