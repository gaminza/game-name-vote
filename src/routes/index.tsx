import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, Check, CheckCheck, Lightbulb, LockKeyhole } from "lucide-react";
import { pollOptions, submitVote, voteSchema } from "@/lib/poll";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Nome em jogo — Escolha o nome do nosso próximo jogo" },
    { name: "description", content: "Ajude a escolher o nome de um jogo em desenvolvimento. Vote no seu favorito ou sugira uma nova ideia." },
    { property: "og:title", content: "Nome em jogo — Seu voto faz parte da história" },
    { property: "og:description", content: "Escolha seu nome favorito ou envie sua própria ideia." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(pollOptions),
  errorComponent: ({ reset }) => <main className="error-screen"><h1>A enquete não carregou.</h1><p>Confira sua conexão e tente novamente.</p><button onClick={() => { void window.location.reload(); reset(); }}>Tentar novamente</button></main>,
  notFoundComponent: () => <main className="error-screen">Enquete não encontrada.</main>,
  component: Index,
});

function Index() {
  const { data: options } = useSuspenseQuery(pollOptions);
  const [selected, setSelected] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [validation, setValidation] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const mutation = useMutation({ mutationFn: submitVote });

  function vote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = voteSchema.safeParse(selected === "other" ? { kind: "other", suggestion } : { kind: "option", optionId: selected });
    if (!result.success) { setValidation(result.error.issues[0]?.message ?? "Escolha uma opção."); return; }
    setValidation("");
    mutation.mutate(result.data);
  }

  return (
    <div className="poll-site" data-hydrated={ready ? "true" : "false"}>
      <main className="simple-poll">
          <section className="vote-card simple-vote-card" aria-labelledby="poll-title">
            {mutation.isSuccess ? <div className="success-panel" role="status"><span className="success-icon"><CheckCheck size={36} /></span><h2>Seu voto está no jogo!</h2><p>{selected === "other" ? <>A sugestão <strong>“{suggestion.trim()}”</strong> foi enviada.</> : "Sua escolha foi registrada."}</p></div> : <form onSubmit={vote}>
              <div className="card-heading"><span className="step-label">NOME DO JOGO</span><span className="poll-badge">ENQUETE</span></div>
              <h1 id="poll-title">Qual é o melhor nome?</h1><p className="card-description">Escolha um nome ou sugira outro.</p>
              <fieldset className="names-list" disabled={mutation.isPending}><legend className="sr-only">Escolha o nome do jogo</legend>
                {options.map((option, index) => <label key={option.id} className={`choice ${selected === option.id ? "selected" : ""}`}><input type="radio" name="game-name" value={option.id} checked={selected === option.id} onChange={() => { setSelected(option.id); setValidation(""); }} /><span className="choice-number">{String(index + 1).padStart(2, "0")}</span><span className="choice-title">{option.name}</span><span className="radio-mark">{selected === option.id && <Check size={12} />}</span></label>)}
                <label className={`choice other-choice ${selected === "other" ? "selected" : ""}`}><input type="radio" name="game-name" value="other" checked={selected === "other"} onChange={() => { setSelected("other"); setValidation(""); }} /><span className="idea-icon"><Lightbulb size={21} /></span><span className="choice-title">Outro<span className="choice-subtitle">Tenho uma ideia diferente</span></span><span className="radio-mark">{selected === "other" && <Check size={12} />}</span></label>
                {selected === "other" && <div className="suggestion-field"><label htmlFor="suggestion">Qual é a sua ideia?</label><input id="suggestion" placeholder="Digite o nome que você imaginou" value={suggestion} onChange={(e) => { setSuggestion(e.target.value); setValidation(""); }} maxLength={80} aria-describedby="suggestion-help" autoFocus /><span id="suggestion-help">De 2 a 80 caracteres · {suggestion.length}/80</span></div>}
              </fieldset>
              {(validation || mutation.isError) && <p className="form-error" role="alert">{validation || mutation.error?.message}</p>}
              <button className="submit-vote" type="submit" disabled={!selected || mutation.isPending || !ready}>{mutation.isPending ? "Guardando seu voto…" : "Confirmar meu voto"}<ArrowRight size={19} /></button>
              <p className="privacy-note"><LockKeyhole size={12} /> Sem cadastro. Só a sua escolha importa.</p>
            </form>}
          </section>
      </main>
    </div>
  );
}
