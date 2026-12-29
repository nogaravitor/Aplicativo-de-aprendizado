// Rascunho: papel e caneta para resolver questões. Módulo independente do resto do aplicativo.
// Uso: Rascunho.abrir({ id, papel, grossura, altura, soCaneta, guardar, icone, aoFechar, avisar }); Rascunho.fechar().
// Os traços ficam em coordenadas do papel; a vista tem deslocamento e zoom. Dois dedos movem e ampliam.
window.Rascunho = (() => {
  const PRE = "aprender-rascunho:", LIMITE = 1.5e6, CORES = ["--ink", "--ac", "--no"], NOMES = ["Preto", "Azul", "Vermelho"];
  // Uma chave por questão. O começo do texto é a data, para saber qual é o mais antigo sem ler tudo.
  const ler = (id) => { try { const l = JSON.parse(localStorage.getItem(PRE + id).slice(14)); return Array.isArray(l) ? l.filter((t) => Array.isArray(t?.p) && t.p.length) : []; } catch { return []; } };
  const todos = () => Object.keys(localStorage).filter((k) => k.startsWith(PRE)).map((k) => [k, localStorage.getItem(k)]).sort((a, b) => a[1] < b[1] ? 1 : -1); // mais novos primeiro
  // Abre espaço apagando os mais antigos. Progresso vale mais que rascunho.
  function liberar(fica = 0) { try { const l = todos().slice(fica); l.forEach(([k]) => localStorage.removeItem(k)); return l.length > 0; } catch { return false; } }
  function guardar(id, tracos, max) {
    try { localStorage.removeItem(PRE + id); } catch { return false; } if (!tracos.length || max <= 0) return true;
    const texto = String(Date.now()).padStart(14, "0") + JSON.stringify(tracos);
    let soma = texto.length, fica = 0; for (const [, v] of todos()) { soma += v.length; if (soma > LIMITE || fica >= max - 1) break; fica++; } liberar(fica);
    for (; ;) { try { localStorage.setItem(PRE + id, texto); return true; } catch { if (!fica) return false; fica = Math.floor(fica / 2); liberar(fica); } }
  }
  const perto = (p, a, b, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = dx * dx + dy * dy, u = d ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d)) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy) <= r; };
  let aberto = null;
  function fechar() { aberto?.(); }
  function abrir(o) {
    fechar();
    let tracos = ler(o.id), feitos = [], refazer = [], ferr = "caneta", cor = 0, z = 1, ox = 0, oy = 0, viuCaneta = false;
    const b = (n) => { const x = document.createElement("button"); x.type = "button"; x.setAttribute("aria-label", n); x.title = n; return x; };
    const cx = document.createElement("section"), alca = b("Ajustar altura do rascunho"), fer = document.createElement("div"), tela = document.createElement("canvas"), c = tela.getContext("2d");
    cx.className = "rascunho"; cx.setAttribute("aria-label", "Rascunho"); alca.className = "alca"; fer.className = "rfer"; tela.setAttribute("role", "img"); tela.setAttribute("aria-label", "Folha para escrever e desenhar");
    const bt = (nome, ic, f) => { const x = b(nome); if (ic) x.append(o.icone(ic)); x.onclick = f; fer.append(x); return x; };
    const cores = CORES.map((k, i) => { const x = bt("Caneta: " + NOMES[i], null, () => { ferr = "caneta"; cor = i; marcar(); }); x.className = "cor"; x.style.setProperty("--k", `var(${k})`); return x; });
    const bor = bt("Borracha", "borracha", () => { ferr = ferr === "borracha" ? "caneta" : "borracha"; marcar(); });
    const des = bt("Desfazer", "desfazer", () => { const p = feitos.pop(); if (!p) return; refazer.push(tracos); tracos = p; mudou(); });
    const ref = bt("Refazer", "refazer", () => { const p = refazer.pop(); if (!p) return; feitos.push(tracos); tracos = p; mudou(); });
    const lim = bt("Apagar tudo", "lixeira", () => { if (!tracos.length) return; registrar(); tracos = []; mudou(); o.avisar?.("Folha limpa. Desfazer traz de volta."); });
    bt("Fechar rascunho", "fechar", () => fechar());
    const volta = b("Voltar ao início da folha"); volta.className = "volta"; volta.textContent = "Voltar ao início"; volta.onclick = () => { ox = oy = 0; z = 1; desenhar(); };
    const marcar = () => { cores.forEach((x, i) => x.setAttribute("aria-pressed", String(ferr === "caneta" && cor === i))); bor.setAttribute("aria-pressed", String(ferr === "borracha")); des.disabled = !feitos.length; ref.disabled = !refazer.length; lim.disabled = !tracos.length; };
    // Cada passo guarda a lista de traços (só referências), então desfazer custa pouco.
    const registrar = () => { feitos.push(tracos); if (feitos.length > 200) feitos.shift(); refazer = []; };
    let tG; const mudou = () => { desenhar(); marcar(); clearTimeout(tG); tG = setTimeout(() => guardar(o.id, tracos, o.guardar), 600); };
    // ---- Desenho
    let larg = 0, alt = 0, est;
    const lerCores = () => { const g = getComputedStyle(cx), s = document.createElement("i"); cx.append(s); const de = (v) => { s.style.color = `var(${v})`; return getComputedStyle(s).color; }; est = { cores: CORES.map(de), linha: de("--ln") }; s.remove(); };
    function traco(t, de = 0) {
      const p = t.p, n = p.length; c.strokeStyle = c.fillStyle = est.cores[t.c] || est.cores[0]; c.lineCap = c.lineJoin = "round";
      if (n === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], t.g * p[0][2] / 2, 0, 7); c.fill(); return; }
      for (let i = Math.max(1, de); i < n; i++) { // curva pelos pontos médios, com a grossura da pressão
        const a = p[i - 2] || p[i - 1], m = p[i - 1], f = p[i]; c.lineWidth = t.g * (m[2] + f[2]) / 2; c.beginPath();
        c.moveTo((a[0] + m[0]) / 2, (a[1] + m[1]) / 2); c.quadraticCurveTo(m[0], m[1], (m[0] + f[0]) / 2, (m[1] + f[1]) / 2); if (i === n - 1) c.lineTo(f[0], f[1]); c.stroke();
      }
    }
    const vista = () => { const d = devicePixelRatio || 1; c.setTransform(d * z, 0, 0, d * z, -ox * d * z, -oy * d * z); };
    function desenhar() {
      const d = devicePixelRatio || 1; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, larg, alt);
      if (o.papel !== "liso") {
        const e = 24 * z; c.strokeStyle = est.linha; c.lineWidth = 1; c.beginPath();
        for (let y = -((oy * z) % e + e) % e; y < alt; y += e) { c.moveTo(0, y); c.lineTo(larg, y); }
        if (o.papel === "quadriculado") for (let x = -((ox * z) % e + e) % e; x < larg; x += e) { c.moveTo(x, 0); c.lineTo(x, alt); }
        c.stroke();
      }
      vista(); for (const t of tracos) traco(t); if (atual) traco(atual); volta.hidden = Math.abs(ox) < 4 && Math.abs(oy) < 4 && Math.abs(z - 1) < 0.02;
    }
    const medir = () => { const r = tela.getBoundingClientRect(), d = devicePixelRatio || 1; larg = r.width; alt = r.height; if (tela.width !== Math.round(larg * d)) tela.width = Math.round(larg * d); if (tela.height !== Math.round(alt * d)) tela.height = Math.round(alt * d); lerCores(); desenhar(); };
    // ---- Toque
    const dedos = new Map(); let atual = null, apagando = false, gesto = null, dono = null; // dono: { id, tipo, apaga } de quem está escrevendo
    const pos = (e) => { const r = tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const ponto = (e) => { const [x, y] = pos(e); return [+(x / z + ox).toFixed(1), +(y / z + oy).toFixed(1), e.pointerType === "pen" && e.pressure ? +(0.5 + e.pressure).toFixed(2) : 1]; };
    const apagar = (e) => { const p = ponto(e), r = 12 / z, fica = tracos.filter((t) => !t.p.some((q, i) => perto(p, t.p[i - 1] || q, q, r + t.g / 2))); if (fica.length !== tracos.length) { if (!apagando) { registrar(); apagando = true; } tracos = fica; mudou(); } };
    const medirGesto = () => { const [a, d] = [...dedos.values()]; return { x: (a[0] + d[0]) / 2, y: (a[1] + d[1]) / 2, d: Math.hypot(a[0] - d[0], a[1] - d[1]) || 1 }; };
    tela.onpointerdown = (e) => {
      if (e.button > 0 && e.pointerType === "mouse") return; e.preventDefault(); try { tela.setPointerCapture(e.pointerId); } catch {}
      if (dono?.tipo === "pen" && e.pointerId !== dono.id) return; // palma apoiada enquanto a caneta trabalha
      if (e.pointerType === "pen") { viuCaneta = true; dedos.clear(); gesto = null; atual = null; }
      else if (e.pointerType === "touch") {
        dedos.set(e.pointerId, pos(e));
        if (dedos.size === 2) { atual = null; apagando = false; dono = null; const g = medirGesto(); gesto = { ...g, z, px: g.x / z + ox, py: g.y / z + oy }; desenhar(); return; }
        if (dedos.size > 2) return;
        if (o.soCaneta || viuCaneta) { const [x, y] = pos(e); gesto = { um: true, px: x / z + ox, py: y / z + oy }; return; }
      }
      dono = { id: e.pointerId, tipo: e.pointerType, apaga: ferr === "borracha" || e.buttons === 32 }; apagando = false;
      if (dono.apaga) return apagar(e);
      atual = { c: cor, g: o.grossura, p: [ponto(e)] }; vista(); traco(atual);
    };
    tela.onpointermove = (e) => {
      if (e.pointerType === "touch" && dedos.has(e.pointerId)) dedos.set(e.pointerId, pos(e));
      if (gesto) {
        if (gesto.um) { const [x, y] = pos(e); ox = gesto.px - x / z; oy = gesto.py - y / z; }
        else if (dedos.size === 2) { const g = medirGesto(); z = Math.max(0.4, Math.min(4, gesto.z * g.d / gesto.d)); ox = gesto.px - g.x / z; oy = gesto.py - g.y / z; }
        return desenhar();
      }
      if (dono?.id !== e.pointerId) return;
      if (dono.apaga) return apagar(e);
      if (!atual) return;
      const de = atual.p.length;
      for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = ponto(x), u = atual.p.at(-1); if (Math.hypot(p[0] - u[0], p[1] - u[1]) * z >= 1.2) atual.p.push(p); }
      if (atual.p.length > de) { vista(); traco(atual, de); }
    };
    const soltar = (e) => {
      if (e.pointerType === "touch") { dedos.delete(e.pointerId); if (gesto) { if (!dedos.size) gesto = null; return; } }
      if (dono?.id !== e.pointerId) return;
      if (atual && e.type !== "pointercancel") { registrar(); tracos = [...tracos, atual]; atual = null; mudou(); } else if (atual) { atual = null; desenhar(); }
      dono = null; apagando = false; marcar();
    };
    tela.onpointerup = tela.onpointercancel = soltar;
    tela.onwheel = (e) => { e.preventDefault(); if (e.ctrlKey) { const [x, y] = pos(e), nz = Math.max(0.4, Math.min(4, z * Math.exp(-e.deltaY / 200))); ox += x / z - x / nz; oy += y / z - y / nz; z = nz; } else { ox += e.deltaX / z; oy += e.deltaY / z; } desenhar(); };
    // ---- Altura da folha
    const altura = (p) => { p = Math.max(25, Math.min(88, p)); document.documentElement.style.setProperty("--ra", Math.max(25, Math.min(p, 100 - 26000 / innerHeight)) + "dvh"); alca.dataset.p = p; };
    alca.onpointerdown = (e) => { alca.setPointerCapture(e.pointerId); alca.onpointermove = (m) => altura((innerHeight - m.clientY) / innerHeight * 100); };
    alca.onpointerup = alca.onpointercancel = () => { alca.onpointermove = null; };
    alca.onkeydown = (e) => { const d = { ArrowUp: 5, ArrowDown: -5 }[e.key]; if (d) { e.preventDefault(); altura(+alca.dataset.p + d); } };
    const tecla = (e) => { if (e.key === "Escape") fechar(); else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); (e.shiftKey ? ref : des).click(); } };
    cx.append(alca, fer, tela, volta); altura(o.altura); document.body.append(cx); document.body.classList.add("rab");
    const girou = () => { altura(+alca.dataset.p); o.aoGirar?.(); }; addEventListener("resize", girou); const ro = new ResizeObserver(medir); ro.observe(tela); addEventListener("keydown", tecla); medir(); marcar();
    const guardarJa = () => { clearTimeout(tG); return guardar(o.id, tracos, o.guardar); }; addEventListener("pagehide", guardarJa);
    aberto = () => { aberto = null; if (!guardarJa()) o.avisar?.("Sem espaço no aparelho para guardar o rascunho."); ro.disconnect(); removeEventListener("keydown", tecla); removeEventListener("resize", girou); removeEventListener("pagehide", guardarJa); cx.remove(); document.body.classList.remove("rab"); o.aoFechar?.(+alca.dataset.p); };
  }
  return { abrir, fechar, liberar, tem: (id) => { try { return !!localStorage.getItem(PRE + id); } catch { return false; } }, get aberto() { return !!aberto; } };
})();
