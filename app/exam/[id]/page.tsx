"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {useParams,useRouter} from "next/navigation";

type Q={id:string;question_text:string;options:Record<string,string>;sort_order:number;};
export default function ExamPage(){
 const params=useParams<{id:string}>();const router=useRouter();
 const [code,setCode]=useState("");const [attempt,setAttempt]=useState("");const [questions,setQuestions]=useState<Q[]>([]);
 const [answers,setAnswers]=useState<Record<string,string>>({});const [index,setIndex]=useState(0);const [error,setError]=useState("");const [busy,setBusy]=useState(false);const [ends,setEnds]=useState("");
 async function start(){setBusy(true);setError("");try{const s=createClient();const {data,error}=await s.rpc("start_exam",{p_exam_id:params.id,p_code:code});
 if(error)throw error;const a=typeof data==="string"?data:data.attempt_id;const deadline=typeof data==="object"?data.ends_at:null;
 if(!a)throw new Error("Could not start exam.");setAttempt(a);if(deadline)setEnds(deadline);
 const {data:qs,error:qerr}=await s.rpc("get_attempt_questions",{p_attempt_id:a});if(qerr)throw qerr;setQuestions(qs||[]);
 }catch(e){setError(e instanceof Error?e.message:"Could not start exam.");}finally{setBusy(false);}}
 async function submit(){if(!confirm("Submit your examination now?"))return;setBusy(true);setError("");try{const s=createClient();const {data,error}=await s.rpc("submit_exam_attempt",{p_attempt_id:attempt,p_answers:answers});if(error)throw error;router.push(`/result/${data}`);}catch(e){setError(e instanceof Error?e.message:"Submission failed.");}finally{setBusy(false);}}
 useEffect(()=>{if(!ends)return;const t=setInterval(()=>{if(Date.now()>=new Date(ends).getTime())submit();},1000);return()=>clearInterval(t);},[ends]);
 const q=questions[index];
 return <><header className="top"><div className="brand">ITI SMART CBT • EXAM</div><button className="btn secondary" onClick={()=>router.push("/dashboard")}>Exit</button></header><main className="wrap">
 {!attempt?<section className="card" style={{maxWidth:520,margin:"30px auto"}}><h1>Enter examination code</h1><p className="muted">Enter the code supplied by your instructor.</p><input className="field" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="Examination access code"/>{error&&<p className="error">{error}</p>}<button className="btn" disabled={busy||!code.trim()} onClick={start}>{busy?"Checking...":"Start examination"}</button></section>:
 <section className="card"><div className="row"><span className="tag">Question {index+1} of {questions.length}</span><span className="timer">{ends?new Date(ends).toLocaleTimeString():"Exam in progress"}</span></div>
 {q?<><p className="question">{q.question_text}</p>{Object.entries(q.options).map(([k,v])=><label className="option" key={k}><input type="radio" name={q.id} checked={answers[q.id]===k} onChange={()=>setAnswers(a=>({...a,[q.id]:k}))}/> {k.toUpperCase()}. {v}</label>)}
 <div className="row" style={{marginTop:20}}><button className="btn secondary" disabled={index===0} onClick={()=>setIndex(i=>i-1)}>Previous</button><span>{Object.keys(answers).length} answered</span>{index<questions.length-1?<button className="btn" onClick={()=>setIndex(i=>i+1)}>Next</button>:<button className="btn" disabled={busy} onClick={submit}>Submit exam</button>}</div></>:<p>No questions were returned for this attempt.</p>}
 {error&&<p className="error">{error}</p>}</section>}
 </main></>;
}
