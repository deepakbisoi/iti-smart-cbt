"use client";
import {useEffect,useState} from "react";import {createClient} from "@/lib/supabase/client";import {useParams,useRouter} from "next/navigation";
type Result={score:number;total_questions:number;correct_count:number;wrong_count:number;unanswered_count:number;percentage:number;};
export default function ResultPage(){const {id}=useParams<{id:string}>();const router=useRouter();const [r,setR]=useState<Result|null>(null);const [err,setErr]=useState("");
 useEffect(()=>{(async()=>{const s=createClient();const {data,error}=await s.from("attempts").select("score,total_questions,correct_count,wrong_count,unanswered_count,percentage").eq("id",id).single();if(error)setErr(error.message);else setR(data);})();},[id]);
 return <><header className="top"><div className="brand">ITI SMART CBT • RESULT</div></header><main className="wrap"><section className="card"><h1>Examination Result</h1>{err&&<p className="error">{err}</p>}{r&&<><div className="stat">{r.percentage??0}%</div><p>Score: {r.score} / {r.total_questions}</p><div className="grid"><p>Correct: <b>{r.correct_count}</b></p><p>Wrong: <b>{r.wrong_count}</b></p><p>Unanswered: <b>{r.unanswered_count}</b></p></div></>}<button className="btn" onClick={()=>router.push("/dashboard")}>Back to dashboard</button></section></main></>;
}
