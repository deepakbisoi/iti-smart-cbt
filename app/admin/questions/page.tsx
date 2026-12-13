"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AdminShell } from "@/components/admin";
import { Notice, Picture } from "@/components/ui";
import { MODULES } from "@/lib/modules";
import { useTrades } from "@/lib/trades";
import { OPTION_KEYS, SECTIONS, downloadCsv, errorText, fetchAll, parseCsv } from "@/lib/util";

type Question = { id: string; question_text: string; options: Record<string, string>; correct_option: string; section: string | null; image_url: string | null; explanation: string | null; approval_status: string; trade: string; year: number | null; module: string | null; practice_ok: boolean };
const blank = { id: "", trade: "Turner", question_text: "", options: { a: "", b: "", c: "", d: "" } as Record<string, string>, correct_option: "a", section: SECTIONS[0], image_url: "", explanation: "", approval_status: "approved", year: 1, module: "", practice_ok: true };

function Bank() {
  const [list, setList] = useState<Question[]>([]);
  const [form, setForm] = useState<typeof blank | null>(null);
  const trades = useTrades(); const [tradeF, setTradeF] = useState("Turner");
  const [yearF, setYearF] = useState(""); const [section, setSection] = useState(""); const [module, setModule] = useState(""); const [state, setState] = useState(""); const [search, setSearch] = useState(""); const [shown, setShown] = useState(50);
  const [error, setError] = useState(""); const [ok, setOk] = useState(""); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = createClient();
      setList(await fetchAll<Question>((a, b) => s.from("questions").select("id,question_text,options,correct_option,section,image_url,explanation,approval_status,trade,year,module,practice_ok").order("created_at", { ascending: false }).order("id").range(a, b)));
    } catch (e) { setError(errorText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function open(q?: Question) {
    setError(""); setOk("");
    setForm(q ? { ...blank, ...q, correct_option: q.correct_option.toLowerCase(), section: q.section || SECTIONS[0], image_url: q.image_url || "", explanation: q.explanation || "", year: q.year || 1, module: q.module || "", options: { ...blank.options, ...q.options } } : { ...blank, trade: tradeF, section: section || SECTIONS[0] });
    window.scrollTo({ top: 0 });
  }

  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError("Picture must be smaller than 2 MB."); return; }
    setBusy(true); setError("");
    try {
      const s = createClient();
      const path = `${crypto.randomUUID()}.${(file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      const { error } = await s.storage.from("question-images").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const url = s.storage.from("question-images").getPublicUrl(path).data.publicUrl;
      setForm(f => f && { ...f, image_url: url });
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    const options = Object.fromEntries(Object.entries(form.options).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    if (!options[form.correct_option]) { setError("The correct answer option is empty."); return; }
    if (Object.keys(options).length < 2) { setError("Enter at least two options."); return; }
    setBusy(true); setError("");
    const { id, ...rest } = form;
    const row = { trade: rest.trade, question_text: rest.question_text.trim(), options, correct_option: rest.correct_option, section: rest.section, image_url: rest.image_url.trim() || null, explanation: rest.explanation.trim() || null, approval_status: rest.approval_status, year: rest.year, module: rest.module.trim() || null, practice_ok: rest.practice_ok };
    const s = createClient();
    const { error } = id ? await s.from("questions").update(row).eq("id", id) : await s.from("questions").insert(row);
    setBusy(false);
    if (error) { setError(errorText(error)); return; }
    setForm(null); setOk("Question saved."); load();
  }

  async function remove(q: Question) {
    if (!confirm("Delete this question?")) return;
    setError(""); setOk("");
    const { error } = await createClient().from("questions").delete().eq("id", q.id);
    if (error) setError(error.code === "23503" ? "This question is used in an exam or result, so it cannot be deleted. Edit it and set status to “Hidden”." : errorText(error));
    else { setOk("Question deleted."); load(); }
  }

  async function importCsv(file?: File) {
    if (!file) return;
    setBusy(true); setError(""); setOk("");
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) throw new Error("The file has no questions. Use the sample file as the format.");
      const have = new Set(list.map(q => q.trade.toLowerCase() + "|" + q.question_text.trim().toLowerCase() + "|" + (q.section || "")));
      const problems: string[] = []; const add: object[] = [];
      rows.forEach((r, i) => {
        const sec = SECTIONS.find(x => x.toLowerCase() === (r.section || "").toLowerCase());
        const answer = (r.answer || "").toLowerCase();
        const options = Object.fromEntries(OPTION_KEYS.filter(k => r[k]).map(k => [k, r[k]]));
        if (!r.question || !sec || !options[answer] || Object.keys(options).length < 2) { problems.push(String(i + 2)); return; }
        const tr = trades.find(t => t.name.toLowerCase() === (r.trade || tradeF).toLowerCase());
        if (!tr) { problems.push(String(i + 2)); return; }
        const key = tr.name.toLowerCase() + "|" + r.question.toLowerCase() + "|" + sec;
        if (have.has(key)) return;
        have.add(key);
        add.push({ trade: tr.name, year: r.year === "2" ? 2 : r.year === "1" ? 1 : null, module: r.module || null, question_text: r.question, section: sec, options, correct_option: answer, image_url: r.image_url || null, explanation: r.explanation || null, approval_status: "approved" });
      });
      if (problems.length) throw new Error(`Nothing was imported. Please correct row(s): ${problems.slice(0, 20).join(", ")}`);
      if (add.length) { const { error } = await createClient().from("questions").insert(add); if (error) throw error; }
      setOk(`${add.length} question(s) imported. ${rows.length - add.length} duplicate(s) skipped.`); load();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  async function importOdia(file?: File) {
    if (!file) return;
    setBusy(true); setError(""); setOk("");
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) throw new Error("The file has no rows.");
      const payload = rows.map(r => ({ question: r.question, section: r.section || null, question_or: r.question_or || "", explanation_or: r.explanation_or || "",
        options_or: Object.fromEntries(OPTION_KEYS.filter(k => r[k + "_or"]).map(k => [k, r[k + "_or"]])) }));
      let done = 0;
      for (let i = 0; i < payload.length; i += 200) {
        const { data, error } = await createClient().rpc("admin_set_odia", { p_rows: payload.slice(i, i + 200) });
        if (error) throw error; done += Number(data) || 0;
      }
      setOk(`Odia added to ${done} question(s).`); load();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  const sample = () => downloadCsv("questions-sample.csv", [
    ["trade", "year", "module", "section", "question", "a", "b", "c", "d", "answer", "explanation", "image_url"],
    ["Turner", "1", "M1 Occupational Safety", "Theory", "Which tool is used to mark lines on a metal surface?", "Scriber", "Chisel", "File", "Hammer", "a", "A scriber scratches fine lines.", ""],
    ["Turner", "1", "W1 Calculation & Science (1st Year)", "Workshop Calculation & Science", "How many millimetres are there in 2.5 metres?", "25", "250", "2500", "25000", "c", "1 m = 1000 mm", ""],
  ]);

  const modules = [...new Set([...(tradeF === "Turner" ? MODULES : []).filter(m => (!yearF || m.year === Number(yearF)) && (!section || m.section === section)).map(m => m.name), ...list.filter(q => q.trade === tradeF && (!yearF || q.year === Number(yearF)) && (!section || q.section === section)).map(q => q.module).filter(Boolean) as string[]])];
  const filtered = list.filter(q => q.trade === tradeF && (!yearF || q.year === Number(yearF)) && (!section || (section === "-" ? !q.section : q.section === section)) && (!module || q.module === module) && (!state || q.approval_status === state) && q.question_text.toLowerCase().includes(search.toLowerCase()));
  const drafts = filtered.filter(q => q.approval_status !== "approved");

  async function approveAll() {
    if (!confirm(`Approve ${drafts.length} question(s) shown by the current filter? Approve only after checking them.`)) return;
    setBusy(true); setError(""); setOk("");
    const s = createClient();
    for (let i = 0; i < drafts.length; i += 100) {
      const { error } = await s.from("questions").update({ approval_status: "approved" }).in("id", drafts.slice(i, i + 100).map(q => q.id));
      if (error) { setError(errorText(error)); setBusy(false); load(); return; }
    }
    setBusy(false); setOk(`${drafts.length} question(s) approved.`); load();
  }
  return <>
    <h1>Question Bank</h1><Notice error={form ? "" : error} ok={ok} />
    {form ? <section className="card"><h2>{form.id ? "Edit question" : "New question"}</h2><form onSubmit={save}>
      <label>Trade</label><select className="field" value={form.trade} onChange={e => setForm({ ...form, trade: e.target.value })}>{trades.map(t => <option key={t.name}>{t.name}</option>)}</select>
      <label>Section</label><select className="field" value={form.section} onChange={e => setForm({ ...form, section: e.target.value })}>{SECTIONS.map(x => <option key={x}>{x}</option>)}</select>
      <label>Year</label><select className="field" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })}><option value={1}>1st year</option><option value={2}>2nd year</option></select>
      <label>Module</label><input className="field" list="modules" value={form.module} onChange={e => setForm({ ...form, module: e.target.value })} placeholder="Choose or type a module name" /><datalist id="modules">{MODULES.filter(m => m.section === form.section && m.year === form.year).map(m => <option key={m.name} value={m.name} />)}</datalist>
      <label className="check"><input type="checkbox" checked={form.practice_ok} onChange={e => setForm({ ...form, practice_ok: e.target.checked })} /> Students may see this in practice tests (untick to keep it only for official exams)</label>
      <label>Question</label><textarea className="field" required value={form.question_text} onChange={e => setForm({ ...form, question_text: e.target.value })} />
      {OPTION_KEYS.map(k => <div key={k}><label>Option {k.toUpperCase()}</label><input className="field" required={k === "a" || k === "b"} value={form.options[k]} onChange={e => setForm({ ...form, options: { ...form.options, [k]: e.target.value } })} /></div>)}
      <label>Correct answer</label><select className="field" value={form.correct_option} onChange={e => setForm({ ...form, correct_option: e.target.value })}>{OPTION_KEYS.map(k => <option key={k} value={k}>{k.toUpperCase()}</option>)}</select>
      <label>Picture (optional)</label><input className="field" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => upload(e.target.files?.[0])} />
      {form.image_url && <><Picture src={form.image_url} /><button type="button" className="link danger" onClick={() => setForm({ ...form, image_url: "" })}>Remove picture</button><br /></>}
      <label>Explanation (shown in answer review, optional)</label><textarea className="field" value={form.explanation} onChange={e => setForm({ ...form, explanation: e.target.value })} />
      <label>Status</label><select className="field" value={form.approval_status} onChange={e => setForm({ ...form, approval_status: e.target.value })}><option value="approved">Approved (can be used)</option><option value="draft">Hidden</option></select>
      <Notice error={error} />
      <div className="actions"><button className="btn" disabled={busy}>{busy ? "Please wait..." : "Save question"}</button><button type="button" className="btn secondary" onClick={() => { setForm(null); setError(""); }}>Cancel</button></div>
    </form></section> : <section className="card">
      <div className="actions"><button className="btn" onClick={() => open()}>+ Add question</button>
        <label className="btn secondary">{busy ? "Importing..." : "Import CSV"}<input type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={e => { importCsv(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <label className="btn secondary">{busy ? "Working..." : "Add Odia (CSV)"}<input type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={e => { importOdia(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <button className="link" onClick={sample}>Download sample CSV</button></div>
    </section>}
    <section className="card">
      <label htmlFor="tf">Trade</label><select id="tf" className="field" value={tradeF} onChange={e => { setTradeF(e.target.value); setModule(""); setShown(50); }}>{trades.map(t => <option key={t.name} value={t.name}>{t.name} ({list.filter(q => q.trade === t.name).length})</option>)}</select>
      <p>{SECTIONS.map(x => <span className="tag" key={x} style={{ marginRight: 6 }}>{x}: {list.filter(q => q.trade === tradeF && q.section === x && q.approval_status === "approved").length}</span>)}</p>
      <select className="field" value={yearF} onChange={e => { setYearF(e.target.value); setModule(""); setShown(50); }}><option value="">All years</option><option value="1">1st year</option><option value="2">2nd year</option></select>
      <select className="field" value={section} onChange={e => { setSection(e.target.value); setModule(""); setShown(50); }}><option value="">All sections</option>{SECTIONS.map(x => <option key={x}>{x}</option>)}<option value="-">No section</option></select>
      <select className="field" value={module} onChange={e => { setModule(e.target.value); setShown(50); }}><option value="">All modules</option>{modules.map(x => <option key={x}>{x}</option>)}</select>
      <select className="field" value={state} onChange={e => { setState(e.target.value); setShown(50); }}><option value="">Any status</option><option value="draft">Waiting for approval (draft)</option><option value="approved">Approved</option></select>
      <input className="field" placeholder="Search questions" value={search} onChange={e => setSearch(e.target.value)} />
      <p className="muted">{filtered.length} question(s)</p>
      {drafts.length > 0 && <button className="btn" disabled={busy} onClick={approveAll}>Approve {drafts.length} shown draft(s)</button>}
      {filtered.slice(0, shown).map(q => <div className="pick" key={q.id}><div style={{ flex: 1 }}>
        <b>{q.question_text}</b><div className="muted"><small>{q.section || "No section"}{q.module ? ` • ${q.module}` : ""} • Answer {q.correct_option.toUpperCase()}: {q.options[q.correct_option.toLowerCase()]}{q.image_url ? " • 🖼" : ""}{q.approval_status !== "approved" ? " • Hidden" : ""}</small></div>
        <div className="actions"><button className="link" onClick={() => open(q)}>Edit</button><button className="link danger" onClick={() => remove(q)}>Delete</button></div>
      </div></div>)}
      {filtered.length > shown && <button className="btn secondary gap-top" onClick={() => setShown(shown + 50)}>Show more</button>}
    </section>
  </>;
}
export default function Page() { return <AdminShell><Bank /></AdminShell>; }
