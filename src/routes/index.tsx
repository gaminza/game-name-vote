import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, Check, CheckCheck, Gamepad2, Lightbulb, LockKeyhole, Sparkles, X } from "lucide-react";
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
  const [about, setAbout] = useState(false);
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
      <header className="site-header"><a href="#" className="wordmark">nome em jogo<span>.</span></a><button className="about-link" onClick={() => setAbout(true)}>Sobre a votação <ArrowRight size={15} /></button></header>
      <main>
        <section className="intro">
          <span className="eyebrow"><span className="status-dot" /> UM NOVO JOGO. UM NOME ESCOLHIDO POR VOCÊ.</span>
          <h1>Uma grande aventura<br />começa com <span>um nome.</span></h1>
          <p>Nosso jogo está ganhando vida. Agora, queremos sua ajuda<br className="desktop-break" /> para escolher como essa história vai se chamar.</p>
          <div className="intro-note"><Sparkles size={15} /> Sua ideia pode ser o começo de tudo.</div>
        </section>
        <div className="poll-layout">
          <section className="vote-card" aria-labelledby="poll-title">
            {mutation.isSuccess ? <div className="success-panel" role="status"><span className="success-icon"><CheckCheck size={36} /></span><span className="eyebrow">VOCÊ FAZ PARTE DESSA HISTÓRIA</span><h2>Seu voto está no jogo!</h2><p>{selected === "other" ? <>A sugestão <strong>“{suggestion.trim()}”</strong> foi enviada.</> : "Sua escolha foi registrada."}<br />Obrigado por ajudar a dar nome à nossa próxima aventura.</p><div className="success-note"><Gamepad2 size={19} /> Até a próxima fase.</div></div> : <form onSubmit={vote}>
              <div className="card-heading"><span className="step-label">01 / SUA ESCOLHA</span><span className="poll-badge">ENQUETE</span></div>
              <h2 id="poll-title">Qual nome merece dar play?</h2><p className="card-description">Escolha seu favorito ou coloque uma nova ideia no jogo.</p>
              <fieldset disabled={mutation.isPending}><legend className="sr-only">Escolha o nome do jogo</legend>
                {options.length === 0 && <div className="pending-names"><Gamepad2 size={23} /><div><strong>Os nomes candidatos estão chegando.</strong><p>Enquanto isso, você já pode sugerir o seu.</p></div></div>}
                {options.map((option, index) => <label key={option.id} className={`choice ${selected === option.id ? "selected" : ""}`}><input type="radio" name="game-name" value={option.id} checked={selected === option.id} onChange={() => { setSelected(option.id); setValidation(""); }} /><span className="choice-number">{String(index + 1).padStart(2, "0")}</span><span className="choice-title">{option.name}</span><span className="radio-mark">{selected === option.id && <Check size={12} />}</span></label>)}
                <label className={`choice other-choice ${selected === "other" ? "selected" : ""}`}><input type="radio" name="game-name" value="other" checked={selected === "other"} onChange={() => { setSelected("other"); setValidation(""); }} /><span className="idea-icon"><Lightbulb size={21} /></span><span className="choice-title">Outro<span className="choice-subtitle">Tenho uma ideia diferente</span></span><span className="radio-mark">{selected === "other" && <Check size={12} />}</span></label>
                {selected === "other" && <div className="suggestion-field"><label htmlFor="suggestion">Qual é a sua ideia?</label><input id="suggestion" placeholder="Digite o nome que você imaginou" value={suggestion} onChange={(e) => { setSuggestion(e.target.value); setValidation(""); }} maxLength={80} aria-describedby="suggestion-help" autoFocus /><span id="suggestion-help">De 2 a 80 caracteres · {suggestion.length}/80</span></div>}
              </fieldset>
              {(validation || mutation.isError) && <p className="form-error" role="alert">{validation || mutation.error?.message}</p>}
              <button className="submit-vote" type="submit" disabled={!selected || mutation.isPending || !ready}>{mutation.isPending ? "Guardando seu voto…" : "Confirmar meu voto"}<ArrowRight size={19} /></button>
              <p className="privacy-note"><LockKeyhole size={12} /> Sem cadastro. Só a sua escolha importa.</p>
            </form>}
          </section>
          <aside className="story-card"><div className="game-illustration" aria-hidden="true"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="tiny-star star-one">✦</span><span className="tiny-star star-two">✧</span><span className="tiny-star star-three">+</span><div className="controller"><Gamepad2 strokeWidth={1.4} /></div><span className="play-tag">LET’S PLAY</span></div><span className="step-label">FEITO COM A COMUNIDADE</span><h2>O próximo capítulo<br />tem um pouco de você.</h2><p>Um nome é mais do que uma palavra. É a primeira impressão, a primeira memória e o começo de uma aventura.</p><div className="story-divider" /><div className="how-to"><span>1</span><p>Escolha o nome que mais combina.</p></div><div className="how-to"><span>2</span><p>Não encontrou? Sugira o seu.</p></div><div className="how-to"><span>3</span><p>Confirme e faça parte da história.</p></div><div className="little-note"><Sparkles size={15} /><span>Pequena escolha. Grande começo.</span></div></aside>
        </div>
        <div className="bottom-note"><span className="note-line" /><Gamepad2 size={18} /><span>Um jogo em desenvolvimento. Uma comunidade criando junto.</span><span className="note-line" /></div>
      </main>
      <footer><span>nome em jogo<span className="brand-dot">.</span></span><span>Feito para jogar. Criado com você.</span></footer>
      {about && <div className="modal-backdrop" onClick={() => setAbout(false)}><section className="about-modal" role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={(e) => e.stopPropagation()}><button className="close-modal" aria-label="Fechar" onClick={() => setAbout(false)} autoFocus><X size={20} /></button><span className="step-label">SOBRE A VOTAÇÃO</span><h2 id="about-title">Ajude a escolher o nome.</h2><p>Esta enquete reúne ideias para o nome de um jogo em desenvolvimento. Você pode escolher uma das opções ou marcar “Outro” e escrever sua sugestão.</p><p>Não é necessário criar uma conta. Sua sugestão é guardada para o responsável pelo jogo e não é exibida a outros visitantes.</p><button className="submit-vote" onClick={() => setAbout(false)}>Vamos votar <ArrowRight size={18} /></button></section></div>}
    </div>
  );
}
