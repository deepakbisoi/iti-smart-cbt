// order used in the question paper (trade theory block first, as in the AITT CBT)
export const SECTIONS = ["Theory", "Workshop Calculation & Science", "Engineering Drawing", "Employability Skills"];
export const sectionLabel = (s: string) => s === "Theory" ? "Trade Theory" : s;

/** Ready-made paper patterns. AITT counts: 38 TT + 6 WSC + 6 ED + 25 ES, 2 marks each, 2 hours. */
export type Pattern = { id: string; name: string; years: number[]; counts: Record<string, number>; marks: number; minutes: number };
const AITT = { "Theory": 38, "Workshop Calculation & Science": 6, "Engineering Drawing": 6, "Employability Skills": 25 };
export const PATTERNS: Pattern[] = [
  { id: "monthly", name: "Monthly test (50 questions, 50 marks)", years: [1, 2], counts: { "Theory": 20, "Workshop Calculation & Science": 10, "Engineering Drawing": 10, "Employability Skills": 10 }, marks: 1, minutes: 60 },
  { id: "aitt1", name: "1st year full mock (75 questions, 150 marks)", years: [1], counts: AITT, marks: 2, minutes: 120 },
  { id: "aitt2", name: "2nd year full mock (75 questions, 150 marks)", years: [2], counts: AITT, marks: 2, minutes: 120 },
  { id: "aittc", name: "1st + 2nd year combined mock (75 questions, 150 marks)", years: [1, 2], counts: AITT, marks: 2, minutes: 120 },
];
export const OPTION_KEYS = ["a", "b", "c", "d"];
const STUDENT_DOMAIN = "students.iticbt.local";

/** A Student ID is turned into a private login address. A real email is used as typed. */
export function loginEmail(idOrEmail: string) {
  const v = idOrEmail.trim().toLowerCase();
  const d = v.replace(/[\s+-]/g, "");
  if (/^(91)?[6-9]\d{9}$/.test(d)) return `${d.slice(-10)}@phone.iticbt.local`;
  return v.includes("@") ? v : `${v.replace(/[^a-z0-9._-]/g, "-")}@${STUDENT_DOMAIN}`;
}

export function errorText(e: unknown) {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Something went wrong. Check your internet connection and try again.";
}

export const when = (v?: string | null) =>
  v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-";

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const filled = rows.filter(r => r.some(x => x.trim()));
  if (filled.length < 2) return [];
  const head = filled[0].map(h => h.trim().toLowerCase());
  return filled.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    let s = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formulas
    return `"${s.replace(/"/g, '""')}"`;
  };
  const blob = new Blob(["﻿" + rows.map(r => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    const list = (data || []) as T[];
    out.push(...list);
    if (list.length < 1000) return out;
  }
}
