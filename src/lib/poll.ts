import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const voteSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("option"), optionId: z.uuid() }),
  z.object({ kind: z.literal("other"), suggestion: z.string().trim().min(2, "Digite um nome com pelo menos 2 caracteres.").max(80, "Use no máximo 80 caracteres.") }),
]);

export const pollOptions = queryOptions({
  queryKey: ["poll-options"],
  queryFn: async () => {
    const { data, error } = await supabase.from("poll_options").select("id, name, position").order("position").order("id");
    if (error) throw new Error("Não foi possível carregar a enquete.");
    return data;
  },
});

export async function submitVote(input: z.infer<typeof voteSchema>) {
  const vote = voteSchema.parse(input);
  const { error } = await supabase.from("poll_votes").insert(vote.kind === "other"
    ? { suggestion: vote.suggestion, option_id: null }
    : { option_id: vote.optionId, suggestion: null });
  if (error) throw new Error("Não conseguimos guardar seu voto. Tente novamente.");
}