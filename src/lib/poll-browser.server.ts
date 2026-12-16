import { createClient } from "@supabase/supabase-js";
import { getCookie, getRequestUrl, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import type { Database } from "@/integrations/supabase/types";

export function browserToken(create: boolean) {
  setResponseHeader("Cache-Control", "private, no-store");
  const existing = getCookie("poll-browser");
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing;
  if (!create) throw new Error("Não foi possível identificar este navegador. Recarregue a página e permita cookies para votar.");
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const secure = getRequestUrl().protocol === "https:";
  setCookie("poll-browser", token, { httpOnly: true, secure, sameSite: secure ? "none" : "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return token;
}

export function pollPublicClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("A conexão da enquete não está configurada.");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}

export async function readBrowserVotes(token: string) {
  const { data, error } = await pollPublicClient().rpc("browser_poll_state", { p_token: token });
  if (error) throw new Error("Não foi possível conferir seus votos. Tente novamente.");
  return { optionIds: data.flatMap((row) => row.option_id === null ? [] : [row.option_id]), other: data.some((row) => row.option_id === null) };
}