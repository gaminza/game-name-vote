import { createClient } from "@supabase/supabase-js";
import { getCookie, getRequestIP, getRequestUrl, setCookie, setResponseHeader } from "@tanstack/react-start/server";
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

export async function requestNetworkHash() {
  const requestUrl = getRequestUrl();
  const localAddress = ["localhost", "127.0.0.1", "::1"].includes(requestUrl.hostname) ? "127.0.0.1" : "";
  const ip = (getRequestIP({ xForwardedFor: true }) || localAddress).trim();
  if (!ip) throw new Error("Não foi possível identificar sua conexão. Recarregue a página para tentar novamente.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`game-name-poll-network-v1:${ip}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function readBrowserVotes(token: string, networkHash: string) {
  const client = pollPublicClient();
  const [votes, network] = await Promise.all([
    client.rpc("browser_poll_state", { p_token: token }),
    client.rpc("browser_network_status", { p_token: token, p_network_hash: networkHash }),
  ]);
  if (votes.error || network.error) throw new Error("Não foi possível conferir seus votos. Tente novamente.");
  return {
    optionIds: votes.data.flatMap((row) => row.option_id === null ? [] : [row.option_id]),
    other: votes.data.some((row) => row.option_id === null),
    networkBlocked: network.data === true,
  };
}