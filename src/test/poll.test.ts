import { describe, expect, it } from "vitest";
import { voteSchema } from "@/lib/poll";

describe("Votação do nome do jogo", () => {
  it("permite escolher um nome candidato", () => {
    expect(voteSchema.safeParse({ kind: "option", optionId: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
  });
  it("Outro exige que o usuário digite uma sugestão", () => {
    expect(voteSchema.safeParse({ kind: "other", suggestion: "   " }).success).toBe(false);
    expect(voteSchema.parse({ kind: "other", suggestion: "  Minha aventura  " })).toEqual({ kind: "other", suggestion: "Minha aventura" });
  });
});