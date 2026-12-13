"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Trade = { name: string; years: number };
const FALLBACK: Trade[] = [{ name: "Turner", years: 2 }];

/** The list of trades kept in the database (name and course length in years). */
export function useTrades() {
  const [trades, setTrades] = useState<Trade[]>(FALLBACK);
  useEffect(() => {
    createClient().from("trades").select("name,years").order("sort").then(({ data }) => { if (data?.length) setTrades(data as Trade[]); });
  }, []);
  return trades;
}
