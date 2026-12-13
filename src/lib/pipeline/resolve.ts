/**
 * Identity resolution — deterministic, five passes, strongest signal first.
 *
 *  Pass 1  exact normalised email            high    resolve automatically
 *  Pass 2  no email, exact normalised phone  high    resolve automatically
 *  Pass 3  same phone, different emails      medium  merge + flag + audit, only if names agree;
 *                                                    otherwise escalate to review
 *  Pass 4  same name + city, nothing shared  low     review queue, NEVER merged
 *  Pass 5  nothing matched                   —       new contact, counted
 *
 * Pure function: takes the prepared rows plus what the database already
 * knows, and returns every decision to write. Rows already linked in an
 * earlier run are never reconsidered, which makes the import idempotent.
 */
import { SOURCE_ORDER, type Prepared, type SourceName } from "./prepare";

export type MatchMethod = "email_exact" | "phone_exact" | "phone_conflict" | "new_contact" | "exact_duplicate";
export type ResolutionStatus = "resolved" | "merged_flagged" | "pending_review" | "duplicate";

export interface LinkDecision {
  key: string;
  source: SourceName;
  rowId: string;
  contactId: string;
  pass: 1 | 2 | 3 | 4 | 5;
  method: MatchMethod;
  score: number;
  confidence: "high" | "medium" | "low";
  status: ResolutionStatus;
  evidence: Record<string, unknown>;
}

export interface ReviewDecision {
  reason: "same_name_city" | "shared_phone_different_names" | "phone_matches_multiple_contacts" | "no_usable_identifier";
  source: SourceName;
  rowId: string;
  contactId: string | null;
  candidateId: string | null;
  evidence: Record<string, unknown>;
}

export interface MergeDecision { survivorId: string; mergedId: string; pass: 3; reason: string; evidence: Record<string, unknown> }

export interface ContactState {
  id: string;
  isNew: boolean;
  order: number;
  status: "active" | "merged";
  mergedInto: string | null;
  nameKey: string | null;
  cityKey: string | null;
  nameVariants: string[];
  cityVariants: string[];
  emails: string[];
  phones: string[];
  seedKey: string | null;
  touched: boolean;
}

export interface ExistingState {
  links: Map<string, string>; // row key -> contact id (already linked in DB)
  contacts: { contact_id: string; name_key: string | null; city_key: string | null; display_name: string | null; city: string | null; seed_key: string | null }[];
  identifiers: { contact_id: string; kind: "email" | "phone"; value: string }[];
}

export interface ResolutionResult {
  contacts: ContactState[]; // new or touched contacts
  identifiers: { contactId: string; kind: "email" | "phone"; value: string; source: SourceName }[];
  links: LinkDecision[];
  reviews: ReviewDecision[];
  merges: MergeDecision[];
  rowContact: Map<string, string>; // final contact for every newly linked, non-duplicate row
  stats: ResolutionStats;
}

export interface ResolutionStats {
  rows_considered: number;
  already_linked: number;
  pass1_email_exact: number;
  pass2_phone_exact: number;
  pass3_phone_conflict: number;
  pass3_merges: number;
  pass4_queued_rows: number;
  pass4_review_pairs: number;
  pass5_new_contacts: number;
  exact_duplicates: number;
  unresolved_rows: number;
}

const rowOrder = (a: Prepared, b: Prepared) =>
  (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
  SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) ||
  a.rowId.localeCompare(b.rowId);

export function resolve(rows: Prepared[], existing: ExistingState, newId: () => string = () => crypto.randomUUID()): ResolutionResult {
  const ordered = [...rows].sort(rowOrder);
  const contacts = new Map<string, ContactState>();
  const emailIdx = new Map<string, string>();
  const phoneIdx = new Map<string, Set<string>>();
  let order = 0;

  for (const c of existing.contacts) {
    contacts.set(c.contact_id, {
      id: c.contact_id, isNew: false, order: order++, status: "active", mergedInto: null,
      nameKey: c.name_key, cityKey: c.city_key,
      nameVariants: c.display_name ? [c.display_name] : [], cityVariants: c.city ? [c.city] : [],
      emails: [], phones: [], seedKey: c.seed_key, touched: false,
    });
  }
  for (const i of existing.identifiers) {
    const c = contacts.get(i.contact_id);
    if (!c) continue;
    if (i.kind === "email") { c.emails.push(i.value); emailIdx.set(i.value, c.id); }
    else { c.phones.push(i.value); (phoneIdx.get(i.value) ?? phoneIdx.set(i.value, new Set()).get(i.value)!).add(c.id); }
  }

  const identifiers: ResolutionResult["identifiers"] = [];
  const links = new Map<string, LinkDecision>();
  const reviews: ReviewDecision[] = [];
  const merges: MergeDecision[] = [];
  const conflictPhones = new Set<string>();
  const unresolved = new Set<string>();

  const activeOwners = (phone: string) =>
    [...(phoneIdx.get(phone) ?? [])].filter((id) => contacts.get(id)!.status === "active");

  function addPhone(c: ContactState, phone: string, source: SourceName) {
    if (c.phones.includes(phone)) return;
    if (activeOwners(phone).some((o) => o !== c.id)) conflictPhones.add(phone);
    c.phones.push(phone);
    (phoneIdx.get(phone) ?? phoneIdx.set(phone, new Set()).get(phone)!).add(c.id);
    identifiers.push({ contactId: c.id, kind: "phone", value: phone, source });
  }
  function addEmail(c: ContactState, email: string, source: SourceName) {
    if (c.emails.includes(email)) return;
    c.emails.push(email);
    emailIdx.set(email, c.id);
    identifiers.push({ contactId: c.id, kind: "email", value: email, source });
  }
  function absorb(c: ContactState, r: Prepared) {
    c.touched = true;
    if (r.nameRaw && r.nameKey) { c.nameVariants.push(r.nameRaw); c.nameKey ??= r.nameKey; }
    if (r.cityDisplay && r.cityKey) { c.cityVariants.push(r.cityDisplay); c.cityKey ??= r.cityKey; }
    if (r.email) addEmail(c, r.email, r.source);
    if (r.phone) addPhone(c, r.phone, r.source);
  }
  function link(r: Prepared, c: ContactState, pass: LinkDecision["pass"], method: MatchMethod, score: number,
    confidence: LinkDecision["confidence"], status: ResolutionStatus, evidence: Record<string, unknown>) {
    links.set(r.key, { key: r.key, source: r.source, rowId: r.rowId, contactId: c.id, pass, method, score, confidence, status, evidence });
  }
  function createContact(r: Prepared): ContactState {
    const c: ContactState = {
      id: newId(), isNew: true, order: order++, status: "active", mergedInto: null,
      nameKey: null, cityKey: null, nameVariants: [], cityVariants: [], emails: [], phones: [], seedKey: r.key, touched: true,
    };
    contacts.set(c.id, c);
    absorb(c, r);
    link(r, c, 5, "new_contact", 1, "high", "resolved", { rule: "No existing contact shares this row's email or phone" });
    return c;
  }

  // ---- exact duplicates: identical content in the same source --------------
  const primaryByFp = new Map<string, Prepared>();
  const duplicates: { dup: Prepared; primary: Prepared }[] = [];
  const work: Prepared[] = [];
  for (const r of ordered) {
    const primary = primaryByFp.get(r.fingerprint);
    if (!primary) primaryByFp.set(r.fingerprint, r);
    if (existing.links.has(r.key)) continue;
    if (primary) duplicates.push({ dup: r, primary });
    else work.push(r);
  }

  // ---- pass 1: exact email ---------------------------------------------------
  for (const r of work) {
    if (!r.email) continue;
    const ownerId = emailIdx.get(r.email);
    if (ownerId) {
      const c = contacts.get(ownerId)!;
      absorb(c, r);
      link(r, c, 1, "email_exact", 1, "high", "resolved", { matched_on: "email", value: r.email });
    } else {
      createContact(r);
    }
  }

  // ---- pass 2: no email, exact phone -----------------------------------------
  const deferred = new Map<string, Prepared[]>();
  const remaining: Prepared[] = [];
  for (const r of work) {
    if (r.email) continue;
    if (!r.phone) { remaining.push(r); continue; }
    const owners = activeOwners(r.phone);
    if (owners.length === 1) {
      const c = contacts.get(owners[0])!;
      absorb(c, r);
      link(r, c, 2, "phone_exact", 0.95, "high", "resolved", { matched_on: "phone", value: r.phone });
    } else if (owners.length > 1) {
      (deferred.get(r.phone) ?? deferred.set(r.phone, []).get(r.phone)!).push(r);
      conflictPhones.add(r.phone);
    } else {
      remaining.push(r);
    }
  }

  // ---- pass 3: one phone, several email-based contacts -----------------------
  function merge(survivor: ContactState, loser: ContactState, phone: string) {
    loser.status = "merged";
    loser.mergedInto = survivor.id;
    loser.touched = true;
    survivor.touched = true;
    const evidence = {
      shared_phone: phone,
      surviving_emails: [...survivor.emails],
      merged_emails: [...loser.emails],
      name_key: survivor.nameKey,
    };
    for (const e of loser.emails) { emailIdx.set(e, survivor.id); if (!survivor.emails.includes(e)) survivor.emails.push(e); }
    for (const p of loser.phones) {
      phoneIdx.get(p)?.delete(loser.id);
      (phoneIdx.get(p) ?? phoneIdx.set(p, new Set()).get(p)!).add(survivor.id);
      if (!survivor.phones.includes(p)) survivor.phones.push(p);
    }
    survivor.nameVariants.push(...loser.nameVariants);
    survivor.cityVariants.push(...loser.cityVariants);
    for (const l of links.values()) {
      if (l.contactId !== loser.id) continue;
      l.contactId = survivor.id;
      if (l.key === loser.seedKey) {
        Object.assign(l, { pass: 3, method: "phone_conflict", score: 0.75, confidence: "medium", status: "merged_flagged",
          evidence: { rule: "Same phone as an existing contact, different email, same name", ...evidence } });
      }
    }
    merges.push({ survivorId: survivor.id, mergedId: loser.id, pass: 3, reason: "Same normalised phone and name, different emails", evidence });
  }

  for (const phone of [...conflictPhones].sort()) {
    const owners = activeOwners(phone).map((id) => contacts.get(id)!).sort((a, b) => a.order - b.order);
    if (owners.length > 1) {
      const names = new Set(owners.map((o) => o.nameKey).filter(Boolean));
      if (names.size <= 1) {
        for (const loser of owners.slice(1)) merge(owners[0], loser, phone);
      } else {
        // contradictory evidence: same phone, different people's names -> escalate, never merge
        for (let i = 1; i < owners.length; i++) {
          const later = owners[i];
          if (!later.isNew && !owners[0].isNew) continue; // already reviewed in an earlier run
          const [src, rowId] = (later.seedKey ?? "academy:?").split(":") as [SourceName, string];
          reviews.push({
            reason: "shared_phone_different_names", source: src, rowId, contactId: later.id, candidateId: owners[0].id,
            evidence: { shared_phone: phone, names: owners.map((o) => o.nameKey) },
          });
          for (const o of [owners[0], later]) {
            const l = o.seedKey ? links.get(o.seedKey) : undefined;
            if (l) Object.assign(l, { pass: 3, status: "pending_review", confidence: "low", evidence: { rule: "Shares a phone with a contact of a different name. Not merged; queued for review.", shared_phone: phone } });
          }
        }
      }
    }
    for (const r of deferred.get(phone) ?? []) {
      const now = activeOwners(phone);
      if (now.length === 1) {
        const c = contacts.get(now[0])!;
        absorb(c, r);
        link(r, c, 3, "phone_conflict", 0.75, "medium", "merged_flagged", { matched_on: "phone", value: phone, note: "Phone belonged to several contacts until they were merged" });
      } else {
        unresolved.add(r.key);
        reviews.push({ reason: "phone_matches_multiple_contacts", source: r.source, rowId: r.rowId, contactId: null, candidateId: null,
          evidence: { phone, candidate_contacts: now } });
      }
    }
  }

  // ---- pass 4 / 5: everything still unmatched --------------------------------
  for (const r of remaining) {
    if (r.phone) {
      const owners = activeOwners(r.phone);
      if (owners.length === 1) {
        const c = contacts.get(owners[0])!;
        absorb(c, r);
        link(r, c, 2, "phone_exact", 0.95, "high", "resolved", { matched_on: "phone", value: r.phone });
        continue;
      }
      if (owners.length > 1) {
        unresolved.add(r.key);
        reviews.push({ reason: "phone_matches_multiple_contacts", source: r.source, rowId: r.rowId, contactId: null, candidateId: null, evidence: { phone: r.phone, candidate_contacts: owners } });
        continue;
      }
      createContact(r);
    } else if (r.nameKey) {
      createContact(r); // a name alone is never used to attach a row to someone else
    } else {
      unresolved.add(r.key);
      reviews.push({ reason: "no_usable_identifier", source: r.source, rowId: r.rowId, contactId: null, candidateId: null,
        evidence: { issues: r.issues.map((i) => `${i.field}:${i.issue}`) } });
    }
  }

  // Pass 4 check: new contacts that share name + city with another contact but no identifier
  const pairSeen = new Set<string>();
  const byNameCity = new Map<string, ContactState[]>();
  for (const c of contacts.values()) {
    if (c.status !== "active" || !c.nameKey || !c.cityKey) continue;
    const k = `${c.nameKey}|${c.cityKey}`;
    (byNameCity.get(k) ?? byNameCity.set(k, []).get(k)!).push(c);
  }
  for (const group of byNameCity.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.order - b.order);
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i], group[j]];
        if (!a.isNew && !b.isNew) continue;
        const shared = a.emails.some((e) => b.emails.includes(e)) || a.phones.some((p) => b.phones.includes(p));
        if (shared) continue;
        const pk = `${a.id}|${b.id}`;
        if (pairSeen.has(pk)) continue;
        pairSeen.add(pk);
        const [src, rowId] = (b.seedKey ?? "academy:?").split(":") as [SourceName, string];
        reviews.push({ reason: "same_name_city", source: src, rowId, contactId: b.id, candidateId: a.id,
          evidence: { name_key: a.nameKey, city_key: a.cityKey, emails: [a.emails, b.emails], phones: [a.phones, b.phones] } });
        for (const c of [a, b]) {
          const l = c.seedKey ? links.get(c.seedKey) : undefined;
          if (l && l.method === "new_contact") Object.assign(l, { pass: 4, confidence: "low", status: "pending_review",
            evidence: { rule: "Same name and city as another contact, no shared email or phone. Kept separate, queued for review." } });
        }
      }
    }
  }

  // ---- duplicates follow their primary row ------------------------------------
  const rowContact = new Map<string, string>();
  for (const l of links.values()) rowContact.set(l.key, l.contactId);
  for (const { dup, primary } of duplicates) {
    let target = rowContact.get(primary.key) ?? existing.links.get(primary.key);
    while (target && contacts.get(target)?.status === "merged") target = contacts.get(target)!.mergedInto!;
    if (!target) { unresolved.add(dup.key); continue; }
    links.set(dup.key, { key: dup.key, source: dup.source, rowId: dup.rowId, contactId: target, pass: 1, method: "exact_duplicate",
      score: 1, confidence: "high", status: "duplicate", evidence: { duplicate_of: primary.rowId, note: "Identical content; no interaction or revenue counted twice" } });
  }

  const finalLinks = [...links.values()];
  const stats: ResolutionStats = {
    rows_considered: rows.length,
    already_linked: rows.filter((r) => existing.links.has(r.key)).length,
    pass1_email_exact: finalLinks.filter((l) => l.method === "email_exact").length,
    pass2_phone_exact: finalLinks.filter((l) => l.method === "phone_exact").length,
    pass3_phone_conflict: finalLinks.filter((l) => l.method === "phone_conflict").length,
    pass3_merges: merges.length,
    pass4_queued_rows: finalLinks.filter((l) => l.status === "pending_review").length,
    pass4_review_pairs: reviews.filter((r) => r.reason === "same_name_city" || r.reason === "shared_phone_different_names").length,
    pass5_new_contacts: finalLinks.filter((l) => l.method === "new_contact" && l.status !== "pending_review").length,
    exact_duplicates: finalLinks.filter((l) => l.method === "exact_duplicate").length,
    unresolved_rows: unresolved.size,
  };

  return {
    contacts: [...contacts.values()].filter((c) => c.isNew || c.touched),
    identifiers: dedupeIdentifiers(identifiers.map((i) => ({ ...i, contactId: finalId(contacts, i.contactId) }))),
    links: finalLinks,
    reviews,
    merges,
    rowContact: new Map(finalLinks.filter((l) => l.method !== "exact_duplicate").map((l) => [l.key, l.contactId])),
    stats,
  };
}

/** Follows merged_into pointers to the surviving contact. */
export function finalId(contacts: Map<string, ContactState>, id: string): string {
  let cur = id;
  for (let guard = 0; guard < 20; guard++) {
    const c = contacts.get(cur);
    if (!c || c.status !== "merged" || !c.mergedInto) return cur;
    cur = c.mergedInto;
  }
  return cur;
}

function dedupeIdentifiers(list: ResolutionResult["identifiers"]): ResolutionResult["identifiers"] {
  const seen = new Set<string>();
  return list.filter((i) => {
    const k = `${i.kind}|${i.value}|${i.contactId}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
