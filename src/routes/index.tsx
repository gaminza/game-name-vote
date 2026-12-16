import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ArrowRight, ChartNoAxesColumnIncreasing, Check, CheckCheck, ListChecks, Lightbulb, LockKeyhole } from "lucide-react";
import { pollOptions, pollResults, selectionSchema } from "@/lib/poll";
import { getBrowserVotes, submitBrowserVotes } from "@/lib/poll-browser.functions";
import { z } from "zod";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ tab: z.string().optional() }),
  loaderDeps: ({ search }) => ({ results: search.tab === "resultados" }),
  head: () => ({ meta: [
    { title: "Nome em jogo — Escolha o nome do nosso próximo jogo" },
    { name: "description", content: "Ajude a escolher o nome de um jogo em desenvolvimento. Vote nos nomes que gostar ou sugira uma nova ideia." },
    { property: "og:title", content: "Nome em jogo — Seu voto faz parte da história" },
    { property: "og:description", content: "Escolha quantos nomes quiser ou envie sua própria ideia." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(pollOptions);
    if (deps.results) await context.queryClient.fetchQuery(pollResults);
  },
  errorComponent: ({ reset }) => <main className="error-screen"><h1>A enquete não carregou.</h1><p>Confira sua conexão e tente novamente.</p><button onClick={() => { void window.location.reload(); reset(); }}>Tentar novamente</button></main>,
  notFoundComponent: () => <main className="error-screen">Enquete não encontrada.</main>,
  component: Index,
});

function Index() {
  const { tab } = Route.useSearch();
  const queryClient = useQueryClient();
  const { data: options } = useSuspenseQuery(pollOptions);
  const [selected, setSelected] = useState<string[]>([]);
  const [other, setOther] = useState(false);
  const [suggestion, setSuggestion] = useState("");
  const [validation, setValidation] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const loadBrowserVotes = useServerFn(getBrowserVotes);
  const saveBrowserVotes = useServerFn(submitBrowserVotes);
  const browserVotes = useQuery({ queryKey: ["browser-votes"], queryFn: () => loadBrowserVotes(), enabled: ready, staleTime: 0, retry: false });
  const votedIds = browserVotes.data?.optionIds ?? [];
  const votedOther = browserVotes.data?.other ?? false;
  const networkBlocked = browserVotes.data?.networkBlocked ?? false;
  const mutation = useMutation({ mutationFn: saveBrowserVotes, onSuccess: (result) => {
    queryClient.setQueryData(["browser-votes"], result.state);
    setSelected([]); setOther(false); setSuggestion("");
    void queryClient.invalidateQueries({ queryKey: pollResults.queryKey });
  } });

  function vote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = selectionSchema.safeParse({ optionIds: selected.filter((id) => !votedIds.includes(id)), other: other && !votedOther, suggestion });
    if (!result.success) { setValidation(result.error.issues[0]?.message ?? "Escolha uma opção."); return; }
    setValidation("");
    mutation.mutate({ data: result.data });
  }

  return (
    <div className="poll-site" data-hydrated={ready ? "true" : "false"}>
      <main className="simple-poll">
          <nav className="poll-tabs" aria-label="Enquete">
            <Link to="/" search={{}} activeProps={{ className: "" }} className={tab !== "resultados" ? "active" : ""} aria-current={tab !== "resultados" ? "page" : undefined}><ListChecks size={18} aria-hidden="true" />Votação</Link>
            <Link to="/" search={{ tab: "resultados" }} activeProps={{ className: "" }} className={tab === "resultados" ? "active" : ""} aria-current={tab === "resultados" ? "page" : undefined}><ChartNoAxesColumnIncreasing size={18} aria-hidden="true" />Resultados</Link>
          </nav>
          {tab === "resultados" ? <Results /> :
          <section className="vote-card simple-vote-card" aria-labelledby="poll-title">
            {mutation.isSuccess ? <div className="success-panel" role="status"><span className="success-icon"><CheckCheck size={36} /></span><h2>{mutation.data.added > 0 ? "Seus votos estão no jogo!" : "Você já votou nesses nomes."}</h2><p>Seus votos foram conferidos, sem contar nomes repetidos.</p><button className="refresh-results" onClick={() => mutation.reset()}>Votar em outros nomes</button></div> : <form onSubmit={vote}>
              <div className="card-heading"><span className="step-label">NOME DO JOGO</span><span className="poll-badge">ENQUETE</span></div>
              <h1 id="poll-title">Qual é o melhor nome?</h1><p className="card-description">Escolha quantos nomes quiser ou sugira outro.</p>
              <fieldset className="names-list" disabled={mutation.isPending || !browserVotes.isSuccess || networkBlocked}><legend className="sr-only">Escolha os nomes do jogo</legend>
                {options.map((option, index) => <label key={option.id} className={`choice ${(selected.includes(option.id) || votedIds.includes(option.id)) ? "selected" : ""}`}><input type="checkbox" name="game-name" value={option.id} disabled={votedIds.includes(option.id)} checked={selected.includes(option.id) || votedIds.includes(option.id)} onChange={(event) => { setSelected((ids) => event.target.checked ? [...ids, option.id] : ids.filter((id) => id !== option.id)); setValidation(""); }} /><span className="choice-number">{String(index + 1).padStart(2, "0")}</span><span className="choice-title">{option.name}{votedIds.includes(option.id) && <span className="choice-subtitle">Você já votou</span>}</span><span className="radio-mark checkbox-mark">{(selected.includes(option.id) || votedIds.includes(option.id)) && <Check size={12} />}</span></label>)}
                <label className={`choice other-choice ${(other || votedOther) ? "selected" : ""}`}><input type="checkbox" name="game-name" value="other" disabled={votedOther} checked={other || votedOther} onChange={(event) => { setOther(event.target.checked); setValidation(""); }} /><span className="idea-icon"><Lightbulb size={21} /></span><span className="choice-title">Outro<span className="choice-subtitle">{votedOther ? "Você já enviou uma sugestão" : "Tenho uma ideia diferente"}</span></span><span className="radio-mark checkbox-mark">{(other || votedOther) && <Check size={12} />}</span></label>
                {other && <div className="suggestion-field"><label htmlFor="suggestion">Qual é a sua ideia?</label><input id="suggestion" placeholder="Digite o nome que você imaginou" value={suggestion} onChange={(e) => { setSuggestion(e.target.value); setValidation(""); }} maxLength={80} aria-describedby="suggestion-help" autoFocus /><span id="suggestion-help">De 2 a 80 caracteres · {suggestion.length}/80</span></div>}
              </fieldset>
              {networkBlocked && <p className="form-error" role="alert">Esta conexão já foi usada por outro navegador. Para votar, use outra conexão.</p>}
              {!networkBlocked && !browserVotes.isSuccess && <p className="form-error" role="status">{browserVotes.isError ? "Não foi possível conferir seus votos. Recarregue para tentar novamente." : "Conferindo seus votos…"}</p>}
              {(validation || mutation.isError) && <p className="form-error" role="alert">{validation || mutation.error?.message}</p>}
              <button className="submit-vote" type="submit" disabled={(!selected.length && !other) || mutation.isPending || !ready || !browserVotes.isSuccess || networkBlocked}>{mutation.isPending ? "Guardando seus votos…" : "Confirmar meus votos"}<ArrowRight size={19} /></button>
              <p className="privacy-note"><LockKeyhole size={12} /> Sem cadastro. Um voto por nome neste navegador e nesta conexão.</p>
            </form>}
          </section>}
      </main>
    </div>
  );
}

function Results() {
  const { data, refetch, isFetching, isRefetchError } = useSuspenseQuery(pollResults);
  return <section className="vote-card simple-vote-card" aria-labelledby="results-title">
    <div className="card-heading"><span className="step-label">NOME DO JOGO</span><span className="poll-badge">RESULTADOS</span></div>
    <h1 id="results-title">Resultado da enquete</h1>
    <p className="card-description" role="status">{data.total} {data.total === 1 ? "voto registrado" : "votos registrados"}</p>
    <p className="privacy-note">Cada nome selecionado conta como um voto. As porcentagens consideram o total de votos, não de pessoas.</p>
    {data.total === 0 && <p className="results-empty">Ainda não há votos. Seja o primeiro a escolher um nome!</p>}
    <ol className="results-list">{data.rows.map((row) => <li key={row.option_id ?? "other"}>
      <div className="result-heading"><strong>{row.name}</strong><span>{row.votes} {row.votes === 1 ? "voto" : "votos"} · {row.percentage.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span></div>
      <div className="result-track" role="meter" aria-label={row.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.percentage} aria-valuetext={`${row.votes} votos`}><span style={{ width: `${row.percentage}%` }} /></div>
    </li>)}</ol>
    {isRefetchError && <p className="form-error" role="alert">Não foi possível atualizar. Tente novamente.</p>}
    <button className="refresh-results" onClick={() => { void refetch(); }} disabled={isFetching}>{isFetching ? "Atualizando…" : "Atualizar resultados"}</button>
    <p className="privacy-note"><LockKeyhole size={12} /> Votos individuais e sugestões permanecem privados.</p>
  </section>;
}
