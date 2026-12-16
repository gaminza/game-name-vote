import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const voteSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("option"), optionId: z.uuid() }),
  z.object({ kind: z.literal("other"), suggestion: z.string().trim().min(2, "Digite um nome com pelo menos 2 caracteres.").max(80, "Use no máximo 80 caracteres.") }),
]);

export const selectionSchema = z.object({
  optionIds: z.array(z.uuid()).refine((ids) => new Set(ids).size === ids.length, "Não repita um nome."),
  other: z.boolean(),
  suggestion: z.string(),
}).superRefine((selection, ctx) => {
  if (selection.optionIds.length === 0 && !selection.other) {
    ctx.addIssue({ code: "custom", message: "Escolha pelo menos um nome ou sugira outro." });
  }
  if (selection.other) {
    const result = voteSchema.safeParse({ kind: "other", suggestion: selection.suggestion });
    if (!result.success) ctx.addIssue({ code: "custom", message: result.error.issues[0]?.message ?? "Digite uma sugestão válida." });
  }
});

export function createVoteRows(input: z.infer<typeof selectionSchema>) {
  const selection = selectionSchema.parse(input);
  const rows: { option_id: string | null; suggestion: string | null }[] = selection.optionIds.map((id) => ({ option_id: id, suggestion: null }));
  if (selection.other) rows.push({ option_id: null, suggestion: selection.suggestion.trim() });
  return rows;
}

export const pollOptions = queryOptions({
  queryKey: ["poll-options"],
  queryFn: async () => {
    const { data, error } = await supabase.from("poll_options").select("id, name, position").order("position").order("id");
    if (error) throw new Error("Não foi possível carregar a enquete.");
    return data;
  },
});

export type PollResult = { option_id: string | null; name: string; position: number; votes: number };

export function summarizeResults(rows: PollResult[]) {
  const total = rows.reduce((sum, row) => sum + row.votes, 0);
  return { total, rows: [...rows].sort((a, b) => b.votes - a.votes || a.position - b.position).map((row) => ({
    ...row, percentage: total === 0 ? 0 : row.votes / total * 100,
  })) };
}

export const pollResults = queryOptions({
  queryKey: ["poll-results"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("get_poll_results");
    if (error) throw new Error("Não foi possível carregar os resultados.");
    return summarizeResults(data);
  },
  staleTime: 0,
});

export async function submitVote(input: z.infer<typeof selectionSchema>) {
  const { error } = await supabase.from("poll_votes").insert(createVoteRows(input));
  if (error) throw new Error("Não conseguimos guardar seus votos. Tente novamente.");
}