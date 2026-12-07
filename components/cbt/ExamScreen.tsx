"use client";
import { useEffect, useMemo, useState } from "react";
import { Picture } from "@/components/ui";
import { sectionLabel, SECTIONS } from "@/lib/util";

export type Q = { id: string; question_text: string; options: Record<string, string>; sort_order: number; section: string | null; image_url: string | null; question_or?: string | null; options_or?: Record<string, string> | null };
export type Answers = Record<string, string>;
type Flags = Record<string, boolean>;

/** Same shuffle every time for the same attempt, different between students. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function shuffle<T>(list: T[], seed: string) {
  const a = [...list], r = seeded(seed);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const rank = (s: string | null) => { const i = SECTIONS.indexOf(s || ""); return i < 0 ? 99 : i; };

function stored<T>(key: string, empty: T): T {
  try { return JSON.parse(localStorage.getItem(key) || "") as T; } catch { return empty; }
}
function keep(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } }

export function ExamScreen(p: {
  attempt: string; questions: Q[]; answers: Answers; marks: number; negative: number; candidate: string; candidateId: string;
  clock: string; urgent: boolean; locked: boolean; busy: boolean; saveState: "saved" | "saving" | "offline";
  camera?: React.ReactNode; warnings?: string; error?: string;
  onAnswer: (next: Answers) => void; onSubmit: () => void;
}) {
  const ordered = useMemo(() => {
    const bySection = new Map<string, Q[]>();
    [...p.questions].sort((a, b) => rank(a.section) - rank(b.section) || a.sort_order - b.sort_order)
      .forEach(q => { const k = q.section || "General"; bySection.set(k, [...(bySection.get(k) || []), q]); });
    return [...bySection.entries()].flatMap(([k, list]) => shuffle(list, p.attempt + k));
  }, [p.questions, p.attempt]);

  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState<Flags>(() => stored(`cbt-visited-${p.attempt}`, {}));
  const [marked, setMarked] = useState<Flags>(() => stored(`cbt-marked-${p.attempt}`, {}));
  const [size, setSize] = useState(18);
  const [drawer, setDrawer] = useState(false);
  const [summary, setSummary] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [stamp, setStamp] = useState("");
  const hasOdia = ordered.some(x => !!x.question_or);
  const [lang, setLangState] = useState<"both" | "en" | "or">("both");
  useEffect(() => { try { const v = localStorage.getItem("cbt-lang"); if (v === "en" || v === "or" || v === "both") setLangState(v); } catch {} }, []);
  const setLang = (v: "both" | "en" | "or") => { setLangState(v); try { localStorage.setItem("cbt-lang", v); } catch {} };
  const showEn = !hasOdia || lang !== "or", showOr = hasOdia && lang !== "en";

  const q = ordered[index];
  const section = q?.section || "General";
  const sections = [...new Set(ordered.map(x => x.section || "General"))];
  const options = useMemo(() => {
    if (!q) return [] as [string, string][];
    const all = Object.entries(q.options).sort(([a], [b]) => a.localeCompare(b));
    // "All of the above" style options must keep their place
    return all.some(([, v]) => /above|below|\bboth\b|\b[a-d] and [a-d]\b/i.test(v)) ? all : shuffle(all, p.attempt + q.id);
  }, [q, p.attempt]);

  useEffect(() => { if (q && !visited[q.id]) { const n = { ...visited, [q.id]: true }; setVisited(n); keep(`cbt-visited-${p.attempt}`, n); } }, [q, visited, p.attempt]);
  useEffect(() => {
    const t = () => setStamp(new Date().toLocaleString("en-IN"));
    t(); const i = setInterval(t, 20000);
    const away = () => setHidden(true), back = () => setHidden(false);
    window.addEventListener("blur", away); window.addEventListener("focus", back); window.addEventListener("pointerdown", back);
    const keys = (e: KeyboardEvent) => {
      if (((e.ctrlKey || e.metaKey) && ["c", "x", "p", "s", "u", "a"].includes(e.key.toLowerCase())) || e.key === "PrintScreen" || e.key === "F12") {
        e.preventDefault();
        if (e.key === "PrintScreen") navigator.clipboard?.writeText("").catch(() => {});
      }
    };
    window.addEventListener("keydown", keys); window.addEventListener("keyup", keys);
    return () => { clearInterval(i); window.removeEventListener("blur", away); window.removeEventListener("focus", back); window.removeEventListener("pointerdown", back); window.removeEventListener("keydown", keys); window.removeEventListener("keyup", keys); };
  }, []);

  if (!q) return null;
  const state = (x: Q) => marked[x.id] ? (p.answers[x.id] ? "both" : "review") : p.answers[x.id] ? "done" : visited[x.id] ? "skip" : "new";
  const count = (list: Q[], s: string) => list.filter(x => state(x) === s).length;
  const go = (i: number) => { setIndex(Math.max(0, Math.min(ordered.length - 1, i))); setDrawer(false); };
  const setMark = (v: boolean) => { const n = { ...marked, [q.id]: v }; setMarked(n); keep(`cbt-marked-${p.attempt}`, n); };
  const next = () => go(index === ordered.length - 1 ? 0 : index + 1);
  const legend = [["done", "Answered"], ["skip", "Not answered"], ["new", "Not visited"], ["review", "Marked for review"], ["both", "Answered and marked"]];
  const block = (e: React.SyntheticEvent) => e.preventDefault();

  return <div className="cbt" onCopy={block} onCut={block} onContextMenu={block} onDragStart={block}>
    <header className="cbt-top">
      <div className="who"><b>{p.candidate}</b><small>{p.candidateId}</small></div>
      {p.camera}
      <div className={`cbt-clock ${p.urgent ? "urgent" : ""}`}><small>Time left</small><b className="timer">{p.clock}</b></div>
    </header>
    <div className="cbt-tabs" role="tablist">
      {sections.map(s => <button key={s} role="tab" aria-selected={s === section} className={s === section ? "active" : ""} onClick={() => go(ordered.findIndex(x => (x.section || "General") === s))}>
        {sectionLabel(s)} <small>{ordered.filter(x => (x.section || "General") === s && p.answers[x.id]).length}/{ordered.filter(x => (x.section || "General") === s).length}</small></button>)}
    </div>
    <div className="cbt-body">
      <main className="cbt-main">
        <div className="cbt-qbar">
          <b>Question {index + 1} of {ordered.length}</b>
          <span>Marks: +{p.marks}{p.negative ? ` / −${p.negative}` : ""}</span>
          <span className={`save ${p.saveState}`}>{p.saveState === "saved" ? "✓ Saved" : p.saveState === "saving" ? "Saving..." : "⚠ Not saved yet, retrying"}</span>
          {hasOdia && <span className="zoom" role="group" aria-label="Language">{([["both", "EN+ଓଡ଼ିଆ"], ["en", "EN"], ["or", "ଓଡ଼ିଆ"]] as const).map(([k, t]) => <button key={k} aria-pressed={lang === k} style={lang === k ? { fontWeight: 800, outline: "2px solid currentColor" } : undefined} onClick={() => setLang(k)}>{t}</button>)}</span>}
          <span className="zoom"><button aria-label="Smaller text" onClick={() => setSize(Math.max(14, size - 2))}>A−</button><button aria-label="Larger text" onClick={() => setSize(Math.min(28, size + 2))}>A+</button></span>
        </div>
        <div className={`cbt-q ${hidden ? "blurred" : ""}`} style={{ fontSize: size }}>
          <p className="question" style={{ fontSize: size + 1 }}>{showEn && <span className="en">{q.question_text}</span>}{showOr && (q.question_or || !showEn) && <span className="odia">{q.question_or || q.question_text}</span>}</p>
          <Picture src={q.image_url} />
          {options.map(([k, v], i) => <label className="option" key={k}>
            <input type="radio" name={q.id} checked={p.answers[q.id] === k} disabled={p.locked} onChange={() => p.onAnswer({ ...p.answers, [q.id]: k })} />
            {" "}<b>{"ABCD"[i] || i + 1}.</b> <span>{showEn && <span className="en">{v}</span>}{showOr && (q.options_or?.[k] || !showEn) && <span className="odia">{q.options_or?.[k] || v}</span>}</span></label>)}
          <div className="watermark" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <span key={i}>{p.candidate} • {p.candidateId} • {stamp}</span>)}</div>
        </div>
        {hidden && <p className="muted">Question hidden while the screen is not active. Tap here to continue.</p>}
        {p.error && <p className="error">{p.error}</p>}
        <div className="cbt-actions">
          <button className="btn review" disabled={p.locked} onClick={() => { setMark(true); next(); }}>Mark for Review &amp; Next</button>
          <button className="btn secondary" disabled={p.locked || !p.answers[q.id]} onClick={() => { const n = { ...p.answers }; delete n[q.id]; p.onAnswer(n); }}>Clear Response</button>
          <button className="btn secondary" disabled={index === 0} onClick={() => go(index - 1)}>Previous</button>
          <button className="btn go" onClick={() => { if (marked[q.id]) setMark(false); next(); }}>Save &amp; Next</button>
        </div>
      </main>
      <aside className={`cbt-side ${drawer ? "open" : ""}`}>
        <button className="btn secondary only-small" onClick={() => setDrawer(false)}>Close ✕</button>
        {p.warnings && <p className="warncount">{p.warnings}</p>}
        <div className="legend">{legend.map(([k, t]) => <div key={k}><i className={`dot ${k}`}>{count(ordered, k)}</i>{t}</div>)}</div>
        <h4>{sectionLabel(section)}</h4>
        <div className="palette">{ordered.map((x, i) => (x.section || "General") === section &&
          <button key={x.id} aria-label={`Go to question ${i + 1}`} className={`dot ${state(x)} ${i === index ? "current" : ""}`} onClick={() => go(i)}>{i + 1}</button>)}</div>
        <button className="btn full gap-top" disabled={p.busy} onClick={() => { setDrawer(false); setSummary(true); }}>Submit Exam</button>
      </aside>
    </div>
    <div className="cbt-mobilebar only-small">
      <button className="btn secondary" onClick={() => setDrawer(true)}>☰ Question palette</button>
      <button className="btn" disabled={p.busy} onClick={() => setSummary(true)}>{p.busy ? "Submitting..." : "Submit"}</button>
    </div>
    {summary && !p.locked && <div className="overlay"><div className="card" role="dialog" aria-modal="true" style={{ maxWidth: 640 }}>
      <h2>Exam summary</h2>
      <div className="scroll"><table><thead><tr><th>Section</th><th>Total</th><th>Answered</th><th>Not answered</th><th>Marked</th></tr></thead><tbody>
        {sections.map(s => { const l = ordered.filter(x => (x.section || "General") === s); return <tr key={s}><td>{sectionLabel(s)}</td><td>{l.length}</td><td>{l.filter(x => p.answers[x.id]).length}</td><td>{l.filter(x => !p.answers[x.id]).length}</td><td>{l.filter(x => marked[x.id]).length}</td></tr>; })}
      </tbody></table></div>
      <p>Are you sure you want to submit? You cannot change answers afterwards.</p>
      <div className="row"><button className="btn secondary" onClick={() => setSummary(false)}>Go back</button><button className="btn" disabled={p.busy} onClick={() => { setSummary(false); p.onSubmit(); }}>Yes, submit</button></div>
    </div></div>}
  </div>;
}
