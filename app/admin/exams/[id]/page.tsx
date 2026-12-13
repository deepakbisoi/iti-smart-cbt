"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice } from "@/components/ui";
import { useTrades } from "@/lib/trades";
import { PATTERNS, SECTIONS, errorText, fetchAll, sectionLabel, when } from "@/lib/util";

type Exam = { id: string; title: string; trade: string; year: string; subject: string; duration_minutes: number; marks_per_question: number; negative_marks: number; is_published: boolean; show_review: boolean; total_questions: number; proctor_camera: boolean; proctor_mic: boolean; max_warnings: number; auto_submit: boolean; pool?: { modules: string[]; count: number } | null };
type Question = { id: string; question_text: string; section: string | null; year: number | null; module: string | null };
type Code = { id: string; label: string | null; is_active: boolean; used_count: number; max_uses: number; expires_at: string | null };

function randomCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => abc[n % abc.length]).join("");
}
function shuffle<T>(list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function Manage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<Exam | null>(null);
  const [bank, setBank] = useState<Question[]>([]); const trades = useTrades(); const [origTrade, setOrigTrade] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [changed, setChanged] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [codes, setCodes] = useState<Code[]>([]);
  const [section, setSection] = useState(SECTIONS[0]);
  const [pattern, setPattern] = useState(PATTERNS[0].id);
  const [bySubject, setBySubject] = useState(SECTIONS[0]); const [poolMods, setPoolMods] = useState<string[]>([]); const [poolCount, setPoolCount] = useState(50); const [byYear, setByYear] = useState(1); const [yearCount, setYearCount] = useState(50);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [code, setCode] = useState(""); const [uses, setUses] = useState(60); const [hours, setHours] = useState(24);
  const [newCode, setNewCode] = useState("");
  const [error, setError] = useState(""); const [ok, setOk] = useState("");

  const loadCodes = useCallback(async () => {
    const { data, error } = await createClient().from("exam_access_codes").select("id,label,is_active,used_count,max_uses,expires_at").eq("exam_id", id).order("created_at", { ascending: false });
    if (error) throw error; setCodes(data || []);
  }, [id]);

  useEffect(() => {
    (async () => {
      try {
        const s = createClient();
        const e = await s.from("exams").select("*").eq("id", id).single(); if (e.error) throw e.error;
        const m = await s.from("exam_questions").select("question_id,sort_order").eq("exam_id", id).order("sort_order"); if (m.error) throw m.error;
        const a = await s.from("attempts").select("id", { count: "exact", head: true }).eq("exam_id", id); if (a.error) throw a.error;
        setBank(await fetchAll<Question>((x, y) => s.from("questions").select("id,question_text,section,year,module").eq("trade", e.data.trade).eq("approval_status", "approved").order("created_at").order("id").range(x, y)));
        setExam(e.data); setOrigTrade(e.data.trade); setPicked((m.data || []).map(x => x.question_id)); setAttempts(a.count || 0);
        await loadCodes();
      } catch (err) { setError(errorText(err)); }
    })();
  }, [id, loadCodes]);

  const say = (message: string, bad = false) => { setError(bad ? message : ""); setOk(bad ? "" : message); window.scrollTo({ top: 0, behavior: "smooth" }); };

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault(); if (!exam) return;
    const { title, trade, year, subject, duration_minutes, marks_per_question, negative_marks, show_review, proctor_camera, proctor_mic, max_warnings, auto_submit } = exam;
    if (trade !== origTrade && picked.length) { say("Change the trade only before choosing questions. Clear the questions first, or make a new exam.", true); return; }
    const { error } = await createClient().from("exams").update({ title, trade, year, subject, duration_minutes, marks_per_question, negative_marks, show_review, proctor_camera, proctor_mic, max_warnings, auto_submit }).eq("id", id);
    if (error) say(errorText(error), true); else if (trade !== origTrade) { say("Trade changed. Reloading..."); setTimeout(() => window.location.reload(), 600); } else say("Details saved.");
  }

  async function buildPattern() {
    const p = PATTERNS.find(x => x.id === pattern)!;
    const short: string[] = [];
    const ids = SECTIONS.flatMap(sec => {
      // questions without a year can be used in any pattern
      const pool = bank.filter(q => q.section === sec && (!q.year || p.years.includes(q.year)));
      const need = p.counts[sec] || 0;
      if (pool.length < need) short.push(`${sectionLabel(sec)} (${pool.length} of ${need})`);
      return shuffle(pool).slice(0, need).map(q => q.id);
    });
    setPicked(ids); setChanged(true);
    const { error } = await createClient().from("exams").update({ marks_per_question: p.marks, duration_minutes: p.minutes }).eq("id", id);
    if (error) { say(errorText(error), true); return; }
    setExam(x => x && { ...x, marks_per_question: p.marks, duration_minutes: p.minutes });
    if (short.length) say(`Not enough approved questions in: ${short.join(", ")}. Picked ${ids.length}.`, true);
    else say(`Picked ${ids.length} questions. Time and marks are set. Now tap “Save questions”.`);
  }

  function buildModules() {
    const ids = Object.entries(chosen).flatMap(([m, n]) => shuffle(bank.filter(q => q.module === m)).slice(0, n).map(q => q.id));
    if (!ids.length) { say("Enter how many questions you want from at least one module.", true); return; }
    setPicked(ids); setChanged(true); say(`Picked ${ids.length} questions from modules. Now tap “Save questions”.`);
  }

  function buildYear() {
    const pool = bank.filter(q => q.year === byYear && q.section === bySubject);
    if (!pool.length) { say(`No approved ${byYear === 1 ? "1st" : "2nd"} year questions yet.`, true); return; }
    const ids = shuffle(pool).slice(0, Math.max(1, yearCount)).map(q => q.id);
    setPicked(ids); setChanged(true); say(`Picked ${ids.length} questions from the whole ${byYear === 1 ? "1st" : "2nd"} year ${sectionLabel(bySubject)}. Now tap “Save questions”.`);
  }

  async function saveFixedRandom() {
    const pool = bank.filter(q => q.year === byYear && q.section === bySubject && !!q.module && poolMods.includes(q.module));
    if (!pool.length) { say("Tick at least one module that has questions.", true); return; }
    const ids = shuffle(pool).slice(0, Math.max(1, poolCount)).map(q => q.id);
    const rank = (qid: string) => { const i = SECTIONS.indexOf(bank.find(q => q.id === qid)?.section || ""); return i < 0 ? 99 : i; };
    ids.sort((a, b) => rank(a) - rank(b));
    const { data, error } = await createClient().rpc("admin_set_exam_questions", { p_exam_id: id, p_question_ids: ids });
    if (error) { say(errorText(error), true); return; }
    setPicked(ids); setChanged(false); setExam(x => x && { ...x, total_questions: data, pool: null, is_published: x.is_published && data > 0 });
    say(`Done. All students will see the same ${data} questions. Tap the button again to pick a different set.`);
  }

  async function savePool() {
    const { data, error } = await createClient().rpc("admin_set_exam_pool", { p_exam_id: id, p_modules: poolMods, p_count: poolCount });
    if (error) { say(errorText(error), true); return; }
    setPicked([]); setChanged(false);
    setExam(x => x && { ...x, total_questions: data, pool: { modules: poolMods, count: poolCount } });
    say(`Random mode is on. Every student gets a different set of ${data} questions.`);
  }

  async function saveQuestions() {
    // keep section order in the paper
    const rank = (qid: string) => { const i = SECTIONS.indexOf(bank.find(q => q.id === qid)?.section || ""); return i < 0 ? 99 : i; };
    const ordered = [...picked].sort((a, b) => rank(a) - rank(b));
    const { data, error } = await createClient().rpc("admin_set_exam_questions", { p_exam_id: id, p_question_ids: ordered });
    if (error) { say(errorText(error), true); return; }
    setPicked(ordered); setChanged(false);
    setExam(x => x && { ...x, total_questions: data, is_published: x.is_published && data > 0 });
    say(`${data} questions saved in this exam.`);
  }

  async function publish(value: boolean) {
    if (value && changed) { say("Save the questions first.", true); return; }
    if (value && !exam?.total_questions) { say("Add and save questions before publishing.", true); return; }
    const { error } = await createClient().from("exams").update({ is_published: value }).eq("id", id);
    if (error) say(errorText(error), true);
    else { setExam(x => x && { ...x, is_published: value }); say(value ? "Exam published. Students can see it now." : "Exam hidden from students."); }
  }

  async function makeCode(e: React.FormEvent) {
    e.preventDefault();
    const value = (code.trim() || randomCode()).toUpperCase();
    const { error } = await createClient().rpc("admin_create_code", { p_exam_id: id, p_code: value, p_max_uses: uses, p_expires_at: new Date(Date.now() + hours * 3600000).toISOString() });
    if (error) { setError(errorText(error)); return; }
    setError(""); setNewCode(value); setCode(""); loadCodes().catch(x => setError(errorText(x)));
  }

  async function toggleCode(c: Code) {
    const { error } = await createClient().from("exam_access_codes").update({ is_active: !c.is_active }).eq("id", c.id);
    if (error) setError(errorText(error)); else loadCodes().catch(x => setError(errorText(x)));
  }

  async function remove() {
    if (!confirm(`Delete this exam, its codes and ${attempts} attempt(s)/result(s)? This cannot be undone.`)) return;
    const { error } = await createClient().rpc("admin_delete_exam", { p_exam_id: id });
    if (error) say(errorText(error), true); else router.replace("/admin/exams");
  }

  if (!exam) return <><Notice error={error} />{!error && <p className="muted">Loading...</p>}</>;
  const set = (k: keyof Exam, v: string | number | boolean) => setExam({ ...exam, [k]: v });
  const text = (label: string, k: "title" | "trade" | "year" | "subject") => <><label>{label}</label><input className="field" required={k === "title"} value={exam[k] || ""} onChange={e => set(k, e.target.value)} /></>;
  const num = (label: string, k: "duration_minutes" | "marks_per_question" | "negative_marks", min: number, step: number) => <><label>{label}</label><input className="field" type="number" required min={min} step={step} value={exam[k]} onChange={e => set(k, e.target.value === "" ? "" : Number(e.target.value))} /></>;

  return <>
    <h1>{exam.title}</h1><Notice error={error} ok={ok} />
    <div className="actions">
      <button className="btn" onClick={() => publish(!exam.is_published)}>{exam.is_published ? "Unpublish" : "Publish exam"}</button>
      <Link className="btn secondary" href={`/admin/exams/${id}/print`}>Print question paper</Link>
      <Link className="btn secondary" href={`/admin/results?exam=${id}`}>Results ({attempts})</Link>
    </div>

    <section className="card"><h2>1. Details</h2><form onSubmit={saveDetails}>
      {text("Title", "title")}<label>Trade</label><select className="field" value={exam.trade} onChange={e => set("trade", e.target.value)}>{[...new Set([exam.trade, ...trades.map(t => t.name)])].map(t => <option key={t}>{t}</option>)}</select>{text("Year", "year")}{text("Subject", "subject")}
      {num("Duration (minutes)", "duration_minutes", 1, 1)}{num("Marks per question", "marks_per_question", 0.25, 0.25)}{num("Negative marks per wrong answer", "negative_marks", 0, 0.01)}
      <label className="check"><input type="checkbox" checked={exam.show_review} onChange={e => set("show_review", e.target.checked)} /> Let students see correct answers after submitting (turn on after everyone has finished)</label>
      <h3>Exam monitoring (anti-cheating)</h3>
      <label className="check"><input type="checkbox" checked={exam.proctor_camera} onChange={e => set("proctor_camera", e.target.checked)} /> Camera: face missing, second person, excess movement, covered camera</label>
      <label className="check"><input type="checkbox" checked={exam.proctor_mic} onChange={e => set("proctor_mic", e.target.checked)} /> Microphone: talking or loud sound</label>
      <label className="check"><input type="checkbox" checked={exam.auto_submit} onChange={e => set("auto_submit", e.target.checked)} /> End the exam automatically after too many warnings (poor light or a weak phone can then end it unfairly)</label>
      {exam.auto_submit ? <><label>End the exam at warning number</label><input className="field" type="number" min={1} max={20} required value={exam.max_warnings} onChange={e => set("max_warnings", e.target.value === "" ? "" : Number(e.target.value))} /></>
        : <p className="muted"><small>Off (recommended): the student continues, and you see every warning in Results.</small></p>}
      <p className="muted"><small>Switching tabs and leaving full screen also count when either option is on. In a noisy lab, turn the microphone off.</small></p>
      <button className="btn">Save details</button>
    </form></section>

    <section className="card"><h2>2. Questions ({picked.length} selected)</h2>
      {attempts > 0 && <p className="error">Students have attempted this exam, so its questions are locked.</p>}
      <p>{SECTIONS.map(x => <span className="tag" key={x} style={{ marginRight: 6 }}>{x}: {picked.filter(p => bank.find(q => q.id === p)?.section === x).length}</span>)}</p>
      <label>Paper pattern</label><select className="field" value={pattern} onChange={e => setPattern(e.target.value)}>{PATTERNS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <button className="btn secondary" disabled={attempts > 0} onClick={buildPattern}>Build paper</button>
      <details className="gap-top" open><summary><b>Or build by year, subject and module</b></summary>
        <label>Year</label><select className="field" value={byYear} onChange={e => { setByYear(Number(e.target.value)); setChosen({}); setPoolMods([]); }}><option value={1}>1st year</option><option value={2}>2nd year</option></select>
        <label>Subject</label><select className="field" value={bySubject} onChange={e => { setBySubject(e.target.value); setChosen({}); setPoolMods([]); }}>{SECTIONS.map(x => <option key={x} value={x}>{sectionLabel(x)}</option>)}</select>
        {(() => { const here = bank.filter(q => q.year === byYear && q.section === bySubject); const names = [...new Set(here.map(q => q.module).filter(Boolean) as string[])].sort();
          return <>
        <div className="card"><b>Choose modules and how many questions</b>
          {exam.pool && <p><b>Now: different random questions for every student ({exam.pool.count} each).</b></p>}
          {!exam.pool && exam.total_questions > 0 && <p><b>Now: the same {exam.total_questions} questions for every student.</b></p>}
          <label className="check"><input type="checkbox" checked={!!names.length && names.every(m => poolMods.includes(m))} onChange={e => setPoolMods(e.target.checked ? [...new Set([...poolMods, ...names])] : poolMods.filter(m => !names.includes(m)))} /> <b>All {sectionLabel(bySubject)} modules ({here.length} questions)</b></label>
          {names.map(m => <label className="check" key={m}><input type="checkbox" checked={poolMods.includes(m)} onChange={e => setPoolMods(e.target.checked ? [...poolMods, m] : poolMods.filter(x => x !== m))} /> {m} <small className="muted">({here.filter(q => q.module === m).length})</small></label>)}
          <label>Questions per student</label><input className="field" type="number" min={1} max={300} value={poolCount} onChange={e => setPoolCount(Number(e.target.value))} />
          <button className="btn" disabled={attempts > 0 || !poolMods.length} onClick={saveFixedRandom}>Option 1: Same questions for every student (picked automatically)</button>
          <button className="btn" disabled={attempts > 0 || !poolMods.length} onClick={savePool}>Option 2: Different random questions for every student</button>
          <p className="muted">Option 1 picks the questions once, so everyone gets the same paper. Tap it again for a new set. Option 2 gives each student a different set, so you never need to pick again.</p></div>
        <div className="card gap-top"><b>Advanced: choose how many from each module</b>
          <p className="muted">{here.length} approved questions available. Picked at random once; then tap “Save questions”.</p>
          <label>Number of questions</label><input className="field" type="number" min={1} value={yearCount} onChange={e => setYearCount(Number(e.target.value))} />
          <button className="btn secondary" disabled={attempts > 0} onClick={buildYear}>Pick from whole subject</button>
          {names.map(m => { const n = here.filter(q => q.module === m).length; return <div key={m}><label>{m} <small className="muted">({n} available)</small></label>
            <input className="field" type="number" min={0} max={n} placeholder="0" value={chosen[m] || ""} onChange={e => setChosen({ ...chosen, [m]: Math.min(n, Math.max(0, Number(e.target.value))) })} /></div>; })}
          <button className="btn secondary" disabled={attempts > 0} onClick={buildModules}>Pick from modules</button></div></>; })()}
      </details>
      <div className="actions gap-top"><button className="btn" disabled={attempts > 0 || !changed} onClick={saveQuestions}>Save questions</button>
        <button className="link" disabled={attempts > 0 || !picked.length} onClick={() => { setPicked([]); setChanged(true); }}>Clear all</button></div>
      <label className="gap-top" style={{ display: "block" }}>Choose by hand</label>
      <select className="field" value={section} onChange={e => setSection(e.target.value)}>{SECTIONS.map(x => <option key={x}>{x}</option>)}<option value="">No section</option></select>
      <div style={{ maxHeight: 360, overflow: "auto" }}>{bank.filter(q => (q.section || "") === section).map(q => <label className="pick" key={q.id}>
        <input type="checkbox" disabled={attempts > 0} checked={picked.includes(q.id)} onChange={e => { setPicked(e.target.checked ? [...picked, q.id] : picked.filter(x => x !== q.id)); setChanged(true); }} />
        <span>{q.question_text}</span></label>)}
        {!bank.some(q => (q.section || "") === section) && <p className="muted">No questions here. <Link className="link" href="/admin/questions">Add questions</Link></p>}
      </div>
    </section>

    <section className="card"><h2>3. Access codes</h2>
      {newCode && <><p>Tell this code to your students. <b>Note it now</b>, because it cannot be shown again.</p><div className="codebox">{newCode}</div></>}
      <form onSubmit={makeCode}>
        <label>Code (leave empty for a random code)</label><input className="field" minLength={4} autoCapitalize="characters" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        <label>How many students can use it</label><input className="field" type="number" min={1} required value={uses} onChange={e => setUses(Number(e.target.value))} />
        <label>Valid for (hours)</label><input className="field" type="number" min={1} required value={hours} onChange={e => setHours(Number(e.target.value))} />
        <button className="btn">Create code</button>
      </form>
      {codes.length > 0 && <div className="scroll"><table><thead><tr><th>Code</th><th>Used</th><th>Valid until</th><th></th></tr></thead><tbody>{codes.map(c => <tr key={c.id}>
        <td>{c.label || "hidden"}</td><td>{c.used_count}/{c.max_uses}</td><td>{c.expires_at ? when(c.expires_at) : "No limit"}</td>
        <td><button className="link" onClick={() => toggleCode(c)}>{c.is_active ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table></div>}
    </section>
    <button className="btn danger" onClick={remove}>Delete exam</button>
  </>;
}
export default function Page() { return <AdminShell><Manage /></AdminShell>; }
