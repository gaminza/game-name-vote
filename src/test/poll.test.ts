import { describe, expect, it } from "vitest";
import { createVoteRows, selectionSchema, summarizeResults, voteSchema } from "@/lib/poll";

describe("Votação do nome do jogo", () => {
  const ids = Array.from({ length: 12 }, (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`);
  it("permite votar em todos os nomes, contando um voto para cada", () => {
    expect(createVoteRows({ optionIds: ids, other: false, suggestion: "" })).toEqual(ids.map((id) => ({ option_id: id, suggestion: null })));
  });
  it("permite enviar nomes e uma sugestão juntos", () => {
    expect(createVoteRows({ optionIds: ids.slice(0, 2), other: true, suggestion: "  Novo Fire  " })).toEqual([
      ...ids.slice(0, 2).map((id) => ({ option_id: id, suggestion: null })), { option_id: null, suggestion: "Novo Fire" },
    ]);
  });
  it("exige ao menos uma escolha e evita nomes duplicados no envio", () => {
    expect(selectionSchema.safeParse({ optionIds: [], other: false, suggestion: "" }).success).toBe(false);
    expect(selectionSchema.safeParse({ optionIds: [...ids, ...ids], other: false, suggestion: "" }).success).toBe(false);
  });
  it("valida Outro mesmo quando há nomes selecionados", () => {
    expect(selectionSchema.safeParse({ optionIds: ids, other: true, suggestion: " " }).success).toBe(false);
  });
  it("calcula porcentagens incluindo os votos em Outro", () => {
    const result = summarizeResults([
      { option_id: "a", name: "Less Fire", position: 1, votes: 1 },
      { option_id: null, name: "Outro", position: 99, votes: 3 },
    ]);
    expect(result.total).toBe(4);
    expect(result.rows.map((row) => [row.name, row.percentage])).toEqual([["Outro", 75], ["Less Fire", 25]]);
  });
  it("mostra zero por cento sem votos e mantém a ordem nos empates", () => {
    const result = summarizeResults([
      { option_id: "b", name: "Pex Fire", position: 2, votes: 0 },
      { option_id: "a", name: "Less Fire", position: 1, votes: 0 },
    ]);
    expect(result.total).toBe(0);
    expect(result.rows.map((row) => [row.name, row.percentage])).toEqual([["Less Fire", 0], ["Pex Fire", 0]]);
  });
  it("permite escolher um nome candidato", () => {
    expect(voteSchema.safeParse({ kind: "option", optionId: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
  });
  it("Outro exige que o usuário digite uma sugestão", () => {
    expect(voteSchema.safeParse({ kind: "other", suggestion: "   " }).success).toBe(false);
    expect(voteSchema.parse({ kind: "other", suggestion: "  Minha aventura  " })).toEqual({ kind: "other", suggestion: "Minha aventura" });
  });
  it("limita sugestões a 80 caracteres", () => {
    expect(voteSchema.safeParse({ kind: "other", suggestion: "a".repeat(80) }).success).toBe(true);
    expect(voteSchema.safeParse({ kind: "other", suggestion: "a".repeat(81) }).success).toBe(false);
  });
});