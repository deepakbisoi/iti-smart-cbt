"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { errorText } from "@/lib/util";

export type Profile = { id: string; full_name: string; role: string; trade: string | null; student_code: string | null; is_owner?: boolean };

/** Loads the signed-in profile; sends people to the correct area. */
export function useProfile(need?: "admin" | "student") {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    (async () => {
      try {
        const s = createClient();
        const { data: { session } } = await s.auth.getSession();
        if (!session) { router.replace("/"); return; }
        let cached: Profile | null = null;
        try { const c = JSON.parse(sessionStorage.getItem("iti-prof") || "null"); if (c && c.id === session.user.id) cached = c; } catch { /* storage blocked */ }
        const fetchP = async () => { const r = await s.from("profiles").select("id,full_name,role,trade,student_code,is_owner").eq("id", session.user.id).maybeSingle(); if (r.error) throw r.error; return r.data; };
        let data = cached;
        if (cached) fetchP().then(d => { if (d) { try { sessionStorage.setItem("iti-prof", JSON.stringify(d)); } catch { /* ignore */ } } }).catch(() => {});
        else { data = await fetchP(); if (data) { try { sessionStorage.setItem("iti-prof", JSON.stringify(data)); } catch { /* ignore */ } } }
        if (!data) { setError("Your profile is not set up. Contact the administrator."); return; }
        if (need === "admin" && data.role !== "admin") { router.replace("/dashboard"); return; }
        if (need === "student" && data.role === "admin") { router.replace("/admin"); return; }
        setProfile(data);
      } catch (e) { setError(errorText(e)); }
    })();
  }, [need, router]);
  return { profile, error };
}

export function Header({ title, admin, children }: { title?: string; admin?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  async function logout() { try { sessionStorage.removeItem("iti-prof"); } catch { /* ignore */ } await createClient().auth.signOut(); router.replace("/"); }
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    if (!admin) return;
    (async () => {
      try {
        const s = createClient(); const { data: { session } } = await s.auth.getSession(); if (!session) return;
        try { const c = JSON.parse(sessionStorage.getItem("iti-prof") || "null"); if (c && c.id === session.user.id && typeof c.is_owner === "boolean") { setOwner(c.is_owner); return; } } catch { /* storage blocked */ }
        const { data } = await s.from("profiles").select("is_owner").eq("id", session.user.id).maybeSingle();
        setOwner(!!data?.is_owner);
      } catch { /* menu stays short */ }
    })();
  }, [admin]);
  const links = admin
    ? [["/admin", "Home"], ...(owner ? [["/admin/questions", "Questions"], ["/admin/colleges", "Colleges"]] : []), ["/admin/exams", "Exams"], ["/admin/students", "Students"], ["/admin/admins", "Admins"], ["/admin/results", "Results"], ["/account", "Account"]]
    : [];
  return (
    <div className="no-print">
      <header className="top">
        <div className="brand">ITI Topper{title ? ` • ${title}` : ""}</div>
        {children ?? <button className="btn secondary" onClick={logout}>Logout</button>}
      </header>
      {admin && (
        <nav className="nav">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className={path === href || (href !== "/admin" && path.startsWith(href)) ? "active" : ""}>{label}</Link>
          ))}
        </nav>
      )}
    </div>
  );
}

export function Notice({ error, ok }: { error?: string; ok?: string }) {
  return <>{error && <p className="error" role="alert">{error}</p>}{ok && <p className="success" role="status">{ok}</p>}</>;
}

export function Picture({ src }: { src?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="qimg" src={src} alt="Figure for this question" /> : null;
}
