"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {useRouter} from "next/navigation";

type Exam={id:string;title:string;trade:string;year:string;subject:string;duration_minutes:number;total_questions:number;};
export default function Dashboard(){
 const [name,setName]=useState("Student");const [role,setRole]=useState("student");const [exams,setExams]=useState<Exam[]>([]);const [error,setError]=useState("");
 const router=useRouter();
 useEffect(()=>{(async()=>{const s=createClient();const {data:{user}}=await s.auth.getUser();if(!user){router.replace("/");return;}
 const {data:profile}=await s.from("profiles").select("full_name,role,trade").eq("id",user.id).single();
 if(!profile){setError("Your profile is not configured. Contact the administrator.");return;}
 setName(profile.full_name);setRole(profile.role);
 if(profile.role==="admin"){router.replace("/admin");return;}
 const {data,error}=await s.from("exams").select("id,title,trade,year,subject,duration_minutes,total_questions").eq("is_published",true).order("created_at",{ascending:false});
 if(error)setError(error.message);else setExams(data||[]);
 })();},[router]);
 async function logout(){const s=createClient();await s.auth.signOut();router.replace("/");}
 return <><header className="top"><div className="brand">ITI SMART CBT</div><button className="btn secondary" onClick={logout}>Logout</button></header>
 <main className="wrap"><h1>Student Dashboard</h1><p>Welcome, <b>{name}</b> <span className="tag">{role}</span></p>{error&&<p className="error">{error}</p>}
 <h2>Available examinations</h2><div className="grid">{exams.map(x=><article className="card" key={x.id}><span className="tag">{x.trade} • {x.year}</span><h3>{x.title}</h3><p className="muted">{x.subject}</p><p>{x.total_questions} questions • {x.duration_minutes} minutes</p><button className="btn" onClick={()=>router.push(`/exam/${x.id}`)}>Open exam</button></article>)}
 {exams.length===0&&!error&&<p className="muted">No published examinations are available.</p>}</div></main></>;
}
