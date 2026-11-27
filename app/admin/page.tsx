"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {useRouter} from "next/navigation";
type Exam={id:string;title:string;trade:string;year:string;subject:string;is_published:boolean;total_questions:number};
export default function Admin(){
 const [name,setName]=useState("");const [exams,setExams]=useState<Exam[]>([]);const [students,setStudents]=useState(0);const [attempts,setAttempts]=useState(0);const [error,setError]=useState("");
 const router=useRouter();
 useEffect(()=>{(async()=>{const s=createClient();const {data:{user}}=await s.auth.getUser();if(!user){router.replace("/");return;}
 const {data:p}=await s.from("profiles").select("full_name,role").eq("id",user.id).single();
 if(!p||p.role!=="admin"){router.replace("/dashboard");return;}setName(p.full_name);
 const [e,st,at]=await Promise.all([s.from("exams").select("id,title,trade,year,subject,is_published,total_questions").order("created_at",{ascending:false}),s.from("profiles").select("id",{count:"exact",head:true}).eq("role","student"),s.from("attempts").select("id",{count:"exact",head:true})]);
 if(e.error)setError(e.error.message);setExams(e.data||[]);setStudents(st.count||0);setAttempts(at.count||0);
 })();},[router]);
 async function logout(){const s=createClient();await s.auth.signOut();router.replace("/");}
 return <><header className="top"><div className="brand">ITI SMART CBT • ADMIN</div><button className="btn secondary" onClick={logout}>Logout</button></header><main className="wrap"><h1>Admin Dashboard</h1><p>Welcome, {name}</p>{error&&<p className="error">{error}</p>}
 <div className="grid"><div className="card"><div className="muted">Students</div><div className="stat">{students}</div></div><div className="card"><div className="muted">Examinations</div><div className="stat">{exams.length}</div></div><div className="card"><div className="muted">Attempts</div><div className="stat">{attempts}</div></div></div>
 <section className="card"><h2>Examination papers</h2>{exams.length===0?<p>No exams found.</p>:<div style={{overflowX:"auto"}}><table><thead><tr><th>Title</th><th>Trade / Year</th><th>Subject</th><th>Status</th></tr></thead><tbody>{exams.map(e=><tr key={e.id}><td>{e.title}</td><td>{e.trade} / {e.year}</td><td>{e.subject}</td><td>{e.is_published?"Published":"Draft"}</td></tr>)}</tbody></table></div>}</section>
 <p className="muted"><small>Phase 1 starter: full question management, access-code issuance and detailed result reports are the next implementation tasks.</small></p></main></>;
}
