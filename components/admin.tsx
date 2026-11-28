"use client";
import { Header, Notice, useProfile } from "@/components/ui";

/** Wraps every admin page: only an admin gets to see the content. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { profile, error } = useProfile("admin");
  return <><Header title="ADMIN" admin /><main className="wrap"><Notice error={error} />
    {profile ? children : !error && <p className="muted">Loading...</p>}</main></>;
}
