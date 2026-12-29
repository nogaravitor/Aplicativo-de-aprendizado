{
const $ = (s, r = document) => r.querySelector(s);
const AREAS = { eng: "Engenharia", mod: "Mundo moderno", ger: "Conhecimentos gerais" };
const area = (id) => id.split(".")[0];
// Todo texto vindo de dados entra por aqui como texto, nunca como marcação.
function el(tag, attrs = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v; else if (k === "style") n.style.cssText = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...filhos.flat().filter((x) => x != null && x !== false));
  return n;
}
const link = (nome, url) => M.https(url) ? el("a", { href: url, target: "_blank", rel: "noopener" }, nome) : nome;
const fontes = (fs) => el("p", { class: "fonte" }, "Fonte: ", fs.flatMap((f, i) => [i ? "; " : "", link(f.nome, f.url)]));
let tAviso; const avisar = (t) => { const a = $("#aviso"); a.textContent = t; a.classList.add("v"); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("v"), 4000); };

const WEB = !!window.APRENDER_WEB; // versão hospedada fora do Claude: toca YouTube, guarda no aparelho
let config = {}, trechos = [], assuntos = [], cenas = [], questoes = [], videos = [], ids = new Set();
let estado = M.novo(), db = null, sample = null, tts = null, carregado = false, somLigado = false;
let grupos = [], escolhas = {};
const as = (id) => assuntos.find((a) => a.id === id);

// ---------- Guardar o progresso ----------
// Antes da primeira leitura do banco, as mudanças ficam na fila e são refeitas sobre o que estava salvo.
// Cópia neste aparelho para quando a conta não responde; volta para a conta na próxima abertura.
const guardarAqui = () => { try { localStorage.setItem("aprender", JSON.stringify(estado)); } catch {} };
function recuperar() {
  try {
    const l = JSON.parse(localStorage.getItem("aprender") || "null"); if (!l) return;
    M.juntar(estado, l, questoes);
    M.liberar(estado, assuntos); localStorage.removeItem("aprender"); sujo = true;
  } catch {}
}
const fila = []; let sujo = false, salvando = false;
function mudar(f) { f(estado); if (!carregado) fila.push(f); sujo = true; salvar(); selo(); }
async function salvar() {
  if (!carregado || salvando || !sujo) return;
  salvando = true;
  while (sujo) {
    sujo = false;
    const copia = JSON.parse(JSON.stringify(estado));
    try { if (db) await db.doc("estado/progresso").set(copia); else { guardarAqui(); subirLogo(); } }
    catch (e) { sujo = true; guardarAqui(); avisar("Não consegui salvar agora. Tento de novo na próxima resposta."); break; }
  }
  salvando = false;
}
// ---------- Conta (só na versão web, se config.nuvem existir) ----------
// O aparelho guarda sempre; a conta recebe a junção dos dois lados. Sem internet, sobe na próxima vez.
let nuvem = null, conta = null, tSubir, subindo = false, denovo = false, estadoNuvem = "Abrindo sua conta…";
const mostrarNuvem = (t) => { estadoNuvem = t; const p = $("#nuvem"); if (p) p.replaceWith(blocoNuvem()); };
// Depois de juntar, a aba aberta mostra os valores novos, sem interromper quem está digitando ou respondendo.
function atualizarTela() {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  if (vista === "ajustes") desenharAjustes(); else if (vista === "assuntos") desenharAssuntos(); else if (vista === "exercicios" && $("#exa")) exInicio();
}
function subirLogo() { if (!conta) return; clearTimeout(tSubir); tSubir = setTimeout(sincronizar, 3000); }
async function sincronizar() {
  if (!conta) return; if (subindo) { denovo = true; return; } subindo = true; clearTimeout(tSubir);
  try {
    // O que foi feito na versão do Claude chega por uma cópia separada, gravada pelos agentes.
    let ponte = null; try { ponte = JSON.parse((await nuvem.ler("pontes/claude"))?.progresso || "null"); } catch {}
    await nuvem.trocar((r) => {
      let em = +localStorage.getItem("aprender-ajustes-em") || 0, a = null;
      if (r) {
        const base = normal(JSON.parse(r.progresso)); a = JSON.parse(r.ajustes || "null");
        const { conc, auto } = estado; M.juntar(base, estado, questoes); M.liberar(base, assuntos); base.conc = conc; base.auto = auto; estado = base;
        if (a && a.em > em) { em = a.em; estado.conc = a.conc; estado.auto = a.auto; escolhas = a.valores || {}; M.ajustar(grupos, escolhas); espelhar(); localStorage.setItem("aprender-ajustes-em", em); }
        guardarAqui();
      }
      if (ponte) { M.juntar(estado, ponte, questoes); M.liberar(estado, assuntos); guardarAqui(); }
      return { progresso: JSON.stringify(estado), ajustes: JSON.stringify({ em, conc: estado.conc, auto: estado.auto, valores: escolhas }), atualizado: Date.now() };
    });
    selo(); atualizarTela(); mostrarNuvem("Salvo na sua conta às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + ".");
  } catch (e) { mostrarNuvem(e?.code === "permission-denied" ? "Esta conta não tem acesso. Saia e entre com a conta autorizada nas regras." : "Sem conexão com a conta. Tudo está guardado neste aparelho e sobe depois."); }
  subindo = false; if (denovo) { denovo = false; subirLogo(); }
}
async function ligarNuvem() {
  if (!WEB || !config.nuvem) return;
  try { nuvem = await import("./nuvem.js"); nuvem.ligar(config.nuvem, (c) => { conta = c; mostrarNuvem(c ? "Salvando…" : ""); if (c) sincronizar(); }); }
  catch { mostrarNuvem("Não consegui abrir a conta agora. Tudo está guardado neste aparelho."); }
  addEventListener("online", sincronizar);
  document.addEventListener("visibilitychange", () => sincronizar());
}
function blocoNuvem() {
  const erro = { "auth/popup-blocked": "O navegador bloqueou a janela de entrada. Libere janelas pop-up para este site.", "auth/unauthorized-domain": "Falta autorizar este endereço no Firebase, em Authentication, Settings, Authorized domains." };
  return el("div", { class: "prop", id: "nuvem" }, el("b", {}, "Minha conta"), el("p", { class: "nota", role: "status" }, estadoNuvem || "Entre para guardar progresso, notas e ajustes na sua conta."),
    conta ? el("button", { onclick: () => nuvem.sair() }, "Sair") : nuvem && el("button", { class: "cheio", onclick: () => nuvem.entrar().catch((e) => { if (!/closed|cancelled/.test(e.code)) mostrarNuvem(erro[e.code] || `Não consegui entrar (${e.code || "erro"}).`); }) }, "Entrar com Google"));
}
const normal = (d) => ({ ...M.novo(), ...structuredClone(d) });
async function ligarBanco() {
  if (WEB) { fila.length = 0; carregado = true; salvar(); selo(); return; }
  const c = window.claude;
  const usar = (n) => c?.use ? c.use(n).catch(() => null) : Promise.resolve(null);
  usar("sample").then((s) => { sample = s; });
  usar("tts").then((t) => { tts = t; });
  db = await usar("db");
  if (!db) {
    try { const s = localStorage.getItem("aprender"); if (s) estado = normal(JSON.parse(s)); } catch {}
    fila.forEach((f) => f(estado)); carregado = true; salvar(); redesenhar();
    if (!WEB) avisar("Sem conexão com sua conta: o progresso fica só neste aparelho."); return;
  }
  const lento = setTimeout(() => avisar("Seu progresso ainda está carregando."), 10000);
  db.doc("estado/progresso").onSnapshot((s) => {
    if (s.metadata.fromCache || s.metadata.hasPendingWrites) return;
    clearTimeout(lento);
    if (carregado && (salvando || sujo)) return;
    if (s.exists) estado = normal(s.data()); else if (carregado) return;
    if (!carregado) { recuperar(); fila.forEach((f) => f(estado)); carregado = true; salvar(); redesenhar(); }
    selo();
  }, () => { clearTimeout(lento); guardarAqui(); avisar("Não consegui abrir seu progresso. Feche e abra o aplicativo."); });
  db.doc("config/ajustes").onSnapshot((s) => {
    if (s.metadata.hasPendingWrites || gravando) return;
    escolhas = s.exists ? { ...s.data().valores } : {}; M.ajustar(grupos, escolhas); espelhar();
    if (vista === "ajustes" && !$("#aj").contains(document.activeElement)) desenharAjustes();
  }, () => {});
  // O que foi feito na versão web chega por estado/daweb, gravado pelos agentes. Junta sem apagar nada.
  db.doc("estado/daweb").onSnapshot(async (s) => {
    if (!s.exists) return; let w; try { w = JSON.parse(s.data().progresso); } catch { return; }
    for (let i = 0; !carregado && i < 60; i++) await new Promise((r) => setTimeout(r, 500));
    if (!carregado) return;
    const copia = normal(estado); M.juntar(copia, w, questoes); M.liberar(copia, assuntos);
    if (JSON.stringify(copia) !== JSON.stringify(normal(estado))) mudar((e) => { M.juntar(e, w, questoes); M.liberar(e, assuntos); });
  }, () => {});
  db.collection("conteudo").onSnapshot((s) => {
    for (const d of s.docs) {
      const { tipo, item } = d.data();
      if (tipo === "assunto" && !ids.has(item?.id) && M.valido(tipo, item, ids)) { assuntos.push({ ...item }); ids.add(item.id); }
    }
    listarAssuntos();
    for (const d of s.docs) {
      const { tipo, item, revisado, retirado } = d.data(), l = { cena: cenas, questao: questoes, video: videos }[tipo];
      if (!l) continue;
      const i = l.findIndex((x) => x.id === item?.id);
      if (retirado) { if (i >= 0) l.splice(i, 1); continue; }
      if (!M.valido(tipo, item, ids)) continue;
      const x = { ...item, ok: true, novo: !revisado };
      if (i < 0) l.push(x); else l[i] = x;
    }
  }, () => {});
  db.collection("pedidos").onSnapshot((s) => desenharPedidos(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  db.collection("relatos").onSnapshot((s) => desenharEquipe(s.docs.map((d) => d.data())), () => {});
}

// ---------- Visuais dos vídeos ----------
const NS = "http://www.w3.org/2000/svg";
const sv = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
function grafico(v) {
  const f = M.expr(v.fn), W = 340, H = 220, [x0, x1] = v.x, [y0, y1] = v.y;
  const X = (x) => 12 + (x - x0) / (x1 - x0) * (W - 24), Y = (y) => H - 22 - (y - y0) / (y1 - y0) * (H - 40);
  const g = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "g", role: "img", "aria-label": "Gráfico da função" });
  const lin = (a, b, c, d, w, o = 1) => g.append(sv("line", { x1: a, y1: b, x2: c, y2: d, stroke: "currentColor", "stroke-width": w, opacity: o }));
  const ex = y0 <= 0 && y1 >= 0 ? 0 : y0, ey = x0 <= 0 && x1 >= 0 ? 0 : x0;
  lin(X(x0), Y(ex), X(x1), Y(ex), 1.5, .7); lin(X(ey), Y(y0), X(ey), Y(y1), 1.5, .7);
  let d = "", pen = false;
  for (let i = 0; i <= 160; i++) { const x = x0 + (x1 - x0) * i / 160, y = f(x); if (!Number.isFinite(y) || y < y0 - 1e-9 || y > y1 + 1e-9) { pen = false; continue; } d += (pen ? "L" : "M") + X(x).toFixed(1) + " " + Y(y).toFixed(1); pen = true; }
  g.append(sv("path", { d, class: "c", pathLength: 1 }));
  const rot = (x, y, t, an) => { const n = sv("text", { x, y, "text-anchor": an }); n.textContent = t; g.append(n); };
  const nf = (n) => String(+n.toFixed(2)).replace(".", ",").replace("-", "−");
  rot(X(x0), H - 4, nf(x0), "start"); rot(X(x1), H - 4, nf(x1), "end");
  if (v.ponto != null) {
    const p = v.ponto, y = f(p);
    if (v.tangente) {
      const m = (f(p + 1e-4) - f(p - 1e-4)) / 2e-4; let a = x0, b = x1;
      if (m) { const u = p + (y0 - y) / m, w = p + (y1 - y) / m; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w)); }
      const l = sv("line", { x1: X(a), y1: Y(y + m * (a - p)), x2: X(b), y2: Y(y + m * (b - p)), stroke: "currentColor", "stroke-width": 2.5, "stroke-dasharray": "7 6" }); g.append(l);
    }
    g.append(sv("circle", { cx: X(p), cy: Y(y), r: 8, fill: "currentColor" }));
    if (p !== x0 && p !== x1) rot(X(p), H - 4, "x = " + nf(p), "middle");
  }
  return g;
}
function visual(v) {
  const I = (i) => `--i:${i}`;
  switch (v.tipo) {
    case "formula": return v.linhas.map((l, i) => el("div", { class: "formula", style: I(i) }, l));
    case "fluxo": return el("ol", {}, v.itens.map((t, i) => el("li", { style: I(i) }, t)));
    case "tabela": return el("table", {}, el("tbody", {}, v.linhas.map((l, i) => el("tr", { style: I(i) }, l.map((c) => el("td", {}, c))))));
    case "comparar": { const m = Math.max(...v.itens.map((i) => i.valor)) || 1; return v.itens.map((x, i) => el("div", { class: "cmp", style: I(i) }, `${x.rotulo}: ${x.valor.toLocaleString("pt-BR")} ${v.unidade || ""}`, el("i", { style: `width:${x.valor / m * 100}%` }))); }
    case "destaque": return [el("div", { class: "big" }, v.grande), el("p", { style: I(1) }, v.legenda || "")];
    case "grafico": return grafico(v);
  }
}

// ---------- Tocador ----------
const marcarVisto = (x) => mudar((e) => { const agora = Date.now(); e.v_[x.id] = agora; e.t[x.t] = { ...M.topico(e, x.t), visto: agora }; });
let atual = null; // só um vídeo toca por vez
function cartaoCena(c) {
  const a = as(c.t), N = c.quadros.length;
  const barras = el("div", { class: "barras" }, c.quadros.map(() => el("i")));
  const h = el("h2"), vis = el("div", { class: "vis" }), leg = el("div", { class: "leg" });
  const bSom = el("button", { onclick: () => { somLigado = !somLigado; p.tocar(p.i); } }, "Ligar som");
  const comeca = el("button", { class: "comeca", onclick: () => { somLigado = true; p.tocar(p.i); } });
  comeca.innerHTML = '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="40" fill="none" stroke="currentColor" stroke-width="3"/><path d="M33 26l28 16-28 16z" fill="currentColor"/></svg><span></span><small style="font:600 15px/1.3 Archivo,system-ui,sans-serif"></small>';
  $("small", comeca).textContent = `${a.sub} · ${a.nome}`;
  const rot = $("span", comeca);
  const bEx = el("button", { onclick: () => { if (p.tocando) p.pausar(); praticar(c.t, c.id); } }, "Exercício");
  const n = el("article", { class: "card " + area(c.t) },
    el("div", { class: "topo" }, barras, `${a.sub} · ${a.nome}`),
    el("div", { class: "palco" }, h, vis), leg,
    el("div", { class: "zonas" },
      el("button", { "aria-label": "Quadro anterior", onclick: () => p.tocar(Math.max(0, p.i - 1)) }),
      el("button", { "aria-label": "Pausar", onclick: () => p.pausar() }),
      el("button", { "aria-label": "Próximo quadro", onclick: () => p.i < N - 1 ? p.tocar(p.i + 1) : p.fim() })),
    el("div", { class: "pe" }, bSom, el("button", { onclick: () => { if (p.tocando) p.pausar(); detalhes(n, c); } }, "Fontes"),
      bEx, bNota(c)), comeca);
  const p = {
    i: 0, vez: 0, tocando: false, relogio: 0,
    mostrar(i) {
      p.i = i; const q = c.quadros[i];
      h.textContent = q.texto; leg.textContent = q.fala; vis.replaceChildren(...[visual(q.visual)].flat());
      [...barras.children].forEach((b, k) => b.classList.toggle("f", k <= i));
      if (i === N - 1) marcarVisto(c);
    },
    parar() { p.vez++; clearTimeout(p.relogio); if (p.tocando && tts) try { tts.stop(); } catch {} p.tocando = false; },
    pausar() { p.parar(); comeca.classList.add("pausa"); comeca.setAttribute("aria-label", "Continuar"); comeca.hidden = false; },
    fim() { p.parar(); p.i = 0; comeca.classList.remove("pausa"); comeca.removeAttribute("aria-label"); rot.textContent = "Ver de novo"; comeca.hidden = false; bEx.textContent = "Fazer exercício deste vídeo"; bEx.classList.add("chama"); },
    async tocar(i) {
      if (atual && atual !== p) atual.parar();
      clearTimeout(p.relogio); atual = p; const v = ++p.vez; p.tocando = true; comeca.hidden = true;
      bSom.textContent = somLigado ? "Desligar som" : "Ligar som"; comeca.classList.remove("pausa");
      p.mostrar(i);
      if (somLigado && tts) {
        for (let k = i; k < N; k++) {
          if (k !== i) p.mostrar(k);
          try { await tts.speak(c.quadros[k].fala, { language: "pt-BR", rate: M.P.velocidadeVoz }); }
          catch (e) { if (v !== p.vez) return; if (e?.code === "viewer_stopped") return p.pausar(); return p.semVoz(k, v); }
          if (v !== p.vez) return;
        }
        return p.fim();
      }
      if (tts && !somLigado) try { tts.stop(); } catch {}
      p.semVoz(i, v);
    },
    semVoz(i, v) { // sem narração, o tempo acompanha a leitura da legenda
      if (v !== p.vez) return; if (i !== p.i) p.mostrar(i);
      p.relogio = setTimeout(() => { if (v !== p.vez) return; i < N - 1 ? p.semVoz(i + 1, v) : p.fim(); }, 1800 + c.quadros[i].fala.length * 60);
    },
  };
  rot.textContent = c.titulo; p.mostrar(0);
  n.entrar = () => { if (vista === "videos" && !p.tocando) p.tocar(0); }; n.sair = () => { if (p.tocando) p.parar(); };
  return n;
}
function detalhes(n, c) {
  $(".mais", n)?.remove();
  const d = el("div", { class: "mais" }, el("h3", { style: "margin-top:0" }, c.titulo), c.novo && el("p", {}, "Criado agora pelo Claude com fontes da web. O Professor ainda não revisou."), c.fontes && fontes(c.fontes),
    c.arquivo ? el("p", { class: "nota" }, `Autoria: ${c.autor}. Licença: ${c.licenca}. Corte: ${c.corte}.${c.legendas?.length ? " Legendas escritas pelo Editor de vídeo." : ""}`) : el("p", { class: "nota" }, "Vídeo criado para o aplicativo: texto e contas do Editor de vídeo, narração por voz sintética."),
    el("div", { class: "linha" }, el("button", { onclick: () => relatar(c) }, "Relatar erro"), el("button", { onclick: () => d.remove() }, "Fechar")));
  n.append(d);
}
const mmss = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
const cabeca = (x) => { const a = as(x.t); return el("div", { class: "topo" }, `${a.sub} · ${a.nome}`); };
const longa = (x) => x.duracao > M.P.aulaLonga * 60 && x.fim == null && !estado.cortes?.[x.id];
const TEMPOS = { descricao: "tempos da descrição do vídeo", legenda: "tempos da legenda publicada pelo autor", espectador: "tempos marcados por um espectador nos comentários" };
// Trecho em destaque e o resto da aula à mão: ir(inicio, fim) toca aqui; sem ela, cada parte abre no YouTube.
function outrasPartes(v, ir) {
  const l = v.partes || [], ab = (s) => naWeb(v, s), fim = v.fim != null && v.fim < (v.duracao || Infinity) - 5 ? v.fim : null;
  const b = (s, f, ...f2) => ir ? el("button", { onclick: () => ir(s, f) }, ...f2) : el("a", { class: "bt", href: ab(s), target: "_blank", rel: "noopener", onclick: () => marcarVisto(v) }, ...f2);
  return [fim != null && el("div", { class: "linha" }, b(fim, null, `Continuar a aula em ${mmss(fim)}`)),
    l.length > 1 && el("details", { class: "partes" }, el("summary", {}, `Outras partes da aula (${l.length})`), el("div", {}, ...l.map(([s, n], i) => b(s, l[i + 1]?.[0] ?? null, el("b", {}, mmss(s)), " " + n))), el("p", { class: "tr" }, `Fonte: ${TEMPOS[v.tempos]}.`))].filter(Boolean);
}
// ---------- Avaliação do conteúdo ----------
function notas(x) {
  const cx = el("div", { class: "notas" }), tipo = x.opcoes ? "questao" : "video";
  const des = () => {
    const a = estado.av?.[x.id], por = (n, m) => { const t = Date.now(); mudar((e) => M.darNota(e, x, n, m, t)); des(); };
    cx.replaceChildren(el("p", {}, a ? "Sua nota" : `O que você achou ${x.opcoes ? "desta questão" : "deste vídeo"}?`),
      el("div", { class: "estrelas" }, [1, 2, 3, 4, 5].map((n) => el("button", { type: "button", class: a && n <= a.n && "c", "aria-pressed": String(a?.n === n), "aria-label": `Nota ${n} de 5`, onclick: () => por(n, a?.m || []) }, a && n <= a.n ? "★" : "☆"))),
      a ? el("div", { class: "motivos" }, (config.motivos?.[tipo] || []).map((t) => { const tem = a.m?.includes(t); return el("button", { type: "button", class: tem && "c", "aria-pressed": String(!!tem), onclick: () => por(a.n, tem ? a.m.filter((y) => y !== t) : [...(a.m || []), t]) }, t); })) : "",
      a ? el("p", { class: "nota" }, M.recusado(estado, x.id) ? "Não vai mais aparecer. Você pode desfazer em Ajustes, Minhas avaliações." : "Guardada. Toque nos motivos, se quiser.") : "");
  };
  des(); return cx;
}
function avaliarVideo(n, x) {
  if (atual?.tocando) atual.pausar();
  n.querySelector(".mais")?.remove(); const d = el("div", { class: "mais" }, el("h3", { style: "margin-top:0" }, x.titulo), notas(x), el("div", { class: "linha" }, el("button", { onclick: () => { d.remove(); const a = estado.av?.[x.id], b = n.querySelector(".bnota"); if (a && b) b.textContent = `★ ${a.n}`; } }, "Fechar")));
  n.append(d);
}
const bNota = (x) => el("button", { class: "bnota", onclick: (ev) => avaliarVideo(ev.currentTarget.closest(".card"), x) }, estado.av?.[x.id] ? `★ ${estado.av[x.id].n}` : "Avaliar");
function minhasNotas() {
  const l = Object.entries(estado.av || {}).sort((a, b) => b[1].em - a[1].em), nome = (id) => { const x = [...cenas, ...trechos, ...videos, ...questoes].find((y) => y.id === id); return x ? x.titulo || x.enunciado.slice(0, 80) : "Item retirado"; };
  const d = el("details", { class: "prop", "data-g": "notas" }, el("summary", {}, `Minhas avaliações (${l.length})`),
    l.length ? l.slice(0, 60).map(([id, a]) => el("div", { class: "item" }, el("b", {}, "★".repeat(a.n) + "☆".repeat(5 - a.n)), " ", nome(id), a.m?.length ? el("div", { class: "nota" }, a.m.join(", ")) : "", M.recusado(estado, id) ? el("div", { class: "nota" }, "Escondido") : "",
      el("button", { onclick: () => { const t = Date.now(); mudar((e) => M.tirarNota(e, id, t)); desenharAjustes(); } }, "Apagar nota"))) : el("p", { class: "nota" }, "Suas notas para vídeos e questões aparecem aqui."));
  return d;
}
// Aula que só existe na conta (pedida ao Claude) vai com os próprios dados no endereço, porque a versão web não a conhece.
let fixos = new Set();
const idYT = (v) => v.url.split("v=")[1]?.slice(0, 11) || "";
const naWeb = (v, s) => `${config.versaoWeb}#` + new URLSearchParams({ v: v.id, ...(s != null ? { t: s } : {}), ...(fixos.has(v.id) ? {} : { yt: idYT(v), n: v.titulo, a: v.t }) });
let yt = null;
const carregarYT = () => yt ??= new Promise((ok, no) => { window.onYouTubeIframeAPIReady = () => ok(window.YT); const s = el("script", { src: "https://www.youtube.com/iframe_api" }); s.onerror = () => { yt = null; no(); }; document.head.append(s); });
function cartaoPronto(v) {
  const corte = () => estado.cortes?.[v.id] || (v.inicio != null || v.fim != null ? [v.inicio || 0, v.fim ?? null] : null);
  const url = () => { const c = corte(); return WEB ? v.url + (c?.[0] ? `&t=${c[0]}s` : "") : naWeb(v); };
  const info = el("p", { class: "tr" }), contar = () => { const c = corte(); const meu = estado.cortes?.[v.id]; info.textContent = c ? `Trecho${!meu && v.trecho ? `, ${v.trecho}` : ""}: ${mmss(c[0])}${c[1] ? " a " + mmss(c[1]) : " em diante"}` : `Aula inteira${v.duracao ? `, ${Math.max(1, Math.round(v.duracao / 60))} min` : ""}.`; };
  const abrir = el("a", { class: "bt", href: url(), target: "_blank", rel: "noopener", onclick: () => marcarVisto(v) }, WEB ? "Abrir no YouTube" : "Assistir");
  const ex = el("button", { onclick: () => praticar(v.t, v.id) }, "Exercício"), er = !WEB && el("button", { onclick: () => relatar(v) }, "Relatar erro");
  const textos = [el("h2", {}, v.titulo), v.canal && el("p", {}, v.canal + (v.idioma === "en" ? " · em inglês" : "")), v.novo ? el("p", {}, "Encontrada agora pelo Claude. O Professor ainda não conferiu.") : v.conferida ? el("p", { class: "tr" }, "Assunto conferido ", v.modo === "descricao" ? "na descrição do canal no YouTube" : ["em ", link("página do autor ou da instituição", v.base)]) : el("p", { class: "tr" }, "Conteúdo ainda não conferido: escolhida pelo título."), v.errata && el("p", { class: "tr" }, el("b", {}, "Correção do próprio autor: "), v.errata)];
  if (!WEB) {
    contar();
    return el("article", { class: "card pronto " + area(v.t) }, cabeca(v), el("div", { class: "palco" }, el("span", { class: "selo" }, "Toca na versão web"), ...textos, info, ...outrasPartes(v)), el("div", { class: "pe" }, abrir, ex, bNota(v), er));
  }
  const caixa = el("div", { class: "tela" }); let pl = null, pronto = false, querer = false;
  const p = { get tocando() { return pronto && pl.getPlayerState?.() === 1; }, parar() { querer = false; if (pronto) pl.pauseVideo(); }, pausar() { p.parar(); } };
  const som = el("button", { onclick: () => { somLigado = !somLigado; acertarSom(); } });
  const acertarSom = () => { som.textContent = somLigado ? "Desligar som" : "Ligar som"; if (pronto) somLigado ? pl.unMute() : pl.mute(); };
  let comeco = v.pular;
  const tocar = (de = comeco, ate) => { comeco = null; const c = de != null ? [de, ate] : corte(); pl.loadVideoById({ videoId: v.url.split("v=")[1].slice(0, 11), startSeconds: c?.[0] || 0, ...(c?.[1] ? { endSeconds: c[1] } : {}) }); acertarSom(); };
  const marca = (i) => () => {
    if (!pronto) return; const s = Math.floor(pl.getCurrentTime()), c = [...(corte() || [0, null])]; c[i] = s;
    if (c[1] != null && c[1] <= c[0]) { if (i) return avisar("O fim precisa vir depois do início."); c[1] = null; }
    const t = Date.now(); mudar((e) => { (e.cortes ??= {})[v.id] = c; (e.cem ??= {})[v.id] = t; }); volta.hidden = false; contar(); abrir.href = url(); avisar(i ? "Fim do trecho salvo." : "Início do trecho salvo.");
  };
  const volta = el("button", { hidden: !estado.cortes?.[v.id], onclick: () => { const t = Date.now(); mudar((e) => { delete e.cortes?.[v.id]; (e.cem ??= {})[v.id] = t; }); volta.hidden = true; contar(); abrir.href = url(); avisar("O trecho original voltou."); } }, "Voltar ao trecho original");
  const n = el("article", { class: "card pronto " + area(v.t) }, cabeca(v), el("div", { class: "palco" }, caixa, ...textos, info,
    ...outrasPartes(v, (s, f) => { if (!pronto) return avisar("O vídeo ainda está carregando."); querer = true; if (atual && atual !== p) atual.parar(); atual = p; tocar(s, f); caixa.scrollIntoView({ block: "nearest" }); }),
    el("details", { class: "partes" }, el("summary", {}, "Mais opções"), el("div", { class: "linha" }, el("button", { onclick: marca(0) }, "Começar aqui"), el("button", { onclick: marca(1) }, "Terminar aqui"), volta, abrir))), el("div", { class: "pe" }, som, ex, bNota(v)));
  contar(); acertarSom();
  n.entrar = async () => {
    if (vista !== "videos") return; querer = true; if (atual && atual !== p) atual.parar(); atual = p;
    if (pronto) { if (pl.getPlayerState?.() === 0) tocar(); else if (!p.tocando) pl.playVideo(); return; }
    if (pl) return;
    try {
      const Y = await carregarYT(); if (!querer || pl) return;
      const alvo = el("div"); caixa.replaceChildren(alvo);
      pl = new Y.Player(alvo, { width: "100%", height: "100%", playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: {
        onReady: () => { pronto = true; if (querer) tocar(); },
        onStateChange: (e) => { if (e.data === 0) marcarVisto(v); },
        onError: () => { caixa.replaceChildren(el("p", {}, "Este vídeo não tocou aqui. Abra no YouTube.")); } } });
    } catch { caixa.replaceChildren(el("p", {}, "Sem conexão com o YouTube.")); }
  };
  n.sair = () => { querer = false; if (pronto) p.parar(); };
  return n;
}
function cartaoTrecho(c) {
  const vd = el("video", { src: c.arquivo, playsinline: true, preload: "metadata", controls: true, "aria-label": c.titulo }), leg = el("div", { class: "leg" }, c.resumo || "");
  const p = { get tocando() { return !vd.paused; }, parar() { vd.pause(); }, pausar() { vd.pause(); } };
  const som = el("button", { onclick: () => { somLigado = !somLigado; acertar(); } }), acertar = () => { vd.muted = !somLigado; som.textContent = somLigado ? "Desligar som" : "Ligar som"; };
  vd.addEventListener("timeupdate", () => { const l = (c.legendas || []).find((x) => vd.currentTime >= x[0] && vd.currentTime < x[1]); leg.textContent = l ? l[2] : c.resumo || ""; });
  vd.addEventListener("ended", () => marcarVisto(c)); acertar();
  const n = el("article", { class: "card trecho " + area(c.t) }, cabeca(c), el("div", { class: "palco" }, el("h2", {}, c.titulo), vd), leg,
    el("div", { class: "pe" }, c.idioma !== "sem fala" && som, el("button", { onclick: () => { p.parar(); detalhes(n, c); } }, "Fontes"), el("button", { onclick: () => { p.parar(); praticar(c.t, c.id); } }, "Exercício"), bNota(c)));
  n.entrar = () => { if (vista !== "videos") return; if (atual && atual !== p) atual.parar(); atual = p; acertar(); vd.play().catch(() => { vd.muted = true; vd.play().catch(() => {}); }); };
  n.sair = () => vd.pause();
  return n;
}
const cartaoDe = (x) => x.quadros ? cartaoCena(x) : x.arquivo ? cartaoTrecho(x) : cartaoPronto(x);
async function relatar(x) {
  if (WEB) return avisar("Relate na versão do Claude, para o Crítico conferir.");
  try { if (!db) throw 0; await db.collection("avisos").add({ item: x.id, criado: Date.now(), estado: "novo" }); avisar("Anotado. O Crítico confere na próxima revisão."); }
  catch { avisar("Não consegui registrar o aviso agora."); }
}

// ---------- Exercícios ----------
// A figura abre no tamanho original, com rolagem, ao toque.
function figura(f) {
  return el("button", { class: "amplia", "aria-label": "Ampliar figura: " + f.alt, onclick: () => {
    const d = el("dialog", { class: "grande" }, el("button", { onclick: () => d.close() }, "Fechar"), el("div", { class: "rola", tabindex: "0" }, el("img", { src: f.arquivo, alt: f.alt })));
    d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal();
  } }, el("img", { class: "fig", src: f.arquivo, alt: "" }), el("span", { class: "nota" }, "Toque para ampliar"));
}
function cartaoQuestao(q, depois) {
  const cx = el("div", { class: "q" }), res = el("div", { "aria-live": "polite" }), h = estado.q[q.id];
  const origem = q.origem === "real" ? (q.adaptada ? "Questão real, texto adaptado" : "Questão real") : q.novo ? "Criada agora pelo Claude, sem revisão" : "Criada pelo Avaliador";
  const ops = q.opcoes.map((o, i) => el("button", { class: "op", onclick: () => responder(i) }, el("b", {}, "ABCDE"[i]), el("span", {}, o)));
  const ns = el("button", { class: "op ns", onclick: () => responder(-1) }, "Não sei"); ops.push(ns);
  function responder(i) {
    const certo = i === q.certa; let novos = [];
    const agora = Date.now(); mudar((e) => { M.responder(e, q, certo, agora); novos = M.liberar(e, assuntos); });
    ops.forEach((b, k) => { b.disabled = true; if (k === q.certa) b.classList.add("s"); else if (k === i) b.classList.add("n"); });
    const ia = el("div", { class: "exp" }), c = cenas.find((x) => x.id === q.video) || trechos.find((x) => x.id === q.video) || videos.find((x) => x.id === q.video);
    const doAssunto = [...cenas, ...trechos, ...videos].filter((x) => x.t === q.t && noFeed(x)).sort((x, y) => gosto(y) * M.agrado(estado, y) - gosto(x) * M.agrado(estado, x))[0];
    res.replaceChildren(el("div", { class: "res" }, el("strong", {}, certo ? "Certo" : `${i < 0 ? "Sem problema, este assunto vai voltar." : "Errado."} A resposta é ${"ABCDE"[q.certa]}.`), el("p", { class: "exp" }, q.explicacao), fontes([q.fonte]), q.figura && el("p", { class: "fonte" }, "Figura: Inep, sem alterações, ", link("CC BY-ND 3.0", "https://creativecommons.org/licenses/by-nd/3.0/deed.pt-br"), "."),
      novos.length > 0 && el("p", {}, el("b", {}, `Novo assunto liberado: ${novos.map((n) => n.nome).join(", ")}.`)),
      el("div", { class: "linha" }, depois && el("button", { class: "cheio", onclick: depois }, "Próxima"),
        c ? el("button", { onclick: () => abrirVideo(c) }, "Ver o vídeo") : !certo && doAssunto && el("button", { onclick: () => abrirVideo(doAssunto) }, "Ver uma aula do assunto"),
        !WEB && el("button", { onclick: (ev) => explicar(q, i, ia, ev.currentTarget) }, "Explicar melhor"),
        !WEB && el("button", { onclick: () => relatar(q) }, "Relatar erro")), notas(q), ia));
  }
  cx.append(el("div", { class: "meta" }, el("span", {}, as(q.t).nome), el("span", {}, ["", "Fácil", "Média", "Difícil"][q.dif]), el("span", {}, origem), h && el("span", {}, h.ok ? "Você já acertou" : "Você errou antes")),
    ...(q.figura ? [figura(q.figura)] : []), el("p", { class: "en" }, q.enunciado), ...ops, res);
  return cx;
}
async function explicar(q, i, alvo, b) {
  if (!sample) return avisar("O Claude não está disponível nesta tela.");
  b.disabled = true; alvo.textContent = "Pensando…";
  try {
    const r = await sample(`Você é um professor paciente. Explique em português do Brasil, em até 130 palavras, texto simples sem Markdown nem LaTeX, por que a alternativa certa está certa${i < 0 ? ". O aluno disse que não sabe: comece pela ideia básica" : i !== q.certa ? " e qual erro costuma levar à alternativa marcada" : ""}. Se o gabarito parecer errado, diga isso claramente.\nQuestão: ${JSON.stringify({ figura: q.figura?.alt, enunciado: q.enunciado, opcoes: q.opcoes, certa: q.opcoes[q.certa], marcada: i < 0 ? "não sei" : q.opcoes[i], explicacao: q.explicacao })}`, { onText: ({ text }) => { alvo.textContent = text; } });
    alvo.textContent = r.text + "\n\nExplicação do Claude, sem fonte conferida.";
  } catch { alvo.textContent = "Não consegui explicar agora. Tente de novo em instantes."; b.disabled = false; }
}
const comQuestao = () => assuntos.filter((a) => M.aberto(estado, a) && questoes.some((q) => q.t === a.id));
let ultimoT = "";
const inedita = (q, agora) => { const h = estado.q[q.id]; return !h || agora - (h.val ?? h.ult) >= M.P.repetirDias * M.DIA; };
function proximaQuestao(t, video) {
  const agora = Date.now(); let a = t && as(t);
  if (video) { const l = questoes.filter((q) => q.video === video && inedita(q, agora)); if (l.length) return M.escolherQuestao(estado, l, agora); }
  if (!a) {
    const rev = M.revisoes(estado, comQuestao(), agora).filter((x) => x.id !== ultimoT);
    a = rev[0] && Math.random() < .6 ? rev[0] : M.escolherAssunto(estado, comQuestao(), agora, ultimoT, undefined, (x) => questoes.some((q) => q.t === x.id && inedita(q, agora)) ? 1 : 0.1);
  }
  if (!a) return null; ultimoT = a.id;
  return M.escolherQuestao(estado, questoes.filter((q) => q.t === a.id), agora);
}
function sessao(t, video) {
  const cx = $("#ex"), q = proximaQuestao(t, video);
  if (!q) { cx.replaceChildren(el("p", {}, "Ainda não há questões deste assunto. Peça na aba Pedir."), el("button", { onclick: exInicio }, "Voltar")); return; }
  cx.replaceChildren(el("div", { class: "linha", style: "margin-top:0" }, el("button", { onclick: exInicio }, "Encerrar")), cartaoQuestao(q, () => sessao(t, video)));
  $("#exercicios").scrollTop = 0;
}
// Quem já sabe o básico não precisa esperar: passar no teste libera o assunto.
function teste(a) {
  const agora = Date.now(), l = questoes.filter((q) => a.pre.includes(q.t)).map((q) => [Math.random() + (q.dif > 1 ? .5 : 0) + (q.opcoes.length > 2 ? .4 : 0) + (estado.q[q.id] ? -.6 : 0), q]).sort((x, y) => y[0] - x[0]).slice(0, M.P.testeQuestoes).map((x) => x[1]), precisa = Math.ceil(l.length * M.P.testeAcertos / 100);
  let i = 0, ok = 0; ir("exercicios"); const cx = $("#ex");
  const passo = () => {
    if (i === l.length) {
      const passou = ok >= precisa; if (passou) mudar((e) => { e.t[a.id] = { ...M.topico(e, a.id), aberto: true }; });
      cx.replaceChildren(el("h2", {}, passou ? `${a.nome} liberado` : "Ainda não foi desta vez"), el("p", {}, `Você acertou ${ok} de ${l.length}. ${passou ? "" : `São precisos ${precisa} acertos. O aplicativo vai trazer o que faltou.`}`), el("div", { class: "linha" }, passou && el("button", { class: "cheio", onclick: () => sessao(a.id) }, "Praticar agora"), el("button", { onclick: exInicio }, "Voltar"))); return;
    }
    const q = l[i++];
    cx.replaceChildren(el("p", {}, el("b", {}, `Teste para liberar ${a.nome}: ${i} de ${l.length}`)), cartaoQuestao(q, () => { if (estado.q[q.id]?.ok) ok++; passo(); })); $("#exercicios").scrollTop = 0;
  };
  passo();
}
function exInicio() {
  const agora = Date.now(), rev = M.revisoes(estado, comQuestao(), agora), feitas = estado.log.length, hoje = estado.log.filter((l) => new Date(l[0]).toDateString() === new Date().toDateString()).length;
  const sel = el("select", { id: "exa" }, Object.entries(AREAS).map(([k, n]) => el("optgroup", { label: n }, comQuestao().filter((a) => area(a.id) === k).map((a) => el("option", { value: a.id }, a.nome)))));
  $("#ex").replaceChildren(
    el("p", {}, rev.length ? `Hora de rever: ${rev.slice(0, 3).map((a) => a.nome).join(", ")}${rev.length > 3 ? ` e mais ${rev.length - 3}` : ""}.` : feitas ? "Nenhuma revisão atrasada. O aplicativo escolhe o que você mais precisa." : "Comece por aqui: as primeiras respostas mostram ao aplicativo o seu nível."),
    el("button", { class: "cheio", onclick: () => sessao() }, rev.length ? "Rever agora" : "Começar"),
    el("p", { class: "nota", style: "margin-top:12px" }, `Hoje: ${hoje} ${hoje === 1 ? "resposta" : "respostas"}.`),
    el("h2", {}, "Escolher assunto"), el("label", { for: "exa" }, "Assuntos liberados"), sel, el("button", { onclick: () => sessao(sel.value) }, "Praticar este assunto"));
}
const praticar = (t, video) => { ir("exercicios"); sessao(t, video); };
function selo() { const n = M.revisoes(estado, comQuestao(), Date.now()).length, b = $("#bd"); b.hidden = !n; b.textContent = n; }

// ---------- Feed ----------
const naTela = []; let nCartao = 0, vistosT = "";
const serve = (x) => !M.recusado(estado, x.id) && (!x.url || (x.ok && (M.P.pesoLonga > 0 || !longa(x))));
const noFeed = (x) => serve(x) && (WEB || !x.url || M.P.youtubeNoClaude);
// Vídeo de verdade antes de slide: trecho aberto, depois YouTube com trecho marcado, aula inteira e por fim o slide narrado.
const gosto = (x) => (x.arquivo ? M.P.pesoTrecho : x.url ? (x.conferida ? 1.5 : 0.7) * (longa(x) ? M.P.pesoLonga / 100 : 1) * (WEB ? (x.inicio != null || estado.cortes?.[x.id] ? M.P.pesoTrecho : M.P.pesoYoutube) : M.P.pesoYoutube / 6) : M.P.pesoSlide);
function escolherVideo() {
  const agora = Date.now();
  const abertos = assuntos.filter((a) => M.aberto(estado, a) && [...cenas, ...trechos, ...videos].some((x) => noFeed(x) && x.t === a.id));
  for (let k = 0; k < 12; k++) {
    const a = M.escolherAssunto(estado, abertos, agora, vistosT); if (!a) return null;
    const l = [...cenas, ...trechos, ...videos].filter((x) => noFeed(x) && x.t === a.id && !naTela.slice(-8).includes(x.id));
    const novos = l.filter((x) => !estado.v_[x.id] && !naTela.includes(x.id)), base = novos.length ? novos : k > 6 ? l : [];
    if (!base.length) continue; // prefere o que ainda não foi visto
    vistosT = a.id; return M.sortear(base, base.map((x) => 0.001 + gosto(x) * M.agrado(estado, x)));
  }
  return null;
}
function novoCartao() {
  const x = escolherVideo(), repetido = x && (estado.v_[x.id] || naTela.includes(x.id));
  if (++nCartao % M.P.exercicioACada === 0 || (nCartao > 1 && repetido && nCartao % 2 === 0)) { // sem vídeo novo, entram mais exercícios
    const q = proximaQuestao();
    if (q) return el("article", { class: "card cq" }, el("div", { class: "topo " + area(q.t) }, "Exercício rápido"), el("div", { class: "rol" }, cartaoQuestao(q, () => $("#feed").scrollBy({ top: $("#feed").clientHeight, behavior: "smooth" }))));
  }
  if (!WEB && nCartao === 2 && !M.P.youtubeNoClaude) return el("article", { class: "card pronto eng" }, el("div", { class: "topo" }, "Aulas em vídeo"), el("div", { class: "palco" }, el("h2", {}, `${videos.filter(serve).length} aulas tocam dentro da versão web`), el("p", {}, "O Claude não permite o player do YouTube nesta tela. Na versão web, cada trecho começa sozinho quando você passa para ele.")), el("div", { class: "pe" }, el("a", { class: "bt", href: config.versaoWeb, target: "_blank", rel: "noopener" }, "Abrir a versão web")));
  if (!x) return null;
  naTela.push(x.id); return cartaoDe(x);
}
const olho = new IntersectionObserver((es) => { for (const e of es) {
  if (e.isIntersecting && e.intersectionRatio > .6) { e.target.entrar?.(); if (!e.target.nextElementSibling?.nextElementSibling) encher(2); }
  else e.target.sair?.();
} }, { root: $("#feed"), threshold: [0, .61] });
function por(n) { if (n) { $("#feed").append(n); olho.observe(n); } }
function encher(k) { for (let i = 0; i < k; i++) por(novoCartao()); }
function abrirVideo(c) { const f = $("#feed"), n = cartaoDe(c); f.append(n); olho.observe(n); ir("videos"); n.scrollIntoView(); encher(2); }

// ---------- Assuntos ----------
function desenharAssuntos() {
  const agora = Date.now(), cx = $("#as"), av = el("div", { class: "exp" });
  const blocos = Object.entries(AREAS).map(([k, nome]) => {
    let sub = "";
    return [el("div", { class: "area " + k }, el("h2", {}, nome)), ...assuntos.filter((a) => area(a.id) === k).flatMap((a) => {
      const t = M.topico(estado, a.id), p = t.n ? Math.round(M.atual(t, agora) * 100) : 0, ab = M.aberto(estado, a), r = [];
      if (a.sub !== sub) r.push(el("h3", {}, sub = a.sub));
      if (!questoes.some((q) => q.t === a.id)) { r.push(el("div", { class: "tp" }, el("div", {}, el("span", {}, a.nome), el("span", { class: "nota" }, [...cenas, ...trechos, ...videos].some((x) => serve(x) && x.t === a.id) ? "Só vídeos por enquanto" : "Em preparação")))); return r; }
      r.push(el("div", { class: "tp" }, el("div", {}, el("span", {}, a.nome), el("span", {}, !ab ? "Bloqueado" : t.n ? p + "%" : "Novo")),
        ab ? el("div", { class: "barra" }, el("i", { style: `width:${p}%` })) : el("div", {}, el("p", { class: "nota" }, `Libera com ${M.P.abre}% e ${M.P.minResp} questões em ${a.pre.map((x) => as(x).nome).join(" e ")}.`), el("button", { onclick: () => teste(a) }, "Já sei isso: fazer teste")),
        ab && el("div", { class: "linha", style: "margin:8px 0 0" }, el("button", { onclick: () => praticar(a.id) }, "Praticar"), !WEB && el("button", { onclick: () => { ir("pedir"); $("#pa").value = a.id; $("#pt").focus(); } }, "Pedir mais"),
          M.vencido(t, agora) && el("span", { class: "nota", style: "align-self:center" }, "Hora de rever"))));
      return r;
    })];
  });
  cx.replaceChildren(...[el("p", {}, "Quanto maior a proficiência, menos o assunto aparece. Sem revisão, ela cai e o assunto volta."),
    !WEB && el("button", { onclick: (e) => avaliar(av, e.currentTarget) }, "Avaliar meu desempenho"), av, ...blocos.flat()].filter(Boolean));
}

// ---------- Ajustes ----------
// A tela é montada a partir de ajustes.json: parâmetro novo no arquivo aparece aqui sem mexer no código.
const espelhar = () => { try { localStorage.setItem("aprender-ajustes", JSON.stringify(escolhas)); } catch {} };
let gravando = 0, tGravar;
function escolher(id, v) {
  escolhas = { ...escolhas, [id]: v }; if (v === undefined) delete escolhas[id];
  M.ajustar(grupos, escolhas); espelhar(); selo(); gravarAjustes();
}
function gravarAjustes() {
  if (WEB) { try { localStorage.setItem("aprender-ajustes-em", Date.now()); } catch {} subirLogo(); return; } clearTimeout(tGravar); gravando = 1;
  tGravar = setTimeout(async () => {
    try { if (!db) throw 0; await db.doc("config/ajustes").set({ valores: escolhas, atualizado: Date.now() }); }
    catch { avisar("Não consegui guardar o ajuste na sua conta. Ele vale só neste aparelho por enquanto."); }
    gravando = 0;
  }, 500);
}
function campo(i) {
  const id = "aj-" + i.id, v = M.P[i.id], nota = i.nota && el("p", { class: "nota" }, i.nota);
  if (i.tipo === "liga") return el("div", { class: "aj" }, el("label", { class: "chk" }, el("input", { type: "checkbox", id, checked: v, onchange: (e) => escolher(i.id, e.target.checked) }), i.nome), nota);
  if (i.tipo === "escolha") { const s = el("select", { id, onchange: (e) => escolher(i.id, e.target.value) }, i.opcoes.map(([k, n]) => el("option", { value: k }, n))); s.value = v; return el("div", { class: "aj" }, el("label", { for: id }, i.nome), s, nota); }
  const cx = el("input", { type: "number", inputmode: "decimal", id, min: i.min, max: i.max, step: i.passo, value: v });
  const por = (x) => { const n = Number.isFinite(x) ? Math.min(i.max, Math.max(i.min, +x.toFixed(2))) : i.padrao; cx.value = n; escolher(i.id, n); };
  cx.addEventListener("change", () => por(parseFloat(cx.value.replace(",", "."))));
  return el("div", { class: "aj" }, el("label", { for: id }, i.nome), el("div", { class: "num" },
    el("button", { type: "button", "aria-label": `Diminuir: ${i.nome}`, onclick: () => por(+cx.value - i.passo) }, "−"), cx,
    el("button", { type: "button", "aria-label": `Aumentar: ${i.nome}`, onclick: () => por(+cx.value + i.passo) }, "+"), i.un && el("span", {}, i.un)), nota);
}
function desenharAjustes() {
  const agora = Date.now(), abertos = comQuestao(), agoraP = el("p", { class: "nota" }), nBase = el("b");
  const contar = () => { nBase.textContent = `${Math.round((estado.conc ?? .7) * 100)}%`; agoraP.textContent = `Hoje o feed está em ${Math.round(M.fatia(estado, abertos, agora) * 100)}% concurso e ${100 - Math.round(M.fatia(estado, abertos, agora) * 100)}% outros temas.`; };
  const prop = el("div", { class: "prop" }, el("label", { for: "conc" }, "Parte do feed para concurso: ", nBase),
    el("input", { type: "range", id: "conc", min: 0, max: 100, step: 5, value: Math.round((estado.conc ?? .7) * 100), oninput: (e) => { estado.conc = +e.target.value / 100; contar(); }, onchange: (e) => { const v = +e.target.value / 100; if (WEB) gravarAjustes(); mudar((x) => { x.conc = v; }); } }),
    el("label", { class: "chk" }, el("input", { type: "checkbox", id: "auto", checked: estado.auto !== false, onchange: (e) => { const v = e.target.checked; if (WEB) gravarAjustes(); mudar((x) => { x.auto = v; }); contar(); } }), "Ajustar conforme meu desempenho"), agoraP);
  contar();
  const abertosAntes = new Set([...document.querySelectorAll("#aj details[open]")].map((d) => d.dataset.g));
  const blocos = grupos.filter((g) => !WEB || g.onde !== "claude").map((g) => {
    const d = el("details", { class: "prop", "data-g": g.grupo }, el("summary", {}, g.grupo), g.itens.map(campo),
      el("button", { onclick: () => { for (const i of g.itens) delete escolhas[i.id]; escolher(g.itens[0].id, undefined); desenharAjustes(); avisar(`${g.grupo}: valores padrão de volta.`); } }, "Voltar ao padrão"));
    d.open = abertosAntes.has(g.grupo); return d;
  });
  const mn = minhasNotas(); mn.open = abertosAntes.has("notas");
  $("#aj").replaceChildren(...(WEB && config.nuvem ? [blocoNuvem()] : []), prop, mn, ...blocos, levar());
}
function levar() {
  const cx = el("textarea", { id: "cod", rows: 3, placeholder: "Cole aqui o código copiado na outra versão", "aria-label": "Código do progresso" });
  return el("details", { class: "prop" }, el("summary", {}, "Levar progresso para a outra versão"), el("p", { class: "nota" }, WEB && conta ? "Com a conta ligada, os agentes juntam os dois lados a cada lembrete. Use o código só se quiser juntar agora. Nada é apagado." : "O código junta as respostas dos dois lados, sem apagar nada."),
    el("button", { onclick: async () => { const { log, v_, t, cortes, cem, av, avx } = estado, c = JSON.stringify({ log, v_, t, cortes, cem, av, avx }); try { await navigator.clipboard.writeText(c); avisar("Código copiado."); } catch { cx.value = c; cx.select(); avisar("Copie o texto da caixa."); } } }, "Copiar código"), cx,
    el("button", { onclick: () => { let d; try { d = JSON.parse(cx.value); if (!Array.isArray(d.log)) throw 0; } catch { return avisar("Este código não é válido."); } let n = 0; mudar((e) => { n = M.juntar(e, d, questoes); }); avisar(`${n} respostas novas juntadas.`); } }, "Juntar progresso"));
}
async function avaliar(alvo, b) {
  if (estado.log.length < 5) { alvo.textContent = "Responda pelo menos 5 questões para o Avaliador ter o que analisar."; return; }
  if (!sample) return avisar("O Claude não está disponível nesta tela.");
  b.disabled = true; alvo.textContent = "O Avaliador está analisando…"; const agora = Date.now();
  const dados = assuntos.filter((a) => estado.t[a.id]?.n).map((a) => { const t = estado.t[a.id]; return { assunto: a.nome, proficiencia: +M.atual(t, agora).toFixed(2), respostas: t.tot, acertos: t.ok, diasDesdeUltima: Math.floor((agora - t.ult) / M.DIA), ultimas: estado.log.filter((l) => questoes.find((q) => q.id === l[1])?.t === a.id).slice(-8).map((l) => ({ certo: !!l[2], dif: questoes.find((q) => q.id === l[1]).dif })) }; });
  try {
    const r = await sample(`Você é o Avaliador de um aplicativo de estudo. O aluno vai prestar provas de engenharia (Embraer PEE, Petrobras) e quer cultura geral. Avalie o desempenho em português do Brasil, falando com "você", texto simples sem Markdown, até 170 palavras: o que está firme, o que reforçar primeiro e por quê, e um plano para os próximos 3 dias. Com menos de 5 respostas num assunto, diga que ainda não dá para concluir. Use só estes dados: ${JSON.stringify(dados)}`, { onText: ({ text }) => { alvo.textContent = text; } });
    alvo.textContent = r.text;
  } catch { alvo.textContent = "Não consegui avaliar agora. Tente de novo em instantes."; }
  b.disabled = false;
}

// ---------- Pedir ao Claude ----------
const limpa = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "") + (x.searchParams.get("v") || ""); } catch { return ""; } };
const OUTRO = "outro";
function listarAssuntos() {
  const s = $("#pa"), v = s.value;
  s.replaceChildren(...Object.entries(AREAS).map(([k, n]) => el("optgroup", { label: n }, assuntos.filter((a) => area(a.id) === k).map((a) => el("option", { value: a.id }, a.nome)))), el("option", { value: OUTRO }, "Outro assunto"));
  if (v) s.value = v; $("#po").hidden = s.value !== OUTRO;
}
async function assuntoNovo() {
  const nome = $("#pn").value.trim(), k = $("#pk").value;
  const slug = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const item = { id: `${k}.outros.${slug}`, nome, sub: "Outros", pre: [], concurso: k === "eng" };
  if (!slug || !M.valido("assunto", item, ids)) return null;
  if (!ids.has(item.id)) { assuntos.push(item); ids.add(item.id); if (db) await db.collection("conteudo").doc("a-" + slug).set({ tipo: "assunto", item, criado: Date.now(), revisado: false }); }
  listarAssuntos(); $("#pa").value = item.id; $("#po").hidden = true; return item.id;
}
async function pedir(ev) {
  ev.preventDefault();
  let t = $("#pa").value; const texto = $("#pt").value.trim(), saida = $("#pr"), b = $("#pb");
  if (!texto) return avisar("Escreva o que você quer aprender.");
  if (t === OUTRO) { try { t = await assuntoNovo(); } catch { t = null; } if (!t) return avisar("Escreva o nome do assunto novo."); }
  b.disabled = true; saida.textContent = "Registrando o pedido…";
  let ped = null, feitos = [];
  try { if (db) ped = await db.collection("pedidos").add({ texto, t, criado: Date.now(), estado: "novo" }); } catch {}
  try {
    if (!sample || !(await sample.limits()).webSearch) throw { semBusca: true };
    saida.textContent = "O Claude está procurando aulas e fontes…";
    const s = Date.now().toString(36), a = as(t);
    const r = await sample(`Você é a equipe de conteúdo de um aplicativo de estudo em português do Brasil. Aluno: prepara-se para provas de engenharia. Assunto: ${a.sub}, ${a.nome} (t="${t}"). Pedido do aluno: ${JSON.stringify(texto)}.
Pesquise na web antes de escrever. Prefira material pronto: inclua até 2 aulas do YouTube em português que tenham aparecido na busca. Toda URL precisa ter vindo da busca. Refaça as contas. Se não achar fonte, deixe a lista vazia.
Responda só com JSON, sem comentários, neste formato:
{"videos":[{"titulo":"","canal":"","url":"https://www.youtube.com/watch?v=...","resumo":"1 frase"}],
"cenas":[{"titulo":"até 60 caracteres","quadros":[{"texto":"até 110 caracteres","fala":"1 a 3 frases, símbolos por extenso","visual":{}}],"fontes":[{"nome":"","url":""}]}],
"questoes":[{"dif":1,"enunciado":"","opcoes":["","","",""],"certa":0,"explicacao":"","fonte":{"nome":"","url":""}}]}
Uma cena com 4 a 6 quadros e 3 questões (dificuldades 1, 1 e 2), uma única alternativa certa. "visual" é um destes: {"tipo":"formula","linhas":["até 3 linhas de 26 caracteres"]}, {"tipo":"grafico","fn":"expressão em x com + - * / ** e Math.*","x":[min,max],"y":[min,max],"ponto":null,"tangente":false}, {"tipo":"fluxo","itens":["2 a 4 itens curtos"]}, {"tipo":"tabela","linhas":[["até 3 por 3"]]}, {"tipo":"destaque","grande":"até 14 caracteres","legenda":""}. Fórmulas em Unicode, sem LaTeX.`, { webSearch: true });
    saida.textContent = "Conferindo formato e fontes…";
    const j = JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1)), achadas = new Set((r.sources || []).map((x) => limpa(x.url)));
    const daBusca = (u) => achadas.has(limpa(u));
    const add = (tipo, x, k, ok) => { const it = { ...x, id: `${tipo[0]}-${s}-${k}`, t }; if (ok && M.valido(tipo, it, ids)) feitos.push({ tipo, item: it }); };
    (j.videos || []).slice(0, 2).forEach((v, k) => add("video", v, k, daBusca(v.url)));
    (j.cenas || []).slice(0, 1).forEach((c, k) => { const f = (c.fontes || []).filter((y) => daBusca(y.url)); add("cena", { ...c, fontes: f }, k, f.length); });
    const cena = feitos.find((f) => f.tipo === "cena")?.item.id || null;
    (j.questoes || []).slice(0, 4).forEach((q, k) => add("questao", { ...q, origem: "criada", video: cena }, k, daBusca(q.fonte?.url)));
    for (const f of feitos) {
      const l = { cena: cenas, questao: questoes, video: videos }[f.tipo]; l.push({ ...f.item, ok: true, novo: true });
      if (db) await db.collection("conteudo").doc(f.item.id).set({ ...f, autor: "Claude no aplicativo", criado: Date.now(), revisado: false });
    }
    if (!feitos.length) throw { vazio: true };
    $("#pt").value = "";
    if (ped) ped.update({ estado: "atendido" }).catch(() => {});
    const q = feitos.filter((f) => f.tipo === "questao").length;
    saida.replaceChildren(el("p", {}, el("b", {}, `Pronto: ${feitos.length - q} ${feitos.length - q === 1 ? "vídeo" : "vídeos"} e ${q} ${q === 1 ? "exercício" : "exercícios"}. `), "O Professor revisa este conteúdo depois."),
      el("div", { class: "linha" }, feitos.filter((f) => f.tipo !== "questao").map((f) => el("button", { onclick: () => abrirVideo({ ...f.item, novo: true }) }, f.item.titulo)), q > 0 && el("button", { onclick: () => praticar(t) }, "Fazer os exercícios")));
  } catch (e) {
    const g = ped ? " Seu pedido ficou guardado para o Professor." : " Tente de novo em instantes.";
    saida.textContent = (e?.semBusca ? "A busca na web não está disponível aqui." : e?.vazio ? "Nada passou na conferência de fontes, então não mostrei." : e?.code === "rate_limited" ? "Você atingiu o limite de uso por agora." : "Não consegui montar o conteúdo agora.") + g;
  }
  b.disabled = false;
}
function desenharPedidos(l) {
  l.sort((a, b) => b.criado - a.criado);
  $("#ph").replaceChildren(...(l.length ? [el("h2", {}, "Seus pedidos"), ...l.slice(0, 8).map((p) => el("div", { class: "item" }, String(p.texto), el("div", { class: "nota" }, p.estado === "feito" ? String(p.resposta || "Revisado pelo Professor") : p.estado === "atendido" ? "Pronto, aguardando revisão do Professor" : "Na fila do Professor")))] : []));
}
function desenharEquipe(l) {
  l.sort((a, b) => String(a.ordem).localeCompare(String(b.ordem)));
  $("#eq").replaceChildren(...(l.length ? l.map((r) => el("div", { class: "item" }, el("b", {}, `${r.agente}: ${r.nota}`), el("p", { style: "margin:4px 0" }, String(r.resumo || "")), r.melhorar && el("div", { class: "nota" }, "A melhorar: " + r.melhorar))) : [el("p", { class: "nota" }, "Os relatos dos agentes aparecem aqui.")]));
}

// ---------- Navegação ----------
const vis0 = () => { const f = $("#feed"); return f.children[Math.round(f.scrollTop / f.clientHeight)]; };
const VISTAS = ["videos", "exercicios", "assuntos", "pedir", "ajustes"];
let vista = "";
function mostrar(v) {
  if (v === vista) return; vista = v;
  if (v !== "videos" && atual?.tocando) atual.pausar();
  for (const x of VISTAS) { $("#" + x).hidden = x !== v; const a = $(`nav a[href="#${x}"]`); x === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }
  if (v === "exercicios" && !$("#ex .q")) exInicio(); if (v === "videos") vis0()?.entrar?.(); if (v === "assuntos") desenharAssuntos(); if (v === "ajustes") desenharAjustes();
}
const daHash = () => VISTAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "videos";
function ir(v) { mostrar(v); if (location.hash !== "#" + v) location.hash = v; }
function redesenhar() {
  selo(); if (vista === "assuntos") desenharAssuntos(); if (vista === "ajustes") desenharAjustes(); if (vista === "exercicios" && !$("#ex .q")) exInicio();
  if (!somLigado && $("#feed").scrollTop < 5 && !$("#feed .res") && vista === "videos") { atual?.parar(); $("#feed").replaceChildren(); naTela.length = 0; nCartao = 0; encher(4); }
}
// Endereço #v=aula&t=segundo abre direto naquela aula.
function porLink() { const p = new URLSearchParams(location.hash.slice(1)), yt = p.get("yt"), v = videos.find((x) => x.id === p.get("v") && x.ok) || (/^[\w-]{11}$/.test(yt || "") && ids.has(p.get("a")) ? { id: p.get("v"), t: p.get("a"), titulo: (p.get("n") || "Aula").slice(0, 120), url: "https://www.youtube.com/watch?v=" + yt, novo: true, ok: true } : null); if (!v) return; const s = parseInt(p.get("t")); abrirVideo({ ...v, ...(s >= 0 ? { pular: s } : {}) }); }
addEventListener("hashchange", () => { if (/^#v=/.test(location.hash)) porLink(); else mostrar(daHash()); });
$("nav").addEventListener("click", (e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); ir(a.getAttribute("href").slice(1)); } });
$("#fped").addEventListener("submit", pedir);
$("#feed").addEventListener("keydown", (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && e.target === $("#feed")) { e.preventDefault(); $("#feed").scrollBy({ top: d * $("#feed").clientHeight, behavior: "smooth" }); } });

async function iniciar(antes) {
  const ler = (f) => fetch(f + ".json").then((r) => { if (!r.ok) throw Error(f); return r.json(); });
  try { [assuntos, cenas, questoes, videos, trechos, grupos, config] = await Promise.all(["assuntos", "cenas", "questoes", "videos", "trechos", "ajustes", "config"].map(ler)); }
  catch { $("#feed").append(el("p", { style: "color:#fff;padding:24px" }, "Não consegui carregar o conteúdo. Feche e abra o aplicativo.")); return; }
  ids = new Set(assuntos.map((a) => a.id)); fixos = new Set(videos.map((v) => v.id));
  try { escolhas = JSON.parse(localStorage.getItem("aprender-ajustes") || "{}") || {}; } catch {}
  M.ajustar(grupos, escolhas);
  listarAssuntos(); $("#pa").addEventListener("change", () => { $("#po").hidden = $("#pa").value !== OUTRO; });
  if (antes?.pt) { $("#pt").value = antes.pt; $("#pa").value = antes.pa; }
  if (WEB) { document.body.classList.add("web"); try { const s = localStorage.getItem("aprender"); if (s) estado = normal(JSON.parse(s)); } catch {} $("#fped").hidden = true; $("#pweb").hidden = false; }
  const veio = /^#v=/.test(location.hash); encher(4); mostrar(daHash()); desenharEquipe([]); if (veio) porLink(); ligarBanco(); ligarNuvem();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ pt: $("#pt").value, pa: $("#pa").value }));
hot?.ready ? hot.ready(iniciar) : iniciar(hot?.data);
}
