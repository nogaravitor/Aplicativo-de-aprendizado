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
// Ícones de traço, em um lugar só. ic("nome") devolve o desenho; acao() monta botão com ícone e nome.
const ICONES = { video: "M3 5h18v14H3zM10 9l5 3-5 3z", exercicio: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8", assuntos: "M4 5a2 2 0 012-2h14v15H6a2 2 0 00-2 2zM4 20a2 2 0 002 1h14v-3", pedir: "M4 5h16v11H9l-5 4zM12 8v5M9.5 10.5h5", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", som: "M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11", mudo: "M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4", estrela: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z", sobre: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 7.600v.1", fechar: "M6 6l12 12M18 6L6 18", caneta: "M4 20l1-4L16.500 4.500l3 3L8 19zM14 7l3 3", borracha: "M9 19l-5-5L14 4l6 6-9 9zM9 19h11M9 9l6 6", desfazer: "M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9", refazer: "M16 5l4 4-4 4M20 9H10a5 5 0 000 10h5", lixeira: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", assistir: "M7 4l13 8-13 8z", cheia: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", sair: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5", pausa: "M8 5v14M16 5v14" };
const ic = (n) => { const x = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); x.setAttribute("viewBox", "0 0 24 24"); x.setAttribute("class", "ic"); x.setAttribute("aria-hidden", "true"); p.setAttribute("d", ICONES[n]); x.append(p); return x; };
const trocar = (b, icone, nome) => { b.replaceChildren(ic(icone), el("span", {}, nome)); return b; };
const acao = (icone, nome, onclick, mais = {}) => trocar(el("button", { ...mais, onclick }), icone, nome);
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
// Junta antes de gravar: outra aba pode ter respondido enquanto esta estava aberta.
const juntarSalvo = (texto) => { try { const l = JSON.parse(texto || "null"); if (l) { const n = M.juntar(estado, normal(l), questoes); if (n) M.liberar(estado, assuntos); return n; } } catch {} return 0; };
const guardarAqui = () => { try { juntarSalvo(localStorage.getItem("aprender")); const t = JSON.stringify(estado); try { localStorage.setItem("aprender", t); } catch { Rascunho.liberar(); localStorage.setItem("aprender", t); } return true; } catch { return false; } };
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
    try { if (db) await db.doc("estado/progresso").set(copia); else { const ok = guardarAqui(); subirLogo(); if (!ok && !conta) avisar("Sem espaço neste aparelho: esta resposta pode se perder. Libere espaço no navegador ou entre na sua conta."); } }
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
  if (vista === "ajustes") desenharAjustes(); else if (vista === "assuntos") desenharAssuntos(!!$("#perguntas [data-fim], #perguntas .livre:not([hidden])")); else if (vista === "exercicios" && $("#exa")) exInicio();
}
function subirLogo() { if (!conta) return; clearTimeout(tSubir); tSubir = setTimeout(sincronizar, 3000); }
async function sincronizar() {
  if (!conta) return; if (subindo) { denovo = true; return; } subindo = true; clearTimeout(tSubir);
  try {
    // O que foi feito na versão do Claude chega por uma cópia separada, gravada pelos agentes.
    let ponte = null; try { const d = await nuvem.ler("pontes/claude"); ponte = JSON.parse(d?.progresso || "null"); juntarPerguntas(JSON.parse(d?.perguntas || "[]")); } catch {}
    await nuvem.trocar((r) => {
      let em = +localStorage.getItem("aprender-ajustes-em") || 0, a = null;
      if (r) {
        const base = normal(JSON.parse(r.progresso)); a = JSON.parse(r.ajustes || "null");
        const { conc, auto } = estado; M.juntar(base, estado, questoes); M.liberar(base, assuntos); base.conc = conc; base.auto = auto; estado = base;
        if (a && a.em > em) { em = a.em; estado.conc = a.conc; estado.auto = a.auto; escolhas = a.valores || {}; M.ajustar(grupos, escolhas); espelhar(); vestir(); localStorage.setItem("aprender-ajustes-em", em); }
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
  try { nuvem = await import("./nuvem.js" + (window.APRENDER_VERSAO ? "?v=" + window.APRENDER_VERSAO : "")); nuvem.ligar(config.nuvem, (c) => { conta = c; mostrarNuvem(c ? "Salvando…" : ""); if (c) sincronizar(); }); }
  catch { mostrarNuvem("Não consegui abrir a conta agora. Tudo está guardado neste aparelho."); }
  addEventListener("online", sincronizar);
  document.addEventListener("visibilitychange", () => sincronizar());
}
function blocoNuvem() {
  const erro = { "auth/popup-blocked": "O navegador bloqueou a janela de entrada. Libere janelas pop-up para este site.", "auth/unauthorized-domain": "Falta autorizar este endereço no Firebase, em Authentication, Settings, Authorized domains." };
  return el("div", { class: "prop", id: "nuvem" }, el("b", {}, "Minha conta"), el("p", { class: "nota", role: "status" }, estadoNuvem || "Entre para guardar progresso, notas e ajustes na sua conta."),
    conta ? el("button", { onclick: () => nuvem.sair() }, "Sair") : nuvem && el("button", { class: "cheio", onclick: () => nuvem.entrar().catch((e) => { if (!/closed|cancelled/.test(e.code)) mostrarNuvem(erro[e.code] || `Não consegui entrar (${e.code || "erro"}).`); }) }, "Entrar com Google"));
}
// Campo com tipo errado (arquivo danificado) volta ao valor inicial, para nenhuma tela ficar vazia.
const normal = (d) => { const n = M.novo(), x = { ...n, ...structuredClone(d) }; for (const k in n) if (n[k] && typeof n[k] === "object" && (!x[k] || typeof x[k] !== "object" || Array.isArray(n[k]) !== Array.isArray(x[k]))) x[k] = n[k];
  const so = (o, f) => { for (const k in o || {}) if (!f(o[k])) delete o[k]; }, obj = (v) => v && typeof v === "object";
  x.log = x.log.filter((l) => Array.isArray(l) && Number.isFinite(l[0]) && typeof l[1] === "string"); so(x.t, obj); so(x.q, obj); so(x.cortes, Array.isArray); so(x.av, (a) => obj(a) && a.n >= 1 && a.n <= 5 && (!a.m || Array.isArray(a.m)));
  return x; };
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
    escolhas = s.exists ? { ...s.data().valores } : {}; M.ajustar(grupos, escolhas); espelhar(); vestir();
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
      if (doArquivo.has(item.id)) continue; // a versão do arquivo já passou pelas correções; a do banco é a primeira
      const x = { ...item, ok: true, novo: !revisado };
      if (i < 0) l.push(x); else l[i] = x;
    }
  }, () => {});
  db.collection("pedidos").onSnapshot((s) => desenharPedidos(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  db.doc("config/perguntas").onSnapshot((s) => { if (!s.exists) return; juntarPerguntas(s.data().lista); selo(); if (vista === "assuntos" && !$("#perguntas textarea:focus")) desenharPerguntas(); }, () => {});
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

// Narração pela voz do próprio aparelho, na versão web. Sem voz em português, o vídeo segue só com a legenda.
function vozDoAparelho() {
  const f = window.speechSynthesis; if (!f) return null; let corta = null;
  return { stop() { corta?.(); corta = null; f.cancel(); }, speak: (texto, { language, rate }) => new Promise((ok, no) => {
    corta?.(); f.cancel(); const v = f.getVoices(); if (v.length && !v.some((x) => /^pt/i.test(x.lang))) return no({ code: "sem_voz" });
    const u = new SpeechSynthesisUtterance(texto); u.lang = language; u.rate = rate; const t = setTimeout(() => { f.cancel(); no({ code: "sem_voz" }); }, 3000);
    corta = () => { clearTimeout(t); no({ code: "cortado" }); }; u.onstart = () => clearTimeout(t); u.onend = () => { clearTimeout(t); corta = null; ok(); }; u.onerror = () => { clearTimeout(t); corta = null; no({ code: "sem_voz" }); }; f.speak(u);
  }) };
}

// ---------- Tocador ----------
const marcarVisto = (x) => mudar((e) => { const agora = Date.now(); e.v_[x.id] = agora; if (x.de) e.v_[x.de] = agora; const pl = planoDe.get(raiz(x)); if (pl) (e.vp ??= {})[raiz(x)] = pl; e.t[x.t] = { ...M.topico(e, x.t), visto: agora }; });
let atual = null; // só um vídeo toca por vez
function cartaoCena(c) {
  const a = as(c.t), N = c.quadros.length;
  const barras = el("div", { class: "barras" }, c.quadros.map(() => el("i")));
  const h = el("h2"), vis = el("div", { class: "vis" }), leg = el("div", { class: "leg" });
  const bSom = acao("mudo", "Som", () => { ligarSom(!somLigado); p.tocar(p.i); }, { "aria-pressed": "false" });
  const comeca = el("button", { class: "comeca", onclick: () => { ligarSom(true); p.tocar(p.i); } });
  comeca.innerHTML = '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="40" fill="none" stroke="currentColor" stroke-width="3"/><path d="M33 26l28 16-28 16z" fill="currentColor"/></svg><span></span><small style="font-size:15px;font-weight:600"></small>';
  $("small", comeca).textContent = `${a.sub} · ${a.nome}`;
  const rot = $("span", comeca);
  const bEx = acao("exercicio", "Exercício", () => { if (p.tocando) p.pausar(); praticar(c.t, c.id); }), vel = seletorVelocidade(() => { if (p.tocando) p.tocar(p.i); });
  const n = el("article", { class: "card cena imersivo " + area(c.t) },
    el("div", { class: "topo" }, barras, `${a.sub} · ${a.nome}`),
    el("div", { class: "palco" }, h, vis, leg),
    el("div", { class: "zonas" },
      el("button", { "aria-label": "Quadro anterior", onclick: () => p.tocar(Math.max(0, p.i - 1)) }),
      el("button", { "aria-label": "Pausar", onclick: () => p.pausar() }),
      el("button", { "aria-label": "Próximo quadro", onclick: () => p.i < N - 1 ? p.tocar(p.i + 1) : p.fim() })),
    el("div", { class: "pe" }, bSom, vel, bEx, bNota(c), acao("sobre", "Sobre", () => { if (p.tocando) p.pausar(); detalhes(n, c); })), comeca);
  const p = {
    i: 0, vez: 0, tocando: false, relogio: 0,
    mostrar(i) {
      p.i = i; const q = c.quadros[i];
      h.textContent = q.texto; leg.textContent = q.fala; leg.hidden = M.P.legenda === "nunca" || (M.P.legenda === "semsom" && somLigado && !!tts && !p.semFala); vis.replaceChildren(...[visual(q.visual)].flat());
      [...barras.children].forEach((b, k) => b.classList.toggle("f", k <= i));
      if (i === N - 1) marcarVisto(c);
    },
    parar() { p.vez++; clearTimeout(p.relogio); if (p.tocando && tts) try { tts.stop(); } catch {} p.tocando = false; },
    pausar() { p.parar(); comeca.classList.add("pausa"); comeca.setAttribute("aria-label", "Continuar"); comeca.hidden = false; },
    fim() { p.parar(); p.i = 0; comeca.classList.remove("pausa"); comeca.removeAttribute("aria-label"); rot.textContent = "Ver de novo"; comeca.hidden = false; bEx.classList.add("chama"); },
    async tocar(i) {
      if (atual && atual !== p) atual.parar();
      clearTimeout(p.relogio); atual = p; const v = ++p.vez; p.tocando = true; comeca.hidden = true;
      trocar(bSom, somLigado ? "som" : "mudo", "Som").setAttribute("aria-pressed", String(somLigado)); comeca.classList.remove("pausa");
      p.mostrar(i);
      if (somLigado && tts) {
        for (let k = i; k < N; k++) {
          if (k !== i) p.mostrar(k);
          try { await tts.speak(c.quadros[k].fala, { language: "pt-BR", rate: Math.min(3, M.P.velocidadeVoz * M.P.velocidade) }); }
          catch (e) { if (v !== p.vez) return; if (e?.code !== "viewer_stopped") p.semFala = true; p.mostrar(k); if (e?.code === "viewer_stopped") return p.pausar(); return p.semVoz(k, v); }
          if (v !== p.vez) return;
        }
        return p.fim();
      }
      if (tts && !somLigado) try { tts.stop(); } catch {}
      p.semVoz(i, v);
    },
    semVoz(i, v) { // sem narração, o tempo acompanha a leitura da legenda
      if (v !== p.vez) return; if (i !== p.i) p.mostrar(i);
      p.relogio = setTimeout(() => { if (v !== p.vez) return; i < N - 1 ? p.semVoz(i + 1, v) : p.fim(); }, (1800 + c.quadros[i].fala.length * 60) / M.P.velocidade);
    },
  };
  rot.textContent = c.titulo; p.mostrar(0);
  n.entrar = () => { vel.value = M.P.velocidade; if (vista === "videos" && !p.tocando) p.tocar(0); }; n.sair = () => { if (p.tocando) p.parar(); };
  return n;
}
function detalhes(n, c, ir) {
  $(".mais", n)?.remove();
  const d = el("div", { class: "mais" }, el("h3", { style: "margin-top:0" }, c.titulo), ir && c.capitulos?.length && el("div", { class: "caps" }, c.capitulos.map(([s, nome]) => el("button", { onclick: () => { d.remove(); ir(s); } }, el("b", {}, mmss(s)), " " + nome))), c.novo && el("p", {}, "Criado agora pelo Claude com fontes da web. O Professor ainda não revisou."), c.fontes && fontes(c.fontes),
    c.arquivo ? el("p", { class: "nota" }, `Autoria: ${c.autor}. Licença: ${c.licenca}.${c.corte ? ` Corte: ${c.corte}.` : ""}${c.legendas?.length && !c.de ? " Legendas escritas pelo Editor de vídeo." : ""}`) : el("p", { class: "nota" }, "Vídeo criado para o aplicativo: texto e contas do Editor de vídeo, narração por voz sintética."),
    el("div", { class: "linha" }, !WEB && el("button", { onclick: () => relatar(c) }, "Relatar erro"), el("button", { onclick: () => d.remove() }, "Fechar")));
  n.append(d);
}
const mmss = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
const cabeca = (x) => { const a = as(x.t), l = lugarNoPlano(raiz(x)); return el("div", { class: "topo" }, l ? `${l.p.nome.split(":")[0].split(",")[0]} · etapa ${l.i + 1} de ${l.p.etapas.length}` : `${a.sub} · ${a.nome}`); };
const longa = (x) => x.duracao > M.P.aulaLonga * 60 && x.fim == null && !estado.cortes?.[x.id];
const TEMPOS = { descricao: "tempos da descrição do vídeo", legenda: "tempos da legenda publicada pelo autor", espectador: "tempos marcados por um espectador nos comentários" };
// Trecho em destaque e o resto da aula à mão: ir(inicio, fim) toca aqui; sem ela, cada parte abre no YouTube.
function outrasPartes(v, ir) {
  const l = v.partes || [], ab = (s) => naWeb(v, s), fim = v.fim != null && v.fim < (v.duracao || Infinity) - 5 ? v.fim : null;
  const b = (s, f, ...f2) => ir ? el("button", { onclick: () => ir(s, f) }, ...f2) : el("a", { class: "bt", href: ab(s), target: "_blank", rel: "noopener", onclick: () => marcarVisto(v) }, ...f2);
  return [fim != null && !ir && el("div", { class: "linha" }, b(fim, null, `Continuar a aula em ${mmss(fim)}`)),
    l.length > 1 && el("details", { class: "partes" }, el("summary", {}, `Outras partes da aula (${l.length})`), el("div", {}, ...l.map(([s, n], i) => b(s, l[i + 1]?.[0] ?? null, el("b", {}, mmss(s)), " " + n))), el("p", { class: "tr" }, `Fonte: ${TEMPOS[v.tempos]}.`))].filter(Boolean);
}
// ---------- Avaliação do conteúdo ----------
function notas(x, onde) {
  const cx = el("div", { class: "notas" }), parte = el("div"), tipo = x.opcoes ? "questao" : "video";
  const des = () => {
    const a = estado.av?.[x.id], por = (n, m) => { const t = Date.now(); mudar((e) => M.darNota(e, x, n, m, t, onde)); des(); };
    parte.replaceChildren(el("p", {}, a ? "Sua nota" : `O que você achou ${x.opcoes ? "desta questão" : "deste vídeo"}?`),
      el("div", { class: "estrelas" }, [1, 2, 3, 4, 5].map((n) => el("button", { type: "button", class: a && n <= a.n && "c", "aria-pressed": String(a?.n === n), "aria-label": `Nota ${n} de 5`, onclick: () => por(n, a?.m || []) }, a && n <= a.n ? "★" : "☆"))),
      a ? el("div", { class: "motivos" }, (config.motivos?.[tipo] || []).map((t) => { const tem = a.m?.includes(t); return el("button", { type: "button", class: tem && "c", "aria-pressed": String(!!tem), onclick: () => por(a.n, tem ? a.m.filter((y) => y !== t) : [...(a.m || []), t]) }, t); })) : "",
      a ? el("p", { class: "nota" }, M.recusado(estado, x.id) ? "Não vai mais aparecer. Você pode desfazer em Ajustes, Minhas avaliações." : "Guardada. Toque nos motivos, se quiser.") : "");
  };
  // O texto fica fora da parte redesenhada: tocar numa estrela não apaga o que está sendo escrito.
  const max = M.P.problemaLetras, caixa = el("textarea", { rows: 3, maxlength: max, "aria-label": "Descreva seu problema", placeholder: x.opcoes ? "Ex.: não entendi o que a figura mostra" : "Ex.: o trecho começa no meio da frase" });
  const guardado = () => estado.rel?.[x.id]?.d || "", bt = el("button", { type: "button", onclick: () => { const t = Date.now(); mudar((e) => M.descrever(e, x, caixa.value, t, onde)); caixa.value = guardado(); ver(); recado.textContent = guardado() ? "Guardado. Os agentes leem na próxima revisão." : "Texto apagado."; } }, "Enviar"), recado = el("p", { class: "nota", role: "status" });
  const ver = () => { bt.disabled = caixa.value.trim() === guardado(); bt.textContent = guardado() ? "Atualizar" : "Enviar"; };
  caixa.value = guardado(); caixa.addEventListener("input", () => { recado.textContent = ""; ver(); }); ver();
  des(); cx.append(parte, el("div", { class: "problema" }, el("p", {}, "Descreva seu problema"), caixa, bt, recado)); return cx;
}
// O relato guarda o que estava tocando: arquivo, voz e segundo. Assim o defeito leva à gravação certa, mesmo que ela seja trocada depois.
function ondeEstava(n, x) {
  if (x.quadros) return { voz: "aparelho" };
  const vd = n.querySelector("video"), arquivo = vd?.getAttribute("src"); if (!arquivo) return;
  const c = trechos.find((y) => y.arquivo === arquivo || y.outro?.arquivo === arquivo), voz = c && (c.arquivo === arquivo ? c.voz : c.outro.voz);
  return { arquivo, s: Math.floor(vd.currentTime), ...(voz ? { voz } : {}) };
}
function avaliarVideo(n, x) {
  if (atual?.tocando) atual.pausar();
  n.querySelector(".mais")?.remove(); const d = el("div", { class: "mais" }, el("h3", { style: "margin-top:0" }, x.titulo), notas(x, ondeEstava(n, x)), el("div", { class: "linha" }, el("button", { onclick: () => { d.remove(); const a = estado.av?.[x.id], b = n.querySelector(".bnota"); if (a && b) trocar(b, "estrela", `Nota ${a.n}`); } }, "Fechar")));
  n.append(d);
}
const bNota = (x) => acao("estrela", estado.av?.[x.id] ? `Nota ${estado.av[x.id].n}` : "Avaliar", (ev) => avaliarVideo(ev.currentTarget.closest(".card"), x), { class: "bnota" });
function minhasNotas() {
  const l = Object.entries(estado.av || {}).sort((a, b) => b[1].em - a[1].em), nome = (id) => { const x = [...cenas, ...trechos, ...videos, ...questoes].find((y) => y.id === id); return x ? x.titulo || x.enunciado.slice(0, 80) : "Item retirado"; };
  const d = el("details", { class: "prop", "data-g": "notas" }, el("summary", {}, `Minhas avaliações (${l.length})`),
    ...Object.entries(estado.rel || {}).filter(([, a]) => a.d).sort((a, b) => b[1].em - a[1].em).slice(0, 60).map(([id, a]) => el("div", { class: "item" }, el("b", {}, "Problema: "), nome(id), el("div", { class: "nota" }, a.d),
      el("button", { onclick: () => { const t = Date.now(); mudar((e) => M.descrever(e, { id }, "", t)); desenharAjustes(); } }, "Apagar problema"))),
    l.length ? l.slice(0, 60).map(([id, a]) => el("div", { class: "item" }, el("b", {}, "★".repeat(a.n) + "☆".repeat(5 - a.n)), " ", nome(id), a.m?.length ? el("div", { class: "nota" }, a.m.join(", ")) : "", M.recusado(estado, id) ? el("div", { class: "nota" }, "Escondido") : "",
      el("button", { onclick: () => { const t = Date.now(); mudar((e) => M.tirarNota(e, id, t)); desenharAjustes(); } }, "Apagar nota"))) : el("p", { class: "nota" }, "Suas notas para vídeos e questões aparecem aqui."));
  return d;
}
// Aula que só existe na conta (pedida ao Claude) vai com os próprios dados no endereço, porque a versão web não a conhece.
let planos = [], perguntas = [], meios = {}, fixos = new Set(), doArquivo = new Set();
const idYT = (v) => v.url.split("v=")[1]?.slice(0, 11) || "";
const naWeb = (v, s) => `${config.versaoWeb}#` + new URLSearchParams({ v: v.id, ...(s != null ? { t: s } : {}), ...(fixos.has(v.id) ? {} : { yt: idYT(v), n: v.titulo, a: v.t }) });
let yt = null;
const carregarYT = () => yt ??= new Promise((ok, no) => { window.onYouTubeIframeAPIReady = () => ok(window.YT); const s = el("script", { src: "https://www.youtube.com/iframe_api" }); s.onerror = () => { yt = null; no(); }; document.head.append(s); });
function cartaoPronto(v) {
  const corte = () => estado.cortes?.[v.id] || (v.inicio != null || v.fim != null ? [v.inicio || 0, v.fim ?? null] : null);
  const url = () => { const c = corte(); return WEB ? v.url + (c?.[0] ? `&t=${c[0]}s` : "") : naWeb(v); };
  const info = el("p", { class: "fraca tr" }), contar = () => { const c = corte(); const meu = estado.cortes?.[v.id]; info.textContent = c ? `Trecho${!meu && v.trecho ? `, ${v.trecho}` : ""}: ${mmss(c[0])}${c[1] ? " a " + mmss(c[1]) + (v.duracao ? " de " + mmss(v.duracao) : "") : " em diante"}` : `Aula inteira${v.duracao ? `, ${Math.max(1, Math.round(v.duracao / 60))} min` : ""}.`; };
  const abrir = el("a", { class: "bt", href: url(), target: "_blank", rel: "noopener", onclick: () => marcarVisto(v) }, WEB ? "Abrir no YouTube" : [ic("assistir"), el("span", {}, "Assistir")]);
  const ex = acao("exercicio", "Exercício", () => praticar(v.t, v.id)), er = !WEB && el("button", { onclick: () => relatar(v) }, "Relatar erro");
  const titulo = [el("h2", {}, v.titulo), v.canal && el("p", { class: "canal" }, v.canal + (v.idioma === "en" ? " · em inglês" : "")), v.errata && el("p", { class: "fraca" }, el("b", {}, "Correção do próprio autor: "), v.errata)];
  const sobre = [!WEB && info, v.resumo && el("p", { class: "fraca" }, v.resumo), v.novo ? el("p", { class: "fraca" }, "Encontrada agora pelo Claude. O Professor ainda não conferiu.") : v.conferida ? el("p", { class: "fraca" }, "Assunto conferido ", v.modo === "descricao" ? "na descrição do canal no YouTube" : ["em ", link("página do autor ou da instituição", v.base)], ".") : el("p", { class: "fraca" }, "Conteúdo ainda não conferido: escolhida pelo título.")];
  if (!WEB) {
    contar();
    return el("article", { class: "card pronto " + area(v.t) }, cabeca(v), el("div", { class: "palco" }, ...titulo, el("p", { class: "fraca" }, "Toca na versão web."), ...outrasPartes(v), el("details", { class: "partes" }, el("summary", {}, "Sobre a aula"), ...sobre, el("div", { class: "linha" }, er))), el("div", { class: "pe" }, abrir, ex, bNota(v)));
  }
  const caixa = el("div", { class: "tela" }), quadro = el("div", { class: "quadro yt" }); let pl = null, pronto = false, querer = false;
  const p = { get tocando() { return pronto && pl.getPlayerState?.() === 1; }, parar() { querer = false; if (pronto) pl.pauseVideo(); }, pausar() { p.parar(); } };
  const som = acao("mudo", "Som", () => { ligarSom(!somLigado); acertarSom(); });
  const vel = seletorVelocidade((v) => { if (pronto) pl.setPlaybackRate?.(v); });
  // O trecho termina antes da aula: o botão leva ao resto e depois volta ao trecho.
  let resto = false; const fimT = () => { const c = corte(); return c?.[1] && c[1] < (v.duracao || Infinity) - 5 ? c[1] : null; };
  const estrangeira = v.idioma && v.idioma !== "pt" && v.idioma !== "sem fala"; const cont = el("button", { class: "cont", onclick: () => { if (!pronto) return avisar("O vídeo ainda está carregando."); querer = true; if (atual && atual !== p) atual.parar(); atual = p; seguir(!resto); } });
  const rotulo = () => { cont.hidden = fimT() == null; cont.textContent = resto ? "Voltar ao trecho" : `Continuar a aula (${mmss(fimT() || 0)})`; cont.classList.remove("chama"); };
  const seguir = (sim) => { resto = sim; rotulo(); sim ? tocar(fimT(), null) : tocar(); };
  const acertarSom = () => { trocar(som, somLigado ? "som" : "mudo", "Som").setAttribute("aria-pressed", String(somLigado)); if (pronto) { mudo = !somLigado || !podeSom(); mudoEm = Date.now(); mudo ? pl.mute() : pl.unMute(); } };
  // Quem liga o som pelo botão do próprio YouTube também quer o som nos próximos.
  let mudo = true, mudoEm = 0, vigia = 0;
  // Pergunta no meio (meio.json, experimento E006): o vídeo pausa e a pergunta vem abaixo do player, nunca sobre ele.
  const meio = M.P.meio && (v.duracao || 0) >= M.P.meioMinimo && meios.aulas?.[v.id], guardarMeio = (x) => mudar((e) => { (e.meio ??= {})[v.id] = { g: meio.grupo, ...e.meio[v.id], ...x }; }); let antesT = null;
  const olharMeio = () => {
    const t = pl.getCurrentTime?.() || 0, a = antesT, m = estado.meio?.[v.id]; antesT = t; if (!m?.ini) guardarMeio({ ini: Date.now() });
    if (meio.grupo !== "com" || m?.r || a == null || a >= meio.em || t < meio.em || t - a > 4) return;
    const q = questoes.find((x) => x.id === meio.pergunta); if (!q) return; const tirarMeio = () => { caixaMeio.remove(); n.classList.remove("commeio"); }, fimMeio = (r) => { tirarMeio(); guardarMeio({ r }); }, seguirV = () => { tirarMeio(); querer = true; pl.playVideo(); };
    if (soQuadro()) sairCheia(); p.pausar();
    n.classList.add("commeio"); const caixaMeio = el("div", { class: "meio" }, el("button", { onclick: () => { fimMeio("pulou"); seguirV(); } }, "Pular"), cartaoQuestao(q, seguirV, { texto: "Sobre a parte que acabou", seguir: "Continuar o vídeo", marca: "meio", plano: planoDe.get(v.id), respondeu: () => { guardarMeio({ r: "respondeu" }); caixaMeio.firstChild.remove(); } }));
    n.querySelector(".palco").prepend(caixaMeio); caixaMeio.scrollIntoView({ block: "nearest" });
  };
  const vigiar = () => { clearInterval(vigia); vigia = setInterval(() => { if (meio && pronto && p.tocando) olharMeio(); if (!pronto || !p.tocando || Date.now() - mudoEm < 1500) return; const m = pl.isMuted?.(); if (m != null && m !== mudo) { mudo = m; ligarSom(!m); acertarSom(); } }, 700); };
  p.acertarSom = acertarSom;
  let comeco = v.pular;
  const tocar = (de = comeco, ate) => { comeco = null; const c = de != null ? [de, ate] : corte(); pl.loadVideoById({ videoId: v.url.split("v=")[1].slice(0, 11), startSeconds: c?.[0] || 0, ...(c?.[1] ? { endSeconds: c[1] } : {}) }); acertarSom(); vel.acertar(); };
  const marca = (i) => () => {
    if (!pronto) return; const s = Math.floor(pl.getCurrentTime()), c = [...(corte() || [0, null])]; c[i] = s;
    if (c[1] != null && c[1] <= c[0]) { if (i) return avisar("O fim precisa vir depois do início."); c[1] = null; }
    const t = Date.now(); mudar((e) => { (e.cortes ??= {})[v.id] = c; (e.cem ??= {})[v.id] = t; }); volta.hidden = false; contar(); rotulo(); abrir.href = url(); avisar(i ? "Fim do trecho salvo." : "Início do trecho salvo.");
  };
  const volta = el("button", { hidden: !estado.cortes?.[v.id], onclick: () => { const t = Date.now(); mudar((e) => { delete e.cortes?.[v.id]; (e.cem ??= {})[v.id] = t; }); volta.hidden = true; contar(); rotulo(); abrir.href = url(); avisar("O trecho original voltou."); } }, "Voltar ao trecho original");
  const n = el("article", { class: "card pronto " + area(v.t) }, quadro, el("div", { class: "palco" }, cabeca(v), ...titulo, info, podeCheia() && el("p", { class: "fraca" }, "Para o vídeo ocupar a tela inteira, vire o celular ou toque em Tela cheia. Para sair, toque em Sair, ao lado do vídeo."),
    ...outrasPartes(v, (s, f) => { if (!pronto) return avisar("O vídeo ainda está carregando."); querer = true; if (atual && atual !== p) atual.parar(); atual = p; ex.classList.remove("chama"); resto = fimT() != null && s >= fimT(); rotulo(); tocar(s, f); }),
    el("details", { class: "partes" }, el("summary", {}, "Sobre a aula"), ...sobre, el("p", { class: "fraca" }, "Quer outro recorte? Marque enquanto o vídeo toca."), el("div", { class: "linha" }, el("button", { onclick: marca(0) }, "Começar aqui"), el("button", { onclick: marca(1) }, "Terminar aqui"), volta, abrir))), el("div", { class: "pe" }, som, ex, bNota(v), acao("assistir", "Próximo", () => proximoCartao(n))));
  // O player do YouTube só recebe o idioma da legenda ao abrir: a troca reabre no mesmo segundo.
  let legendaEm = null;
  const idi = estrangeira && seletorIdioma(v.idioma, () => { if (!pl) return; const t = pronto ? Math.floor(pl.getCurrentTime?.() || 0) : comeco; pl.destroy?.(); pl = null; pronto = false; comeco = t; n.entrar(); });
  quadro.append(caixa, el("div", { class: "comandos" }, vel, idi, cont, botaoCheia(quadro, () => true), acao("sair", "Sair", sairDeitado, { class: "bsair", "aria-label": "Sair da tela cheia" })));
  contar(); acertarSom(); rotulo();
  n.entrar = async () => {
    if (vista !== "videos") return; querer = true; if (atual && atual !== p) atual.parar(); atual = p; vigiar(); idi && idi.acertar();
    if (pl && estrangeira && legendaEm !== emOriginal()) { if (pronto) comeco = Math.floor(pl.getCurrentTime?.() || 0); pl.destroy?.(); pl = null; pronto = false; } // o idioma mudou em outro cartão
    if (pronto) { acertarSom(); if (pl.getPlayerState?.() === 0) tocar(); else if (!p.tocando) pl.playVideo(); return; }
    if (pl) return;
    try {
      const Y = await carregarYT(); if (!querer || pl) return;
      const alvo = el("div"); caixa.replaceChildren(alvo);
      legendaEm = emOriginal(); pl = new Y.Player(alvo, { width: "100%", height: "100%", playerVars: { playsinline: 1, rel: 0, fs: 0, origin: location.origin, ...(estrangeira ? { hl: "pt", cc_load_policy: 1, cc_lang_pref: emOriginal() ? v.idioma : "pt" } : {}) }, events: {
        onReady: () => { pronto = true; if (querer) tocar(); },
        onStateChange: (e) => { if (e.data !== 3) { n.classList.toggle("rodando", e.data === 1); if (n === cartaoNaTela) { document.body.classList.toggle("rodando", e.data === 1); acenderSair(); if (e.data === 1) medirDeitado(); } } if (e.data === 0 && document.fullscreenElement === quadro) sairCheia(); if (e.data === 1) pl.setPlaybackRate?.(M.P.velocidade); if (e.data === 0) { marcarVisto(v); if (meio) guardarMeio({ fim: Date.now() }); if (!resto && fimT() != null) { if (M.P.fimTrecho === "continuar") return seguir(true); cont.classList.add("chama"); } else ex.classList.add("chama"); } },
        onError: () => { caixa.replaceChildren(el("p", {}, "Este vídeo não tocou aqui."), el("button", { onclick: () => proximoCartao(n) }, "Ver o próximo")); } } });
    } catch { caixa.replaceChildren(el("p", {}, "Sem conexão com o YouTube. Os exercícios funcionam mesmo assim."), el("button", { onclick: () => praticar(v.t) }, "Fazer exercícios")); }
  };
  n.sair = () => { querer = false; n.classList.remove("rodando"); document.body.classList.remove("rodando"); clearInterval(vigia); if (pronto) p.parar(); };
  return n;
}
function cartaoTrecho(c) {
  const emPe = c.formato === "vertical", versao = () => c.outro && emOriginal() ? { ...c, ...c.outro } : c; let cv = versao(), caps = cv.capitulos || [];
  const pausa = () => { vd.paused ? vd.play().catch(() => {}) : vd.pause(); }, ir = async (s) => {
    s = Math.max(0, Math.min(vd.duration || 0, s));
    // Alguns servidores não deixam pular para frente. Nesse caso o arquivo inteiro vem para a memória uma vez.
    if (s > 1 && !vd.src.startsWith("blob:") && !(vd.seekable.length && vd.seekable.end(vd.seekable.length - 1) >= s)) try { const tocava = !vd.paused, b = await (await fetch(cv.arquivo)).blob(); vd.src = URL.createObjectURL(b); await new Promise((ok) => vd.addEventListener("loadedmetadata", ok, { once: true })); vd.playbackRate = M.P.velocidade; if (tocava) vd.play().catch(() => {}); } catch {}
    vd.currentTime = s; andar();
  };
  const vd = el("video", { src: cv.arquivo, playsinline: true, preload: "metadata", "aria-label": c.titulo }), leg = el("div", { class: "leg" }, c.resumo || "");
  const p = { get tocando() { return !vd.paused; }, parar() { vd.pause(); }, pausar() { vd.pause(); }, acertarSom: () => acertar() };
  const som = acao("mudo", "Som", () => { ligarSom(!somLigado); acertar(); }), acertar = () => { vd.muted = !somLigado || !podeSom(); trocar(som, somLigado ? "som" : "mudo", "Som").setAttribute("aria-pressed", String(somLigado)); };
  // Barra própria: tocar, avançar e voltar, velocidade e tela cheia.
  const toca = el("button", { "aria-label": "Tocar", onclick: pausa }, ic("assistir")), tempo = el("span", { class: "tempo" }, "0:00"), vel = seletorVelocidade((v) => { vd.defaultPlaybackRate = vd.playbackRate = v; });
  const linha = el("input", { type: "range", min: 0, max: 100, step: 0.1, value: 0, "aria-label": "Posição no vídeo", oninput: () => ir(+linha.value) }), marcas = el("div", { class: "marcas" });
  const andar = () => {
    const d = vd.duration || 0; linha.value = vd.currentTime; linha.style.setProperty("--p", (d ? vd.currentTime / d * 100 : 0) + "%"); tempo.textContent = `${mmss(vd.currentTime)}${d ? " / " + mmss(d) : ""}`; linha.setAttribute("aria-valuetext", tempo.textContent);
    const l = (cv.legendas || []).find((x) => vd.currentTime >= x[0] && vd.currentTime < x[1]), t = l ? l[2] : c.resumo || ""; if (leg.textContent !== t) leg.textContent = t;
  };
  const idi = c.outro && seletorIdioma(c.outro.lingua, () => trocarIdioma());
  function trocarIdioma() {
    const n = versao(); idi?.acertar(); if (n.arquivo === cv.arquivo) { cv = n; caps = cv.capitulos || []; return andar(); }
    const t = vd.currentTime, d = vd.duration || 0, tocava = !vd.paused, antes = caps; cv = n; caps = cv.capitulos || [];
    vd.src = cv.arquivo; vd.addEventListener("loadedmetadata", async () => { vd.playbackRate = M.P.velocidade; if (d && t > .5) await ir(mesmoPonto(t, antes, caps, d, vd.duration)); if (tocava) vd.play().catch(() => {}); }, { once: true });
  }
  vd.addEventListener("loadedmetadata", () => { linha.max = vd.duration; marcas.replaceChildren(...caps.filter(([s]) => s > 0).map(([s]) => el("i", { style: `left:${s / vd.duration * 100}%` }))); andar(); });
  vd.addEventListener("timeupdate", andar); for (const e of ["play", "pause"]) vd.addEventListener(e, () => { toca.replaceChildren(ic(vd.paused ? "assistir" : "pausa")); toca.setAttribute("aria-label", vd.paused ? "Tocar" : "Pausar"); mostrarControles(); });
  const bEx = acao("exercicio", "Exercício", () => { p.parar(); praticar(c.t, raiz(c)); });
  vd.addEventListener("ended", () => { marcarVisto(c); bEx.classList.add("chama"); }); vd.addEventListener("playing", () => bEx.classList.remove("chama")); acertar();
  const quadro = el("div", { class: "quadro" }), barra = el("div", { class: "comandos" }, toca, el("div", { class: "trilho" }, marcas, linha), tempo, idi, vel, botaoCheia(quadro, () => vd.videoWidth > vd.videoHeight));
  quadro.append(vd, leg, barra);
  const n = el("article", { class: `card trecho imersivo ${emPe ? "vert " : ""}${area(c.t)}` }, quadro, el("div", { class: "palco" }, cabeca(c), el("h2", {}, c.titulo)),
    el("div", { class: "pe" }, c.idioma !== "sem fala" && som, bEx, bNota(c), acao("sobre", caps.length ? "Partes" : "Sobre", () => { p.parar(); detalhes(n, cv, (s) => { ir(s); vd.play().catch(() => {}); }); })));
  n.entrar = () => { if (vista !== "videos") return; if (atual && atual !== p) atual.parar(); atual = p; if (c.outro) trocarIdioma(); acertar(); vel.acertar(); vd.play().catch(() => { vd.muted = true; vd.play().catch(() => {}); }); };
  n.sair = () => vd.pause();
  return n;
}
const proximoCartao = (n) => { if (!n.nextElementSibling) encher(1); n.nextElementSibling?.scrollIntoView({ behavior: "smooth" }); };
const cartaoSimples = (x) => x.quadros ? cartaoCena(x) : x.arquivo ? cartaoTrecho(x) : cartaoPronto(x);
// ---------- Som e controles ----------
// O som ligado vale para os próximos vídeos e para a próxima visita. O navegador só deixa tocar com som depois do primeiro toque na página.
let mexeu = false, esperaToqueSom = false;
const ligarSom = (v) => { somLigado = v; if (M.P.som !== v) escolher("som", v); };
const podeSom = () => { const ok = navigator.userActivation?.hasBeenActive ?? mexeu; if (!ok && somLigado) { if (!esperaToqueSom) avisar("Toque na tela para ouvir."); esperaToqueSom = true; } return ok; };
for (const e of ["pointerup", "keydown"]) addEventListener(e, () => { mexeu = true; if (esperaToqueSom) { esperaToqueSom = false; atual?.acertarSom?.(); } }, true);
// Nos nossos vídeos os botões ficam por cima da imagem e somem sozinhos. No YouTube nada nosso pode cobrir o player, então eles ficam fora dele.
let cartaoNaTela = null, tQuieto = 0;
function mostrarControles() {
  document.body.classList.remove("quieto"); clearTimeout(tQuieto);
  if (!cartaoNaTela?.classList.contains("imersivo") || !M.P.sumirControles) return;
  tQuieto = setTimeout(() => { if (vista !== "videos" || !cartaoNaTela) return; if (atual?.tocando && !$(".mais", cartaoNaTela)) document.body.classList.add("quieto"); else mostrarControles(); }, M.P.sumirControles * 1000);
}
function chegou(n) { cartaoNaTela = n; document.body.classList.toggle("rodando", n.classList.contains("rodando")); acertarGiro(); rotuloCheia(); document.body.dataset.cartao = n.classList.contains("imersivo") ? "imersivo" : n.querySelector(".tela") ? "yt" : "fixo"; if (!n.classList.contains("imersivo") || !document.body.classList.contains("quieto")) mostrarControles(); }
$("#feed").addEventListener("click", (e) => {
  if (!cartaoNaTela?.contains(e.target)) return;
  if (!e.composedPath().some((x) => x.matches?.("button,a,input,select,textarea,summary,label"))) entrarCheia();
  if (e.target.matches(".imersivo video") && !document.body.classList.contains("quieto") && atual?.tocando) { clearTimeout(tQuieto); document.body.classList.add("quieto"); } else mostrarControles();
});
for (const e of ["input", "focusin"]) document.addEventListener(e, (x) => { if (vista === "videos" && x.target.matches?.("button,input,select,textarea,a")) mostrarControles(); });
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && vista === "videos") mostrarControles(); });
new ResizeObserver(([x]) => document.documentElement.style.setProperty("--nav", x.target.offsetHeight + "px")).observe($("nav"));
// ---------- Duas versões da mesma aula ----------
// Um trecho com "de": "id da aula" é a versão alternativa daquela aula. O original nunca sai do lugar.
const raiz = (x) => x.de || x.id, todosVideos = () => [...cenas, ...trechos, ...videos];
const versoes = (x) => { const o = todosVideos().find((y) => y.id === raiz(x)), a = o && trechos.find((y) => y.de === o.id); return a ? { original: o, alternativo: a } : null; };
let vez = 0;
function versaoInicial(x) {
  const v = versoes(x); if (!v) return x;
  const quer = M.P.versao === "alternar" ? (vez++ % 2 ? "original" : "alternativo") : M.P.versao, outra = quer === "original" ? "alternativo" : "original";
  return noFeed(v[quer]) ? v[quer] : noFeed(v[outra]) ? v[outra] : x;
}
function cartaoDe(x) {
  const n = cartaoSimples(x), v = versoes(x); if (!v) return n;
  const troca = el("div", { class: "versoes", role: "group", "aria-label": "Versão do vídeo" }, Object.entries({ original: "Original", alternativo: "Alternativo" }).map(([k, nome]) =>
    el("button", { "aria-pressed": String(v[k].id === x.id), onclick: () => {
      if (v[k].id === x.id) return;
      n.sair?.(); olho.unobserve(n); const m = cartaoDe(v[k]); n.replaceWith(m); olho.observe(m); chegou(m); m.querySelector('.versoes [aria-pressed="true"]')?.focus({ preventScroll: true });
    } }, nome)));
  (n.classList.contains("vert") ? n : $(".palco", n)).prepend(troca); n.classList.add("dupla"); return n;
}
// Tela cheia em dois níveis. Em pé, a página inteira (some a barra do navegador) e o feed continua rolando. Deitado, só o quadro do vídeo, e o celular gira.
// No YouTube nada nosso pode ficar sobre o player: o botão Sair fica em uma faixa ao lado, onde a aula larga já deixaria preto. Os outros controles são os dele.
// Regra: toda tela cheia tem uma saída visível. Quadro: Sair na barra do vídeo ou na faixa. Página: Sair no vídeo em pé; nos outros cartões, no menu.
const podeCheia = () => document.fullscreenEnabled, RAIZ = document.documentElement, soQuadro = () => document.fullscreenElement && document.fullscreenElement !== RAIZ;
let cheiaSozinha = true, saindo = false; // quem sai da tela cheia pelo celular não é levado de volta até tocar no botão
const sairCheia = () => { saindo = true; return document.exitFullscreen().catch(() => {}).finally(() => { saindo = false; }); };
async function telaCheia(alvo, deitado) {
  if (soQuadro()) return sairCheia();
  if (!deitado) { if (document.fullscreenElement) { cheiaSozinha = false; return sairCheia(); } alvo = RAIZ; cheiaSozinha = true; }
  try { await alvo.requestFullscreen({ navigationUI: "hide" }); } catch { return avisar("Este navegador não abriu a tela cheia."); }
  if (deitado) { try { await screen.orientation.lock("landscape"); } catch {} sentirGiro(); conferirSaida("botão"); }
}
// Ao tocar num vídeo ou escolher um, a página vai para a tela cheia (ajuste cheiaAuto). Só no celular, e só com um toque da pessoa.
function entrarCheia() { if (M.P.cheiaAuto && cheiaSozinha && podeCheia() && !document.fullscreenElement && matchMedia("(pointer:coarse)").matches && navigator.userActivation?.isActive) RAIZ.requestFullscreen({ navigationUI: "hide" }).catch(() => {}); }
// Vídeo em pé não gira na tela cheia, para a imagem não encolher; nos outros o celular gira à vontade.
const acertarGiro = () => { if (document.fullscreenElement === RAIZ) try { if (vista === "videos" && cartaoNaTela?.classList.contains("vert")) screen.orientation.lock("portrait").catch(() => {}); else screen.orientation.unlock(); } catch {} };
const rotuloCheia = () => {
  const naPagina = document.fullscreenElement === RAIZ; document.body.classList.toggle("paginacheia", naPagina && !cartaoNaTela?.classList.contains("vert"));
  for (const b of document.querySelectorAll(".bcheia")) { const s = b.closest(".quadro") === document.fullscreenElement || (naPagina && !!b.closest(".vert")); if (b.dataset.s !== String(s)) { b.dataset.s = s; trocar(b, s ? "sair" : "cheia", s ? "Sair" : "Tela cheia"); } }
};
// Com o celular deitado o player ocupa tudo mesmo sem a tela cheia do navegador: Sair devolve o painel ao lado, até o celular voltar a ficar em pé.
const sairPagina = () => { cheiaSozinha = false; return sairCheia(); };
// Outra saída, que não depende do botão: com a tela travada deitada, voltar o celular para em pé sai da tela cheia (ajuste girarSai).
function sentirGiro() {
  if (!M.P.girarSai) return; let deitou = false, desde = 0;
  const ver = (e) => {
    if (!soQuadro()) return removeEventListener("devicemotion", ver);
    const g = e.accelerationIncludingGravity, x = Math.abs(g?.x ?? 0), y = Math.abs(g?.y ?? 0);
    if (x > 7) { deitou = true; desde = 0; } else if (deitou && y > 7.5 && x < 4) { desde ||= Date.now(); if (Date.now() - desde > M.P.girarEspera * 1000) { removeEventListener("devicemotion", ver); sairCheia(); } } else desde = 0;
  };
  addEventListener("devicemotion", ver);
}
// Depois de entrar, o aplicativo confere na tela de verdade se há um Sair que dá para tocar. Se não houver, sai sozinho. As medidas vão para o progresso (ap), para achar defeitos que só acontecem no aparelho.
const deitadoCheio = () => WEB && document.body.classList.contains("rodando") && !document.body.classList.contains("recolhido") && !!cartaoNaTela?.matches(".pronto:not(.commeio)") && matchMedia("(max-height:560px) and (orientation:landscape)").matches;
const saidaVisivel = () => [...document.querySelectorAll(".bsair,.nsair,.bcheia[data-s=true]")].find((b) => { const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
function medir(via, mais = {}) {
  if (!M.P.medirTela) return; const q = (x) => { const r = x?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
  const nav = navigator.userAgentData?.brands?.filter((b) => !/Not.?A|Chromium/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(", ") || (navigator.userAgent.match(/(Firefox|SamsungBrowser|Chrome|Version)\/\d+/g) || []).join(" ");
  const m = { em: Date.now(), via, v: versao?.v || "", janela: [innerWidth, innerHeight], tela: [screen.width, screen.height], escala: devicePixelRatio, giro: screen.orientation?.type || "", instalado: matchMedia("(display-mode:standalone)").matches, nav, player: q(cartaoNaTela?.querySelector(".tela,video")), ...mais };
  mudar((e) => { e.ap = [...(e.ap || []), m].slice(-M.P.medidasMax); });
}
function conferirSaida(via) {
  setTimeout(() => {
    if (!soQuadro() && !deitadoCheio()) return; const s = saidaVisivel(), r = s?.getBoundingClientRect(); medir(via, { sair: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null });
    if (!s && cartaoNaTela?.classList.contains("pronto")) { sairDeitado(); avisar("O botão Sair não coube nesta tela. Voltei ao tamanho normal."); }
  }, 900);
}
let tMedir = 0; const medirDeitado = () => { clearTimeout(tMedir); tMedir = setTimeout(() => { if (deitadoCheio() && !soQuadro()) conferirSaida("girou"); }, 400); };
addEventListener("resize", medirDeitado);
// O Sair das aulas do YouTube quase some depois de alguns segundos (ajuste sumirControles). Tocar nele sempre sai, mesmo apagado; tocar no preto em volta, pausar ou girar o acende.
let tSair = 0;
function acenderSair() {
  document.body.classList.remove("apagado"); clearTimeout(tSair); if (!M.P.sumirControles) return; document.body.style.setProperty("--apagado", M.P.sairApagado / 100);
  tSair = setTimeout(() => { if (cartaoNaTela?.querySelector(".tela")) document.body.classList.add("apagado"); }, M.P.sumirControles * 1000);
}
for (const e of ["pointerdown", "focusin", "fullscreenchange"]) document.addEventListener(e, () => { if (cartaoNaTela?.querySelector(".tela")) acenderSair(); });
addEventListener("resize", acenderSair);
function sairDeitado() { document.body.classList.add("recolhido"); if (soQuadro()) sairCheia(); else if (document.fullscreenElement) sairPagina(); }
matchMedia("(orientation:portrait)").addEventListener("change", (e) => { if (e.matches) document.body.classList.remove("recolhido"); });
let eraRaiz = false;
addEventListener("fullscreenchange", () => {
  const f = document.fullscreenElement, c = cartaoNaTela;
  if (!f) try { screen.orientation.unlock(); } catch {}
  acertarGiro();
  if (!f && eraRaiz && !saindo) cheiaSozinha = false; eraRaiz = f === RAIZ;
  if (!soQuadro() && c && vista === "videos") requestAnimationFrame(() => c.scrollIntoView());
  rotuloCheia();
});
const botaoCheia = (alvo, deitado) => podeCheia() && acao("cheia", "Tela cheia", () => telaCheia(alvo, deitado()), { class: "bcheia" });
// Velocidade: vale para todos os vídeos e fica guardada em Ajustes.
const VELOCIDADES = () => { const i = grupos.flatMap((g) => g.itens).find((x) => x.id === "velocidade"), l = []; for (let v = i.min; v <= i.max; v += i.passo) l.push(v); return l; };
function seletorVelocidade(aplicar) {
  const s = el("select", { class: "vel", "aria-label": "Velocidade", onchange: () => { escolher("velocidade", +s.value); aplicar(+s.value); } }, VELOCIDADES().map((v) => el("option", { value: v }, String(v).replace(".", ",") + "x")));
  s.acertar = () => { s.value = M.P.velocidade; aplicar(M.P.velocidade); }; s.value = M.P.velocidade; return s;
}
// ---------- Idioma ----------
// Vale para legendas e para o conteúdo gerado. c.outro guarda a versão no idioma original: { lingua, arquivo?, legendas?, capitulos? }.
const emOriginal = () => M.P.idiomaConteudo === "original", SIGLA = { pt: "PT", en: "EN", es: "ES" };
function seletorIdioma(outro, aplicar) {
  const s = el("select", { class: "vel idi", "aria-label": "Idioma das legendas e do conteúdo", onchange: () => { escolher("idiomaConteudo", s.value); aplicar(); } }, el("option", { value: "pt" }, "PT"), el("option", { value: "original" }, SIGLA[outro] || outro.toUpperCase()));
  s.acertar = () => { s.value = M.P.idiomaConteudo; }; s.acertar(); return s;
}
// O mesmo ponto da aula na outra versão: a narração muda de tamanho, então a conta é feita parte por parte.
function mesmoPonto(t, de, para, fimDe, fimPara) {
  const a = [...(de.length ? de.map((x) => x[0]) : [0]), fimDe], b = [...(para.length ? para.map((x) => x[0]) : [0]), fimPara]; if (a.length !== b.length) return t / fimDe * fimPara;
  let i = a.findLastIndex((x) => x <= t); i = Math.max(0, Math.min(i, a.length - 2)); return b[i] + (t - a[i]) / Math.max(.1, a[i + 1] - a[i]) * (b[i + 1] - b[i]);
}
async function relatar(x) {
  if (WEB) return avisar("Relate na versão do Claude, para o Crítico conferir.");
  try { if (!db) throw 0; await db.collection("avisos").add({ item: x.id, criado: Date.now(), estado: "novo" }); avisar("Anotado. O Crítico confere na próxima revisão."); }
  catch { avisar("Não consegui registrar o aviso agora."); }
}

// ---------- Exercícios ----------
// Camada por cima da tela (figura, rascunho): o Voltar do celular fecha a camada, não a página.
let camada = null, navegando = false;
const abrirCamada = (f) => { camada = f; try { history.pushState({ camada: 1 }, ""); } catch {} };
const fecharCamada = () => { if (!camada) return; camada = null; if (!navegando && history.state?.camada) history.back(); };
addEventListener("popstate", () => { const f = camada; camada = null; f?.(); });
// A figura abre no tamanho original, com rolagem, ao toque.
function figura(f) {
  return el("button", { class: "amplia", "aria-label": "Ampliar figura: " + f.alt, onclick: () => {
    const d = el("dialog", { class: "grande" }, el("button", { onclick: () => d.close() }, "Fechar"), el("span", {}, "Toque na figura para ver de perto."), el("div", { class: "rola", tabindex: "0" }, el("img", { src: f.arquivo, alt: f.alt, onclick: (e) => { const c = e.currentTarget.parentNode, r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (c.classList.toggle("perto")) { c.scrollLeft = x * c.scrollWidth - c.clientWidth / 2; c.scrollTop = y * c.scrollHeight - c.clientHeight / 2; } } })));
    d.addEventListener("close", () => { d.remove(); fecharCamada(); }); document.body.append(d); d.showModal(); abrirCamada(() => d.close());
  } }, el("img", { class: "fig", src: f.arquivo, alt: "" }), el("span", { class: "nota" }, "Toque para ampliar"));
}
// Folha de rascunho da questão. A altura escolhida ao arrastar vale para as próximas.
function rascunhar(q, cx) {
  if (Rascunho.aberto) return Rascunho.fechar();
  if (atual?.tocando) atual.pausar();
  Rascunho.abrir({ id: q.id, papel: M.P.papel, grossura: M.P.grossura, altura: M.P.alturaRascunho, soCaneta: M.P.soCaneta, guardar: M.P.rascunhosGuardados, icone: ic, avisar, aoGirar: () => $(".en", cx)?.scrollIntoView({ block: "start" }), aoFechar: (h) => { fecharCamada(); cx.closest(".cq")?.classList.remove("folha"); h = Math.round(h); if (h !== M.P.alturaRascunho) escolher("alturaRascunho", h); const b = $(".rab", cx); if (b) trocar(b, "caneta", Rascunho.tem(q.id) ? "Ver rascunho" : "Rascunho"); } });
  cx.closest(".cq")?.classList.add("folha"); abrirCamada(() => Rascunho.fechar());
  $(".rab", cx)?.replaceChildren(ic("caneta"), el("span", {}, "Fechar"));
  $(".en", cx)?.scrollIntoView({ block: "start" });
}
// topo: { sair, texto } põe na primeira linha o botão de fechar e, no teste, a contagem.
function cartaoQuestao(q, depois, topo = {}) {
  const nasceu = performance.now(), cx = el("div", { class: "q" }), res = el("div", { "aria-live": "polite" }), h = estado.q[q.id];
  const origem = q.origem === "real" ? (q.adaptada ? "Questão real, texto adaptado." : "Questão real.") : q.novo ? "Questão criada agora pelo Claude, sem revisão." : "Questão criada pelo Avaliador.";
  const ops = q.opcoes.map((o, i) => el("button", { class: "op", onclick: () => responder(i) }, el("b", {}, "ABCDE"[i]), el("span", {}, o)));
  const ns = el("button", { class: "op ns", onclick: () => responder(-1) }, "Não sei"); ops.push(ns);
  function responder(i) {
    if (performance.now() - nasceu < M.P.esperaToque) return; // toque duplo em Próxima não responde a seguinte
    Rascunho.fechar();
    const certo = i === q.certa, contou = !h || inedita(q, Date.now()); let novos = [];
    const agora = Date.now(); mudar((e) => { M.responder(e, q, certo, agora, topo.plano, topo.marca); novos = M.liberar(e, assuntos); });
    topo.respondeu?.(); ops.forEach((b, k) => { b.disabled = true; if (k === q.certa) b.classList.add("s"); else if (k === i) b.classList.add("n"); });
    const ia = el("div", { class: "exp" }), c = [...cenas, ...trechos, ...videos].find((x) => x.id === q.video || (!x.de && q.aulas?.includes(x.id) && noFeed(x)));
    const doAssunto = [...cenas, ...trechos, ...videos].filter((x) => x.t === q.t && noFeed(x)).sort((x, y) => gosto(y) * M.agrado(estado, y) - gosto(x) * M.agrado(estado, x))[0];
    const caixa = el("div", { class: "res", tabindex: "-1" }, el("strong", { class: certo ? "bom" : i < 0 ? "" : "ruim" }, certo ? "Você acertou" : i < 0 ? "Sem problema, este assunto vai voltar" : "Você errou"),
      el("p", {}, "Resposta: ", el("b", {}, `${"ABCDE"[q.certa]}${q.opcoes[q.certa].length < 60 ? `, ${q.opcoes[q.certa]}` : ""}`)), el("p", { class: "exp" }, q.explicacao), !contou && el("p", { class: "nota" }, `Você respondeu esta há pouco. Repetir ajuda a fixar, mas a proficiência só muda depois de ${M.P.repetirDias} ${M.P.repetirDias === 1 ? "dia" : "dias"}.`),
      novos.length > 0 && el("p", {}, el("b", {}, `Novo assunto liberado: ${novos.map((n) => n.nome).join(", ")}.`)),
      el("div", { class: "linha" }, depois && el("button", { class: "cheio largo", onclick: depois }, topo.seguir || (topo.ultima ? "Concluir" : "Próxima")),
        c ? el("button", { onclick: () => abrirVideo(c) }, "Ver o vídeo") : !certo && doAssunto && el("button", { onclick: () => abrirVideo(doAssunto) }, "Ver uma aula do assunto"),
        !WEB && el("button", { onclick: (ev) => explicar(q, i, ia, ev.currentTarget) }, "Explicar melhor"),
        !WEB && el("button", { onclick: () => relatar(q) }, "Relatar erro")), ia,
      fontes([q.fonte]), el("p", { class: "fonte" }, origem, q.figura && [" Figura: Inep, sem alterações, ", link("CC BY-ND 3.0", "https://creativecommons.org/licenses/by-nd/3.0/deed.pt-br"), "."]), el("details", { class: "partes" }, el("summary", {}, "Avaliar esta questão"), notas(q)));
    res.replaceChildren(caixa); caixa.focus({ preventScroll: true }); caixa.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  cx.append(el("div", { class: "cab" }, topo.sair && el("button", { "aria-label": "Encerrar", onclick: topo.sair }, ic("fechar")), el("span", {}, topo.texto || as(q.t).nome, el("small", {}, [topo.conta, topo.texto && as(q.t).nome, ["", "Fácil", "Média", "Difícil"][q.dif], q.origem === "real" && "de prova", h && (h.ok ? "já acertou" : "errou antes")].filter(Boolean).join(" · "))),
      M.P.rascunho && acao("caneta", Rascunho.tem(q.id) ? "Ver rascunho" : "Rascunho", () => rascunhar(q, cx), { class: "rab" })),
    ...(q.figura ? [figura(q.figura)] : []), el("p", { class: "en", tabindex: "-1" }, q.enunciado), ...ops, res);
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
let ultimoT = "", ultimaQ = "";
const sortearQuestao = (l, agora) => { const boas = l.filter((q) => inedita(q, agora)), sem = l.filter((q) => q.id !== ultimaQ), q = M.escolherQuestao(estado, boas.length ? boas : sem.length ? sem : l, agora); ultimaQ = q?.id || ""; return q; };
const inedita = (q, agora) => { const h = estado.q[q.id]; return !h || agora - (h.val ?? h.ult) >= M.P.repetirDias * M.DIA; };
// Questões do tema da aula: a que nasceu dela (video) e as que o mapa de ligações aponta (aulas).
const daAula = (q, id) => q.video === id || !!q.aulas?.includes(id);
// so: aceita apenas as questões que ele aprova; sem nenhuma, devolve null.
function proximaQuestao(t, video, so) {
  const agora = Date.now(), todas = so ? questoes.filter(so) : questoes, tem = new Set(todas.map((q) => q.t)); let a = t && as(t);
  if (video) { const l = todas.filter((q) => daAula(q, video)); return l.length ? sortearQuestao(l, agora) : null; }
  if (!a) {
    const abertos = comQuestao().filter((x) => tem.has(x.id)), rev = M.revisoes(estado, abertos, agora).filter((x) => x.id !== ultimoT);
    a = rev[0] && Math.random() < .6 ? rev[0] : M.escolherAssunto(estado, abertos, agora, ultimoT, undefined, (x) => todas.some((q) => q.t === x.id && inedita(q, agora)) ? 1 : 0.1);
  }
  if (!a) return null; ultimoT = a.id; const l = todas.filter((q) => q.t === a.id);
  return l.length ? sortearQuestao(l, agora) : null;
}
// De onde a pessoa veio, para a saída levar de volta ao mesmo lugar.
const VOLTAR = { videos: "Voltar aos vídeos", assuntos: "Voltar aos assuntos", pedir: "Voltar aos pedidos" };
const saida = (de) => VOLTAR[de] ? () => { exInicio(); ir(de); } : exInicio;
// Sessão com começo e fim: de um assunto, vai até acabarem as questões dele; sem assunto, dura uma rodada.
function sessao(t, video, de = "exercicios", repetir = false, etapa = null) {
  const agora = Date.now(), feitas = new Set(), sair = saida(de), abertos = new Set(comQuestao().map((a) => a.id)), nome = t && as(t).nome;
  const serve = (q) => !feitas.has(q.id) && (etapa ? etapa.tem.has(q.id) : video ? daAula(q, video) : t ? q.t === t : abertos.has(q.t)) && (repetir || (inedita(q, agora) && !(video && estado.meio?.[video]?.r && meios.aulas?.[video]?.pergunta === q.id)));
  const n = questoes.filter(serve).length, total = t || etapa ? n : Math.min(n, M.P.rodada); let i = 0, ok = 0;
  const botaoSair = (c) => el("button", { class: c, onclick: sair }, VOLTAR[de] || "Voltar ao início");
  // Ao sair da aula, o resto do assunto é oferta, nunca continuação sem aviso.
  const outras = () => video ? questoes.filter((q) => q.t === t && !daAula(q, video) && inedita(q, agora)).length : 0;
  const doPlano = () => { const p = etapa?.p || (video && lugarNoPlano(video)?.p), n = p && proximoPasso(p); return n && el("button", { class: "cheio", onclick: () => { exInicio(); seguirPlano(p); } }, n.id ? "Próxima aula do plano" : `Exercícios: ${n.e.nome}`); };
  const maisDoAssunto = () => { const k = outras(); return k > 0 && el("button", { onclick: () => sessao(t, null, de) }, `Outros de ${nome} (${k})`); };
  if (!n) {
    const ha = questoes.some((q) => etapa ? etapa.tem.has(q.id) : video ? daAula(q, video) : t ? q.t === t : abertos.has(q.t));
    if (video && !ha && !outras()) return sessao(t, null, de);
    parar(el("h2", { tabindex: "-1" }, ha ? "Você já fez todos" : video ? "Esta aula ainda não tem exercícios próprios" : "Ainda não há questões"), el("p", {}, video && !ha ? "Há outros do mesmo assunto, mas não são sobre o que esta aula mostra." : ha ? `Os exercícios ${etapa ? "desta etapa" : video ? "desta aula" : t ? `de ${nome}` : "liberados"} voltam a contar ${M.P.repetirDias} ${M.P.repetirDias === 1 ? "dia" : "dias"} depois de respondidos.` : WEB ? "Este assunto ainda não tem exercícios." : "Peça exercícios deste assunto na aba Pedir."),
      el("div", { class: "linha" }, ...(doPlano() ? [doPlano(), botaoSair("")] : [botaoSair("cheio")]), maisDoAssunto(), ha && el("button", { onclick: () => sessao(t, video, de, true, etapa) }, "Repetir mesmo assim"))); return;
  }
  const passo = () => {
    const q = i < total && (etapa ? sortearQuestao(questoes.filter(serve), agora) : proximaQuestao(t, video, serve));
    if (!q) {
      const resta = questoes.filter(serve).length; Rascunho.fechar();
      parar(el("h2", { tabindex: "-1" }, etapa ? "Etapa praticada" : video ? "Acabaram os exercícios desta aula" : t ? "Acabaram os exercícios" : "Rodada concluída"), el("p", {}, `Você acertou ${ok} de ${i}${t && !video ? ` em ${nome}` : ""}. `, video || etapa ? "" : t ? "Não há mais exercícios novos deste assunto por agora." : resta ? "" : "Não há mais exercícios novos por agora."),
        el("div", { class: "linha" }, ...(doPlano() ? [doPlano(), botaoSair("")] : [botaoSair("cheio")]), !etapa && (maisDoAssunto() || (t ? el("button", { onclick: () => sessao(null, null, de) }, "Praticar outros assuntos") : resta > 0 && el("button", { onclick: () => sessao(null, null, de) }, "Mais uma rodada")))));
      $("#ex h2").focus({ preventScroll: true }); return;
    }
    feitas.add(q.id); i++;
    fazer(cartaoQuestao(q, () => { if (estado.q[q.id]?.ok) ok++; passo(); }, { sair, conta: `${i} de ${total}`, ultima: i === total, plano: etapa ? etapa.p.id : video ? planoDe.get(video) : undefined }));
  };
  passo();
}
// Mostra uma questão na aba Exercícios e leva a leitura para o enunciado.
function fazer(n) { Rascunho.fechar(); $("#exercicios").classList.add("fazendo"); $("#ex").replaceChildren(n); $("#exercicios").scrollTop = 0; $(".en", n)?.focus({ preventScroll: true }); }
const parar = (...n0) => { Rascunho.fechar(); $("#exercicios").classList.remove("fazendo"); $("#ex").replaceChildren(...n0.filter(Boolean)); $("#exercicios").scrollTop = 0; };
// Quem já sabe o básico não precisa esperar: passar no teste libera o assunto.
function teste(a) {
  const agora = Date.now(), l = questoes.filter((q) => a.pre.includes(q.t)).map((q) => [Math.random() + (q.dif > 1 ? .5 : 0) + (q.opcoes.length > 2 ? .4 : 0) + (estado.q[q.id] ? -.6 : 0), q]).sort((x, y) => y[0] - x[0]).slice(0, M.P.testeQuestoes).map((x) => x[1]), precisa = Math.ceil(l.length * M.P.testeAcertos / 100);
  const sair = saida(vista), de = vista; let i = 0, ok = 0; ir("exercicios");
  const passo = () => {
    if (i === l.length) {
      const passou = ok >= precisa; if (passou) mudar((e) => { e.t[a.id] = { ...M.topico(e, a.id), aberto: true }; });
      parar(el("h2", {}, passou ? `${a.nome} liberado` : "Ainda não foi desta vez"), el("p", {}, `Você acertou ${ok} de ${l.length}. ${passou ? "" : `São precisos ${precisa} acertos. O aplicativo vai trazer o que faltou.`}`), el("div", { class: "linha" }, passou && el("button", { class: "cheio", onclick: () => sessao(a.id, null, de) }, "Praticar agora"), el("button", { class: passou ? "" : "cheio", onclick: sair }, VOLTAR[de] || "Voltar ao início"))); return;
    }
    const q = l[i++];
    fazer(cartaoQuestao(q, () => { if (estado.q[q.id]?.ok) ok++; passo(); }, { sair, texto: `Teste, ${i} de ${l.length}`, ultima: i === l.length }));
  };
  passo();
}
// Linha de assunto: nome, proficiência e barra. Tocar em qualquer parte dela começa a praticar.
function linhaAssunto(a, agora, nota) {
  const t = M.topico(estado, a.id), p = t.n ? Math.round(M.atual(t, agora) * 100) : 0;
  return el("button", { class: "tp", onclick: () => praticar(a.id) }, el("span", {}, el("span", {}, a.nome), el("span", { class: "nota" }, nota || (t.n ? p + "%" : "Novo"))), el("div", { class: "barra" }, el("i", { style: `width:${p}%` })));
}
function exInicio() {
  const agora = Date.now(), rev = M.revisoes(estado, comQuestao(), agora), feitas = estado.log.length, dia = new Date().toDateString(), hoje = estado.log.filter((l) => new Date(l[0]).toDateString() === dia), certas = hoje.filter((l) => l[2]).length, meta = M.P.metaDia;
  const sel = el("select", { id: "exa" }, Object.entries(AREAS).map(([k, n]) => el("optgroup", { label: n }, comQuestao().filter((a) => area(a.id) === k).map((a) => el("option", { value: a.id }, a.nome)))));
  parar(el("div", { class: "meta" }, el("div", {}, el("span", {}, meta ? `Hoje: ${hoje.length} de ${meta}` : `Hoje: ${hoje.length}`), el("span", { class: "nota" }, hoje.length ? `${certas} ${certas === 1 ? "certa" : "certas"}` : "")), meta > 0 && el("div", { class: "barra" }, el("i", { style: `width:${Math.min(100, hoje.length / meta * 100)}%` }))),
    el("button", { class: "cheio largo", onclick: () => sessao() }, rev.length ? "Rever agora" : feitas ? "Continuar" : "Começar"),
    !feitas && el("p", { class: "nota", style: "margin-top:10px" }, "As primeiras respostas mostram ao aplicativo o seu nível."),
    ...(rev.length ? [el("h2", {}, "Hora de rever"), ...rev.slice(0, M.P.listaRever).map((a) => linhaAssunto(a, agora)), rev.length > M.P.listaRever && el("p", { class: "nota" }, `E mais ${rev.length - M.P.listaRever}, que aparecem aos poucos.`)] : []),
    el("h2", {}, "Escolher assunto"), el("label", { for: "exa", class: "nota" }, "Só os já liberados"), sel, el("button", { onclick: () => sessao(sel.value) }, "Praticar este assunto"));
}
const praticar = (t, video) => { const de = vista; ir("exercicios"); sessao(t, video, de); };
function selo() { const n = M.revisoes(estado, comQuestao(), Date.now()).length, b = $("#bd"); b.hidden = !n; b.textContent = n; const m = abertas().length, c = $("#bp"); c.hidden = !m; c.textContent = m; }

// ---------- Perguntas para a pessoa ----------
// Fila única de todos os agentes, em ordem de importância: perguntas.json, a coleção do banco (config/perguntas) e a ponte. Uma de cada vez.
const juntarPerguntas = (l) => { for (const p of l || []) if (M.perguntaOk(p)) { const i = perguntas.findIndex((x) => x.id === p.id); if (i < 0) perguntas.push(p); else perguntas[i] = p; } };
const abertas = () => M.semResposta(estado, perguntas, Date.now());
function cartaoPergunta(p, seguir) {
  const cx = el("div", { class: "pergunta" }), area = el("textarea", { rows: 4, maxlength: M.P.problemaLetras, "aria-label": "Sua resposta", placeholder: "Escreva com os detalhes que quiser" });
  const agora = () => Date.now(), pronto = (t) => {
    const mais = abertas().filter((x) => x.id !== p.id);
    cx.dataset.fim = 1; cx.replaceChildren(el("p", { class: "de" }, `Pergunta de ${p.de}`), el("h2", {}, p.texto), el("p", { role: "status" }, t), el("div", { class: "linha" },
      mais.length > 0 && el("button", { class: "cheio", onclick: () => cx.replaceWith(cartaoPergunta(mais[0], seguir)) }, "Próxima pergunta"), seguir && el("button", { class: mais.length ? "" : "cheio", onclick: seguir }, "Continuar"),
      el("button", { onclick: () => cx.replaceWith(cartaoPergunta(p, seguir)) }, "Mudar resposta")));
  };
  const dar = (o, t) => { const x = agora(); mudar((e) => M.responderPergunta(e, p, o, t, x)); selo(); pronto(`Guardado: ${t}`); };
  const enviar = el("button", { class: "cheio", disabled: true, onclick: () => dar(-1, area.value.trim()) }, "Enviar"), livre = el("div", { class: "livre", hidden: p.opcoes.length > 0 }, area, enviar);
  area.addEventListener("input", () => { enviar.disabled = !area.value.trim(); });
  const dada = estado.resp?.[p.id]?.r, ops = p.opcoes.map((x, i) => el("button", { class: "op", onclick: () => dar(i, x.r) }, el("span", {}, el("strong", {}, x.r), p.recomendada === i && el("small", {}, " Sugestão"), x.c && el("small", {}, x.c))));
  // Opção com vídeo: os trechos ficam lado a lado, para comparar. Tocar um pausa os outros.
  const vs = p.opcoes.filter((x) => x.video).map((x) => el("figure", {}, el("video", { src: x.video, controls: true, playsinline: true, preload: "metadata", "aria-label": `Vídeo ${x.r}`, onplay: (ev) => { if (atual?.tocando) atual.pausar(); for (const o of cx.querySelectorAll("video")) if (o !== ev.currentTarget) o.pause(); } }), el("figcaption", {}, x.r)));
  if (vs.length) { const o = new IntersectionObserver((l) => { for (const x of l) if (!x.isIntersecting) x.target.querySelector("video").pause(); }); for (const f of vs) o.observe(f); } // saiu da tela, para
  if (vs.length) ops.unshift(el("div", { class: "lado" }, ...vs));
  if (p.opcoes.length) ops.push(el("button", { class: "op", "aria-expanded": "false", onclick: (ev) => { livre.hidden = false; ev.currentTarget.setAttribute("aria-expanded", "true"); area.focus(); } }, el("span", {}, el("strong", {}, "Outro"), el("small", {}, "Escrever a minha resposta."))));
  cx.append(...[el("p", { class: "de" }, `Pergunta de ${p.de}`), el("h2", {}, p.texto), p.porque && el("p", { class: "fraca" }, p.porque), ...(p.videos || []).map(aulaPorId).filter(Boolean).map(botaoVideo), dada && el("p", { class: "nota" }, `Sua resposta: ${dada}`), ...ops, livre,
    el("div", { class: "linha" }, el("button", { onclick: () => { const x = agora(); if (!dada) mudar((e) => M.adiarPergunta(e, p, x)); selo(); pronto(dada ? "Resposta mantida." : `Volta em ${M.P.perguntaAdiar} ${M.P.perguntaAdiar === 1 ? "hora" : "horas"}.`); } }, dada ? "Manter" : "Responder depois"))].filter(Boolean));
  return cx;
}
function desenharPerguntas() {
  const l = abertas(), dadas = perguntas.filter((p) => estado.resp?.[p.id]?.r != null).sort((a, b) => estado.resp[b.id].em - estado.resp[a.id].em).slice(0, 30);
  $("#perguntas").replaceChildren(...[l.length && el("h2", {}, l.length === 1 ? "1 pergunta para você" : `${l.length} perguntas para você`), l.length && cartaoPergunta(l[0]),
    dadas.length && el("details", { class: "partes" }, el("summary", {}, `Suas respostas (${dadas.length})`), ...dadas.map((p) => el("div", { class: "item" }, el("b", {}, p.texto), el("div", {}, estado.resp[p.id].r), p.feito && el("div", { class: "nota" }, p.feito), el("button", { onclick: (ev) => ev.currentTarget.closest(".item").replaceWith(cartaoPergunta(p)) }, "Mudar"))))].filter(Boolean));
}

// ---------- Achar um vídeo ----------
// Todo vídeo citado em pergunta, aviso ou plano abre por aqui: o botão leva ao cartão, a busca acha pelo nome, pelo assunto ou pelo canal.
const botaoVideo = (x) => el("button", { class: "passo", onclick: () => abrirVideo(x) }, ic("assistir"), el("span", {}, x.titulo, el("span", { class: "nota" }, [as(x.t)?.nome, x.canal || (x.formato === "vertical" ? (x.id.startsWith("m-") ? "Vídeo misto" : "Feito por nós") : "")].filter(Boolean).join(" · "))), estado.v_[x.id] && el("span", { class: "nota" }, "visto"));
const liso = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function achar(texto) {
  const l = liso(texto).split(/\s+/).filter((w) => w.length > 1 && !["de", "da", "do", "dos", "das", "video", "aula", "em", "um", "uma", "para"].includes(w)); if (!l.length) return [];
  return todosVideos().filter((x) => x.titulo && !M.recusado(estado, x.id) && (!x.url || x.ok !== false)).map((x) => { const a = liso(x.titulo), b = liso([x.resumo, x.canal, x.autor, as(x.t)?.nome, x.formato === "vertical" && "feito por nos misto animacao"].join(" ")); return [l.every((w) => a.includes(w) || b.includes(w)) ? l.filter((w) => a.includes(w)).length + (x.formato === "vertical" ? .5 : 0) + .1 : 0, x]; }).filter((x) => x[0]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
}
function desenharAchar() {
  const cx = $("#achar"); if (cx.firstChild) return;
  const nossos = trechos.filter((x) => x.formato === "vertical").reverse(), novos = videos.filter((x) => x.ok !== false).slice(-M.P.buscaNovos).reverse(), saida = el("div", { "aria-live": "polite" });
  const lista = (nome, l, aberta) => l.length > 0 && el("details", { class: "partes", open: aberta }, el("summary", {}, `${nome} (${l.length})`), ...l.map(botaoVideo));
  const campo = el("input", { type: "search", id: "busca", placeholder: "Ex.: lousa, Bernoulli, inflação", autocomplete: "off", oninput: () => {
    const l = achar(campo.value), n = M.P.buscaMaximo;
    saida.replaceChildren(...(campo.value.trim().length < 2 ? [] : l.length ? [...l.slice(0, n).map(botaoVideo), l.length > n && el("p", { class: "nota" }, `Mais ${l.length - n}. Escreva outra palavra para reduzir.`)] : [el("p", { class: "nota" }, "Nenhum vídeo com essas palavras.")]).filter(Boolean));
  } });
  cx.append(...[el("h2", {}, el("label", { for: "busca" }, "Achar um vídeo")), campo, saida, lista("Feitos por nós", nossos), lista("Chegaram por último", novos)].filter(Boolean));
}

// ---------- Planos de estudo ----------
// planoDe: que plano trouxe cada aula para a tela. Vai para o progresso (vp e o 4º campo do log), para comparar os planos depois.
const planoDe = new Map();
// planos.json: etapas em ordem, cada uma com aulas e questões. O ajuste "plano" escolhe qual o feed segue; "rodizio" alterna entre todos.
const PLANO_DE = { eng: "plano", mod: "planoMod", ger: "planoGer" };
const seguidosDe = (a) => { const x = M.P[PLANO_DE[a]]; return x === "nenhum" ? [] : planos.filter((p) => p.area === a && (x === "rodizio" || p.id === x)); };
const seguidos = () => Object.keys(PLANO_DE).flatMap(seguidosDe);
const aulaPorId = (id) => todosVideos().find((x) => x.id === id), visto = (id) => !!(estado.v_[id] || trechos.some((x) => x.de === id && estado.v_[x.id]));
const lugarNoPlano = (id) => { for (const p of seguidos()) { const i = p.etapas.findIndex((e) => e.aulas.includes(id)); if (i >= 0) return { p, i }; } return null; };
const exEtapa = (e) => questoes.filter((q) => e.questoes?.includes(q.id) || e.aulas.some((id) => daAula(q, id)));
const andamento = (e) => { const a = e.aulas.filter((id) => aulaPorId(id) && !M.recusado(estado, id)), q = exEtapa(e), av = a.filter(visto).length, qf = q.filter((x) => estado.q[x.id]).length; return { a, q, av, qf, fim: av === a.length && qf === q.length && a.length + q.length > 0 }; };
// O próximo passo: a primeira aula não vista; vistas as aulas da etapa, os exercícios dela.
function proximoPasso(p, fora = () => false) {
  for (const [i, e] of p.etapas.entries()) { const d = andamento(e); if (d.fim) continue; const id = d.a.find((x) => !visto(x) && !fora(x)); if (id) return { i, e, id }; if (d.a.every(visto) && d.qf < d.q.length) return { i, e }; }
  return null;
}
function seguirPlano(p) { const n = proximoPasso(p); if (!n) return avisar("Você terminou este plano."); if (n.id) { planoDe.set(n.id, p.id); abrirVideo(versaoInicial(aulaPorId(n.id))); } else praticarEtapa(p, n.i); }
const praticarEtapa = (p, i) => { const de = vista, e = p.etapas[i]; ir("exercicios"); sessao(null, null, de, false, { nome: e.nome, tem: new Set(exEtapa(e).map((q) => q.id)), p }); };
const vezPlano = {};
// Para o feed: a próxima aula do plano que toca nesta versão e ainda não está na tela.
function aulaDoPlano() {
  // A área sai na mesma proporção do resto do feed (concurso em "conc"); dentro dela, os planos se revezam.
  const outras = M.sortear([["mod", "ger"], ["ger", "mod"]], [1, 1]), ordem = Math.random() < (estado.conc ?? .7) ? ["eng", ...outras] : [...outras, "eng"];
  for (const a of ordem) { const l = seguidosDe(a); for (let k = 0; k < l.length; k++) { const p = l[(vezPlano[a] = (vezPlano[a] ?? -1) + 1) % l.length], n = proximoPasso(p, (id) => { const x = aulaPorId(id); return naTela.includes(id) || !(noFeed(x) || (WEB && x.ok && x.url)); }); if (n?.id) { planoDe.set(n.id, p.id); return aulaPorId(n.id); } } }
  return null;
}
// Ritmo: minutos que faltam em cada plano e em quantas semanas eles cabem, com o tempo diário de Ajustes. A área recebe a mesma parte que tem no feed.
const minutosAula = (x) => { const c = estado.cortes?.[x.id], a = c?.[0] ?? x.inicio ?? 0, z = c?.[1] ?? x.fim ?? x.duracao ?? x.legendas?.at(-1)?.[1] ?? (x.quadros ? x.quadros.length * 11 : 300); return Math.max(.5, (z - a) / 60 / (M.P.velocidade || 1)); };
const faltaPlano = (p) => p.etapas.reduce((s, e) => { const d = andamento(e); return { aulas: s.aulas + d.a.length - d.av, qs: s.qs + d.q.length - d.qf, min: s.min + d.a.filter((id) => !visto(id)).reduce((t, id) => t + minutosAula(aulaPorId(id)), 0) + (d.q.length - d.qf) * M.P.minutosQuestao }; }, { aulas: 0, qs: 0, min: 0 });
const minutosSemana = (p) => { const l = seguidosDe(p.area), c = estado.conc ?? .7, ativas = Object.keys(PLANO_DE).filter((a) => seguidosDe(a).length), parte = (a) => a === "eng" ? c : (1 - c) / 2, tot = ativas.reduce((t, a) => t + parte(a), 0); return l.includes(p) && tot ? M.P.tempoDia * 7 * (1 - M.P.tempoRevisao / 100) * parte(p.area) / tot / l.length : 0; };
const horas = (m) => m < 90 ? `${Math.max(1, Math.round(m))} min` : `${Math.round(m / 60)} h`;
function ritmo(p) { const f = faltaPlano(p), s = minutosSemana(p); if (f.min < 1) return ""; if (!s) return `Faltam ${horas(f.min)}.`; const n = Math.ceil(f.min / s), dias = p.area === "eng" && M.P.dataProva ? Math.ceil((new Date(M.P.dataProva + "T12:00") - Date.now()) / M.DIA) : 0;
  if (dias > 0) return `Faltam ${horas(f.min)}. Até a prova são ${dias} ${dias === 1 ? "dia" : "dias"}: cerca de ${Math.ceil(f.min / dias)} min por dia só neste plano.`;
  return `Faltam ${horas(f.min)}: cerca de ${n} ${n === 1 ? "semana" : "semanas"}.`; }
function ritmoSemana() {
  const l = seguidos().filter((p) => minutosSemana(p)), t = l.reduce((s, p) => { const f = faltaPlano(p), k = f.min ? Math.min(1, minutosSemana(p) / f.min) : 0; return { a: s.a + f.aulas * k, q: s.q + f.qs * k }; }, { a: 0, q: 0 });
  return l.length ? `Com ${M.P.tempoDia >= 60 ? (M.P.tempoDia / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " h" : M.P.tempoDia + " min"} por dia, cabem na semana cerca de ${Math.round(t.a)} aulas e ${Math.round(t.q)} exercícios novos, com ${M.P.tempoRevisao}% do tempo para revisão.` : "";
}
const TIPOS = { proprio: "Montado para você", clonado: "Igual ao curso", misto: "Curso com acréscimos" };
function desenharPlanos() {
  const abertos = new Set([...document.querySelectorAll("#planos details[open]")].map((d) => d.dataset.p));
  $("#planos").replaceChildren(el("h2", {}, "Planos de estudo"), el("p", { class: "nota" }, ritmoSemana()), ...Object.entries(AREAS).flatMap(([a, nome]) => { const l = planos.filter((p) => p.area === a); return l.length ? [el("div", { class: "area " + a }, el("h3", {}, nome)), ...l.map(umPlano)] : []; }));
  function umPlano(p) {
    const d = p.etapas.map(andamento), n = d.filter((x) => x.fim).length, tot = d.reduce((s, x) => s + x.a.length + x.q.length, 0), fez = d.reduce((s, x) => s + x.av + x.qf, 0), px = proximoPasso(p);
    return el("details", { class: "plano", "data-p": p.id, open: abertos.has(p.id) }, el("summary", {}, el("span", { class: "nota" }, TIPOS[p.tipo]), el("b", {}, p.nome), el("div", { class: "barra" }, el("i", { style: `width:${tot ? fez / tot * 100 : 0}%` })), el("span", { class: "nota" }, `${n} de ${p.etapas.length} etapas. ${ritmo(p)}`)),
      el("button", { class: "cheio largo", onclick: () => seguirPlano(p) }, !px ? "Plano concluído" : fez ? `Continuar: ${px.e.nome}` : "Começar"), el("p", { class: "nota" }, p.porque),
      el("ol", { class: "etapas" }, p.etapas.map((e, i) => el("li", { class: d[i].fim ? "feita" : "" }, el("div", {}, el("b", {}, e.nome), e.extra && el("span", { class: "nota" }, " · acréscimo nosso")),
        d[i].a.map((id) => el("button", { class: "passo", onclick: () => { planoDe.set(id, p.id); abrirVideo(versaoInicial(aulaPorId(id))); } }, ic("assistir"), el("span", {}, aulaPorId(id).titulo), visto(id) && el("span", { class: "nota" }, "vista"))),
        d[i].q.length ? el("button", { class: "passo", onclick: () => praticarEtapa(p, i) }, ic("exercicio"), el("span", {}, `${d[i].q.length} ${d[i].q.length === 1 ? "exercício" : "exercícios"}`), d[i].qf > 0 && el("span", { class: "nota" }, `${d[i].qf} de ${d[i].q.length}`)) : el("p", { class: "nota" }, "Exercícios a caminho.")))),
      p.fontes.length > 0 && fontes(p.fontes));
  }
}

// ---------- Feed ----------
const naTela = []; let nCartao = 0, vistosT = "";
const serve = (x) => !M.recusado(estado, x.id) && (!x.url || (x.ok && (M.P.pesoLonga > 0 || !longa(x))));
const noFeed = (x) => serve(x) && (WEB || !x.url || M.P.youtubeNoClaude);
// Vídeo de verdade antes de slide: trecho aberto, depois YouTube com trecho marcado, aula inteira e por fim o slide narrado.
const gosto = (x) => (x.arquivo ? M.P.pesoTrecho : x.url ? (x.conferida ? 1.5 : 0.7) * (longa(x) ? M.P.pesoLonga / 100 : 1) * (WEB ? (x.inicio != null || estado.cortes?.[x.id] ? M.P.pesoTrecho : M.P.pesoYoutube) : M.P.pesoYoutube / 6) : M.P.pesoSlide);
function escolherVideo() {
  if (Math.random() * 100 < M.P.pesoPlano) { const x = aulaDoPlano(); if (x) { vistosT = x.t; return x; } }
  const agora = Date.now();
  const abertos = assuntos.filter((a) => M.aberto(estado, a) && [...cenas, ...trechos, ...videos].some((x) => noFeed(x) && x.t === a.id));
  const jaVisto = (x) => estado.v_[raiz(x)] || estado.v_[x.id];
  for (let k = 0; k < 12; k++) {
    const a = M.escolherAssunto(estado, abertos, agora, vistosT); if (!a) return null;
    const l = todosVideos().filter((x) => noFeed(x) && x.t === a.id && !naTela.slice(-8).includes(raiz(x)) && !(x.de && versoes(x) && noFeed(versoes(x).original)));
    const novos = l.filter((x) => !jaVisto(x) && !naTela.includes(raiz(x))), base = novos.length ? novos : k > 6 ? l : [];
    if (!base.length) continue; // prefere o que ainda não foi visto
    vistosT = a.id; return M.sortear(base, base.map((x) => 0.001 + gosto(x) * M.agrado(estado, x)));
  }
  return null;
}
function novoCartao() {
  if (M.P.perguntasFeed && nCartao + 1 === M.P.perguntaCartao && !$("#feed .pergunta")) { const p = abertas()[0]; if (p) { nCartao++; return el("article", { class: "card cq" }, el("div", { class: "rol" }, cartaoPergunta(p, () => proximoCartao($("#feed .pergunta").closest(".card"))))); } }
  const x = escolherVideo(), repetido = x && (estado.v_[raiz(x)] || estado.v_[x.id] || naTela.includes(raiz(x)));
  if (++nCartao % M.P.exercicioACada === 0 || (nCartao > 1 && repetido && nCartao % 2 === 0)) { // sem vídeo novo, entram mais exercícios
    // Exercício rápido: de preferência das etapas dos planos em que a pessoa já viu aula.
    const doPlano = Math.random() * 100 < M.P.pesoPlano ? seguidos().flatMap((p) => p.etapas.filter((e) => e.aulas.some(visto)).flatMap(exEtapa)).filter((q) => inedita(q, Date.now())) : [];
    const q = doPlano.length ? sortearQuestao(doPlano, Date.now()) : proximaQuestao();
    if (q) return el("article", { class: "card cq" }, el("div", { class: "rol" }, cartaoQuestao(q, () => $("#feed").scrollBy({ top: $("#feed").clientHeight, behavior: "smooth" }), { texto: "Exercício rápido", plano: doPlano.length ? seguidos().find((p) => p.etapas.some((e) => exEtapa(e).includes(q)))?.id : undefined })));
  }
  if (!WEB && nCartao === 2 && !M.P.youtubeNoClaude) return el("article", { class: "card pronto eng" }, el("div", { class: "topo" }, "Aulas em vídeo"), el("div", { class: "palco" }, el("h2", {}, `${videos.filter(serve).length} aulas tocam dentro da versão web`), el("p", {}, "O Claude não permite o player do YouTube nesta tela. Na versão web, cada trecho começa sozinho quando você passa para ele.")), el("div", { class: "pe" }, el("a", { class: "bt", href: config.versaoWeb, target: "_blank", rel: "noopener" }, "Abrir a versão web")));
  if (!x) return null;
  naTela.push(raiz(x)); return cartaoDe(versaoInicial(x));
}
// O rascunho pertence ao cartão que está na tela: saiu, fecha. Em tela cheia a página gira por baixo e isso não conta.
const olho = new IntersectionObserver((es) => { if (soQuadro()) return; for (const e of es) {
  if (e.isIntersecting && e.intersectionRatio > .6) { chegou(e.target); e.target.entrar?.(); if (!e.target.nextElementSibling?.nextElementSibling) encher(2); }
  else { if (e.target.classList.contains("folha")) Rascunho.fechar(); e.target.sair?.(); }
} }, { root: $("#feed"), threshold: [0, .61] });
function por(n) { if (n) { $("#feed").append(n); olho.observe(n); } }
function encher(k) { for (let i = 0; i < k; i++) por(novoCartao()); }
let pedido = false; // a pessoa abriu um vídeo: a chegada do progresso não refaz mais o feed
function abrirVideo(c) { pedido = true; const f = $("#feed"), n = cartaoDe(c); f.append(n); olho.observe(n); ir("videos"); n.scrollIntoView(); encher(2); }

// ---------- Assuntos ----------
function desenharAssuntos(guardarPerguntas = false) {
  if (!guardarPerguntas) desenharPerguntas();
  desenharAchar(); desenharPlanos();
  const agora = Date.now(), cx = $("#as"), av = el("div", { class: "exp" }), antes = new Set([...cx.querySelectorAll("details[open]")].map((d) => d.dataset.g));
  const linha = (a) => {
    if (!questoes.some((q) => q.t === a.id)) return el("div", { class: "tp" }, el("span", {}, a.nome, el("span", { class: "nota" }, "Só vídeos")));
    if (M.aberto(estado, a)) return linhaAssunto(a, agora, M.vencido(M.topico(estado, a.id), agora) && "Hora de rever");
    return el("details", { class: "tp", "data-g": a.id }, el("summary", {}, a.nome, el("span", { class: "nota" }, "Bloqueado")), el("p", { class: "nota" }, `Libera com ${M.P.abre}% e ${M.P.minResp} questões em ${a.pre.map((x) => as(x).nome).join(" e ")}.`), el("button", { onclick: () => teste(a) }, "Já sei isso: fazer teste"));
  };
  const blocos = Object.entries(AREAS).flatMap(([k, nome]) => {
    const daArea = assuntos.filter((a) => area(a.id) === k);
    return [el("div", { class: "area " + k }, el("h2", {}, nome)), ...[...new Set(daArea.map((a) => a.sub))].map((sub) => {
      const l = daArea.filter((a) => a.sub === sub), vistos = l.filter((a) => M.topico(estado, a.id).n).length;
      return el("details", { class: "sub", "data-g": k + sub }, el("summary", {}, el("span", {}, sub), el("span", { class: "nota" }, `${vistos} de ${l.length}`)), ...l.map(linha));
    })];
  });
  for (const b of blocos) if (antes.has(b.dataset?.g)) b.open = true;
  cx.replaceChildren(...[el("p", { class: "nota" }, "Toque num grupo e depois no assunto para praticar. A contagem mostra quantos você já começou."),
    !WEB && el("button", { onclick: (e) => avaliar(av, e.currentTarget) }, "Avaliar meu desempenho"), av, ...blocos].filter(Boolean));
}

// ---------- Ajustes ----------
// A tela é montada a partir de ajustes.json: parâmetro novo no arquivo aparece aqui sem mexer no código.
let somLido = false;
const vestir = () => { if (!somLido) { somLigado = M.P.som; somLido = grupos.length > 0; } const h = document.documentElement; h.dataset.visual = M.P.visual; h.style.setProperty("--z", M.P.tamanho / 100); };
const espelhar = () => { try { localStorage.setItem("aprender-ajustes", JSON.stringify(escolhas)); } catch {} };
let gravando = 0, tGravar;
function escolher(id, v) {
  escolhas = { ...escolhas, [id]: v }; if (v === undefined) delete escolhas[id];
  M.ajustar(grupos, escolhas); espelhar(); vestir(); selo(); gravarAjustes();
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
  if (i.tipo === "data") return el("div", { class: "aj" }, el("label", { for: id }, i.nome), el("input", { id, type: "date", value: v || null, onchange: (e) => escolher(i.id, e.target.value) }), nota);
  if (i.tipo === "escolha") { const s = el("select", { id, onchange: (e) => escolher(i.id, e.target.value) }, i.opcoes.map(([k, n]) => el("option", { value: k }, n))); s.value = v; return el("div", { class: "aj" }, el("label", { for: id }, i.nome), s, nota); }
  if (i.un === "%") { const o = el("output", {}, v + "%"); return el("div", { class: "aj" }, o, el("label", { for: id }, i.nome), el("input", { type: "range", id, min: i.min, max: i.max, step: i.passo, value: v, oninput: (e) => { o.textContent = e.target.value + "%"; }, onchange: (e) => escolher(i.id, +e.target.value) }), nota); }
  const cx = el("input", { type: "number", inputmode: "decimal", id, min: i.min, max: i.max, step: i.passo, value: v });
  const por = (x) => { const n = Number.isFinite(x) ? Math.min(i.max, Math.max(i.min, +(Math.round(x / i.passo) * i.passo).toFixed(2))) : M.P[i.id]; cx.value = n; escolher(i.id, n); };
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
  $("#aj").replaceChildren(...(WEB && config.nuvem ? [blocoNuvem()] : []), prop, mn, ...blocos, levar(), blocoVersao(), ...(WEB ? [el("p", { class: "nota", style: "margin-top:18px" }, "Para pedir conteúdo ao Claude: ", link("abrir o Aprender no Claude", "https://claude.ai/artifact/PQXSezRvC5RdJA18zppZxb"), ".")] : []));
}
function levar() {
  const cx = el("textarea", { id: "cod", rows: 3, placeholder: "Cole aqui o código copiado na outra versão", "aria-label": "Código do progresso" });
  return el("details", { class: "prop" }, el("summary", {}, "Levar progresso para a outra versão"), el("p", { class: "nota" }, WEB && conta ? "Com a conta ligada, os agentes juntam os dois lados a cada lembrete. Use o código só se quiser juntar agora. Nada é apagado." : "O código junta as respostas dos dois lados, sem apagar nada."),
    el("button", { onclick: async () => { const { log, v_, t, cortes, cem, av, avx } = estado, c = JSON.stringify({ log, v_, t, cortes, cem, av, avx }); try { await navigator.clipboard.writeText(c); avisar("Código copiado."); } catch { cx.value = c; cx.select(); avisar("Copie o texto da caixa."); } } }, "Copiar código"), cx,
    el("button", { onclick: () => { let d; try { d = JSON.parse(cx.value); if (!Array.isArray(d.log)) throw 0; d = normal(d); } catch { return avisar("Este código não é válido."); } let n = 0; mudar((e) => { n = M.juntar(e, d, questoes); }); desenharAjustes(); avisar(n === 1 ? "1 resposta nova juntada." : `${n} respostas novas juntadas.`); } }, "Juntar progresso"));
}
async function avaliar(alvo, b) {
  if (estado.log.length < 5) { alvo.textContent = "Responda pelo menos 5 questões para o Avaliador ter o que analisar."; return; }
  if (!sample) return avisar("O Claude não está disponível nesta tela.");
  b.disabled = true; alvo.textContent = "O Avaliador está analisando…"; const agora = Date.now();
  const dados = assuntos.filter((a) => estado.t[a.id]?.n).map((a) => { const t = estado.t[a.id]; return { assunto: a.nome, proficiencia: +M.atual(t, agora).toFixed(2), respostas: t.tot, acertos: t.ok, diasDesdeUltima: Math.floor((agora - t.ult) / M.DIA), ultimas: estado.log.filter((l) => questoes.find((q) => q.id === l[1])?.t === a.id).slice(-8).map((l) => ({ certo: !!l[2], dif: questoes.find((q) => q.id === l[1]).dif })) }; });
  try {
    const r = await sample(`Você é o Avaliador de um aplicativo de estudo. O aluno quer dominar os fundamentos para concursos de engenharia de qualquer órgão ou banca, sem foco em uma prova só, e quer cultura geral. Avalie o desempenho em português do Brasil, falando com "você", texto simples sem Markdown, até 170 palavras: o que está firme, o que reforçar primeiro e por quê, e um plano para os próximos 3 dias. Com menos de 5 respostas num assunto, diga que ainda não dá para concluir. Use só estes dados: ${JSON.stringify(dados)}`, { onText: ({ text }) => { alvo.textContent = text; } });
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

// ---------- Versão ----------
// versao.json diz qual é a versão publicada. A web confere ao abrir, ao voltar para o aplicativo e de tempos em tempos (ajuste conferirVersao), e troca sozinha quando não há nada em uso.
let versao = null, versaoNova = null;
const podeTrocar = () => !atual?.tocando && !document.fullscreenElement && ![...document.querySelectorAll(".q,.meio")].some((q) => { const r = q.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight; }) && ![...document.querySelectorAll("textarea,input[type=text],input[type=search]")].some((c) => c === document.activeElement || (c.tagName === "TEXTAREA" && c.value.trim() && c.offsetParent));
async function trocarVersao() {
  if (!versaoNova) return; salvar(); try { sessionStorage.setItem("aprender-troca", JSON.stringify({ v: versaoNova.v, em: Date.now() })); } catch { return; }
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
  location.reload();
}
function tentarTrocar() { if (!versaoNova || !podeTrocar()) return; let t = null; try { t = JSON.parse(sessionStorage.getItem("aprender-troca")); } catch {} if (t?.v === versaoNova.v && Date.now() - t.em < 6e5) return; trocarVersao(); } // o servidor pode demorar a entregar a nova: sem repetir em seguida
async function conferirVersao() {
  if (!WEB || !versao) return null;
  try { const j = await (await fetch("versao.json?t=" + Date.now(), { cache: "no-store" })).json(); versaoNova = j.v && j.v !== versao.v ? j : null; if (versaoNova) { if (vista === "ajustes") desenharAjustes(); tentarTrocar(); } return !!versaoNova; } catch { return null; }
}
function ligarVersao() {
  if (!WEB) return; conferirVersao(); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") conferirVersao(); }); addEventListener("pageshow", (e) => { if (e.persisted) conferirVersao(); }); addEventListener("online", conferirVersao);
  if (M.P.conferirVersao > 0) setInterval(conferirVersao, M.P.conferirVersao * 6e4);
  try { const t = JSON.parse(sessionStorage.getItem("aprender-troca")); if (t?.v === versao?.v) { sessionStorage.removeItem("aprender-troca"); avisar("Aplicativo atualizado."); } } catch {}
}
function blocoVersao() {
  const u = (estado.ap || []).filter((a) => a.sair !== undefined).at(-1), r = el("p", { class: "nota", role: "status" });
  return el("div", { class: "prop", id: "versao" }, el("b", {}, "Versão do aplicativo"), el("p", {}, versao ? `${versao.quando} (${versao.v.slice(0, 6)})` : "Não identificada."),
    WEB && (versaoNova ? el("button", { class: "cheio", onclick: trocarVersao }, `Atualizar para a de ${versaoNova.quando}`) : el("button", { onclick: async () => { r.textContent = "Procurando…"; const n = await conferirVersao(); if (r.isConnected) r.textContent = n === null ? "Não consegui conferir agora." : n ? "" : "Você já está na versão mais nova."; } }, "Procurar atualização")), r,
    M.P.medirTela && el("p", { class: "nota" }, `Tela: ${innerWidth} × ${innerHeight}, escala ${+devicePixelRatio.toFixed(2)}.${u ? ` Última tela cheia: ${u.janela.join(" × ")}, botão Sair ${u.sair ? "visível" : "não apareceu"}.` : ""}`));
}

// ---------- Navegação ----------
const vis0 = () => { const f = $("#feed"); const y = f.scrollTop + f.clientHeight / 3; return [...f.children].findLast((c) => c.offsetTop - f.offsetTop <= y); };
const VISTAS = ["videos", "exercicios", "assuntos", "pedir", "ajustes"];
let vista = "";
function mostrar(v) {
  if (v === vista) return; vista = v; document.body.dataset.vista = v; document.body.classList.remove("quieto"); navegando = true; Rascunho.fechar(); navegando = false; $("#aviso").classList.remove("v");
  if (v !== "videos" && atual?.tocando) atual.pausar();
  if (v === "videos") entrarCheia(); else if (document.fullscreenElement) sairCheia();
  for (const x of VISTAS) { $("#" + x).hidden = x !== v; const a = $(`nav a[href="#${x}"]`); x === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); }
  if (v === "exercicios" && !$("#ex .q")) exInicio(); if (v === "videos") vis0()?.entrar?.(); if (v === "assuntos") desenharAssuntos(); if (v === "ajustes") desenharAjustes();
  if (v !== "exercicios" && v !== "videos") setTimeout(tentarTrocar, 300);
}
const daHash = () => location.hash === "#achar" ? "assuntos" : VISTAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "videos";
function ir(v) { mostrar(v); if (location.hash !== "#" + v) history.state?.camada ? history.replaceState(null, "", "#" + v) : location.hash = v; }
function redesenhar() {
  selo(); if (vista === "assuntos") desenharAssuntos(); if (vista === "ajustes") desenharAjustes(); if (vista === "exercicios" && !$("#ex .q")) exInicio();
  if (!mexeu && !pedido && $("#feed").scrollTop < 5 && !$("#feed .res") && vista === "videos") { atual?.parar(); $("#feed").replaceChildren(); naTela.length = 0; nCartao = 0; encher(4); }
}
// Endereço #v=aula&t=segundo abre direto naquela aula.
function porLink() {
  const p = new URLSearchParams(location.hash.slice(1)), yt = p.get("yt"), id = p.get("v"), s = parseInt(p.get("t"));
  history.replaceState(null, "", "#videos"); // o Voltar do celular não passa duas vezes pelo link
  const v = videos.find((x) => x.id === id && x.ok) || [...cenas, ...trechos].find((x) => x.id === id) || (/^[\w-]{11}$/.test(yt || "") && ids.has(p.get("a")) ? { id, t: p.get("a"), titulo: (p.get("n") || "Aula").slice(0, 120), url: "https://www.youtube.com/watch?v=" + yt, novo: true, ok: true } : null);
  if (!v) { mostrar("videos"); return avisar("Não encontrei esta aula. Ela pode ter saído do ar."); }
  abrirVideo({ ...v, ...(s >= 0 ? { pular: s } : {}) });
}
addEventListener("hashchange", () => { if (/^#v=/.test(location.hash)) porLink(); else { mostrar(daHash()); irAchar(); } });
const irAchar = () => { if (location.hash === "#achar") $("#achar").scrollIntoView(); };
$("nav").addEventListener("click", (e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); ir(a.getAttribute("href").slice(1)); } });
$("#fped").addEventListener("submit", pedir);
$("#feed").addEventListener("keydown", (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && e.target === $("#feed")) { e.preventDefault(); $("#feed").scrollBy({ top: d * $("#feed").clientHeight, behavior: "smooth" }); } });

async function iniciar(antes) {
  const ler = (f) => fetch(f + ".json" + (window.APRENDER_VERSAO ? "?v=" + window.APRENDER_VERSAO : "")).then((r) => { if (!r.ok) throw Error(f); return r.json(); });
  try { [assuntos, cenas, questoes, videos, trechos, grupos, config, planos, perguntas, meios] = await Promise.all(["assuntos", "cenas", "questoes", "videos", "trechos", "ajustes", "config", "planos", "perguntas", "meio"].map(ler)); }
  catch { $("#feed").append(el("p", { style: "color:#fff;padding:24px" }, "Não consegui carregar o conteúdo. Feche e abra o aplicativo.")); return; }
  ids = new Set(assuntos.map((a) => a.id)); fixos = new Set(videos.map((v) => v.id)); doArquivo = new Set([...cenas, ...questoes, ...videos].map((x) => x.id));
  try { escolhas = JSON.parse(localStorage.getItem("aprender-ajustes") || "{}") || {}; } catch {}
  versao = await ler("versao").catch(() => null); M.ajustar(grupos, escolhas); vestir();
  $("nav").append(acao("sair", "Sair", sairPagina, { class: "nsair", "aria-label": "Sair da tela cheia" }));
  for (const a of document.querySelectorAll("nav a")) $("i", a).prepend(ic(a.dataset.ic));
  listarAssuntos(); $("#pa").addEventListener("change", () => { $("#po").hidden = $("#pa").value !== OUTRO; });
  if (antes?.pt) { $("#pt").value = antes.pt; $("#pa").value = antes.pa; }
  if (WEB) { document.body.classList.add("web"); try { const s = localStorage.getItem("aprender"); if (s) estado = normal(JSON.parse(s)); } catch {} $('nav a[href="#pedir"]').hidden = true; $("#fped").hidden = true; $("#pweb").hidden = false; tts = vozDoAparelho();
    addEventListener("storage", (e) => { if (e.key === "aprender" && juntarSalvo(e.newValue)) { selo(); atualizarTela(); } });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {}); }
  const veio = /^#v=/.test(location.hash); encher(4); mostrar(daHash()); desenharEquipe([]); if (veio) porLink(); irAchar(); ligarBanco(); ligarNuvem(); ligarVersao();
  if (M.P.medirTela && WEB) setTimeout(() => { if (versao && estado.ap?.at(-1)?.v !== versao.v) medir("abriu"); }, 1500);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ pt: $("#pt").value, pa: $("#pa").value }));
hot?.ready ? hot.ready(iniciar) : iniciar(hot?.data);
}
