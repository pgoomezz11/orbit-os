/**
 * Compares a resolution outcome with the generator's ground truth.
 * Test/validation only — the pipeline never reads the ground truth.
 */
export interface TruthReport {
  rows_with_contact: number;
  contacts: number;
  true_people_with_contact: number;
  false_merges: { contactId: string; people: string[] }[];
  split_people: { pid: string; contacts: number; all_pairs_in_review: boolean }[];
  pure_contacts_pct: number;
}

export function compareToTruth(
  rowContact: Map<string, string>,
  rowPerson: Record<string, string>,
  reviewPairs: [string, string][],
): TruthReport {
  const peopleByContact = new Map<string, Set<string>>();
  const contactsByPerson = new Map<string, Set<string>>();
  for (const [row, contact] of rowContact) {
    const pid = rowPerson[row];
    if (!pid) continue;
    (peopleByContact.get(contact) ?? peopleByContact.set(contact, new Set()).get(contact)!).add(pid);
    (contactsByPerson.get(pid) ?? contactsByPerson.set(pid, new Set()).get(pid)!).add(contact);
  }
  const reviewSet = new Set(reviewPairs.map(([a, b]) => [a, b].sort().join("|")));
  const falseMerges = [...peopleByContact.entries()].filter(([, p]) => p.size > 1).map(([contactId, p]) => ({ contactId, people: [...p] }));
  const split = [...contactsByPerson.entries()].filter(([, c]) => c.size > 1).map(([pid, c]) => {
    const ids = [...c];
    let allInReview = true;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
      if (!reviewSet.has([ids[i], ids[j]].sort().join("|"))) allInReview = false;
    return { pid, contacts: c.size, all_pairs_in_review: allInReview };
  });
  return {
    rows_with_contact: rowContact.size,
    contacts: peopleByContact.size,
    true_people_with_contact: contactsByPerson.size,
    false_merges: falseMerges,
    split_people: split,
    pure_contacts_pct: Math.round((1 - falseMerges.length / Math.max(1, peopleByContact.size)) * 1000) / 10,
  };
}
