// Regras de estudo: proficiência, esquecimento, progressão e sorteio. Sem tela, para poder testar.
(function (g) {
  const DIA = 864e5;
  // Todos os parâmetros vêm de ajustes.json; aqui ficam só os valores usados se o arquivo não carregar.
  const P = { abre: 50, minResp: 6, revisaoDias: 3, revisaoVezes: 2, revisaoMax: 180, repetirDias: 3, faceis: 58, medias: 30, ganho1: 12, ganho2: 20, ganho3: 28, perda1: 30, perda2: 20, perda3: 12, pesoProvas: 50, pesoNotas: 60, notaEsconde: 1 };
  // Junta os padrões com o que a pessoa escolheu; valor fora do permitido volta ao limite.
  function ajustar(grupos, escolhas = {}) {
    for (const i of grupos.flatMap((g) => g.itens)) {
      const v = escolhas[i.id];
      P[i.id] = i.tipo === "liga" ? (typeof v === "boolean" ? v : i.padrao)
        : i.tipo === "data" ? (/^\d{4}-\d\d-\d\d$/.test(v) ? v : i.padrao)
        : i.tipo === "escolha" ? (i.opcoes.some((o) => o[0] === v) ? v : i.padrao)
        : Number.isFinite(v) ? Math.min(i.max, Math.max(i.min, v)) : i.padrao;
    }
    return P;
  }
  const novo = () => ({ v: 1, t: {}, q: {}, v_: {}, av: {}, rel: {}, conc: 0.7, auto: true, log: [] });
  const topico = (e, id) => e.t[id] || { p: 0.1, n: 0, ok: 0, s: 0, ult: 0 };

  // Intervalo de revisão cresce a cada dia de acerto seguido. Nos padrões: 3, 6, 12... até 180 dias.
  const intervalo = (t) => Math.min(P.revisaoMax, P.revisaoDias * P.revisaoVezes ** t.s);
  const atraso = (t, agora) => t.ult ? (agora - t.ult) / DIA / intervalo(t) : 0;
  // O que sobra da proficiência com o tempo sem rever: cai até a metade.
  const atual = (t, agora) => t.p * (0.5 + 0.5 * 2 ** -Math.max(0, atraso(t, agora) - 1));
  // Vídeo visto e nunca praticado também volta, como exercício, no prazo da primeira revisão.
  const vencido = (t, agora) => t.n > 0 ? atraso(t, agora) >= 1 : !!t.visto && agora - t.visto >= P.revisaoDias * DIA;
  const urgencia = (t, agora) => t.n > 0 ? atraso(t, agora) : (agora - (t.visto || agora)) / DIA / P.revisaoDias;

  function aberto(e, a) {
    const t = e.t[a.id];
    if (t && t.aberto) return true;
    return a.pre.every((id) => { const x = topico(e, id); return x.p >= P.abre / 100 && x.n >= P.minResp; });
  }
  // Frequência inversa à proficiência.
  const peso = (e, a, agora) => 1.05 - atual(topico(e, a.id), agora);
  // Parte do feed para concurso: começa no valor escolhido e acompanha onde há mais a aprender.
  function fatia(e, lista, agora) {
    const c = lista.filter((a) => a.concurso), o = lista.filter((a) => !a.concurso);
    if (!c.length) return 0; if (!o.length) return 1;
    const b = e.conc ?? 0.7; if (e.auto === false) return b;
    const media = (l) => l.reduce((s, a) => s + peso(e, a, agora), 0) / l.length;
    const x = b * media(c), y = (1 - b) * media(o);
    return x + y ? x / (x + y) : b;
  }

  function sortear(itens, pesos, r = Math.random) {
    const total = pesos.reduce((s, x) => s + x, 0);
    if (!itens.length || total <= 0) return null;
    let x = r() * total;
    for (let i = 0; i < itens.length; i++) if ((x -= pesos[i]) < 0) return itens[i];
    return itens[itens.length - 1];
  }

  // Registro das respostas: serve para juntar aparelhos sem contar duas vezes. Ao juntar, só se corta depois de ordenar.
  const REGISTRO = 4000; let juntando = false;
  const aparar = (e) => { if (e.log.length > REGISTRO) e.log.splice(0, e.log.length - REGISTRO); };
  function responder(e, q, certo, agora, plano, marca) {
    const t = { ...topico(e, q.t) }, ant = e.q[q.id];
    // Repetir a mesma questão antes do prazo não conta: mede memória, não domínio.
    const base = ant?.val ?? ant?.ult, f = !ant || agora - base >= P.repetirDias * DIA ? 1 : 0;
    const venc = !t.ult || atraso(t, agora) >= 0.8, d = q.dif - 1;
    // Em certo ou errado o chute acerta metade: vale menos.
    if (certo) t.p += (1 - t.p) * [P.ganho1, P.ganho2, P.ganho3][d] / 100 * f * (q.opcoes?.length === 2 ? 0.7 : 1);
    else { t.p = atual(t, agora); t.p -= t.p * [P.perda1, P.perda2, P.perda3][d] / 100 * f; } // errar confirma o esquecimento
    const outroDia = !t.ult || new Date(t.ult).toDateString() !== new Date(agora).toDateString();
    // Resposta antiga, vinda de outro aparelho, conta no domínio mas não mexe no calendário de revisão.
    const antiga = t.ult > agora;
    if (!certo) { if (!antiga) t.s = 0; }
    else if (!antiga && outroDia && t.n && venc && f) t.s = Math.min(6, t.s + 1);
    if (f) t.n++;
    t.ok += certo ? 1 : 0;
    t.tot = (t.tot || 0) + 1;
    if (!antiga && (!certo || !t.ult || (venc && f))) t.ult = agora; // acerto adiantado não adia a revisão
    e.t[q.t] = t;
    e.q[q.id] = ant?.ult > agora ? { ...ant, n: ant.n + 1 } : { n: (ant?.n || 0) + 1, ok: certo, ult: agora, val: f ? agora : base };
    e.log.push(marca ? [agora, q.id, certo ? 1 : 0, plano || "", marca] : plano ? [agora, q.id, certo ? 1 : 0, plano] : [agora, q.id, certo ? 1 : 0]);
    if (!juntando) aparar(e);
    return t;
  }
  // Assunto liberado fica liberado, mesmo se a proficiência do anterior cair depois.
  function liberar(e, assuntos) {
    const novos = [];
    for (const a of assuntos) if (a.pre.length && !e.t[a.id]?.aberto && aberto(e, a)) {
      e.t[a.id] = { ...topico(e, a.id), aberto: true }; novos.push(a);
    }
    return novos;
  }

  // Notas da pessoa (1 a 5). A nota vale para o item e, em parte, para os parecidos: mesmo canal, tipo ou origem.
  const chaves = (x) => (x.opcoes ? ["origem:" + x.origem, "prova:" + String(x.fonte?.nome || "").split(",")[0]]
    : ["tipo:" + (x.quadros ? "slide" : x.arquivo ? "trecho" : "aula"), x.canal && "canal:" + x.canal, x.idioma && "idioma:" + x.idioma]).filter(Boolean);
  const tirarNota = (e, id, agora) => { delete e.av?.[id]; (e.avx ??= {})[id] = agora; }; // a marca impede a nota de voltar de outro aparelho
  const recusado = (e, id) => { const a = e.av?.[id]; return !!a && a.n <= P.notaEsconde; };
  function darNota(e, x, n, m, agora, onde) { (e.av ??= {})[x.id] = { n, m, k: chaves(x), em: agora, ...(onde ? { onde } : {}) }; }
  // Problema descrito pela pessoa, com ou sem nota. Texto vazio apaga e a data impede que volte de outro aparelho.
  function descrever(e, x, d, agora, onde) { (e.rel ??= {})[x.id] = { d: String(d || "").trim().slice(0, P.problemaLetras || 600), em: agora, ...(onde ? { onde } : {}) }; }
  // Perguntas dos agentes para a pessoa. resp: { id: { r: texto da resposta, o: posição da opção ou -1 em "Outro", em } } ou { ate, em } quando ficou para depois.
  const semResposta = (e, l, agora) => l.filter((p) => { const r = e.resp?.[p.id]; return !p.fechada && p.onde !== "chat" && (!r || (r.r == null && r.ate <= agora)); }).sort((a, b) => (a.ordem ?? 9) - (b.ordem ?? 9) || (a.criada || 0) - (b.criada || 0));
  function responderPergunta(e, p, o, texto, agora) { (e.resp ??= {})[p.id] = { r: String(texto).trim().slice(0, 1000), o, em: agora }; }
  function adiarPergunta(e, p, agora) { (e.resp ??= {})[p.id] = { ate: agora + P.perguntaAdiar * 36e5, em: agora }; }
  const perguntaOk = (p) => !!(p && /^p-[\w-]{1,60}$/.test(p.id) && txt(p.texto, 200) && txt(p.de, 40) && (p.porque === undefined || txt(p.porque, 400)) && (p.videos === undefined || (Array.isArray(p.videos) && p.videos.length <= 3 && p.videos.every((v) => /^[\w-]{1,60}$/.test(v)))) && Array.isArray(p.opcoes) && p.opcoes.length <= 4 && p.opcoes.every((o) => txt(o.r, 60) && (o.c === undefined || txt(o.c, 200)) && (o.video === undefined || /^clipes\/[\w-]+\.mp4$/.test(o.video)) && !/^outr[oa]$/i.test(o.r)));
  function agrado(e, x) {
    if (recusado(e, x.id)) return 0;
    const l = Object.values(e.av || {}); if (!l.length) return 1;
    const s = chaves(x).map((k) => { const y = l.filter((a) => a.k?.includes(k)); return y.reduce((t, a) => t + (a.n - 3) / 2, 0) / (y.length + 2); });
    const propria = e.av[x.id] ? (e.av[x.id].n - 3) / 2 : 0;
    return 2 ** (2 * P.pesoNotas / 100 * (propria + s.reduce((t, y) => t + y, 0)));
  }

  function escolherQuestao(e, qs, agora, r) {
    if (!qs.length) return null;
    const p = atual(topico(e, qs[0].t), agora);
    const fa = P.faceis / 100, me = Math.min(P.medias / 100, 1 - fa), dif = [Math.max(0.02, fa - 0.1 * p), me, Math.max(0.02, 1 - fa - me) + 0.1 * p];
    return sortear(qs, qs.map((q) => {
      const h = e.q[q.id];
      const rec = !h ? 1.5 : agora - h.ult < DIA ? 0.02 : agora - h.ult < 7 * DIA ? 0.3 : 1;
      const n = qs.filter((x) => x.dif === q.dif).length;
      return dif[q.dif - 1] / n * rec * (h && !h.ok ? 2 : 1) * (agrado(e, q) || 0.0001);
    }), r);
  }
  function escolherAssunto(e, lista, agora, evitar, r, extra = () => 1) {
    const l = lista.filter((a) => a.id !== evitar);
    const base = l.length ? l : lista;
    const f = fatia(e, lista, agora), tot = { true: 0, false: 0 };
    // Entre os assuntos de concurso, pesa mais o que caiu mais nas provas lidas pelo Analista de provas.
    const pv = lista.filter((a) => a.concurso), media = pv.reduce((s, a) => s + (a.prova || 0), 0) / (pv.length || 1);
    const cai = (a) => a.concurso && media ? Math.max(0.1, 1 + P.pesoProvas / 100 * ((a.prova || 0) / media - 1)) : 1;
    const w = base.map((a) => { const x = peso(e, a, agora) * extra(a) * cai(a); tot[!!a.concurso] += x; return x; });
    return sortear(base, base.map((a, i) => (a.concurso ? f : 1 - f) * w[i] / (tot[!!a.concurso] || 1)), r);
  }
  const revisoes = (e, assuntos, agora) => assuntos.filter((a) => vencido(topico(e, a.id), agora))
    .sort((a, b) => urgencia(topico(e, b.id), agora) - urgencia(topico(e, a.id), agora));

  // Avaliador de expressões em x, sem executar código vindo do conteúdo.
  function expr(s) {
    const k = s.match(/\d+\.?\d*(?:e-?\d+)?|\.\d+|Math\.\w+|x|\*\*|[-+*/(),]/g) || [];
    if (k.join("") !== s.replace(/\s/g, "")) throw Error("expressão inválida");
    let i = 0;
    const soma = () => { let a = mult(); while (k[i] === "+" || k[i] === "-") { const o = k[i++], b = mult(), c = a; a = o === "+" ? (x) => c(x) + b(x) : (x) => c(x) - b(x); } return a; };
    const mult = () => { let a = un(); while (k[i] === "*" || k[i] === "/") { const o = k[i++], b = un(), c = a; a = o === "*" ? (x) => c(x) * b(x) : (x) => c(x) / b(x); } return a; };
    const un = () => { if (k[i] === "-") { i++; const a = un(); return (x) => -a(x); } if (k[i] === "+") i++; return pot(); };
    const pot = () => { const a = atomo(); if (k[i] === "**") { i++; const b = un(); return (x) => a(x) ** b(x); } return a; };
    const atomo = () => {
      const w = k[i++];
      if (w === "(") { const a = soma(); if (k[i++] !== ")") throw Error("parêntese"); return a; }
      if (w === "x") return (x) => x;
      if (w?.startsWith("Math.")) {
        const f = Math[w.slice(5)];
        if (typeof f === "number") return () => f;
        if (typeof f !== "function" || k[i++] !== "(") throw Error("função");
        const as = [soma()]; while (k[i] === ",") { i++; as.push(soma()); }
        if (k[i++] !== ")") throw Error("parêntese");
        return (x) => f(...as.map((a) => a(x)));
      }
      if (w === undefined || isNaN(+w)) throw Error("termo");
      return () => +w;
    };
    const f = soma(); if (i !== k.length) throw Error("sobra"); return f;
  }

  const https = (u) => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u);
  const txt = (s, n) => typeof s === "string" && s.trim() && s.length <= n;
  const num2 = (a) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite) && a[0] < a[1];
  function visualOk(v) {
    try {
      switch (v?.tipo) {
        case "formula": return v.linhas.length && v.linhas.length <= 3 && v.linhas.every((l) => txt(l, 40));
        case "fluxo": return v.itens.length >= 2 && v.itens.length <= 4 && v.itens.every((l) => txt(l, 40));
        case "comparar": return v.itens.length >= 2 && v.itens.length <= 6 && v.itens.every((i) => txt(i.rotulo, 40) && Number.isFinite(i.valor) && i.valor >= 0);
        case "tabela": return v.linhas.length <= 4 && v.linhas.every((l) => l.length <= 3 && l.every((c) => typeof c === "string" && c.length <= 40));
        case "destaque": return !!txt(v.grande, 20);
        case "grafico": { const f = expr(v.fn); return num2(v.x) && num2(v.y) && Number.isFinite(f((v.x[0] + v.x[1]) / 2)) && (v.ponto == null || Number.isFinite(f(v.ponto))); }
      }
    } catch { /* cai no falso */ }
    return false;
  }
  // Conteúdo criado na hora só entra se seguir o formato e citar fonte.
  function valido(tipo, x, ids) {
    if (tipo === "assunto") return !!(x && /^(eng|mod|ger)\.[a-z0-9-]+\.[a-z0-9-]+$/.test(x.id) && txt(x.nome, 60) && txt(x.sub, 60) && Array.isArray(x.pre));
    if (!x || !ids.has(x.t) || !txt(x.id, 80)) return false;
    if (tipo === "cena") return !!(txt(x.titulo, 90) && Array.isArray(x.quadros) && x.quadros.length >= 3 && x.quadros.length <= 8 &&
      x.quadros.every((q) => txt(q.texto, 160) && txt(q.fala, 900) && visualOk(q.visual)) && x.fontes?.length && x.fontes.every((f) => txt(f.nome, 300) && https(f.url)));
    if (tipo === "questao") return !!([1, 2, 3].includes(x.dif) && txt(x.enunciado, 2500) && Array.isArray(x.opcoes) && x.opcoes.length >= 2 && x.opcoes.length <= 5 &&
      x.opcoes.every((o) => txt(o, 500)) && new Set(x.opcoes).size === x.opcoes.length && Number.isInteger(x.certa) && x.opcoes[x.certa] !== undefined && txt(x.explicacao, 2000) && txt(x.fonte?.nome, 300) && https(x.fonte.url));
    if (tipo === "trecho") return !!(txt(x.titulo, 90) && (x.de === undefined || (txt(x.de, 80) && x.de !== x.id)) && [undefined, "vertical"].includes(x.formato) && (x.capitulos || []).every((c) => c.length === 2 && c[0] >= 0 && txt(c[1], 60)) && /^clipes\/[\w-]+\.mp4$/.test(x.arquivo) && txt(x.licenca, 60) && !/ND/.test(x.licenca) && x.fontes?.length && x.fontes.every((f) => https(f.url)) && (x.legendas || []).every((l) => l.length === 3 && l[0] < l[1] && txt(l[2], 220)));
    if (x.inicio != null && !(Number.isInteger(x.inicio) && x.inicio >= 0 && (x.fim == null || (Number.isInteger(x.fim) && x.fim > x.inicio)))) return false;
    if (tipo === "video") return !!(txt(x.titulo, 200) && /^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/.test(x.url));
    return false;
  }
  // Junta o progresso de dois aparelhos refazendo, em ordem, as respostas que faltam.
  function juntar(e, outro, qs) {
    const tem = new Set(e.log.map((l) => l[0] + l[1])), por = new Map(qs.map((q) => [q.id, q]));
    const corte0 = e.log.length >= REGISTRO ? e.log[0][0] : 0; // mais antigas que o registro cheio já foram contadas
    const faltam = (outro.log || []).filter((l) => Array.isArray(l) && Number.isFinite(l[0]) && l[0] >= corte0 && por.has(l[1]) && !tem.has(l[0] + l[1])).sort((a, b) => a[0] - b[0]);
    juntando = true; try { for (const [quando, id, ok, plano, marca] of faltam) responder(e, por.get(id), !!ok, quando, typeof plano === "string" ? plano.slice(0, 60) : undefined, typeof marca === "string" ? marca.slice(0, 20) : undefined); } finally { juntando = false; }
    e.log.sort((a, b) => a[0] - b[0]); aparar(e);
    for (const [k, v] of Object.entries(outro.v_ || {})) if (Number.isFinite(v)) e.v_[k] = Math.max(e.v_[k] || 0, v);
    for (const [k, p] of Object.entries(outro.vp || {})) if (typeof p === "string") (e.vp ??= {})[k] ??= p.slice(0, 60);
    for (const [k, t] of Object.entries(outro.t || {})) if (t?.aberto || Number.isFinite(t?.visto)) {
      const x = { ...topico(e, k) }; if (t.aberto) x.aberto = true; if (Number.isFinite(t.visto)) x.visto = Math.max(x.visto || 0, t.visto); e.t[k] = x;
    }
    // cem é a data da última mudança no trecho; com data e sem trecho, a pessoa voltou ao original.
    for (const k of new Set([...Object.keys(outro.cortes || {}), ...Object.keys(outro.cem || {})])) {
      const c = outro.cortes?.[k], la = outro.cem?.[k] || 0, ca = e.cem?.[k] || 0;
      if (la > ca || (c && !e.cortes?.[k] && !ca)) { if (c) (e.cortes ??= {})[k] = c; else delete e.cortes?.[k]; if (la) (e.cem ??= {})[k] = la; }
    }
    for (const [k, a] of Object.entries(outro.rel || {})) if (typeof a?.d === "string" && Number.isFinite(a.em) && !(e.rel?.[k]?.em >= a.em)) (e.rel ??= {})[k] = { d: a.d.slice(0, 1000), em: a.em, ...(a.onde && typeof a.onde === "object" ? { onde: a.onde } : {}) };
    for (const [k, a] of Object.entries(outro.resp || {})) if (a && Number.isFinite(a.em) && !(e.resp?.[k]?.em >= a.em) && (typeof a.r === "string" || !(typeof e.resp?.[k]?.r === "string"))) (e.resp ??= {})[k] = { ...a };
    // Pergunta no meio do vídeo: { g: grupo, ini, fim, r }. Vale o começo mais antigo e o que já foi feito.
    for (const [k, a] of Object.entries(outro.meio || {})) if (a && typeof a === "object") { const b = e.meio?.[k] || {}, x = { ...a, ...b }; if (a.ini && b.ini) x.ini = Math.min(a.ini, b.ini); (e.meio ??= {})[k] = x; }
    for (const [k, t] of Object.entries(outro.avx || {})) if (Number.isFinite(t) && !(e.avx?.[k] >= t)) { (e.avx ??= {})[k] = t; if (e.av?.[k]?.em <= t) delete e.av[k]; }
    for (const [k, a] of Object.entries(outro.av || {})) if (a?.n >= 1 && a.n <= 5 && !(e.av?.[k]?.em >= a.em) && !(e.avx?.[k] >= a.em)) (e.av ??= {})[k] = a;
    // Medidas da tela do aparelho (ajuste medirTela): valem as mais recentes dos dois lados.
    if (Array.isArray(outro.ap)) e.ap = [...new Map([...(e.ap || []), ...outro.ap].filter((a) => Number.isFinite(a?.em)).map((a) => [a.em, a])).values()].sort((a, b) => a.em - b.em).slice(-(P.medidasMax || 12));
    return faltam.length;
  }
  g.M = { juntar, DIA, P, ajustar, novo, topico, intervalo, atraso, atual, vencido, aberto, peso, fatia, sortear, responder, liberar, chaves, recusado, darNota, tirarNota, descrever, semResposta, responderPergunta, adiarPergunta, perguntaOk, agrado, escolherQuestao, escolherAssunto, revisoes, expr, valido, https };
})(typeof window === "undefined" ? globalThis : window);
