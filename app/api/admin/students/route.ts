// Runs only on the server. The service-role key never reaches the browser.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { errorText, loginEmail } from "@/lib/util";

const fail = (message: string, status = 400) => NextResponse.json({ message }, { status });
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon) return fail("Supabase settings are missing on the server.", 500);
  if (!secret) return fail("To manage students, add SUPABASE_SERVICE_ROLE_KEY in Vercel → Settings → Environment Variables, then redeploy.", 500);

  try {
    // 1. The caller must be a signed-in admin
    const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!token) return fail("Please log in again.", 401);
    const caller = createClient(url, anon, { ...options, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: userError } = await caller.auth.getUser(token);
    if (userError || !user) return fail("Please log in again.", 401);
    const { data: isAdmin, error: roleError } = await caller.rpc("is_admin");
    if (roleError || isAdmin !== true) return fail("Admin only.", 403);

    const admin: SupabaseClient = createClient(url, secret, options);
    const body = await request.json();

    if (body.action === "create") {
      const list: unknown[] = Array.isArray(body.students) ? body.students.slice(0, 10) : [];
      let created = 0; const failed: string[] = [];
      for (const item of list) {
        const s = item as Record<string, unknown>;
        const name = String(s.name || "").trim(), login = String(s.login || "").trim(), password = String(s.password || "");
        if (!name || !login || password.length < 6) { failed.push(`${login || name || "row"}: name, ID and a 6+ character password are needed`); continue; }
        const { data, error } = await admin.auth.admin.createUser({ email: loginEmail(login), password, email_confirm: true });
        if (error || !data.user) { failed.push(`${login}: ${error?.message || "could not create"}`); continue; }
        const { error: profileError } = await admin.from("profiles").upsert({
          id: data.user.id, full_name: name, role: "student", trade: String(s.trade || "Turner"),
          student_code: login.includes("@") ? null : login.toUpperCase(),
        });
        if (profileError) { await admin.auth.admin.deleteUser(data.user.id); failed.push(`${login}: ${profileError.message}`); continue; }
        created++;
      }
      return NextResponse.json({ created, failed });
    }

    // 2. Reset and delete work on student accounts only
    const id = String(body.id || "");
    const { data: target } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
    if (target?.role !== "student") return fail("Student not found.", 404);

    if (body.action === "reset") {
      if (String(body.password || "").length < 6) return fail("Password needs at least 6 characters.");
      const { error } = await admin.auth.admin.updateUserById(id, { password: String(body.password) });
      if (error) return fail(error.message);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "delete") {
      const purge = await caller.rpc("admin_purge_student", { p_id: id });
      if (purge.error) return fail(purge.error.message);
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) return fail(error.message);
      return NextResponse.json({ ok: true });
    }
    return fail("Unknown action.");
  } catch (e) { return fail(errorText(e), 500); }
}
