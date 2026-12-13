/**
 * Deterministic synthetic data generator for ORBIT OS.
 *
 *   npm run data:generate
 *
 * Writes three raw source CSVs to /data and a ground-truth file to
 * /data/ground_truth.json (+ docs/GROUND_TRUTH.md). Everything is fictional:
 *  - emails use the RFC 2606 reserved domains example.com/.org/.net
 *  - phones use the Ofcom drama range +44 7700 900000–900999, reserved
 *    for fiction and unable to reach a real person
 *
 * The ground truth is ONLY used by tests/validation, never by the
 * identity resolution pipeline.
 */
import fs from "node:fs";
import path from "node:path";
import { PRODUCTS, type Product } from "../src/lib/catalog";

const SEED = 20261201;
const REF = new Date(Date.UTC(2026, 11, 1)); // 2026-12-01, same as crm_config
const EARLIEST = new Date(Date.UTC(2023, 0, 9));
const TARGET = { academy: 400, connect: 150, tools: 120 };
const DUPES = { academy: 8, connect: 4, tools: 3 };

// ---------------------------------------------------------------- rng
let s = SEED >>> 0;
function rnd() {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)];
const chance = (p: number) => rnd() < p;
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const DAY = 86400000;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const clampDate = (d: Date) => (d < EARLIEST ? EARLIEST : d > REF ? addDays(REF, -1) : d);

// ---------------------------------------------------------------- pools
const FIRST = ["María", "José", "Lucía", "Álvaro", "Sofía", "Javier", "Martina", "Daniel", "Paula", "Adrián",
  "Elena", "Sergio", "Carmen", "Hugo", "Irene", "Diego", "Laura", "Andrés", "Marta", "Rubén",
  "Nerea", "Iván", "Alba", "Raúl", "Claudia", "Óscar", "Noelia", "Víctor", "Ainhoa", "Íñigo",
  "Beatriz", "Gonzalo", "Rocío", "Mario", "Celia", "Tomás", "Inés", "Jaime", "Lorena", "Ángel",
  "Nuria", "Marcos", "Ana", "Enrique", "Julia", "Héctor", "Cristina", "Samuel", "Eva", "Joaquín"];
const LAST = ["García", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Fernández", "Rodríguez", "Díaz", "Muñoz",
  "Álvarez", "Romero", "Navarro", "Torres", "Ramírez", "Gil", "Serrano", "Molina", "Blanco", "Castro",
  "Ortega", "Rubio", "Marín", "Iglesias", "Núñez", "Medina", "Garrido", "Cortés", "Castillo", "Lozano",
  "Guerrero", "Cano", "Prieto", "Méndez", "Calvo", "Vidal", "León", "Herrera", "Peña", "Cabrera"];
const CITIES = ["Madrid", "Madrid", "Madrid", "Barcelona", "Barcelona", "Valencia", "Sevilla", "Bilbao", "Málaga", "Zaragoza", "Granada"];
const DOMAINS = ["example.com", "example.org", "example.net"];
const ACADEMY = PRODUCTS.filter((p) => p.division === "academy");
const CONNECT = PRODUCTS.filter((p) => p.division === "connect");
const TOOLS = PRODUCTS.filter((p) => p.division === "tools");

const usedNames = new Set<string>();
const usedEmails = new Set<string>();
const phonePool = shuffle(Array.from({ length: 1000 }, (_, i) => `+447700900${String(i).padStart(3, "0")}`));
let phoneIdx = 0;
const newPhone = () => phonePool[phoneIdx++];

const strip = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "");
function newName(): [string, string] {
  for (;;) {
    const f = pick(FIRST);
    const l = `${pick(LAST)} ${pick(LAST)}`;
    if (!usedNames.has(`${f} ${l}`)) {
      usedNames.add(`${f} ${l}`);
      return [f, l];
    }
  }
}
function newEmail(first: string, last: string): string {
  for (;;) {
    const base = `${strip(first).toLowerCase()}.${strip(last.split(" ")[0]).toLowerCase()}`;
    const e = `${base}${chance(0.6) ? int(1, 99) : ""}@${pick(DOMAINS)}`;
    if (!usedEmails.has(e)) {
      usedEmails.add(e);
      return e;
    }
  }
}

// ---------------------------------------------------------------- people
type Profile = "active" | "at_risk" | "lapsed" | "dormant";
interface Person {
  pid: string;
  first: string;
  last: string;
  city: string;
  emails: string[];
  phone: string | null;
  profile: Profile;
  start: Date;
  end: Date;
  tags: string[];
}
let pidCounter = 0;
function newPerson(tags: string[] = [], profile?: Profile): Person {
  const [first, last] = newName();
  const prof: Profile = profile ?? pick(["active", "active", "active", "active", "at_risk", "at_risk", "lapsed", "lapsed", "lapsed", "dormant", "dormant"] as Profile[]);
  const ago = prof === "active" ? int(3, 85) : prof === "at_risk" ? int(95, 255) : prof === "lapsed" ? int(285, 700) : int(745, 1250);
  const end = clampDate(addDays(REF, -ago));
  const start = clampDate(addDays(end, -int(0, 620)));
  return {
    pid: `P${String(++pidCounter).padStart(4, "0")}`,
    first, last, city: pick(CITIES),
    emails: [newEmail(first, last)], phone: newPhone(),
    profile: prof, start, end, tags,
  };
}
const between = (p: Person) => new Date(p.start.getTime() + rnd() * (p.end.getTime() - p.start.getTime()));

// ---------------------------------------------------------------- planned rows (clean)
interface AcademyRow { kind: "academy"; pid: string; email: string | null; phone: string | null; name: string; city: string;
  record_type: "lead" | "purchase"; course: Product; reg: Date; purchase: Date | null; amount: number | null;
  consent: "yes" | "no" | "" | "withdrawn"; consentDate: Date | null; protect: boolean; }
interface ConnectRow { kind: "connect"; pid: string; phone: string | null; name: string; city: string; event: Product; date: Date;
  status: "attended" | "no_show" | "cancelled"; price: number; consent: "Y" | "N" | "" | "withdrawn"; consentDate: Date | null; protect: boolean; }
interface ToolsRow { kind: "tools"; pid: string; email: string; product: Product; sub: string; date: Date;
  billing: "paid" | "failed"; amount: number; subStatus: "active" | "cancelled"; protect: boolean; }

const academy: AcademyRow[] = [];
const connect: ConnectRow[] = [];
const tools: ToolsRow[] = [];
const people: Person[] = [];

const academyConsent = (): AcademyRow["consent"] => (chance(0.62) ? "yes" : chance(0.6) ? "no" : "");
function addAcademy(p: Person, opts: { purchases: number; lead?: boolean; email?: string | null; phone?: string | null; protect?: boolean; pricey?: boolean; name?: string }) {
  const email = opts.email === undefined ? p.emails[0] : opts.email;
  const phone = opts.phone === undefined ? p.phone : opts.phone;
  const name = opts.name ?? `${p.first} ${p.last}`;
  const consent = academyConsent();
  const dates: Date[] = [];
  for (let i = 0; i < opts.purchases; i++) dates.push(i === 0 && opts.purchases > 0 ? p.end : between(p));
  if (opts.lead || opts.purchases === 0) {
    const d = opts.purchases === 0 ? p.end : addDays(p.start, -int(3, 40));
    academy.push({ kind: "academy", pid: p.pid, email, phone, name, city: p.city, record_type: "lead", course: pick(ACADEMY),
      reg: clampDate(d), purchase: null, amount: null, consent, consentDate: consent ? clampDate(d) : null, protect: !!opts.protect });
  }
  for (const d of dates) {
    const course = opts.pricey ? pick(ACADEMY.filter((c) => c.price >= 129)) : pick(ACADEMY);
    const reg = clampDate(addDays(d, -int(0, 10)));
    academy.push({ kind: "academy", pid: p.pid, email, phone, name, city: p.city, record_type: "purchase", course,
      reg, purchase: d, amount: course.price, consent, consentDate: consent ? reg : null, protect: !!opts.protect });
  }
}
function addConnect(p: Person, n: number, opts: { protect?: boolean; pricey?: boolean; includeEnd?: boolean; name?: string } = {}) {
  const consent: ConnectRow["consent"] = chance(0.55) ? "Y" : chance(0.6) ? "N" : "";
  for (let i = 0; i < n; i++) {
    const event = opts.pricey ? pick(CONNECT.filter((c) => c.price >= 79)) : pick(CONNECT);
    const date = opts.includeEnd && i === 0 ? p.end : between(p);
    const status: ConnectRow["status"] = chance(0.78) ? "attended" : chance(0.5) ? "no_show" : "cancelled";
    connect.push({ kind: "connect", pid: p.pid, phone: p.phone, name: opts.name ?? `${p.first} ${p.last}`, city: p.city, event, date,
      status, price: chance(0.08) ? 0 : event.price, consent, consentDate: consent ? date : null, protect: !!opts.protect });
  }
}
let subCounter = 0;
function addTools(p: Person, months: number, opts: { protect?: boolean; pricey?: boolean; email?: string } = {}) {
  const product = opts.pricey ? pick(TOOLS.filter((t) => t.price >= 19)) : pick(TOOLS);
  const sub = `SUB-${String(++subCounter).padStart(5, "0")}`;
  const continuing = p.profile === "active";
  for (let i = months - 1; i >= 0; i--) {
    const date = clampDate(addDays(p.end, -30 * i));
    const last = i === 0;
    tools.push({ kind: "tools", pid: p.pid, email: opts.email ?? p.emails[0], product, sub, date,
      billing: chance(0.92) ? "paid" : "failed", amount: product.price,
      subStatus: last && !continuing ? "cancelled" : "active", protect: !!opts.protect });
  }
}

// --- cross-source people (90): A+C 40, A+T 30, A+C+T 20 ------------------
const truth = {
  shared_phone_people: [] as { pid: string; phone: string; emails: string[] }[],
  family_shared_phone: [] as { phone: string; pids: string[]; connect_pid: string | null }[],
  ambiguous_pairs: [] as { name: string; city: string; pids: string[]; same_person: boolean }[],
  power_users: [] as string[],
};

for (let i = 0; i < 45; i++) {
  const p = newPerson(["A+C"]);
  people.push(p);
  addAcademy(p, { purchases: chance(0.75) ? int(1, 2) : 0, lead: chance(0.2), protect: true });
  addConnect(p, chance(0.7) ? 1 : 2, { protect: true });
  if (i < 6) {
    // shared-phone person: a second email used with the same phone
    const e2 = newEmail(p.first, p.last);
    p.emails.push(e2);
    p.tags.push("shared_phone");
    addAcademy(p, { purchases: 1, email: e2, protect: true, name: variantName(p) });
    truth.shared_phone_people.push({ pid: p.pid, phone: p.phone!, emails: [...p.emails] });
  }
}
for (let i = 0; i < 25; i++) {
  const p = newPerson(["A+T"]);
  people.push(p);
  addAcademy(p, { purchases: int(1, 2), protect: true });
  addTools(p, chance(0.6) ? 1 : 2, { protect: true });
}
for (let i = 0; i < 20; i++) {
  const power = i < 12;
  const p = newPerson(["A+C+T"], power ? (i < 9 ? "active" : "lapsed") : undefined);
  people.push(p);
  if (power) { p.tags.push("power"); truth.power_users.push(p.pid); p.start = clampDate(addDays(p.end, -int(400, 700))); }
  addAcademy(p, { purchases: power ? int(4, 6) : int(1, 2), protect: true, pricey: power });
  addConnect(p, power ? int(2, 4) : 1, { protect: true, pricey: power });
  addTools(p, power ? int(3, 5) : 1, { protect: true, pricey: power });
}

// --- 6 more shared-phone people (academy only) -> 12 in total ------------
for (let i = 0; i < 6; i++) {
  const p = newPerson(["shared_phone"]);
  people.push(p);
  const e2 = newEmail(p.first, p.last);
  p.emails.push(e2);
  addAcademy(p, { purchases: int(0, 2), protect: true });
  addAcademy(p, { purchases: 1, email: e2, protect: true, name: variantName(p) });
  truth.shared_phone_people.push({ pid: p.pid, phone: p.phone!, emails: [...p.emails] });
}

// --- 2 families sharing one phone (different people!) ----------------------
for (let i = 0; i < 2; i++) {
  const a = newPerson(["family_phone"]);
  const b = newPerson(["family_phone"]);
  b.phone = a.phone;
  b.city = a.city;
  b.last = a.last; // same household surname, different first name
  people.push(a, b);
  addAcademy(a, { purchases: 1, protect: true });
  addAcademy(b, { purchases: int(0, 1), protect: true, name: `${b.first} ${b.last}` });
  let connectPid: string | null = null;
  if (i === 0) {
    addConnect(a, 1, { protect: true });
    connectPid = a.pid;
  }
  truth.family_shared_phone.push({ phone: a.phone!, pids: [a.pid, b.pid], connect_pid: connectPid });
}

// --- 6 ambiguous same name + city pairs -----------------------------------
for (let i = 0; i < 6; i++) {
  const a = newPerson(["ambiguous"]);
  const name = `${a.first} ${a.last}`;
  people.push(a);
  if (i < 4) {
    // two different people who happen to share name and city
    const b = newPerson(["ambiguous"]);
    b.first = a.first; b.last = a.last; b.city = a.city;
    people.push(b);
    addAcademy(a, { purchases: int(0, 2), protect: true });
    addAcademy(b, { purchases: int(0, 2), protect: true });
    truth.ambiguous_pairs.push({ name, city: a.city, pids: [a.pid, b.pid], same_person: false });
  } else {
    // the same person, no common identifier: Academy without phone, Connect by phone
    addAcademy(a, { purchases: 1, phone: null, protect: true });
    addConnect(a, 1, { protect: true });
    truth.ambiguous_pairs.push({ name, city: a.city, pids: [a.pid], same_person: true });
  }
}

// --- single-source fill ------------------------------------------------------
const academyTarget = TARGET.academy - DUPES.academy;
while (academy.length < academyTarget) {
  const p = newPerson(["academy_only"]);
  if (chance(0.35)) p.phone = null;
  people.push(p);
  const room = academyTarget - academy.length;
  const purchases = Math.min(chance(0.5) ? 0 : chance(0.7) ? 1 : 2, room - (chance(0.2) && room > 1 ? 1 : 0));
  addAcademy(p, { purchases, lead: purchases > 0 && chance(0.2) && academy.length + purchases + 1 <= academyTarget });
}
const connectTarget = TARGET.connect - DUPES.connect;
while (connect.length < connectTarget) {
  const p = newPerson(["connect_only"]);
  p.emails = [];
  people.push(p);
  addConnect(p, Math.min(chance(0.75) ? 1 : 2, connectTarget - connect.length), { includeEnd: true });
}
const toolsTarget = TARGET.tools - DUPES.tools;
while (tools.length < toolsTarget) {
  const p = newPerson(["tools_only"]);
  p.phone = null;
  people.push(p);
  addTools(p, Math.min(int(1, 4), toolsTarget - tools.length));
}

// ---------------------------------------------------------------- withdrawn consent
// 10 people: their most recent Academy statement is a withdrawal
const withdrawnPids: string[] = [];
{
  const byPid = new Map<string, AcademyRow[]>();
  for (const r of academy) (byPid.get(r.pid) ?? byPid.set(r.pid, []).get(r.pid)!).push(r);
  const candidates = shuffle([...byPid.entries()].filter(([, rows]) => rows.length >= 2 && rows.some((r) => r.consent === "yes")));
  for (const [pid, rows] of candidates.slice(0, 10)) {
    const sorted = [...rows].sort((a, b) => a.reg.getTime() - b.reg.getTime());
    sorted.forEach((r) => { r.consent = "yes"; r.consentDate = r.reg; });
    const last = sorted[sorted.length - 1];
    last.consent = "withdrawn";
    last.consentDate = last.reg;
    withdrawnPids.push(pid);
  }
  // 4 Connect withdrawals
  let n = 0;
  for (const r of shuffle(connect)) {
    if (n >= 4) break;
    if (r.consent === "Y") { r.consent = "withdrawn"; n++; }
  }
}

// ---------------------------------------------------------------- render with mess
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dmy = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
function variantName(p: Person) {
  return pick([`${p.first.toUpperCase()} ${p.last.toUpperCase()}`, strip(`${p.first} ${p.last}`), `${p.first}  ${p.last}`, `${p.first.toLowerCase()} ${p.last.toLowerCase()}`]);
}
function messName(n: string) {
  const r = rnd();
  if (r < 0.1) return n.toUpperCase();
  if (r < 0.18) return n.toLowerCase();
  if (r < 0.3) return strip(n);
  if (r < 0.35) return n.replace(" ", "  ");
  if (r < 0.42) return ` ${n} `;
  return n;
}
function messEmail(e: string) {
  const r = rnd();
  if (r < 0.12) return e.toUpperCase();
  if (r < 0.22) return e.charAt(0).toUpperCase() + e.slice(1);
  if (r < 0.3) return `  ${e}`;
  if (r < 0.37) return `${e} `;
  return e;
}
function messPhone(p: string) {
  const d = p.slice(3); // 7700900123
  return pick([`+44 ${d.slice(0, 4)} ${d.slice(4)}`, `0${d.slice(0, 4)} ${d.slice(4)}`, `0044 ${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`,
    `+44${d}`, `(+44) ${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}`, `+44 ${d.slice(0, 4)} ${d.slice(4)}`]);
}
function messCity(c: string) {
  const r = rnd();
  if (r < 0.1) return c.toUpperCase();
  if (r < 0.18) return strip(c);
  if (r < 0.24) return `${c.toLowerCase()} `;
  return c;
}

type Out = Record<string, string>;
interface Rendered { pid: string; out: Out; protect: boolean; date: Date; }
const academyOut: Rendered[] = academy.map((r) => ({
  pid: r.pid, protect: r.protect, date: r.purchase ?? r.reg,
  out: {
    full_name: messName(r.name), email: r.email ? messEmail(r.email) : "", phone: r.phone ? messPhone(r.phone) : "",
    city: messCity(r.city), record_type: r.record_type, course_name: r.course.name, course_category: r.course.category,
    registration_date: dmy(r.reg), purchase_date: r.purchase ? dmy(r.purchase) : "",
    amount_eur: r.amount != null ? (chance(0.2) ? `${r.amount},00` : String(r.amount)) : "",
    consent_email: r.consent === "yes" ? pick(["yes", "Yes", "TRUE", "1"]) : r.consent === "no" ? pick(["no", "No", "FALSE", "0"]) : r.consent,
    consent_date: r.consentDate ? dmy(r.consentDate) : "",
  },
}));
const connectOut: Rendered[] = connect.map((r) => ({
  pid: r.pid, protect: r.protect, date: r.date,
  out: {
    attendee_name: messName(r.name), mobile: r.phone ? messPhone(r.phone) : "", city: messCity(r.city),
    event_name: r.event.name, event_category: r.event.category, event_date: iso(r.date), attendance_status: r.status,
    ticket_price_eur: String(r.price), consent_sms: r.consent, consent_date: r.consentDate ? iso(r.consentDate) : "",
  },
}));
const toolsOut: Rendered[] = tools.map((r) => ({
  pid: r.pid, protect: r.protect, date: r.date,
  out: {
    customer_email: messEmail(r.email), product_name: r.product.name, subscription_id: r.sub,
    billing_date: `${iso(r.date)}T${pad(int(6, 22))}:${pad(int(0, 59))}:00Z`, billing_status: r.billing,
    amount_eur: r.billing === "paid" ? r.amount.toFixed(2) : "0.00", subscription_status: r.subStatus,
  },
}));

// --- injected defects (exact counts recorded) --------------------------------
const defects: Record<string, number> = {};
const injected: Record<string, string[]> = {};
function inject(name: string, pool: Rendered[], n: number, fn: (r: Rendered) => void, filter: (r: Rendered) => boolean) {
  const cands = shuffle(pool.filter((r) => filter(r) && !(r as Rendered & { _d?: boolean })._d));
  const chosen = cands.slice(0, n);
  for (const r of chosen) { fn(r); (r as Rendered & { _d?: boolean })._d = true; }
  defects[name] = chosen.length;
  injected[name] = chosen.map((r) => r.pid);
}
const academyRowsPerPid = new Map<string, number>();
academy.forEach((r) => academyRowsPerPid.set(r.pid, (academyRowsPerPid.get(r.pid) ?? 0) + 1));

inject("academy_missing_email", academyOut, 25, (r) => { r.out.email = ""; },
  (r) => !r.protect && !!r.out.email && (academyRowsPerPid.get(r.pid) ?? 0) >= 2);
inject("academy_invalid_phone", academyOut, 9, (r) => { r.out.phone = pick(["12345", "n/a", "7700 90012", "+44 1234", "000000000"]); },
  (r) => !r.protect && !!r.out.phone && !!r.out.email);
inject("connect_invalid_phone", connectOut, 6, (r) => { r.out.mobile = pick(["12345", "n/a", "7700 9001", "+34 000"]); },
  (r) => !r.protect);
inject("connect_phone_in_name_field_mobile_kept", connectOut, 5, (r) => { r.out.attendee_name = r.out.mobile; },
  (r) => !r.protect && !!r.out.mobile);
inject("connect_phone_in_name_field_mobile_empty", connectOut, 3, (r) => { r.out.attendee_name = r.out.mobile; r.out.mobile = ""; },
  (r) => !r.protect && !!r.out.mobile);
inject("academy_iso_date_format", academyOut, 30, (r) => {
  r.out.registration_date = r.out.registration_date.split("/").reverse().join("-");
  if (r.out.purchase_date) r.out.purchase_date = r.out.purchase_date.split("/").reverse().join("-");
}, () => true);
inject("academy_ambiguous_date", academyOut, 6, (r) => {
  const [d, m, y] = r.out.registration_date.split("/");
  r.out.registration_date = `${d}-${m}-${y}`; // dd-mm-yyyy vs mm-dd-yyyy cannot be told apart
  if (r.out.purchase_date) { const [d2, m2, y2] = r.out.purchase_date.split("/"); r.out.purchase_date = `${d2}-${m2}-${y2}`; }
}, (r) => r.out.registration_date.includes("/") && Number(r.out.registration_date.slice(0, 2)) <= 12);
inject("academy_impossible_date", academyOut, 3, (r) => {
  const y = r.out.registration_date.slice(-4);
  r.out.registration_date = `31/02/${y}`;
  if (r.out.purchase_date) r.out.purchase_date = `31/02/${y}`;
}, (r) => r.out.registration_date.includes("/") && !r.protect);
inject("academy_amount_not_numeric", academyOut, 4, (r) => { r.out.amount_eur = pick(["N/A", "free", "tbc"]); },
  (r) => r.out.record_type === "purchase" && !r.protect);
inject("academy_amount_negative", academyOut, 2, (r) => { r.out.amount_eur = `-${r.out.amount_eur}`; },
  (r) => r.out.record_type === "purchase" && !r.protect);
inject("connect_status_typo", connectOut, 3, (r) => { r.out.attendance_status = "atended"; },
  (r) => r.out.attendance_status === "attended" && !r.protect);
inject("tools_paid_amount_missing", toolsOut, 2, (r) => { r.out.amount_eur = ""; },
  (r) => r.out.billing_status === "paid" && !r.protect);

// --- exact duplicates ---------------------------------------------------------
function addDupes(rows: Rendered[], n: number): { rows: Rendered[]; pairs: [number, number][] } {
  const chosen = new Set(shuffle(rows.map((_, i) => i)).slice(0, n));
  const res: Rendered[] = [];
  const pairs: [number, number][] = [];
  rows.forEach((r, i) => {
    res.push(r);
    if (chosen.has(i)) {
      res.push({ ...r, out: { ...r.out } });
      pairs.push([res.length - 2, res.length - 1]);
    }
  });
  return { rows: res, pairs };
}
const sortByDate = (rows: Rendered[]) => [...rows].sort((a, b) => a.date.getTime() - b.date.getTime() || a.pid.localeCompare(b.pid));
const A = addDupes(sortByDate(academyOut), DUPES.academy);
const C = addDupes(sortByDate(connectOut), DUPES.connect);
const T = addDupes(sortByDate(toolsOut), DUPES.tools);

// ---------------------------------------------------------------- write
const dataDir = path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });
const csvCell = (v: string) => (/[",\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
function writeCsv(file: string, idCol: string, prefix: string, cols: string[], rows: Rendered[]) {
  const ids = rows.map((_, i) => `${prefix}-${String(i + 1).padStart(5, "0")}`);
  const lines = [[idCol, ...cols].join(",")];
  rows.forEach((r, i) => lines.push([ids[i], ...cols.map((c) => r.out[c] ?? "")].map(csvCell).join(",")));
  fs.writeFileSync(path.join(dataDir, file), lines.join("\n") + "\n");
  return ids;
}
const aIds = writeCsv("orbit_academy.csv", "academy_record_id", "ACA", ["full_name", "email", "phone", "city", "record_type", "course_name",
  "course_category", "registration_date", "purchase_date", "amount_eur", "consent_email", "consent_date"], A.rows);
const cIds = writeCsv("orbit_connect.csv", "event_registration_id", "CON", ["attendee_name", "mobile", "city", "event_name", "event_category",
  "event_date", "attendance_status", "ticket_price_eur", "consent_sms", "consent_date"], C.rows);
const tIds = writeCsv("orbit_tools.csv", "billing_record_id", "TOO", ["customer_email", "product_name", "subscription_id", "billing_date",
  "billing_status", "amount_eur", "subscription_status"], T.rows);

// ---------------------------------------------------------------- ground truth
const rowPerson: Record<string, string> = {};
A.rows.forEach((r, i) => (rowPerson[`academy:${aIds[i]}`] = r.pid));
C.rows.forEach((r, i) => (rowPerson[`connect:${cIds[i]}`] = r.pid));
T.rows.forEach((r, i) => (rowPerson[`tools:${tIds[i]}`] = r.pid));
const sourcesByPid = new Map<string, Set<string>>();
for (const [k, pid] of Object.entries(rowPerson)) (sourcesByPid.get(pid) ?? sourcesByPid.set(pid, new Set()).get(pid)!).add(k.split(":")[0]);
const multiSource = [...sourcesByPid.entries()].filter(([, s]) => s.size > 1);

const groundTruth = {
  generated_with_seed: SEED,
  reference_date: iso(REF),
  row_counts: { academy: A.rows.length, connect: C.rows.length, tools: T.rows.length, total: A.rows.length + C.rows.length + T.rows.length },
  true_people: sourcesByPid.size,
  people_in_multiple_sources: multiSource.length,
  people_in_all_three_sources: multiSource.filter(([, s]) => s.size === 3).length,
  exact_duplicates: {
    academy: A.pairs.map(([o, d]) => ({ original: aIds[o], duplicate: aIds[d] })),
    connect: C.pairs.map(([o, d]) => ({ original: cIds[o], duplicate: cIds[d] })),
    tools: T.pairs.map(([o, d]) => ({ original: tIds[o], duplicate: tIds[d] })),
  },
  injected_defects: defects,
  withdrawn_email_consent_people: withdrawnPids.length,
  ...truth,
  expected_outcomes: {
    shared_phone_people: "Pass 3: the two email-based records of each person merge (medium confidence, flagged, audited).",
    family_shared_phone: "Not merged: names differ. Queued as shared_phone_different_names. A Connect row carrying only that phone cannot be attributed and stays unresolved.",
    ambiguous_pairs_different_people: "Queued for review (same_name_city). Must NOT be merged.",
    ambiguous_pairs_same_person: "Queued for review (same_name_city). Not merged automatically by design: no shared identifier.",
    connect_phone_in_name_field_mobile_empty: "No usable identifier: unresolved, no contact created.",
    exact_duplicates: "Linked to the same contact as the original with status duplicate; no extra interaction or revenue.",
    invalid_dates: "Row is linked to its contact but produces no interaction (date rejected, not guessed).",
  },
  row_person: rowPerson,
};
fs.writeFileSync(path.join(dataDir, "ground_truth.json"), JSON.stringify(groundTruth, null, 1));

const md = `# Ground truth — synthetic dataset

Generated by \`scripts/generate-data.ts\` with seed **${SEED}**. Reference date **${iso(REF)}**.
Used by \`npm run validate\` and tests only — never read by the identity pipeline.

| Source | Rows | of which exact duplicates |
|---|---:|---:|
| ORBIT Academy | ${A.rows.length} | ${A.pairs.length} |
| ORBIT Connect | ${C.rows.length} | ${C.pairs.length} |
| ORBIT Tools | ${T.rows.length} | ${T.pairs.length} |
| **Total** | **${groundTruth.row_counts.total}** | **${A.pairs.length + C.pairs.length + T.pairs.length}** |

- True (fictional) people behind the rows: **${groundTruth.true_people}**
- People appearing in more than one source: **${multiSource.length}** (in all three: ${groundTruth.people_in_all_three_sources})
- People who used two emails with one phone: **${truth.shared_phone_people.length}**
- Households sharing one phone (different people): **${truth.family_shared_phone.length}**
- Same name + same city pairs: **${truth.ambiguous_pairs.length}** (${truth.ambiguous_pairs.filter((p) => !p.same_person).length} different people, ${truth.ambiguous_pairs.filter((p) => p.same_person).length} same person without a shared identifier)
- People whose latest email consent is a withdrawal: **${withdrawnPids.length}**
- High-value "power" customers seeded across all divisions: **${truth.power_users.length}**

## Injected defects (exact counts)

| Defect | Rows |
|---|---:|
${Object.entries(defects).map(([k, v]) => `| ${k} | ${v} |`).join("\n")}

Formatting noise applied randomly on top (not counted as defects): mixed-case and padded emails,
upper/lower/accent-stripped names, double spaces, five phone formats for the same number,
city spelling variants, decimal commas in amounts.

## Expected resolution outcomes

${Object.entries(groundTruth.expected_outcomes).map(([k, v]) => `- **${k}** — ${v}`).join("\n")}
`;
fs.mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });
fs.writeFileSync(path.join(process.cwd(), "docs", "GROUND_TRUTH.md"), md);
console.log(JSON.stringify({ rows: groundTruth.row_counts, people: groundTruth.true_people, multi: multiSource.length, defects }, null, 1));
