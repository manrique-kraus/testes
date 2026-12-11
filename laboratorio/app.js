/* Laboratório de clustering · BatteryLife
   Site estático: lê dados/*.json e resultados/*.json gerados pelo notebook (Blocos 20–25).
   A chave canônica de um experimento é calculada aqui exatamente como em normalizar()/chave() do Bloco 18. */
'use strict';

const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const SIMBOLOS3D = ['circle', 'square', 'diamond', 'cross', 'circle-open', 'square-open', 'diamond-open'];
const SIMBOLOS2D = ['circle', 'square', 'diamond', 'triangle-up', 'cross', 'star', 'hexagon'];
const NOMES_MET = {'Silhouette': 'Silhueta', 'Davies-Bouldin': 'Davies-Bouldin', 'Calinski-Harabasz': 'Calinski-Harabasz',
                   'Dunn': 'Dunn', 'Xie-Beni': 'Xie-Beni', 'DBCV': 'DBCV', 'SSE': 'SSE'};
const ROT_SEL_N = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
const ROT_ESTRAT = {frequencia: 'Votação por frequência', media: 'Média dos rankings', soma: 'Soma dos rankings', borda: 'Borda Count',
                    ponderada: 'Média ponderada', estabilidade: 'Ponderada pela estabilidade', datasets: 'Consenso entre datasets'};
const ROT_PCA = {nenhum: 'só visualização', antes_sel: 'antes da seleção', depois_sel: 'depois da seleção', e1: 'só no estágio 1', e2: 'só no estágio 2'};
const ROT_E1 = {dbscan: 'DBSCAN', optics: 'OPTICS', hdbscan: 'HDBSCAN', nenhum: 'sem estágio 1'};
const ROT_K = {e1: 'do estágio 1', k_dbscan: 'mesmo K do DBSCAN', silhueta: 'pela silhueta', cotovelo: 'pelo cotovelo'};

const S = {                       // estado
  cat: null, indice: [], porChave: new Map(), exps: new Map(), celulas: null, auditoria: null, ablacao: null, estab: null,
  modo2: false, atual: null, ref: null, alg: 'K-means', espaco: 'metricas', estagioGraf: 'e2', dim: '2d',
};

/* ---------------- utilidades ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function fmt(v, met) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  if (typeof v !== 'number') return esc(v);
  if (Number.isInteger(v) && met !== 'Calinski-Harabasz') return String(v);
  if (met === 'Calinski-Harabasz') return v.toFixed(1);
  if (Math.abs(v) >= 1000) return v.toFixed(0);
  if (Math.abs(v) >= 100) return v.toFixed(1);
  return v.toFixed(3);
}
const pct = (v) => (v === null || v === undefined) ? '–' : (100 * v).toFixed(1) + '%';
const seg = (v) => (v === null || v === undefined) ? '–' : (v < 1 ? (1000 * v).toFixed(0) + ' ms' : v < 120 ? v.toFixed(1) + ' s' : (v / 60).toFixed(1) + ' min');
const menorMelhor = (m) => S.cat.menor_melhor.includes(m);
const rotCampo = (f) => (S.cat.campos[f] || {}).label || f;
const rotMetodo = (m) => (S.cat.metodos[m] || {}).nome || m;
const uniq = (a) => Array.from(new Set(a));
function el(tag, attrs = {}, html = '') { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; }
async function lerJSON(url, opcional = false) {
  try { const r = await fetch(url, {cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); return await r.json(); }
  catch (e) { if (opcional) return null; throw e; }
}
function baixar(nome, conteudo, tipo) {
  const a = el('a', {href: URL.createObjectURL(new Blob([conteudo], {type: tipo})), download: nome});
  document.body.appendChild(a); a.click(); a.remove();
}
function dica(alvo, texto) {
  alvo.addEventListener('mouseenter', (ev) => { const d = $('#dica-flutuante'); d.textContent = texto; d.hidden = false; mover(ev); });
  alvo.addEventListener('mousemove', mover);
  alvo.addEventListener('mouseleave', () => { $('#dica-flutuante').hidden = true; });
  function mover(ev) { const d = $('#dica-flutuante'); d.style.left = (ev.clientX + 12) + 'px'; d.style.top = (ev.clientY + 12) + 'px'; }
}
const LAYOUT = (extra = {}) => Object.assign({
  font: {family: getComputedStyle(document.body).fontFamily, size: 12, color: '#1c1d21'},
  margin: {l: 52, r: 16, t: 28, b: 44}, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
  xaxis: {gridcolor: '#eceef1', zerolinecolor: '#d7d9de', linecolor: '#cfd1d7'},
  yaxis: {gridcolor: '#eceef1', zerolinecolor: '#d7d9de', linecolor: '#cfd1d7'},
  legend: {orientation: 'h', y: -0.18}, hoverlabel: {bgcolor: '#1c1d21', font: {color: '#fff'}},
}, extra);
const CONF = {displaylogo: false, responsive: true, modeBarButtonsToRemove: ['lasso2d', 'select2d']};
function plot(div, dados, layout) { if (window.Plotly) Plotly.react(div, dados, LAYOUT(layout), CONF); else div.innerHTML = '<p class="nota">Gráfico indisponível (Plotly não carregou).</p>'; }
const letra = (k) => k < 26 ? String.fromCharCode(65 + k) : 'Z' + (k - 25);
const corCluster = (k) => CORES[k % CORES.length];

/* ---------------- chave canônica (igual ao Bloco 18) ---------------- */
function ordenarProfundo(v) {
  if (Array.isArray(v)) return v.map(ordenarProfundo);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach((k) => { o[k] = ordenarProfundo(v[k]); }); return o; }
  return v;
}
function normalizar(cfg) {
  const P = S.cat.padrao, c = Object.assign({}, JSON.parse(JSON.stringify(P)), JSON.parse(JSON.stringify(cfg)));
  delete c.algs;
  const ordDs = (d) => { const i = S.cat.datasets.indexOf(d); return i < 0 ? 99 : i; };
  const ordF = (f) => { const i = S.cat.ordem_campos.indexOf(f); return i < 0 ? 999 : i; };
  c.ds = uniq(c.ds).sort((a, b) => ordDs(a) - ordDs(b));
  if (c.conj === 'manual') c.feats = uniq(c.feats).sort((a, b) => ordF(a) - ordF(b)); else delete c.feats;
  if (c.sel === 'manual') c.sel = 'nenhuma';
  if (c.sel === 'nenhuma') c.n = 0;
  if (c.sel === 'ens_ns' || c.sel === 'ens_sup') c.ens_metodos = uniq((c.ens_metodos && c.ens_metodos.length) ? c.ens_metodos : S.cat.ens_padrao[c.sel]).sort();
  else { delete c.ens_metodos; delete c.ens_estrat; }
  const sd = uniq(c.sel_ds || []).sort((a, b) => ordDs(a) - ordDs(b));
  if (!sd.length || JSON.stringify(sd) === JSON.stringify(c.ds) || c.sel === 'nenhuma') delete c.sel_ds; else c.sel_ds = sd;
  if (c.corr === 'nenhuma') { delete c.lim; delete c.pos; delete c.crit; } else c.lim = parseInt(c.lim, 10);
  if (c.pca === 'nenhum') delete c.pca_comp;
  if (c.e1 !== 'nenhum' && !String(c.k).startsWith('m')) c.k = 'e1';
  if (c.e1 === 'nenhum' && c.k === 'e1') c.k = 'k_dbscan';
  const usa = c.e1 === 'dbscan' || (c.e1 === 'nenhum' && c.k === 'k_dbscan');
  if (c.e1 === 'nenhum' && c.k !== 'k_dbscan') { delete c.minpts; delete c.eps; delete c.cot; }
  else if (!usa) { delete c.eps; delete c.cot; }
  else if (c.eps !== 'auto') delete c.cot;
  if ('minpts' in c) c.minpts = String(c.minpts);
  if ('eps' in c) c.eps = String(c.eps);
  c.n = parseInt(c.n, 10); c.sementes = parseInt(c.sementes, 10);
  return c;
}
const chave = (cfg) => JSON.stringify(ordenarProfundo(normalizar(cfg)));

/* ---------------- carga ---------------- */
async function iniciar() {
  try {
    S.cat = await lerJSON('dados/catalogo.json');
  } catch (e) {
    $('#resultados').innerHTML = '<div class="vazio"><strong>Dados do laboratório não encontrados.</strong>Rode o Bloco 25 do notebook para gerar dados/catalogo.json.</div>';
    return;
  }
  const idx = await lerJSON('resultados/indice.json', true);
  S.indice = (idx && idx.experimentos) || [];
  S.indice.forEach((e) => S.porChave.set(e.chave, e));
  [S.auditoria, S.ablacao, S.estab] = await Promise.all([lerJSON('dados/auditoria.json', true), lerJSON('resultados/ablacao.json', true),
                                                          lerJSON('resultados/estabilidade.json', true)]);
  const st = await lerJSON('api/status', true);
  S.modo2 = !!(st && st.ok);
  $('#modo').textContent = (S.modo2 ? 'Colab ativo · execução sob demanda' : 'Resultados pré-calculados') + ` · ${S.indice.length} experimentos`;
  S.conf = await lerJSON('resultados/conferencia.json', true);
  montarPainel();
  $$('#abas button').forEach((b) => b.addEventListener('click', () => trocarAba(b.dataset.aba)));
  let h = {};
  try { h = JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}'); } catch (e) { h = {}; }
  if (h.t && testeDe(h.t)) { escolherTeste(h.t, h.sel, h.corr, h.pca); if (h.m && E.teste.familia === 'cand') E.metodo = h.m; }
  else escolherTeste(S.cat.testes[0].id);
  atualizar();
}
function trocarAba(aba) {
  $$('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
  $$('.aba').forEach((s) => { s.hidden = s.id !== 'aba-' + aba; });
  const f = {comparar: abaComparar, ablacao: abaAblacao, estabilidade: abaEstabilidade, custo: abaCusto, dados: abaDados, metodos: abaMetodos}[aba];
  if (f) f();
  window.dispatchEvent(new Event('resize'));
}

/* ---------------- painel ---------------- */
function opcoes(sel, lista) { sel.innerHTML = lista.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); }
// ---------------- testes já feitos (rodada RH) ----------------
// Cada teste abre como foi publicado. Os interruptores trocam uma etapa de cada vez; todas as combinações
// foram calculadas de verdade no notebook (nada estimado).
const E = {teste: null, sel: true, metodo: null, corr: 'nenhuma', pca: false};   // estado do painel
const testeDe = (id) => S.cat.testes.find((t) => t.id === id);
function cfgTeste(t, sel, corr, pca) {
  // igual a cfg_teste() do Bloco 18
  const c = {ds: [...t.ds], e1: 'dbscan', minpts: t.minpts, eps: 'auto', cot: 'corda', k: 'e1'};
  if (t.familia === 'cand') { if (sel === 'nenhuma') c.conj = 'base3'; else Object.assign(c, {conj: 'cand16', sel, n: 3}); }
  else if (t.familia === 'tab01') Object.assign(c, {conj: 'manual', feats: [...S.cat.tab01]});
  else c.conj = 'tab23';
  if (corr !== 'nenhuma') Object.assign(c, {corr}, S.cat.corr_rh);
  if (pca) Object.assign(c, S.cat.pca_rh);
  return Object.assign(JSON.parse(JSON.stringify(S.cat.padrao)), c);
}
const selDoEstado = () => E.teste.familia !== 'cand' ? null : (E.sel ? E.metodo : 'nenhuma');
function estadoOriginal() { return E.sel === (E.teste.sel !== 'nenhuma') && (!E.sel || E.metodo === E.teste.sel) && E.corr === 'nenhuma' && !E.pca; }
function conferenciaDe(id) { return (S.conf || []).find((x) => x.teste === id); }
function marcaConf(id) {
  const c = conferenciaDe(id);
  if (!c || c.ok === null) return '<span class="conf nd" title="Ainda não executado">–</span>';
  return c.ok ? '<span class="conf ok" title="Estado original igual ao relatório publicado">✓ igual ao publicado</span>'
              : '<span class="conf dif" title="Estado original diferente do relatório publicado">✗ diferente</span>';
}
function montarPainel() {
  $('#ctl-algs').innerHTML = S.cat.algoritmos.map((a) => `<label><input type="checkbox" value="${a}" checked> ${a}</label>`).join('');
  const grupos = [...new Set(S.cat.testes.map((t) => t.grupo))];
  $('#lista-testes').innerHTML = grupos.map((g) => `<h3>${esc(g)}</h3><div class="grade-testes">` + S.cat.testes.filter((t) => t.grupo === g).map((t) => {
    const f = t.esperado.feats ? t.esperado.feats.join(', ') : (t.familia === 'tab01' ? 'todos os campos verdes no ciclo 100' : 'campos verdes no ciclo 100 + variação 10 → 100');
    return `<button class="cartao-teste" data-t="${t.id}"><span class="t">${esc(t.titulo)}</span><span class="f">${esc(f)}</span>
      <span class="n">K ${t.esperado.K} · ${t.esperado.est2} células no estágio 2 · ${t.esperado.ruido} de ruído</span>${marcaConf(t.id)}</button>`;
  }).join('') + '</div>').join('');
  $$('#lista-testes .cartao-teste').forEach((b) => b.addEventListener('click', () => { escolherTeste(b.dataset.t); $('#janela-testes').close(); atualizar(); }));
  $('#bt-teste').addEventListener('click', () => $('#janela-testes').showModal());
  $('#bt-fechar').addEventListener('click', () => $('#janela-testes').close());
  $('#janela-testes').addEventListener('click', (ev) => { if (ev.target.id === 'janela-testes') $('#janela-testes').close(); });
  $('#painel').addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id === 'on-sel') E.sel = t.checked;
    if (t.id === 'ctl-sel') {        // trocar o método = ir para o teste desse método no mesmo grupo
      const alvo = S.cat.testes.find((x) => x.grupo === E.teste.grupo && x.familia === 'cand' && x.sel === t.value);
      if (alvo) E.teste = alvo;
      E.metodo = t.value;
    }
    if (t.id === 'on-corr') E.corr = t.checked ? $('#ctl-corr').value : 'nenhuma';
    if (t.id === 'ctl-corr' && E.corr !== 'nenhuma') E.corr = t.value;
    if (t.id === 'on-pca') E.pca = t.checked;
    atualizar();
  });
}
function escolherTeste(id, sel, corr, pca) {
  const t = testeDe(id) || S.cat.testes[0];
  E.teste = t;
  E.metodo = t.sel !== 'nenhuma' ? t.sel : (S.cat.metodos_rh[t.grupo] || [])[0];
  E.sel = sel ?? (t.sel !== 'nenhuma');
  E.corr = corr ?? 'nenhuma';
  E.pca = pca ?? false;
}
function lerCfg() { return cfgTeste(E.teste, selDoEstado(), E.corr, E.pca); }
function aplicarCfg(cfg) {
  // abre uma configuração já executada (ex.: "mais parecidas"), se ela for um estado de algum teste
  const k = chave(cfg);
  for (const t of S.cat.testes) {
    const sels = t.familia === 'cand' ? ['nenhuma', ...(S.cat.metodos_rh[t.grupo] || [])] : [null];
    for (const s of sels) for (const c of ['nenhuma', 'spearman', 'pearson']) for (const p of [false, true]) {
      if (chave(cfgTeste(t, s, c, p)) === k) {
        const alvo = s && s !== 'nenhuma' ? S.cat.testes.find((x) => x.grupo === t.grupo && x.sel === s) : t;
        escolherTeste(alvo.id, s === null ? undefined : s !== 'nenhuma', c, p);
        return true;
      }
    }
  }
  return false;
}
function visibilidade() {
  const t = E.teste;
  $('#nome-teste').textContent = t.titulo;
  $('#grupo-teste').textContent = t.grupo;
  $('#info-teste').innerHTML = `${estadoOriginal() ? 'Estado original do teste' : 'Variação do teste'} · <a href="${esc(t.url)}" target="_blank" rel="noopener">relatório publicado</a>`;
  const cand = t.familia === 'cand';
  $('#on-sel').disabled = !cand;
  $('#on-sel').checked = cand && E.sel;
  const ms = S.cat.metodos_rh[t.grupo] || [];
  opcoes($('#ctl-sel'), ms.map((m) => [m, (S.cat.metodos[m] || {}).nome || m]));
  $('#ctl-sel').value = E.metodo;
  $('#op-sel').hidden = !(cand && E.sel);
  $('#estado-sel').textContent = !cand ? 'Este teste usa todos os campos da tabela: não teve seleção.'
    : E.sel ? 'Escolhe 3 das 16 candidatas (valor no ciclo 100 e variação 10 → 100).'
    : 'Desligada: usa tensão, capacidade e corrente (o conjunto original).';
  $('#on-corr').checked = E.corr !== 'nenhuma';
  if (E.corr !== 'nenhuma') $('#ctl-corr').value = E.corr;
  $('#op-corr').hidden = E.corr === 'nenhuma';
  $('#estado-corr').textContent = E.corr === 'nenhuma' ? 'Desligada: nenhum campo é removido.'
    : '|r| > 0,90, depois da seleção. Do par redundante fica o melhor colocado no ranking.';
  $('#on-pca').checked = E.pca;
  $('#estado-pca').textContent = E.pca ? 'Componentes até 90% da variância, calculados depois da seleção.' : 'Desligado: agrupa nas características originais.';
  $('#info-fixo').textContent = `DBSCAN com MinPts ${t.minpts} e Eps automático (cotovelo da curva k-distância); K = nº de clusters do DBSCAN; 5 algoritmos com a mesma grade de hiperparâmetros; ${t.esperado.aptas} células aptas (${t.ds.length > 1 ? t.ds.length + ' datasets' : t.ds[0]}).`;
}
async function atualizar() {
  visibilidade();
  history.replaceState(null, '', '#' + encodeURIComponent(JSON.stringify({t: E.teste.id, sel: E.sel, m: E.metodo, corr: E.corr, pca: E.pca})));
  // referência automática: o estado original do teste, para mostrar se a variação melhora ou piora
  S.ref = null;
  if (!estadoOriginal()) {
    const e0 = S.porChave.get(chave(cfgTeste(E.teste, E.teste.familia === 'cand' ? E.teste.sel : null, 'nenhuma', false)));
    if (e0) { try { S.ref = await carregarExp(e0.id); } catch (err) { S.ref = null; } }
  }
  carregarAtual(lerCfg());
}

/* ---------------- experimento atual ---------------- */
async function carregarExp(id) {
  if (!S.exps.has(id)) S.exps.set(id, await lerJSON(`resultados/exp/${id}.json`));
  return S.exps.get(id);
}
let pedido = 0;
async function carregarAtual(cfg) {
  const meu = ++pedido;
  const k = chave(cfg);
  const faltas = [];
  if (!cfg.ds.length) faltas.push('Escolha pelo menos um dataset.');
  if (cfg.conj === 'manual' && !(cfg.feats || []).length) faltas.push('Escolha pelo menos uma característica.');
  if (cfg.e1 === 'nenhum' && cfg.k.startsWith('m') && !(parseInt(cfg.k.slice(1), 10) >= 2)) faltas.push('Informe K (≥ 2): sem o estágio 1, o número de clusters precisa vir de outro critério.');
  if (faltas.length) { S.atual = null; $('#resultados').innerHTML = `<div class="vazio"><strong>Configuração incompleta</strong>${faltas.map(esc).join('<br>')}</div>`; return; }
  const e = S.porChave.get(k);
  if (!e) { S.atual = null; mostrarNaoExecutado(cfg, k); return; }
  $('#resultados').innerHTML = '<p class="nota">Carregando…</p>';
  try {
    const r = await carregarExp(e.id);
    if (meu !== pedido) return;
    S.atual = r;
    renderizar();
  } catch (err) {
    $('#resultados').innerHTML = `<div class="erro">Não foi possível ler resultados/exp/${e.id}.json (${esc(err.message)}).</div>`;
  }
}
const ASPECTOS = [
  ['Datasets', (c) => c.ds.join(' + ')],
  ['Características', (c) => c.conj === 'manual' ? (c.feats || []).join(', ') : S.cat.conjuntos[c.conj].nome],
  ['Seleção', (c) => c.sel === 'nenhuma' ? 'desligada' : `${rotMetodo(c.sel)} (${c.n || 'todas'})` + (c.ens_estrat ? ` · ${ROT_ESTRAT[c.ens_estrat]}` : '') + (c.sel_ds ? ` · selecionada em ${c.sel_ds.join(' + ')}` : '')],
  ['Correlação', (c) => c.corr === 'nenhuma' ? 'desligada' : `${c.corr} ${(c.lim / 100).toFixed(2).replace('.', ',')} ${c.pos} da seleção · fica ${c.crit}`],
  ['PCA', (c) => c.pca === 'nenhum' ? 'desligado' : `${ROT_PCA[c.pca]} (${c.pca_comp.startsWith('v') ? c.pca_comp.slice(1) + '%' : c.pca_comp.slice(1) + ' comp.'})`],
  ['Representação', (c) => c.rep === 'mesma' ? 'mesma nos dois estágios' : 'estáticas → dinâmicas'],
  ['Primeiro estágio', (c) => c.e1 === 'nenhum' ? 'desligado' : `${ROT_E1[c.e1]}` + (c.minpts ? ` MinPts ${c.minpts}` : '') + (c.eps ? ` Eps ${c.eps === 'auto' ? 'automático' : c.eps}` : '') + (c.cot && c.cot !== 'corda' ? ` (${c.cot})` : '')],
  ['K', (c) => String(c.k).startsWith('m') ? c.k.slice(1) : ROT_K[c.k]],
  ['Execução', (c) => `grade ${c.grade} · ${c.sementes} sementes`],
];
function parecidas(cfg, max = 6) {
  const a = normalizar(cfg);
  const va = ASPECTOS.map(([, f]) => f(a));
  return S.indice.map((e) => {
    const b = normalizar(e.cfg), vb = ASPECTOS.map(([, f]) => f(b));
    const dif = ASPECTOS.map(([n], i) => va[i] === vb[i] ? null : `${n}: ${vb[i]}`).filter(Boolean);
    return {e, dif};
  }).filter((x) => x.dif.length).sort((x, y) => x.dif.length - y.dif.length || (y.e.status === 'ok') - (x.e.status === 'ok')).slice(0, max);
}
function mostrarNaoExecutado(cfg, k) {
  const r = $('#resultados');
  r.innerHTML = `<div class="vazio"><strong>Experimento ainda não executado.</strong>
    Nenhum resultado desta configuração foi calculado. Nada é estimado ou copiado de outra configuração.
    ${S.modo2 ? '<div style="margin-top:12px"><button class="primario" id="bt-executar">Executar agora no Colab</button></div>' :
    '<div class="nota" style="margin-top:8px">Esta combinação não está no plano rodado. Para calcular: coloque-a em EXTRAS (Bloco 18) ou abra o site pelo Colab (Bloco 25, Modo 2).</div>'}
    </div>${(() => { const P = parecidas(cfg); return P.length ? `<div class="parecidas"><h2>Já executadas, mais parecidas com esta</h2>
      <p class="nota">Cada linha mostra só o que é diferente da configuração do painel. Clique para abrir.</p>
      <table>${P.map((x) => `<tr class="clicavel" data-id="${x.e.id}"><td class="quebra">${x.dif.map(esc).join('<br>')}</td><td class="n">${x.e.status === 'ok' ? 'K ' + x.e.K : esc(x.e.status)}</td></tr>`).join('')}</table></div>` : ''; })()}
    <details><summary>Chave da configuração</summary><pre class="mono" style="white-space:pre-wrap">${esc(k)}</pre></details>`;
  $$('.parecidas tr.clicavel', r).forEach((tr) => tr.addEventListener('click', () => abrirCfg(S.indice.find((x) => x.id === tr.dataset.id).cfg)));
  const b = $('#bt-executar');
  if (b) b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'Executando… (pode levar alguns minutos)';
    try {
      const resp = await fetch('api/executar', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(cfg)});
      const j = await resp.json();
      if (!j.ok) throw new Error(j.erro);
      const idx = await lerJSON('resultados/indice.json');
      S.indice = idx.experimentos; S.porChave.clear(); S.indice.forEach((x) => S.porChave.set(x.chave, x));
      $('#modo').textContent = `Colab ativo · execução sob demanda · ${S.indice.length} experimentos`;
      carregarAtual(cfg);
    } catch (err) { b.disabled = false; b.textContent = 'Executar agora no Colab'; r.insertAdjacentHTML('beforeend', `<div class="erro">${esc(err.message)}</div>`); }
  });
}
function algsMarcados() { return $$('#ctl-algs input:checked').map((i) => i.value); }
function resumoCfg(c) {
  const p = [];
  p.push(c.ds.join(' + '));
  p.push(c.conj === 'manual' ? `${(c.feats || []).length} características escolhidas` : S.cat.conjuntos[c.conj].nome);
  if (c.sel !== 'nenhuma') p.push(`${rotMetodo(c.sel)} (${c.n || 'todas'})` + (c.ens_estrat ? ` · ${ROT_ESTRAT[c.ens_estrat]}` : '') + (c.sel_ds ? ` · selecionado em ${c.sel_ds.join(' + ')}` : ''));
  if (c.corr !== 'nenhuma') p.push(`${c.corr === 'ambos' ? 'Pearson e Spearman' : c.corr[0].toUpperCase() + c.corr.slice(1)} > ${(c.lim / 100).toFixed(2).replace('.', ',')} ${c.pos === 'antes' ? 'antes' : 'depois'} da seleção`);
  if (c.pca !== 'nenhum') p.push(`PCA ${ROT_PCA[c.pca]} (${c.pca_comp.startsWith('v') ? c.pca_comp.slice(1) + '%' : c.pca_comp.slice(1) + ' comp.'})`);
  if (c.rep !== 'mesma') p.push('estáticas → dinâmicas');
  p.push(ROT_E1[c.e1] + (c.e1 === 'dbscan' ? ` (MinPts ${c.minpts}, Eps ${c.eps === 'auto' ? 'automático' : c.eps})` : ''));
  p.push('K ' + (String(c.k).startsWith('m') ? '= ' + c.k.slice(1) : ROT_K[c.k]));
  return p.join(' · ');
}

/* ---------------- renderização do experimento ---------------- */
function renderizar() {
  const r = S.atual;
  if (!r) return;
  const R = $('#resultados');
  const c = r.cfg;
  let h = `<div class="cabecalho"><h1>Resultado</h1><span class="id">${r.id}</span>
      ${r.supervisionado ? '<span class="etiqueta sup" title="A vida útil foi usada para escolher as características">seleção supervisionada</span>' : ''}
      <span class="nota" style="margin:0">${esc((r.quando || '').replace('T', ' '))}</span>
      <span class="ctl" style="margin-left:auto"><button class="secundario" id="bt-csv">CSV</button> <button class="secundario" id="bt-json">JSON</button> <button class="secundario" id="bt-html">HTML</button></span></div>
      <div class="resumo-cfg">${esc(resumoCfg(c))}</div>`;
  if (r.status === 'erro') h += `<div class="erro"><b>Erro na execução:</b> ${esc(r.erro)}</div>`;
  if (r.status === 'degenerado') h += `<div class="alerta"><b>Configuração degenerada:</b> ${esc(r.motivo)}. Registrada como está, sem correção automática.</div>`;
  (r.avisos || []).forEach((a) => { h += `<div class="alerta">${esc(a)}</div>`; });
  h += bannerTeste(r) + blocoKpis(r) + (S.ref && S.ref.id !== r.id ? blocoReferencia(S.ref, r) : '');
  h += '<div id="sec-metricas"></div><div id="sec-gmet"></div><div id="sec-graficos"></div><div id="sec-corr"></div><div id="sec-caract"></div><div id="sec-pca"></div><div id="sec-ens"></div><div id="sec-custo"></div>';
  R.innerHTML = h;
  $('#bt-csv').onclick = () => exportarCSV(r); $('#bt-json').onclick = () => baixar(`experimento_${r.id}.json`, JSON.stringify(r, null, 1), 'application/json');
  $('#bt-html').onclick = () => exportarHTML(r);
  if ($('#sec-ref')) ligarSeletores($('#sec-ref'));
  // só aparece o que está ligado no painel
  if (r.status === 'ok') { secMetricas(r); secGrafMetricas(r); secGraficos(r); }
  if (c.corr !== 'nenhuma') secCorr(r);
  if (c.sel !== 'nenhuma') secCaract(r);
  if (c.pca !== 'nenhum') secPCA(r);
  if (r.status === 'ok' && $('#ctl-ens').checked) secEns(r);
  secCusto(r);
}
function blocoKpis(r) {
  const c = r.cfg, cel = r.celulas || {}, sel = r.selecao || {}, e = r.estagio1 || {}, P = r.pca;
  const kv = [
    ['K', r.K ?? '–', (r.k_info || {}).origem || ''],
    ['Células no estágio 2', r.n_estagio2 ?? '–', `${cel.n_aptas ?? '–'} aptas · ${r.n_ruido ?? 0} ruído`],
    ['Características usadas', sel.n_final ?? '–', `${sel.n_disponivel ?? '–'} disponíveis`],
  ];
  if (c.sel !== 'nenhuma') kv.push(['Seleção', sel.n_selecionado ?? '–', rotMetodo(c.sel)]);
  if (c.corr !== 'nenhuma') kv.push(['Removidas por correlação', (sel.corr_log || []).length, `${c.corr} · |r| > ${(c.lim / 100).toFixed(2).replace('.', ',')}`]);
  if (c.pca !== 'nenhum' && P) kv.push(['PCA', `${P.n} comp.`, `${pct((P.acum || [])[P.n - 1])} da variância · ${ROT_PCA[c.pca]}`]);
  if (c.e1 !== 'nenhum') kv.push([ROT_E1[c.e1] || 'Estágio 1', e.eps != null ? 'Eps ' + e.eps.toFixed(4) : '–', `MinPts ${e.minpts ?? '–'} · ${r.n_ruido ?? 0} ruído`]);
  kv.push(['Cobertura', pct(r.cobertura), 'das células aptas'], ['Tempo total', seg((r.tempos || {}).total), '']);
  return '<div class="kpis">' + kv.map(([n, v, d]) => `<div class="kpi"><div class="r">${n}</div><div class="v">${v}</div><div class="r">${esc(d)}</div></div>`).join('') + '</div>';
}
function delta(a, b, met) {
  if (a == null || b == null || typeof a !== 'number' || typeof b !== 'number') return ['–', '–', 'neutro'];
  const d = b - a;
  const p = a !== 0 ? 100 * d / Math.abs(a) : null;
  let cls = 'neutro';
  if (met && Math.abs(d) > 1e-12) cls = (menorMelhor(met) ? d < 0 : d > 0) ? 'mais' : 'menos';
  const s = (x, f) => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
  return [s(d, (x) => fmt(x, met)), p == null ? '–' : s(p, (x) => x.toFixed(1) + '%'), cls];
}
function bannerTeste(r) {
  const t = E.teste;
  if (!t) return '';
  if (estadoOriginal()) {
    const c = conferenciaDe(t.id);
    if (!c || c.ok === null) return `<div class="faixa">Estado original de <b>${esc(t.titulo)}</b> (${esc(t.grupo)}). Conferência com o relatório ainda não feita (Bloco 24).</div>`;
    if (c.ok) return `<div class="faixa ok">Estado original de <b>${esc(t.titulo)}</b> (${esc(t.grupo)}): igual ao <a href="${esc(t.url)}" target="_blank" rel="noopener">relatório publicado</a> em ${c.itens.map((x) => esc(x[0])).join(', ')}.</div>`;
    return `<div class="faixa dif">Estado original de <b>${esc(t.titulo)}</b> (${esc(t.grupo)}): diferente do <a href="${esc(t.url)}" target="_blank" rel="noopener">relatório publicado</a> em ` +
      c.itens.filter((x) => !x[3]).map((x) => `${esc(x[0])} (publicado ${esc(String(x[1]))}, agora ${esc(String(x[2]))})`).join('; ') + '.</div>';
  }
  const m = [];
  if (t.familia === 'cand') {
    if (!E.sel && t.sel !== 'nenhuma') m.push('seleção desligada: tensão, capacidade e corrente');
    else if (E.sel && t.sel === 'nenhuma') m.push(`seleção ligada: ${(S.cat.metodos[E.metodo] || {}).nome || E.metodo}`);
  }
  if (E.corr !== 'nenhuma') m.push(`+ correlação ${E.corr === 'spearman' ? 'Spearman' : 'Pearson'}`);
  if (E.pca) m.push('+ PCA');
  return `<div class="faixa">Variação de <b>${esc(t.titulo)}</b> (${esc(t.grupo)}): ${m.map(esc).join(' · ')}. Abaixo, a comparação com o estado original do teste.</div>`;
}
function blocoReferencia(ref, r) {
  const selA = seletorAlg(r, false);
  const a = S.alg;
  const ma = ((ref.algoritmos || {})[a] || {}), mb = ((r.algoritmos || {})[a] || {});
  const linhas = [
    ['K', ref.K, r.K, null], ['Células no estágio 2', ref.n_estagio2, r.n_estagio2, null], ['Ruído', ref.n_ruido, r.n_ruido, null],
    ['Cobertura', ref.cobertura, r.cobertura, null], ['Nº de características', (ref.selecao || {}).n_final, (r.selecao || {}).n_final, null],
    ['Tempo total (s)', (ref.tempos || {}).total, (r.tempos || {}).total, null],
  ];
  let h = `<div class="secao" id="sec-ref"><div class="secao-cab"><h2>Teste original × esta variação</h2><div class="ctl">${selA}</div></div>
    <div class="nota">Verde = melhora, vermelho = piora (respeitando a direção de cada métrica). Original: ${esc(resumoCfg(ref.cfg))}</div><div class="rola"><table><tr><th></th><th class="n">Original</th><th class="n">Variação</th><th class="n">Δ</th><th class="n">Δ%</th></tr>`;
  for (const [n, x, y] of linhas) { const [d, p] = delta(x, y, null); h += `<tr><td>${n}</td><td class="n">${fmt(x)}</td><td class="n">${fmt(y)}</td><td class="n">${d}</td><td class="n">${p}</td></tr>`; }
  for (const [esp, rot] of [['metricas', 'espaço do algoritmo'], ['metricas_comum', 'espaço comum']]) {
    for (const m of S.cat.internas) {
      const x = (ma[esp] || {})[m], y = (mb[esp] || {})[m];
      const [d, p, cls] = delta(x, y, m);
      h += `<tr><td>${NOMES_MET[m]} <span class="nota">(${rot})</span></td><td class="n">${fmt(x, m)}</td><td class="n">${fmt(y, m)}</td><td class="n ${cls}">${d}</td><td class="n ${cls}">${p}</td></tr>`;
    }
  }
  const fa = ((ref.selecao || {}).escolhidas || []).join(', '), fb = ((r.selecao || {}).escolhidas || []).join(', ');
  h += `<tr><td>Características</td><td class="quebra">${esc(fa)}</td><td class="quebra" colspan="3">${esc(fb)}</td></tr></table></div>`;
  const mesmas = ref.n_estagio2 === r.n_estagio2 && JSON.stringify(ref.cfg.ds) === JSON.stringify(r.cfg.ds) && ref.K === r.K;
  h += `<div class="nota">${mesmas ? 'Mesmo cenário, mesmo K e mesmo número de células.' : 'Atenção: cenário, K ou células diferentes — compare também a cobertura e o espaço comum antes de atribuir a diferença a uma etapa.'}</div></div>`;
  return h;
}
function cabSecao(id, titulo, ctl = '') { return `<div class="secao" id="${id}-in"><div class="secao-cab"><h2>${titulo}</h2>${ctl ? `<div class="ctl">${ctl}</div>` : ''}</div>`; }
function seletorAlg(r, extraEns = true) {
  const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  const ops = [...algs];
  if (extraEns && $('#ctl-ens').checked && rotulosEnsemble(r)) ops.push('Ensemble');
  if (!ops.includes(S.alg)) S.alg = ops.includes('K-means') ? 'K-means' : ops[0];
  return `<select class="sel-alg">${ops.map((a) => `<option ${a === S.alg ? 'selected' : ''}>${a}</option>`).join('')}</select>`;
}
function ligarSeletores(cont) {
  $$('.sel-alg', cont).forEach((s) => s.addEventListener('change', () => { S.alg = s.value; renderizar(); }));
}
function rotulosEnsemble(r) {
  const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  const todos = S.cat.algoritmos.filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  return algs.length >= 2 && JSON.stringify(algs) === JSON.stringify(todos);   // rótulos por célula só do consenso com todos
}
function secMetricas(r) {
  const algs = algsMarcados();
  const esp = S.espaco;
  const ctl = `<select id="sel-espaco"><option value="metricas">Espaço do algoritmo</option><option value="metricas_comum">Espaço físico comum</option>
    ${r.cfg.e1 === 'nenhum' && r.cfg.k === 'k_dbscan' ? '<option value="metricas_celulas_dbscan">Só células que o DBSCAN manteria</option>' : ''}</select>`;
  let h = cabSecao('sec-metricas', 'Métricas internas', ctl);
  const linhas = linhasMetricas(r);
  const vals = {};
  S.cat.internas.forEach((m) => { vals[m] = linhas.filter(([, x]) => x && x.ok && x[esp] && x[esp][m] != null).map(([, x]) => x[esp][m]); });
  const melhor = (m, v) => v != null && vals[m].length > 1 && v === (menorMelhor(m) ? Math.min(...vals[m]) : Math.max(...vals[m]));
  h += `<div class="rola"><table><tr><th>Algoritmo</th><th class="n">K pedido</th><th class="n">K produzido</th>${S.cat.internas.map((m) => `<th class="n">${NOMES_MET[m]} ${menorMelhor(m) ? '↓' : '↑'}</th>`).join('')}<th class="n">ARI entre sementes</th><th class="n">Tempo</th></tr>`;
  for (const [a, x] of linhas) {
    if (!x) { h += `<tr><td>${a}</td><td colspan="12" class="neutro">não executado nesta configuração</td></tr>`; continue; }
    if (!x.ok) { h += `<tr><td>${a}</td><td colspan="12" class="neutro">falhou: ${esc(x.motivo)}</td></tr>`; continue; }
    const mm = x[esp] || {};
    const na = esp === 'metricas' ? (x.na || {}) : esp === 'metricas_comum' ? (x.na_comum || {}) : {};
    h += `<tr><td>${esc(a)}</td><td class="n">${x.ens ? r.K : x.k_solicitado}</td><td class="n">${x.k_produzido}</td>`;
    for (const m of S.cat.internas) {
      const v = mm[m];
      const sem = x.sementes && x.sementes[m] && esp === 'metricas' && x.sementes[m].n > 1 ? ` title="média ${fmt(x.sementes[m].media, m)} ± ${fmt(x.sementes[m].dp, m)} em ${x.sementes[m].n} sementes"` : '';
      h += v == null ? `<td class="n"><span class="na" title="${esc(na[m] || (esp === 'metricas_celulas_dbscan' ? 'não calculado' : 'N/A'))}">N/A</span></td>`
                     : `<td class="n ${melhor(m, v) ? 'melhor' : ''}"${sem}>${fmt(v, m)}</td>`;
    }
    h += `<td class="n">${x.ens ? (x.diversidade_ari != null ? 'div. ' + fmt(x.diversidade_ari) : '–') : fmt(x.ari_sementes)}</td><td class="n">${seg(x.tempo)}</td></tr>`;
  }
  h += '</table></div><div class="nota">Verde em negrito = melhor da coluna. Passe o mouse num valor para ver média ± desvio entre sementes; em N/A, o motivo. Hiperparâmetros escolhidos pela maior silhueta (mesma regra dos testes anteriores).</div></div>';
  $('#sec-metricas').innerHTML = h;
  $('#sel-espaco').value = esp;
  $('#sel-espaco').addEventListener('change', (ev) => { S.espaco = ev.target.value; secMetricas(r); secGrafMetricas(r); });
}
function linhasMetricas(r) {
  const algs = algsMarcados();
  const linhas = algs.map((a) => [a, (r.algoritmos || {})[a]]);
  if ($('#ctl-ens').checked) {
    const comb = algs.filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok).join('+');
    if ((r.ensemble || {})[comb]) linhas.push([`Ensemble (${comb.replaceAll('+', ', ')})`, Object.assign({ok: true, ens: true}, r.ensemble[comb])]);
  }
  return linhas;
}
// mesmo gráfico dos notebooks anteriores: uma barra por algoritmo em cada métrica, valor em cima da barra
const CORES_ALG = {'SVC': '#FF9800', 'K-means': '#2196F3', 'GMM': '#4CAF50', 'FCM': '#9C27B0', 'SOM': '#E91E63'};
function secGrafMetricas(r) {
  const esp = S.espaco;
  const L = linhasMetricas(r).filter(([, x]) => x && x.ok);
  const M = S.cat.internas, nc = 4, nr = Math.ceil(M.length / nc);
  $('#sec-gmet').innerHTML = cabSecao('sec-gmet', 'Comparação das métricas') + `<div id="g-met" class="grafico" style="min-height:${nr * 300}px"></div></div>`;
  if (!L.length) { $('#g-met').innerHTML = '<p class="nota">Nenhum algoritmo marcado funcionou.</p>'; return; }
  const nomes = L.map(([a, x]) => x.ens ? 'Ensemble' : a);
  const tr = [], lay = {grid: {rows: nr, columns: nc, pattern: 'independent', xgap: 0.08, ygap: 0.28}, showlegend: false,
                        margin: {l: 44, r: 12, t: 46, b: 30}, annotations: [], height: nr * 300};
  M.forEach((m, i) => {
    const n = i ? i + 1 : '';
    const v = L.map(([, x]) => (x[esp] || {})[m]);
    const ok = v.filter((y) => y != null);
    tr.push({type: 'bar', x: nomes, y: v.map((y) => y ?? 0), xaxis: 'x' + n, yaxis: 'y' + n,
             marker: {color: L.map(([a, x]) => x.ens ? '#607D8B' : (CORES_ALG[a] || '#888')), line: {color: '#000', width: 1}},
             text: v.map((y) => y == null ? 'n/d' : (m === 'Calinski-Harabasz' || m === 'SSE' ? y.toFixed(1) : y.toFixed(3))),
             textposition: 'outside', cliponaxis: false, hovertemplate: '%{x}: %{text}<extra></extra>'});
    const lo = ok.length ? Math.min(...ok) : 0, hi = ok.length ? Math.max(...ok) : 1;
    const faixa = (m === 'Silhouette' || m === 'DBCV') ? [Math.min(0, lo - 0.1), 1] : [Math.min(0, lo * 1.18), (hi > 0 ? hi : 1) * 1.18];
    lay['yaxis' + n] = {range: faixa, gridcolor: '#e3e5e9', zeroline: true, zerolinecolor: '#000'};
    lay['xaxis' + n] = {tickfont: {size: 11}};
    lay.annotations.push({xref: `x${n} domain`, yref: `y${n} domain`, x: 0.5, y: 1.04, yanchor: 'bottom', showarrow: false,
                          text: `<b>${NOMES_MET[m]}</b><br>${menorMelhor(m) ? '↓ menor é melhor' : '↑ maior é melhor'}`, font: {size: 12}});
  });
  plot($('#g-met'), tr, lay);
}
function secGraficos(r) {
  if (r.cfg.e1 === 'nenhum') S.estagioGraf = 'e2';
  const e1 = S.estagioGraf === 'e1';
  const grade = S.dim === '2d' && !e1;          // 2D do estágio 2: todos os algoritmos lado a lado, como nos testes anteriores
  const ctl = (grade ? '' : seletorAlg(r)) + (r.cfg.e1 !== 'nenhum' ? `<select id="sel-est"><option value="e2">Estágio 2</option><option value="e1">Estágio 1</option></select>` : '') +
    `<select id="sel-dim"><option value="2d">2D</option><option value="3d">3D</option></select>`;
  let h = cabSecao('sec-graficos', 'Clusters', ctl);
  h += '<div id="g-clusters" class="grafico alto"></div>';
  h += `<div class="nota">Eixos = primeiras componentes de um PCA feito só para desenhar (cenário J); o clustering usa a representação do experimento. Variância mostrada: ${((r.var_visual || {})[S.estagioGraf] || []).slice(0, S.dim === '2d' ? 2 : 3).map((v) => pct(v)).join(' · ')}.${r.n_ruido ? ` <b>Ruído retirado pelo ${ROT_E1[r.cfg.e1] || 'estágio 1'}: ${r.n_ruido} células</b> (X preto; não entram no estágio 2).` : ''}${grade ? ' Mesma projeção e mesma escala em todos os painéis; a cor de um cluster não indica correspondência entre algoritmos.' : ''}</div></div>`;
  $('#sec-graficos').innerHTML = h;
  if ($('#sel-est')) { $('#sel-est').value = S.estagioGraf; $('#sel-est').onchange = (e) => { S.estagioGraf = e.target.value; secGraficos(r); }; }
  $('#sel-dim').value = S.dim;
  ligarSeletores($('#sec-graficos'));
  $('#sel-dim').onchange = (e) => { S.dim = e.target.value; secGraficos(r); };
  const pts = r.pontos || [];
  const pos = (p) => e1 ? p.p1 : p.p2;
  const marcador = (g, ruido, d3) => ({size: d3 ? 4 : 7, color: ruido ? '#000' : corCluster(g),
    symbol: ruido ? 'x' : (d3 ? SIMBOLOS3D : SIMBOLOS2D)[Math.floor(g / CORES.length) % 7],
    line: {width: d3 ? 0 : (ruido ? 0 : 0.5), color: '#000'}, opacity: ruido ? 0.55 : 1});
  const agrupar = (alg) => {
    const grupos = new Map();
    for (const p of pts) {
      const g = e1 ? (p.e1 < 0 ? -1 : p.e1) : (p.l ? (p.l[alg] ?? -2) : -1);
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(p);
    }
    return [...grupos.keys()].sort((a, b) => a - b).map((g) => [g, grupos.get(g)]);
  };
  const nomeG = (g) => g === -1 ? (e1 ? 'Ruído' : 'Ruído (fora do estágio 2)') : e1 ? `Grupo ${g + 1}` : `Cluster ${letra(g)}`;
  const txt = (L) => L.map((p) => `${p.id}<br>${p.ds} · vida ${p.vida}`);
  if (grade) {
    const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
    if ($('#ctl-ens').checked && rotulosEnsemble(r)) algs.push('Ensemble');
    const nc = Math.min(algs.length, 3), nl = Math.ceil(algs.length / nc), gx = 0.09, gy = 0.22 / nl, w = (1 - (nc - 1) * gx) / nc, hh = (1 - (nl - 1) * gy) / nl;
    const xs = pts.map((p) => pos(p)[0]), ys = pts.map((p) => pos(p)[1]);
    const faixa = (v) => { const lo = Math.min(...v), hi = Math.max(...v), m = 0.05 * (hi - lo || 1); return [lo - m, hi + m]; };
    const rx = faixa(xs), ry = faixa(ys);
    const tr = [], lay = {showlegend: true, legend: {orientation: 'v', x: 1.01, y: 1, yanchor: 'top'}, annotations: [],
                          margin: {l: 50, r: 10, t: 34, b: 50}, height: 360 * nl + 40};
    const vistos = new Set();
    algs.forEach((a, i) => {
      const lin = Math.floor(i / nc), col = i % nc, n = i ? i + 1 : '';
      const dx = [col * (w + gx), col * (w + gx) + w];
      const dy = [1 - lin * (hh + gy) - hh, 1 - lin * (hh + gy)];
      lay['xaxis' + n] = {domain: dx, range: rx, anchor: 'y' + n, gridcolor: '#eceef1', zeroline: false, title: {text: 'PC1', standoff: 4}};
      lay['yaxis' + n] = {domain: dy, range: ry, anchor: 'x' + n, gridcolor: '#eceef1', zeroline: false, title: {text: 'PC2', standoff: 2}};
      lay.annotations.push({text: `<b>${esc(a)}</b>`, xref: 'x' + n + ' domain', yref: 'y' + n + ' domain', x: 0.5, y: 1.02, yanchor: 'bottom', showarrow: false, font: {size: 13}});
      for (const [g, L] of agrupar(a)) {
        const nome = g === -1 ? `Ruído do ${ROT_E1[r.cfg.e1] || 'estágio 1'} (${L.length} células)` : nomeG(g);
        tr.push({type: 'scatter', mode: 'markers', name: nome, legendgroup: nome, showlegend: !vistos.has(nome), xaxis: 'x' + n, yaxis: 'y' + n,
                 x: L.map((p) => pos(p)[0]), y: L.map((p) => pos(p)[1]), marker: marcador(g, g === -1, false),
                 text: txt(L), hovertemplate: `${esc(a)} · ${nome}<br>%{text}<extra></extra>`});
        vistos.add(nome);
      }
    });
    $('#g-clusters').style.minHeight = lay.height + 'px';
    plot($('#g-clusters'), tr, lay);
    return;
  }
  const tr = [];
  const d3 = S.dim === '3d';
  for (const [g, L] of agrupar(S.alg)) {
    const nome = nomeG(g);
    if (d3) tr.push({type: 'scatter3d', mode: 'markers', name: `${nome} (${L.length})`, x: L.map((p) => pos(p)[0]), y: L.map((p) => pos(p)[1]), z: L.map((p) => pos(p)[2]), marker: marcador(g, g === -1, true), text: txt(L), hoverinfo: 'text'});
    else tr.push({type: 'scatter', mode: 'markers', name: `${nome} (${L.length})`, x: L.map((p) => pos(p)[0]), y: L.map((p) => pos(p)[1]), marker: marcador(g, g === -1, false), text: txt(L), hoverinfo: 'text'});
  }
  const lay = d3 ? {margin: {l: 0, r: 0, t: 28, b: 0}, scene: {xaxis: {title: 'PC1'}, yaxis: {title: 'PC2'}, zaxis: {title: 'PC3'}}, legend: {orientation: 'v', x: 1, y: 1}}
                 : {xaxis: {title: 'PC1', gridcolor: '#eceef1'}, yaxis: {title: 'PC2', gridcolor: '#eceef1'}, legend: {orientation: 'v', x: 1, y: 1}};
  lay.title = {text: e1 ? 'Estágio 1' : `Estágio 2 · ${S.alg}`, font: {size: 13}, x: 0};
  $('#g-clusters').style.minHeight = '';
  plot($('#g-clusters'), tr, lay);
}
function secCaract(r) {
  const s = r.selecao;
  if (!s) { $('#sec-caract').innerHTML = ''; return; }
  const R = (s.ranking || []).filter((x) => x.nota != null);
  let h = cabSecao('sec-caract', `Seleção de características · ${esc(rotMetodo(s.metodo))}`);
  h += `<p><b>Escolhidas (${s.escolhidas.length}):</b> ${s.escolhidas.map((f) => `<code title="${esc(rotCampo(f))}">${esc(f)}</code>`).join(', ')}</p>`;
  if (r.selecao_dev) h += `<div class="nota">Seleção feita em ${r.selecao_dev.datasets.join(' + ')} e aplicada a ${r.cfg.ds.join(' + ')}.</div>`;
  h += `<div id="g-sel" class="grafico" style="min-height:${Math.max(220, 22 * R.length + 60)}px"></div>
        <div class="nota">Barra = nota do método para cada característica (ordem do ranking). Azul = escolhida; cinza = não escolhida.</div>`;
  if (s.ensemble) {
    const E = s.ensemble;
    const cols = Object.keys(E.tabela[0] || {}).filter((k) => !['feature', 'votos', 'final'].includes(k));
    h += `<details><summary>Posição em cada método do ensemble (${ROT_ESTRAT[E.estrategia] || E.estrategia})</summary><div class="rola"><table><tr><th>Campo</th>${cols.map((m) => `<th class="n">${esc(m)}</th>`).join('')}<th class="n">Votos</th><th class="n">Final</th></tr>`;
    for (const x of E.tabela) h += `<tr><td><code>${x.feature}</code></td>${cols.map((m) => `<td class="n">${x[m]}</td>`).join('')}<td class="n">${x.votos}</td><td class="n">${x.final}</td></tr>`;
    h += '</table></div></details>';
  }
  $('#sec-caract').innerHTML = h + '</div>';
  if (!R.length) { $('#g-sel').innerHTML = '<p class="nota">O método não dá nota por característica.</p>'; return; }
  const esc2 = new Set(s.escolhidas);
  plot($('#g-sel'), [{type: 'bar', orientation: 'h', y: R.map((x) => x.feature), x: R.map((x) => x.nota),
    marker: {color: R.map((x) => esc2.has(x.feature) ? CORES[0] : '#c9ccd3')}, text: R.map((x) => fmt(x.nota)), textposition: 'outside', cliponaxis: false,
    hovertemplate: '%{y}: %{x:.4f}<extra></extra>'}], {yaxis: {autorange: 'reversed'}, xaxis: {title: 'nota'}, margin: {l: 120, r: 50, t: 10, b: 40}, showlegend: false});
}
function secCorr(r) {
  const M = r.corr_matrizes;
  if (!M || M.feats.length < 2) { $('#sec-corr').innerHTML = ''; return; }
  const c = r.cfg;
  const rem = ((r.selecao || {}).corr_log || []).map((x) => x.removida);
  $('#sec-corr').innerHTML = cabSecao('sec-corr', `Correlação entre características · limiar |r| > ${(c.lim / 100).toFixed(2).replace('.', ',')}`) +
    `<div class="duas"><div id="g-corr-p" class="grafico alto"></div><div id="g-corr-s" class="grafico alto"></div></div>
     <div class="nota">${rem.length ? `Removidas por redundância: <b>${rem.join(', ')}</b> (riscadas nos eixos). ` : 'Nenhum par passou do limiar: nada foi removido. '}Medida usada na remoção: ${c.corr === 'ambos' ? 'Pearson e Spearman' : c.corr}.</div></div>`;
  const rot = M.feats.map((f) => rem.includes(f) ? `<s>${f}</s>` : f);
  for (const [tipo, div, nome] of [['pearson', '#g-corr-p', 'Pearson'], ['spearman', '#g-corr-s', 'Spearman']]) {
    plot($(div), [{type: 'heatmap', z: M[tipo], x: rot, y: rot, zmin: -1, zmax: 1, colorscale: [[0, '#1b64be'], [0.5, '#efefef'], [1, '#c4302b']],
      text: M[tipo].map((l) => l.map((v) => v == null ? '' : v.toFixed(2))), texttemplate: M.feats.length <= 12 ? '%{text}' : '', textfont: {size: 10},
      hovertemplate: '%{y} × %{x}: %{z:.2f}<extra></extra>', colorbar: {thickness: 10}}],
      {title: {text: nome, font: {size: 13}, x: 0}, margin: {l: 110, r: 10, t: 30, b: 110}, yaxis: {autorange: 'reversed'}});
  }
}
function secPCA(r) {
  const P = r.pca;
  if (!P) { $('#sec-pca').innerHTML = ''; return; }
  $('#sec-pca').innerHTML = cabSecao('sec-pca', `PCA · ${P.n} de ${P.n_max} componentes (${P.comp})`) +
    `<div class="duas"><div id="g-scree" class="grafico"></div><div id="g-load" class="grafico"></div></div>
     <div class="nota">${P.escolhidos ? 'Componentes usados: ' + P.escolhidos.join(', ') + '. ' : ''}${P.fora_do_pca && P.fora_do_pca.length ? 'Fora do PCA (categóricos): ' + P.fora_do_pca.join(', ') + '.' : ''}</div></div>`;
  const n = P.var.length, xs = P.var.map((_, i) => 'PC' + (i + 1));
  plot($('#g-scree'), [{type: 'bar', x: xs, y: P.var, name: 'individual', marker: {color: CORES[0]}},
                        {type: 'scatter', mode: 'lines+markers', x: xs, y: P.acum, name: 'acumulada', line: {color: '#1c1d21', width: 2}, marker: {size: 6}}],
       {title: {text: 'Variância explicada', font: {size: 13}, x: 0}, yaxis: {tickformat: '.0%', range: [0, 1.02]}});
  const k = Math.min(P.loadings.pcs.length, Math.max(P.n, 2));
  plot($('#g-load'), [{type: 'heatmap', z: P.loadings.pcs.slice(0, k), x: P.loadings.colunas, y: xs.slice(0, k), zmid: 0,
    colorscale: [[0, '#1b64be'], [0.5, '#efefef'], [1, '#c4302b']], hovertemplate: '%{y} · %{x}: %{z:.3f}<extra></extra>', colorbar: {thickness: 10}}],
    {title: {text: 'Loadings (participação de cada campo)', font: {size: 13}, x: 0}, margin: {l: 50, r: 10, t: 30, b: 100}, yaxis: {autorange: 'reversed'}});
}
function secDist(r) {
  const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  $('#sec-dist').innerHTML = cabSecao('sec-dist', 'Células por cluster') + '<div id="g-dist" class="grafico"></div><div class="nota" id="nota-dist"></div></div>';
  const K = Math.max(...algs.map((a) => r.algoritmos[a].tamanhos.length), 0);
  const tr = [];
  for (let k = 0; k < K; k++) tr.push({type: 'bar', name: `Cluster ${letra(k)}`, x: algs, y: algs.map((a) => r.algoritmos[a].tamanhos[k] || 0), marker: {color: corCluster(k), line: {color: '#fff', width: 1}}});
  plot($('#g-dist'), tr, {barmode: 'stack', yaxis: {title: 'células'}, legend: {orientation: 'h', y: -0.2, traceorder: 'normal'}});
  const unit = algs.filter((a) => r.algoritmos[a].unitarios > 0).map((a) => `${a}: ${r.algoritmos[a].unitarios}`);
  $('#nota-dist').textContent = 'Clusters unitários: ' + (unit.length ? unit.join(' · ') : 'nenhum') + '. Cluster A = menor vida média (só o nome; a vida não entra no agrupamento).';
}
function secValid(r) {
  const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  let h = cabSecao('sec-valid', 'Validação física e da degradação', seletorAlg(r, false));
  h += '<div class="nota">Separada das métricas internas: não escolhe hiperparâmetros nem define vencedor. Agrupamento geometricamente bom não comprova, sozinho, segurança ou viabilidade para segunda vida.</div>';
  h += `<div class="rola"><table><tr><th>Algoritmo</th><th class="n">Kruskal-Wallis H</th><th class="n">p</th><th class="n">ε² vida</th><th class="n">CV vida (média)</th><th class="n">DP do SOH₁₀₀</th><th class="n">V de Cramér: dataset</th><th class="n">cátodo</th><th class="n">formato</th><th class="n">protocolo</th></tr>`;
  for (const a of algs) {
    const v = r.algoritmos[a].validacao;
    h += `<tr><td>${a}</td><td class="n">${fmt(v.kw_H)}</td><td class="n">${v.kw_p == null ? '–' : v.kw_p === 0 ? '< 1e-300' : v.kw_p < 1e-4 ? v.kw_p.toExponential(1) : v.kw_p.toFixed(4)}</td><td class="n">${fmt(v.eps2_vida)}</td><td class="n">${fmt(v.cv_vida)}</td><td class="n">${fmt(v.dp_soh100)}</td>
      <td class="n">${v.cramer_dataset == null ? '<span class="na" title="um dataset só">N/A</span>' : fmt(v.cramer_dataset)}</td><td class="n">${fmt(v.cramer_catodo)}</td><td class="n">${fmt(v.cramer_formato)}</td><td class="n">${fmt(v.cramer_protocolo)}</td></tr>`;
  }
  h += '</table></div>';
  const x = r.algoritmos[S.alg];
  if (x && x.validacao) {
    const v = x.validacao;
    if (v.alerta_dataset) h += `<div class="alerta">V de Cramér cluster × dataset = ${fmt(v.cramer_dataset)} em ${esc(S.alg)}: os clusters praticamente coincidem com as bases de dados. Não interpretar como estados de saúde diferentes.</div>`;
    h += '<div class="duas"><div id="g-vida" class="grafico"></div><div>';
    for (const [t, rot] of [['tab_dataset', 'Cluster × dataset'], ['tab_catodo', 'Cluster × cátodo'], ['tab_protocolo', 'Cluster × protocolo de carga (C)']]) {
      const T = v[t]; if (!T) continue;
      const cols = uniq(Object.values(T).flatMap((o) => Object.keys(o))).sort();
      h += `<h3>${rot}</h3><div class="rola"><table class="compacta"><tr><th>Cluster</th>${cols.map((c) => `<th class="n">${esc(c)}</th>`).join('')}</tr>${Object.entries(T).map(([k, o]) => `<tr><td>${letra(+k)}</td>${cols.map((c) => `<td class="n">${o[c] || ''}</td>`).join('')}</tr>`).join('')}</table></div>`;
    }
    h += '</div></div>';
  }
  $('#sec-valid').innerHTML = h + '</div>';
  ligarSeletores($('#sec-valid'));
  if (x && x.validacao) {
    const vp = x.validacao.vida_por_cluster;
    plot($('#g-vida'), vp.map((c) => ({type: 'box', name: `${letra(c.cluster)} (n=${c.n})`, x: [`${letra(c.cluster)} (n=${c.n})`], q1: [c.q1], median: [c.mediana], q3: [c.q3], lowerfence: [c.min], upperfence: [c.max],
      mean: [c.media], marker: {color: corCluster(c.cluster)}, line: {width: 1.5}, fillcolor: corCluster(c.cluster) + '33', boxpoints: false})),
      {title: {text: `Vida útil por cluster · ${S.alg}`, font: {size: 13}, x: 0}, yaxis: {title: 'ciclos até 80% de SOH'}, showlegend: false});
  }
}
async function secTraj(r) {
  $('#sec-traj').innerHTML = cabSecao('sec-traj', 'Trajetórias de degradação', seletorAlg(r)) + '<div id="g-traj" class="grafico alto"></div><div class="nota" id="nota-traj"></div></div>';
  ligarSeletores($('#sec-traj'));
  if (!S.celulas) { try { S.celulas = await lerJSON('dados/celulas.json'); } catch (e) { $('#nota-traj').textContent = 'dados/celulas.json não encontrado.'; return; } }
  const porId = new Map(S.celulas.map((c) => [c.id, c]));
  const grupos = new Map();
  let sem = 0;
  for (const p of r.pontos || []) {
    if (!p.l || p.l[S.alg] == null) continue;
    const c = porId.get(p.id);
    if (!c || !c.traj || !c.traj.length) { sem++; continue; }
    const g = p.l[S.alg];
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(c.traj);
  }
  const tr = [];
  for (const g of [...grupos.keys()].sort((a, b) => a - b)) {
    const L = grupos.get(g);
    const fim = Math.max(...L.map((t) => t[t.length - 1][0]));
    const grade = []; for (let x = 1; x <= fim; x += Math.max(1, Math.round(fim / 150))) grade.push(x);
    const med = [], q1 = [], q3 = [], xs = [];
    for (const x of grade) {
      const v = L.map((t) => interp(t, x)).filter((y) => y != null).sort((a, b) => a - b);
      if (v.length < Math.min(3, L.length)) continue;
      xs.push(x); med.push(quant(v, 0.5)); q1.push(quant(v, 0.25)); q3.push(quant(v, 0.75));
    }
    const cor = corCluster(g);
    tr.push({type: 'scatter', mode: 'lines', x: xs.concat([...xs].reverse()), y: q3.concat([...q1].reverse()), fill: 'toself', fillcolor: cor + '22', line: {width: 0}, hoverinfo: 'skip', showlegend: false});
    tr.push({type: 'scatter', mode: 'lines', x: xs, y: med, name: `Cluster ${letra(g)} (n=${L.length})`, line: {color: cor, width: 2}});
  }
  plot($('#g-traj'), tr, {xaxis: {title: 'ciclo'}, yaxis: {title: 'SOH (capacidade / nominal)'}, legend: {orientation: 'v', x: 1, y: 1},
    shapes: [{type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 0.8, y1: 0.8, line: {color: '#8b8f9a', dash: 'dot', width: 1}}]});
  $('#nota-traj').textContent = `Linha = mediana do SOH das células do cluster; faixa = quartis (25–75%). Pontilhado = 80% (fim de vida).${sem ? ` ${sem} células sem trajetória disponível neste site.` : ''}`;
}
function interp(t, x) {
  if (x < t[0][0] || x > t[t.length - 1][0]) return null;
  let i = 1; while (i < t.length && t[i][0] < x) i++;
  if (i >= t.length) return t[t.length - 1][1];
  const [x0, y0] = t[i - 1], [x1, y1] = t[i];
  return x1 === x0 ? y0 : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}
function quant(v, q) { const p = (v.length - 1) * q, i = Math.floor(p); return i + 1 < v.length ? v[i] + (v[i + 1] - v[i]) * (p - i) : v[i]; }
function secEns(r) {
  const algs = algsMarcados().filter((a) => (r.algoritmos || {})[a] && r.algoritmos[a].ok);
  if (!$('#ctl-ens').checked) { $('#sec-ens').innerHTML = cabSecao('sec-ens', 'Ensemble clustering') + '<p class="nota">Desligado. Ligue em "Segundo estágio" para comparar o consenso dos algoritmos marcados.</p></div>'; return; }
  const comb = algs.join('+');
  const E = (r.ensemble || {})[comb];
  let h = cabSecao('sec-ens', `Ensemble clustering · ${algs.join(', ')}`);
  if (!E) { $('#sec-ens').innerHTML = h + '<p class="nota">Precisa de pelo menos 2 algoritmos que funcionaram.</p></div>'; return; }
  h += `<p>Diversidade (ARI médio entre os pares de partições): <b>${fmt(E.diversidade_ari)}</b>. ${E.aviso ? `<span class="alerta" style="display:inline-block;margin:0">${esc(E.aviso)}</span>` : '(1 = partições iguais, o consenso não acrescenta nada; perto de 0 = partições diferentes).'} Custo do consenso: ${seg(E.tempo)}.</p>`;
  h += `<div class="rola"><table><tr><th></th>${S.cat.internas.map((m) => `<th class="n">${NOMES_MET[m]}</th>`).join('')}</tr>`;
  const linha = (n, mm) => `<tr><td>${n}</td>${S.cat.internas.map((m) => `<td class="n">${fmt((mm || {})[m], m)}</td>`).join('')}</tr>`;
  h += linha('<b>Consenso</b>', E[S.espaco === 'metricas_comum' ? 'metricas_comum' : 'metricas'], E.validacao);
  for (const a of algs) h += linha(a, r.algoritmos[a][S.espaco === 'metricas_comum' ? 'metricas_comum' : 'metricas'], r.algoritmos[a].validacao);
  h += '</table></div><div class="nota">Matriz de coassociação com pesos iguais; consenso por ligação média cortada em K. Os rótulos dos clusters de cada algoritmo não são combinados diretamente.</div></div>';
  $('#sec-ens').innerHTML = h;
}
function secCusto(r) {
  const T = r.tempos || {}, c = r.cfg;
  if (T.total == null) return;
  // só as etapas ligadas no painel; cinza = preparo, cor = algoritmo
  const etapas = [['preprocessamento', 'Pré-processamento', true], ['selecao', 'Seleção', c.sel !== 'nenhuma'],
    ['correlacao', 'Correlação', c.corr !== 'nenhuma'], ['pca', 'PCA', c.pca !== 'nenhum'], ['estagio1', ROT_E1[c.e1] || 'Estágio 1', c.e1 !== 'nenhum']];
  const L = etapas.filter(([k, , on]) => on && T[k] != null).map(([k, n]) => [n, T[k], '#9ca3af']);
  algsMarcados().forEach((a) => { if (T['e2_' + a] != null) L.push([a, T['e2_' + a], CORES_ALG[a] || CORES[0]]); });
  if ($('#ctl-ens').checked && T.ensemble != null) L.push(['Ensemble', T.ensemble, '#607D8B']);
  const soma = L.reduce((s, x) => s + x[1], 0) || 1;
  const maior = L.reduce((m, x) => (x[1] > m[1] ? x : m), ['–', -1]);
  const algs = L.filter(([n]) => CORES_ALG[n]);
  const rapido = algs.length ? algs.reduce((m, x) => (x[1] < m[1] ? x : m)) : null;
  const pc = (v) => (100 * v / soma).toFixed(0) + '%';
  let h = cabSecao('sec-custo', 'Custo computacional');
  h += '<div class="kpis">' + [
    ['Tempo das etapas', seg(soma), 'soma das barras abaixo'],
    ['Etapa mais lenta', esc(maior[0]), `${seg(maior[1])} · ${pc(maior[1])} do tempo`],
    ['Algoritmo mais rápido', rapido ? esc(rapido[0]) : '–', rapido ? seg(rapido[1]) : ''],
    ['Memória (pico)', r.memoria_mb != null ? r.memoria_mb.toFixed(0) + ' MB' : '–', ''],
  ].map(([n, v, d]) => `<div class="kpi"><div class="r">${n}</div><div class="v">${v}</div><div class="r">${d}</div></div>`).join('') + '</div>';
  h += `<div id="g-custo" class="grafico" style="min-height:${Math.max(160, 34 * L.length + 50)}px"></div>`;
  h += `<div class="nota">Tempo de cada etapa, em segundos, com a fração do total. No estágio 2 o tempo inclui a busca na grade de hiperparâmetros. Medido em ${esc(((r.versoes || {}).maquina) || '–')}: tempos só se comparam na mesma máquina.</div></div>`;
  $('#sec-custo').innerHTML = h;
  plot($('#g-custo'), [{type: 'bar', orientation: 'h', y: L.map((x) => x[0]), x: L.map((x) => x[1]),
    marker: {color: L.map((x) => x[2]), line: {color: '#000', width: 1}},
    text: L.map((x) => `${seg(x[1])} · ${pc(x[1])}`), textposition: 'outside', cliponaxis: false,
    hovertemplate: '%{y}: %{x:.2f} s<extra></extra>'}],
    {xaxis: {title: 'segundos', range: [0, maior[1] * 1.25]}, yaxis: {autorange: 'reversed'}, margin: {l: 140, r: 30, t: 10, b: 40}, showlegend: false});
}
function secTempo(r) {
  const T = r.tempos || {};
  const ord = Object.entries(T).filter(([k]) => k !== 'total');
  const rot = (k) => ({preprocessamento: 'Pré-processamento', selecao: 'Seleção', correlacao: 'Correlação', pca: 'PCA', estagio1: 'Estágio 1', ensemble: 'Ensemble'}[k] || k.replace('e2_', 'Estágio 2 · '));
  $('#sec-tempo').innerHTML = cabSecao('sec-tempo', `Custo computacional · total ${seg(T.total)} · memória ${r.memoria_mb ?? '–'} MB`) + '<div id="g-tempo" class="grafico" style="min-height:220px"></div>' +
    `<div class="nota">Medido em ${esc(((r.versoes || {}).maquina) || '–')}. Tempos só são comparáveis no mesmo hardware.</div></div>`;
  plot($('#g-tempo'), [{type: 'bar', orientation: 'h', y: ord.map(([k]) => rot(k)), x: ord.map(([, v]) => v), marker: {color: CORES[0]}, hovertemplate: '%{y}: %{x:.2f} s<extra></extra>'}],
       {xaxis: {title: 'segundos'}, yaxis: {autorange: 'reversed'}, margin: {l: 150, r: 16, t: 10, b: 40}});
}
function secRegistro(r) {
  const cel = r.celulas || {};
  let h = cabSecao('sec-reg', 'Registro do experimento');
  h += '<div class="duas"><div>';
  h += `<h3>Células</h3><table><tr><td>Lidas nos datasets</td><td class="n">${cel.n_lidas ?? '–'}</td></tr>`;
  for (const [m, n] of Object.entries(cel.limpeza || {})) h += `<tr><td class="quebra neutro">limpeza: ${esc(m)}</td><td class="n">${n}</td></tr>`;
  h += `<tr><td>Aptas</td><td class="n">${cel.n_aptas ?? '–'}</td></tr>`;
  for (const [m, n] of Object.entries(cel.faltantes || {})) h += `<tr><td class="quebra neutro">sem dado: ${esc(m)}</td><td class="n">${n}</td></tr>`;
  h += `<tr><td>Com todos os campos</td><td class="n">${cel.n_celulas ?? '–'}</td></tr><tr><td>Ruído do estágio 1</td><td class="n">${r.n_ruido ?? '–'}</td></tr><tr><td>No estágio 2</td><td class="n">${r.n_estagio2 ?? '–'}</td></tr></table>`;
  if (cel.constantes && cel.constantes.length) h += `<p class="nota">Constantes (removidas): ${cel.constantes.join(', ')}</p>`;
  if (cel.fora_cobertura && Object.keys(cel.fora_cobertura).length) h += `<p class="nota">Sem cobertura: ${Object.entries(cel.fora_cobertura).map(([f, m]) => `${f} (${m})`).join('; ')}</p>`;
  if (cel.duplicadas && cel.duplicadas.length) h += `<p class="nota">Pares idênticos/colineares: ${cel.duplicadas.map((p) => p.join(' = ')).join('; ')}</p>`;
  const ext = Object.entries(cel.extremos || {}).filter(([, n]) => n > 0);
  if (ext.length) h += `<p class="nota">Valores extremos (z robusto > 3,5; não removidos): ${ext.map(([f, n]) => `${f} ${n}`).join(', ')}</p>`;
  h += '</div><div><h3>Hiperparâmetros escolhidos</h3><table>';
  for (const [a, x] of Object.entries(r.algoritmos || {})) {
    h += `<tr><td>${a}</td><td class="quebra">${x.ok ? esc(JSON.stringify(x.params)) + ` <span class="neutro">· ${x.n_grade} combinações${x.conv && x.conv.convergiu === false ? ' · não convergiu' : ''}${(x.avisos || []).length ? ' · ' + esc(x.avisos.join('; ')) : ''}</span>` : '<span class="neutro">falhou: ' + esc(x.motivo) + '</span>'}</td></tr>`;
  }
  h += `</table><h3>Ordem do processamento</h3><p class="nota">células → elegibilidade (cobertura ≥ ${pct(S.cat.regras.COBERTURA_MIN)}) → exclusão por faltantes → constantes → seleção${r.cfg.corr !== 'nenhuma' ? ` → correlação (${r.cfg.pos})` : ''} → escala Min-Max${r.cfg.pca !== 'nenhum' ? ` → PCA (${ROT_PCA[r.cfg.pca]})` : ''} → estágio 1 → K → estágio 2 (escala refeita nas células mantidas) → métricas.</p>`;
  h += `<details><summary>Configuração e versões</summary><pre class="mono" style="white-space:pre-wrap">${esc(JSON.stringify({cfg: r.cfg, versao_dados: r.versao_dados, versao_codigo: r.versao_codigo, versoes: r.versoes}, null, 1))}</pre></details>`;
  h += '</div></div></div>';
  $('#sec-reg').innerHTML = h;
}

/* ---------------- exportação ---------------- */
function linhasCSV(r) {
  const out = [];
  for (const [a, x] of Object.entries(r.algoritmos || {})) {
    const l = {id: r.id, algoritmo: a, ok: x.ok, K: r.K, k_produzido: x.k_produzido, celulas_estagio2: r.n_estagio2, ruido: r.n_ruido, cobertura: r.cobertura,
               caracteristicas: ((r.selecao || {}).escolhidas || []).join(' '), tempo_s: x.tempo};
    S.cat.internas.forEach((m) => { l[m] = (x.metricas || {})[m]; l[m + ' (comum)'] = (x.metricas_comum || {})[m]; });
    out.push(l);
  }
  for (const [n, x] of Object.entries(r.ensemble || {})) {
    const l = {id: r.id, algoritmo: 'Ensemble ' + n, ok: true, K: r.K, k_produzido: x.k_produzido, celulas_estagio2: r.n_estagio2, ruido: r.n_ruido, cobertura: r.cobertura, caracteristicas: '', tempo_s: x.tempo};
    S.cat.internas.forEach((m) => { l[m] = (x.metricas || {})[m]; l[m + ' (comum)'] = (x.metricas_comum || {})[m]; });
    out.push(l);
  }
  return out;
}
function paraCSV(linhas) {
  if (!linhas.length) return '';
  const cols = uniq(linhas.flatMap((l) => Object.keys(l)));
  const q = (v) => v == null ? '' : /[",\n;]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v);
  return '﻿' + [cols.join(','), ...linhas.map((l) => cols.map((c) => q(l[c])).join(','))].join('\n');
}
function exportarCSV(r) { baixar(`experimento_${r.id}.csv`, paraCSV(linhasCSV(r)), 'text/csv'); }
function exportarHTML(r) {
  const css = 'body{font:13px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1c1d21;max-width:1100px;margin:24px auto;padding:0 16px}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border-bottom:1px solid #e3e4e8;padding:4px 8px;text-align:left}th{background:#f7f7f8;font-weight:500}h1{font-size:16px}h2{font-size:14px;margin-top:20px}.n{text-align:right}';
  const L = linhasCSV(r);
  const tab = (rows, cols) => `<table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map((x) => `<tr>${cols.map((c) => `<td>${typeof x[c] === 'number' ? fmt(x[c], c) : esc(x[c] ?? '–')}</td>`).join('')}</tr>`).join('')}</table>`;
  const html = `<!doctype html><html lang="pt-br"><head><meta charset="utf-8"><title>Experimento ${r.id}</title><style>${css}</style></head><body>
    <h1>Experimento ${r.id}</h1><p>${esc(resumoCfg(r.cfg))}</p><p>Status: ${esc(r.status)}${r.motivo ? ' — ' + esc(r.motivo) : ''} · K ${r.K ?? '–'} · ${r.n_estagio2 ?? '–'} células no estágio 2 · ruído ${r.n_ruido ?? '–'} · cobertura ${pct(r.cobertura)} · ${r.supervisionado ? 'seleção supervisionada' : 'seleção não supervisionada'}</p>
    <h2>Métricas</h2>${tab(L, ['algoritmo', 'k_produzido', ...S.cat.internas, ...S.cat.internas.map((m) => m + ' (comum)'), 'tempo_s'])}
    <h2>Características</h2>${tab((r.selecao || {}).ranking || [], ['pos', 'feature', 'nota', 'status'])}
    <h2>Configuração</h2><pre>${esc(JSON.stringify(r.cfg, null, 1))}</pre><p>Gerado pelo Laboratório de clustering · versão do código ${esc(r.versao_codigo)} · dados ${esc(r.versao_dados)}</p></body></html>`;
  baixar(`experimento_${r.id}.html`, html, 'text/html');
}

/* ---------------- favoritas ---------------- */
function favoritas() { try { return JSON.parse(localStorage.getItem('lab_favoritas') || '[]'); } catch (e) { return []; } }
function salvarFavorita() {
  const cfg = normalizar(lerCfg());
  const nome = prompt('Nome da configuração favorita:', resumoCfg(cfg).slice(0, 60));
  if (!nome) return;
  const f = favoritas().filter((x) => x.chave !== chave(cfg));
  f.push({nome, chave: chave(cfg), cfg});
  localStorage.setItem('lab_favoritas', JSON.stringify(f));
}
function abrirCfg(cfg) { if (aplicarCfg(cfg)) atualizar(); }

/* ---------------- aba Comparar ---------------- */
const CMP = {ord: null, asc: true, marcados: new Set(), filtros: {}};
function valorMetrica(e, alg, esp, m) { const a = (e.alg || {})[alg] || {}; return ((esp === 'comum' ? a.mc : a.m) || {})[m]; }
function abaComparar() {
  const A = $('#aba-comparar');
  const cen = uniq(S.indice.map((e) => e.cfg.ds.join('+')));
  const rod = uniq(S.indice.flatMap((e) => e.rodadas || [])).sort();
  const sels = uniq(S.indice.map((e) => e.cfg.sel));
  const f = CMP.filtros;
  A.innerHTML = `<div class="filtros">
    <label>Cenário <select data-f="cen"><option value="">todos</option>${cen.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
    <label>Rodada <select data-f="rod"><option value="">todas</option>${rod.map((c) => `<option value="${esc(c)}">${esc(c)} ${esc(S.cat.rodadas[c] || '')}</option>`).join('')}</select></label>
    <label>Seleção <select data-f="sel"><option value="">todas</option>${sels.map((c) => `<option value="${c}">${esc(rotMetodo(c))}</option>`).join('')}</select></label>
    <label>Status <select data-f="st"><option value="">todos</option><option>ok</option><option>degenerado</option><option>erro</option></select></label>
    <label>Algoritmo <select data-f="alg">${S.cat.algoritmos.map((a) => `<option>${a}</option>`).join('')}</select></label>
    <label>Espaço <select data-f="esp"><option value="algoritmo">do algoritmo</option><option value="comum">físico comum</option></select></label>
    <label>Buscar <input type="text" data-f="txt" placeholder="campo, método…" style="width:150px"></label>
    <span id="cmp-n" class="nota" style="margin:0"></span></div>
    <div class="rola" style="max-height:60vh"><table id="cmp-tab"></table></div>
    <div id="cmp-lado"></div><div id="cmp-fav"></div>`;
  $$('[data-f]', A).forEach((s) => { if (f[s.dataset.f] != null) s.value = f[s.dataset.f]; s.addEventListener('input', () => { f[s.dataset.f] = s.value; tabelaComparar(); }); });
  if (!f.alg) f.alg = 'K-means';
  $('[data-f=alg]', A).value = f.alg;
  tabelaComparar();
  favoritasHTML();
}
function tabelaComparar() {
  const f = CMP.filtros, alg = f.alg || 'K-means', esp = f.esp || 'algoritmo';
  let L = S.indice.filter((e) => (!f.cen || e.cfg.ds.join('+') === f.cen) && (!f.rod || (e.rodadas || []).includes(f.rod)) && (!f.sel || e.cfg.sel === f.sel) && (!f.st || e.status === f.st)
    && (!f.txt || (e.chave + ' ' + (e.feats || []).join(' ')).toLowerCase().includes(f.txt.toLowerCase())));
  const cols = [['cen', 'Cenário', (e) => e.cfg.ds.join(' + ')], ['conj', 'Conjunto', (e) => e.cfg.conj], ['sel', 'Seleção', (e) => e.cfg.sel === 'nenhuma' ? '–' : `${e.cfg.sel} (${e.cfg.n || 'todas'})`],
    ['corr', 'Corr.', (e) => e.cfg.corr === 'nenhuma' ? '–' : `${e.cfg.corr} ${e.cfg.lim}`], ['pca', 'PCA', (e) => e.cfg.pca === 'nenhum' ? '–' : `${e.cfg.pca} ${e.cfg.pca_comp}`],
    ['e1', 'Estágio 1', (e) => e.cfg.e1 + (e.cfg.e1 === 'nenhum' ? ` · K ${e.cfg.k}` : '')], ['K', 'K', (e) => e.K], ['n2', 'Células', (e) => e.n_estagio2], ['ruido', 'Ruído', (e) => e.n_ruido],
    ['cob', 'Cobertura', (e) => e.cobertura], ['nf', 'Nº campos', (e) => e.n_feats],
    ...S.cat.internas.map((m) => [m, NOMES_MET[m] + (menorMelhor(m) ? ' ↓' : ' ↑'), (e) => valorMetrica(e, alg, esp, m)]),
    ['t', 'Tempo', (e) => (e.tempos || {}).total], ['st', 'Status', (e) => e.status]];
  if (CMP.ord) { const c = cols.find((x) => x[0] === CMP.ord); if (c) L = [...L].sort((a, b) => { const x = c[2](a), y = c[2](b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * (CMP.asc ? 1 : -1); }); }
  $('#cmp-n').textContent = `${L.length} experimentos · marque até 6 para comparar lado a lado`;
  let h = `<tr><th></th>${cols.map(([k, t]) => `<th class="ord ${typeof cols.find((c) => c[0] === k)[2](L[0] || {cfg: {ds: []}}) === 'number' ? 'n' : ''}" data-k="${k}">${t}${CMP.ord === k ? (CMP.asc ? ' ▴' : ' ▾') : ''}</th>`).join('')}</tr>`;
  for (const e of L) {
    h += `<tr class="clicavel ${CMP.marcados.has(e.id) ? 'sel' : ''}" data-id="${e.id}"><td><input type="checkbox" ${CMP.marcados.has(e.id) ? 'checked' : ''}></td>${cols.map(([k, , g]) => {
      const v = g(e); return `<td class="${typeof v === 'number' ? 'n' : ''}">${k === 'cob' ? pct(v) : k === 't' ? seg(v) : typeof v === 'number' ? fmt(v, k) : esc(v ?? '–')}</td>`; }).join('')}</tr>`;
  }
  $('#cmp-tab').innerHTML = h;
  $$('#cmp-tab th.ord').forEach((th) => th.addEventListener('click', () => { CMP.asc = CMP.ord === th.dataset.k ? !CMP.asc : true; CMP.ord = th.dataset.k; tabelaComparar(); }));
  $$('#cmp-tab tr.clicavel').forEach((tr) => tr.addEventListener('click', (ev) => {
    const id = tr.dataset.id;
    if (ev.target.type === 'checkbox') { if (ev.target.checked) { if (CMP.marcados.size >= 6) { ev.target.checked = false; return; } CMP.marcados.add(id); } else CMP.marcados.delete(id); tr.classList.toggle('sel', ev.target.checked); ladoALado(); return; }
    const e = S.indice.find((x) => x.id === id); abrirCfg(e.cfg);
  }));
  ladoALado();
}
function ladoALado() {
  const L = [...CMP.marcados].map((id) => S.indice.find((e) => e.id === id)).filter(Boolean);
  if (L.length < 2) { $('#cmp-lado').innerHTML = ''; return; }
  const alg = CMP.filtros.alg || 'K-means', esp = CMP.filtros.esp || 'algoritmo';
  let h = `<div class="secao"><div class="secao-cab"><h2>Lado a lado · ${alg} · espaço ${esp}</h2></div><div class="rola"><table><tr><th></th>${L.map((e) => `<th>${e.id}</th>`).join('')}</tr>`;
  h += `<tr><td>Configuração</td>${L.map((e) => `<td class="quebra">${esc(resumoCfg(e.cfg))}</td>`).join('')}</tr>`;
  for (const [n, g] of [['K', (e) => e.K], ['Células no estágio 2', (e) => e.n_estagio2], ['Cobertura', (e) => e.cobertura], ['Nº de campos', (e) => e.n_feats], ['Tempo total (s)', (e) => (e.tempos || {}).total]])
    h += `<tr><td>${n}</td>${L.map((e) => `<td class="n">${n === 'Cobertura' ? pct(g(e)) : fmt(g(e))}</td>`).join('')}</tr>`;
  for (const m of S.cat.internas) {
    const v = L.map((e) => valorMetrica(e, alg, esp, m)); const ok = v.filter((x) => x != null);
    const best = ok.length ? (menorMelhor(m) ? Math.min(...ok) : Math.max(...ok)) : null;
    h += `<tr><td>${NOMES_MET[m]}</td>${v.map((x) => `<td class="n ${x != null && x === best ? 'melhor' : ''}">${fmt(x, m)}</td>`).join('')}</tr>`;
  }
  h += `<tr><td>Campos</td>${L.map((e) => `<td class="quebra">${esc((e.feats || []).join(', '))}</td>`).join('')}</tr></table></div></div>`;
  $('#cmp-lado').innerHTML = h;
}
function favoritasHTML() {
  const F = favoritas();
  let h = '<div class="secao"><div class="secao-cab"><h2>Favoritas</h2><span class="nota" style="margin:0">salvas neste navegador</span></div>';
  if (!F.length) h += '<p class="nota">Nenhuma. Use "Salvar favorita" no painel do experimento.</p>';
  else h += '<table>' + F.map((f, i) => `<tr><td><a href="#" data-i="${i}" class="abrir-fav">${esc(f.nome)}</a></td><td>${S.porChave.has(f.chave) ? 'executado' : '<span class="neutro">não executado</span>'}</td><td><button class="link rem-fav" data-i="${i}">remover</button></td></tr>`).join('') + '</table>';
  $('#cmp-fav').innerHTML = h + '</div>';
  $$('.abrir-fav').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); abrirCfg(F[+a.dataset.i].cfg); }));
  $$('.rem-fav').forEach((b) => b.addEventListener('click', () => { F.splice(+b.dataset.i, 1); localStorage.setItem('lab_favoritas', JSON.stringify(F)); favoritasHTML(); }));
}

/* ---------------- aba Ablação ---------------- */
function abaAblacao() {
  const A = $('#aba-ablacao');
  const B = S.ablacao;
  if (!B) { A.innerHTML = '<div class="vazio"><strong>Ablação ainda não calculada.</strong>Rode a rodada RA e o Bloco 21 (gerar_ablacao) no notebook.</div>'; return; }
  const ref = S.indice.find((e) => e.id === B.referencia);
  const alg = B.alg;
  const met = ['Silhouette', 'Davies-Bouldin', 'DBCV'];
  const lin = (it, base) => {
    const e = S.indice.find((x) => x.id === it.id);
    if (!it.executado || !e) return `<tr><td>${esc(it.passo || '')}</td><td>${esc(it.nome)}</td><td colspan="12" class="neutro">ainda não executado</td></tr>`;
    if (e.status !== 'ok') return `<tr><td>${esc(it.passo || '')}</td><td>${esc(it.nome)}</td><td colspan="12" class="neutro">${esc(e.status)}: ${esc(e.motivo || e.erro || '')}</td></tr>`;
    let h = `<tr class="clicavel" data-id="${e.id}"><td>${esc(it.passo || '')}</td><td>${esc(it.nome)}</td><td class="n">${e.K}</td><td class="n">${e.n_estagio2}</td><td class="n">${pct(e.cobertura)}</td>`;
    for (const m of met) {
      const v = valorMetrica(e, alg, 'algoritmo', m), vc = valorMetrica(e, alg, 'comum', m), vf = (it.fixas || {})[m];
      const b = base ? [valorMetrica(base.e, alg, 'algoritmo', m), valorMetrica(base.e, alg, 'comum', m), (base.it.fixas || {})[m]] : [null, null, null];
      [[v, b[0]], [vc, b[1]], [vf, b[2]]].forEach(([x, y]) => { const [d, , cls] = delta(y, x, m); h += `<td class="n">${fmt(x, m)}${base && y != null && x != null ? ` <span class="${cls}">${d}</span>` : ''}</td>`; });
    }
    return h + `<td class="n">${seg((e.tempos || {}).total)}</td></tr>`;
  };
  const cab = `<tr><th></th><th>Experimento</th><th class="n">K</th><th class="n">Células</th><th class="n">Cobertura</th>${met.map((m) => `<th class="n">${NOMES_MET[m]}</th><th class="n">${NOMES_MET[m]} comum</th><th class="n">${NOMES_MET[m]} células fixas</th>`).join('')}<th class="n">Tempo</th></tr>`;
  let h = `<h2>Ablação · ${alg}</h2><p class="nota">Referência (configuração completa): ${ref ? esc(resumoCfg(ref.cfg)) : B.referencia}. "Comum" = espaço físico comum (16 candidatas em 0–1); "células fixas" = só as ${B.n_celulas_ref} células que a referência manteve. Diferença atribuída a uma etapa só quando só ela mudou.</p>`;
  h += '<h3>Progressiva (Δ em relação ao passo anterior)</h3><div class="rola"><table>' + cab;
  let ant = null;
  for (const it of B.progressiva) { h += lin(it, ant); const e = S.indice.find((x) => x.id === it.id); ant = e && e.status === 'ok' ? {e, it} : ant; }
  h += '</table></div><h3>Individual (Δ em relação à referência)</h3><div class="rola"><table>' + cab;
  const base = ref ? {e: ref, it: {fixas: null}} : null;
  for (const it of B.individual) h += lin(it, base);
  h += '</table></div>';
  if (B.interacoes && B.interacoes.length) {
    h += '<h3>Interações (silhueta, células fixas)</h3><table><tr><th>Etapas</th><th class="n">Efeito A</th><th class="n">Efeito B</th><th class="n">Efeito A+B</th><th class="n">Interação</th></tr>';
    for (const x of B.interacoes) h += `<tr><td>${esc(x.etapas)}</td><td class="n">${fmt(x.efeito_a)}</td><td class="n">${fmt(x.efeito_b)}</td><td class="n">${fmt(x.efeito_ab)}</td><td class="n">${fmt(x.interacao)}</td></tr>`;
    h += '</table><p class="nota">Interação ≠ 0: as etapas não se somam; uma pode ajudar sozinha e atrapalhar junto com a outra.</p>';
  }
  h += '<h3>Retirar um campo de cada vez (16 candidatas, sem seleção)</h3><div id="g-abl-campos" class="grafico"></div>';
  A.innerHTML = h;
  $$('#aba-ablacao tr.clicavel').forEach((tr) => tr.addEventListener('click', () => abrirCfg(S.indice.find((x) => x.id === tr.dataset.id).cfg)));
  const bc = S.indice.find((x) => x.id === B.base_campos);
  const cs = B.campos.filter((it) => it.executado).map((it) => ({it, e: S.indice.find((x) => x.id === it.id)})).filter((x) => x.e && x.e.status === 'ok');
  if (bc && cs.length) {
    const b0 = valorMetrica(bc, alg, 'comum', 'Silhouette');
    const d = cs.map((x) => ({n: x.it.nome.replace('sem ', ''), v: valorMetrica(x.e, alg, 'comum', 'Silhouette') - b0})).sort((a, b) => a.v - b.v);
    plot($('#g-abl-campos'), [{type: 'bar', x: d.map((x) => x.n), y: d.map((x) => x.v), marker: {color: d.map((x) => x.v >= 0 ? '#1a7f37' : '#c4302b')}, hovertemplate: 'sem %{x}: Δ %{y:.3f}<extra></extra>'}],
         {yaxis: {title: 'Δ silhueta (espaço comum)'}, margin: {l: 60, r: 10, t: 10, b: 100}});
  } else $('#g-abl-campos').innerHTML = '<p class="nota">Rode a rodada RA no modo completo para retirar cada campo.</p>';
}

/* ---------------- aba Estabilidade ---------------- */
function abaEstabilidade() {
  const A = $('#aba-estabilidade');
  const E = S.estab;
  if (!E) { A.innerHTML = '<div class="vazio"><strong>Estabilidade ainda não calculada.</strong>Rode o Bloco 22 (gerar_estabilidade) no notebook.</div>'; return; }
  const cens = uniq(E.subamostra.filter((x) => x.n).map((x) => x.cenario));
  const ns = uniq(E.subamostra.filter((x) => x.n).map((x) => x.n));
  A.innerHTML = `<h2>Estabilidade das características</h2><p class="nota">${E.B} subamostras de ${pct(E.frac)} das células · conjunto ${esc(E.conj)} · índice de Nogueira et al. (2018): 1 = sempre os mesmos campos, ≈ 0 = escolha ao acaso. Frequência de seleção não prova importância física.</p>
    <div class="filtros"><label>Cenário <select id="es-cen">${cens.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label><label>N <select id="es-n">${ns.map((n) => `<option>${n}</option>`).join('')}</select></label></div>
    <h3>Índice de estabilidade por método e cenário</h3><div class="rola"><table id="es-nog"></table></div>
    <div class="duas"><div><h3>Frequência de cada campo nas subamostras</h3><div id="g-es-freq" class="grafico alto"></div></div><div><h3>Jaccard entre os subconjuntos dos métodos</h3><div id="g-es-jac" class="grafico alto"></div></div></div>
    <h3>Ranking em cada dataset separado</h3><div id="es-rank"></div>`;
  const desenhar = () => {
    const cen = $('#es-cen').value, n = +$('#es-n').value;
    const linhas = E.subamostra.filter((x) => x.n === n);
    const mets = uniq(linhas.map((x) => x.metodo));
    let h = `<tr><th>Método</th>${cens.map((c) => `<th class="n">${esc(c)}</th>`).join('')}</tr>`;
    for (const m of mets) h += `<tr><td>${esc(rotMetodo(m))}${(S.cat.metodos[m] || {}).supervisao === 'supervisionado' ? ' <span class="etiqueta sup">sup.</span>' : ''}</td>${cens.map((c) => { const x = linhas.find((y) => y.metodo === m && y.cenario === c); return `<td class="n">${x ? fmt(x.nogueira) : '–'}</td>`; }).join('')}</tr>`;
    $('#es-nog').innerHTML = h;
    const L = linhas.filter((x) => x.cenario === cen);
    const feats = L.length ? Object.keys(L[0].freq) : [];
    plot($('#g-es-freq'), [{type: 'heatmap', z: L.map((x) => feats.map((f) => x.freq[f])), x: feats, y: L.map((x) => x.metodo), zmin: 0, zmax: 1,
      colorscale: [[0, '#f7f7f8'], [1, '#1b64be']], hovertemplate: '%{y} · %{x}: %{z:.0%}<extra></extra>', colorbar: {thickness: 10, tickformat: '.0%'}}], {margin: {l: 110, r: 10, t: 10, b: 110}});
    const J = E.jaccard.filter((x) => x.cenario === cen && x.n === n);
    const ms = uniq(J.flatMap((x) => [x.a, x.b]));
    const z = ms.map((a) => ms.map((b) => a === b ? 1 : (J.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)) || {}).jaccard ?? null));
    plot($('#g-es-jac'), [{type: 'heatmap', z, x: ms, y: ms, zmin: 0, zmax: 1, colorscale: [[0, '#f7f7f8'], [1, '#1b64be']], hovertemplate: '%{y} × %{x}: %{z:.2f}<extra></extra>', colorbar: {thickness: 10}}],
         {margin: {l: 110, r: 10, t: 10, b: 110}});
  };
  $('#es-cen').onchange = desenhar; $('#es-n').onchange = desenhar; desenhar();
  let h = '';
  for (const [m, x] of Object.entries(E.ranking_ds || {})) {
    const ds = Object.keys(Object.values(x.posicoes)[0] || {});
    h += `<details><summary>${esc(rotMetodo(m))} · Spearman entre datasets: ${Object.entries(x.spearman).map(([k, v]) => `${k} ${v == null ? '–' : v.toFixed(2)}`).join(' · ')}</summary>
      <div class="rola"><table><tr><th>Campo</th>${ds.map((d) => `<th class="n">${d}</th>`).join('')}</tr>${Object.entries(x.posicoes).map(([f, p]) => `<tr><td><code>${f}</code></td>${ds.map((d) => `<td class="n">${p[d] ?? '–'}</td>`).join('')}</tr>`).join('')}</table></div></details>`;
  }
  $('#es-rank').innerHTML = h || '<p class="nota">Sem dados.</p>';
}

/* ---------------- aba Custo ---------------- */
function complexidade(c) { return (c.sel !== 'nenhuma') + (c.corr !== 'nenhuma') + (c.pca !== 'nenhum') + (c.e1 !== 'nenhum') + c.sel.startsWith('ens'); }
function abaCusto() {
  const A = $('#aba-custo');
  const cens = uniq(S.indice.map((e) => e.cfg.ds.join('+')));
  A.innerHTML = `<h2>Qualidade × custo computacional</h2><p class="nota">Fronteira de Pareto: configurações que nenhuma outra supera ao mesmo tempo nos dois eixos. Nenhum peso entre métricas é imposto — escolha os critérios. Tempos medidos na mesma máquina.</p>
    <div class="filtros"><label>Eixo X <select id="cu-x"><option value="t">Tempo total</option><option value="tm">Tempo do método (seleção + correlação + PCA + estágio 1 + algoritmo)</option>
      <option value="nf">Nº de características</option><option value="cob">Cobertura</option><option value="cx">Complexidade (nº de etapas)</option></select></label>
      <label>Eixo Y <select id="cu-y">${S.cat.internas.map((m) => `<option value="${m}">${NOMES_MET[m]}</option>`).join('')}<option value="ari">ARI entre sementes (estabilidade)</option><option value="cob">Cobertura</option></select></label>
      <label>Espaço <select id="cu-esp"><option value="algoritmo">do algoritmo</option><option value="comum">físico comum</option></select></label>
      <label>Algoritmo <select id="cu-alg">${S.cat.algoritmos.map((a) => `<option ${a === 'K-means' ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label>Cenário <select id="cu-cen"><option value="">todos</option>${cens.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label></div>
    <div id="g-custo" class="grafico alto"></div><h3>Configurações eficientes</h3><div class="rola"><table id="cu-tab"></table></div>
    <h3>Qualidade × quantidade de características</h3><div id="g-qtd" class="grafico"></div>`;
  const desenhar = () => {
    const X = $('#cu-x').value, Y = $('#cu-y').value, esp = $('#cu-esp').value, alg = $('#cu-alg').value, cen = $('#cu-cen').value;
    const gx = {t: (e) => (e.tempos || {}).total, tm: (e) => ['selecao', 'correlacao', 'pca', 'estagio1'].reduce((s, k) => s + ((e.tempos || {})[k] || 0), 0) + (((e.alg || {})[alg] || {}).t || 0),
                nf: (e) => e.n_feats, cob: (e) => e.cobertura, cx: (e) => complexidade(e.cfg)}[X];
    const gy = Y === 'ari' ? (e) => ((e.alg || {})[alg] || {}).ari : Y === 'cob' ? (e) => e.cobertura : (e) => valorMetrica(e, alg, esp, Y);
    const L = S.indice.filter((e) => e.status === 'ok' && (!cen || e.cfg.ds.join('+') === cen)).map((e) => ({e, x: gx(e), y: gy(e)})).filter((p) => p.x != null && p.y != null);
    const xMax = X === 'cob', yMax = !(Y !== 'ari' && Y !== 'cob' && menorMelhor(Y));
    const ef = L.filter((p) => !L.some((q) => q !== p && (xMax ? q.x >= p.x : q.x <= p.x) && (yMax ? q.y >= p.y : q.y <= p.y) && (q.x !== p.x || q.y !== p.y)));
    ef.sort((a, b) => a.x - b.x);
    const txt = (p) => `${p.e.id}<br>${esc(resumoCfg(p.e.cfg)).slice(0, 140)}`;
    plot($('#g-custo'), [{type: 'scattergl', mode: 'markers', name: 'experimentos', x: L.map((p) => p.x), y: L.map((p) => p.y), text: L.map(txt), hoverinfo: 'text+x+y', marker: {color: '#b7bac2', size: 7}},
                          {type: 'scatter', mode: 'lines+markers', name: 'fronteira de Pareto', x: ef.map((p) => p.x), y: ef.map((p) => p.y), text: ef.map(txt), hoverinfo: 'text+x+y', marker: {color: CORES[0], size: 9}, line: {color: CORES[0], width: 2, shape: 'hv'}}],
         {xaxis: {title: $('#cu-x').selectedOptions[0].text, type: (X === 't' || X === 'tm') ? 'log' : 'linear'}, yaxis: {title: $('#cu-y').selectedOptions[0].text + (Y !== 'ari' && Y !== 'cob' ? (yMax ? ' ↑' : ' ↓') : '')}});
    $('#cu-tab').innerHTML = `<tr><th>Experimento</th><th>Configuração</th><th class="n">X</th><th class="n">Y</th><th class="n">Cobertura</th></tr>` +
      ef.map((p) => `<tr class="clicavel" data-id="${p.e.id}"><td class="mono">${p.e.id}</td><td class="quebra">${esc(resumoCfg(p.e.cfg))}</td><td class="n">${fmt(p.x)}</td><td class="n">${fmt(p.y, Y)}</td><td class="n">${pct(p.e.cobertura)}</td></tr>`).join('');
    $$('#cu-tab tr.clicavel').forEach((tr) => tr.addEventListener('click', () => abrirCfg(S.indice.find((x) => x.id === tr.dataset.id).cfg)));
    // qualidade × nº de características (por método de seleção)
    const R3 = S.indice.filter((e) => e.status === 'ok' && e.cfg.sel !== 'nenhuma' && e.cfg.corr === 'nenhuma' && e.cfg.pca === 'nenhum' && e.cfg.e1 === 'dbscan' && e.cfg.conj === 'cand16' && (!cen || e.cfg.ds.join('+') === cen));
    const porM = new Map(); R3.forEach((e) => { const k = e.cfg.sel + ' · ' + e.cfg.ds.join('+'); if (!porM.has(k)) porM.set(k, []); porM.get(k).push(e); });
    const tr = []; let i = 0;
    for (const [k, L2] of porM) { if (L2.length < 3) continue; L2.sort((a, b) => a.n_feats - b.n_feats);
      tr.push({type: 'scatter', mode: 'lines+markers', name: k, x: L2.map((e) => e.n_feats), y: L2.map((e) => gy(e)), line: {color: CORES[i % 8], width: 2}, marker: {size: 7}}); i++; }
    if (tr.length) plot($('#g-qtd'), tr, {xaxis: {title: 'nº de características'}, yaxis: {title: $('#cu-y').selectedOptions[0].text}, legend: {orientation: 'v', x: 1, y: 1}});
    else $('#g-qtd').innerHTML = '<p class="nota">Rode a rodada R3 (quantidade de características).</p>';
  };
  $$('#aba-custo select').forEach((s) => s.addEventListener('change', desenhar));
  desenhar();
}

/* ---------------- aba Dados ---------------- */
function abaDados() {
  const A = $('#aba-dados');
  const D = S.auditoria;
  if (!D) { A.innerHTML = '<div class="vazio"><strong>Auditoria não encontrada.</strong></div>'; return; }
  const ds = S.cat.datasets;
  let h = '<h2>Dados</h2>' + (D.observacao ? `<div class="alerta">${esc(D.observacao)}</div>` : '');
  h += `<h3>Células por dataset</h3><table><tr><th>Dataset</th><th class="n">Lidas</th><th class="n">Aptas</th><th>Motivos de exclusão na limpeza</th><th>Origem da vida útil</th></tr>`;
  for (const d of ds) h += `<tr><td>${d}</td><td class="n">${D.n_lidas[d] ?? 0}</td><td class="n">${D.n_aptas[d] ?? 0}</td><td class="quebra">${Object.entries(D.limpeza[d] || {}).filter(([k]) => k !== 'apta').map(([k, n]) => `${esc(k)} (${n})`).join('; ') || '–'}</td><td class="quebra">${Object.entries((D.origem_vida || {})[d] || {}).map(([k, n]) => `${esc(k)} (${n})`).join('; ')}</td></tr>`;
  h += '</table><p class="nota">Exclusão por dado faltante (por experimento) e ruído do DBSCAN são contados à parte, em cada experimento.</p>';
  h += `<h3>Características: unidade, cobertura e variação em cada dataset</h3><div class="rola"><table><tr><th>Campo</th><th>Descrição</th><th>Grupo</th><th>Unidade</th><th>Cálculo</th>${ds.map((d) => `<th class="n">${d}</th>`).join('')}</tr>`;
  const por = {}; D.campos.forEach((c) => { (por[c.feature] = por[c.feature] || {})[c.dataset] = c; });
  for (const f of S.cat.ordem_campos) {
    const c = S.cat.campos[f];
    h += `<tr><td><code>${f}</code></td><td>${esc(c.label)}</td><td>${c.grupo}</td><td>${esc(c.unid)}</td><td class="quebra neutro">${esc(c.formula)}</td>`;
    for (const d of ds) {
      const x = (por[f] || {})[d];
      if (!x || !D.n_aptas[d]) { h += '<td class="n neutro">–</td>'; continue; }
      const cob = x.cobertura < 0.95 ? `<span class="menos">${pct(x.cobertura)}</span>` : pct(x.cobertura);
      const det = x.categorias ? Object.entries(x.categorias).map(([k, n]) => `${k} (${n})`).join(', ') : x.min != null ? `${fmt(x.min)} … ${fmt(x.max)}` : '';
      h += `<td class="n" title="${esc(det)}">${cob}${x.constante && x.cobertura > 0 ? ' <span class="neutro">const.</span>' : ''}</td>`;
    }
    h += '</tr>';
  }
  h += '</table></div><p class="nota">Vermelho = cobertura abaixo de 95% (o campo fica fora dos cenários com esse dataset). "const." = mesmo valor em todas as células do dataset. Passe o mouse para ver faixa ou categorias.</p>';
  if (D.origem_taxa && Object.keys(D.origem_taxa).length) h += `<h3>Protocolos sem taxa C escrita</h3><p>${Object.entries(D.origem_taxa).map(([k, n]) => `${esc(k)}: ${n}`).join('<br>')}</p>`;
  A.innerHTML = h;
}

/* ---------------- aba Métodos ---------------- */
function abaMetodos() {
  const A = $('#aba-metodos');
  const C = S.cat;
  let h = '<h2>Métodos implementados</h2><table><tr><th>Código</th><th>Método</th><th>Tipo</th><th>Supervisão</th></tr>';
  for (const [k, v] of Object.entries(C.metodos)) h += `<tr><td><code>${k}</code></td><td>${esc(v.nome)}</td><td>${esc(v.tipo)}</td><td>${v.supervisao === 'supervisionado' ? '<span class="etiqueta sup">supervisionado (vida útil)</span>' : esc(v.supervisao)}</td></tr>`;
  h += '</table><p class="nota">Estágio 1: DBSCAN, OPTICS, HDBSCAN ou desligado (K manual, do DBSCAN, pela silhueta ou pelo cotovelo). Estágio 2: SVC, K-means, GMM, FCM, SOM. Ensemble de clustering por coassociação. PCA em 5 posições.</p>';
  h += '<h2>Ainda indisponíveis</h2><table><tr><th>Método ou dado</th><th>Justificativa</th></tr>' + Object.entries(C.indisponiveis).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="quebra">${esc(v)}</td></tr>`).join('') + '</table>';
  if (C.limitacoes) h += '<h2>Limitações metodológicas</h2><ul>' + C.limitacoes.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>';
  h += '<h2>Referências por módulo</h2><table>' + Object.entries(C.referencias).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="quebra">${v.map(esc).join('<br>')}</td></tr>`).join('') + '</table>';
  h += `<h2>Regras fixas</h2><pre class="mono" style="white-space:pre-wrap">${esc(JSON.stringify(C.regras, null, 1))}</pre>`;
  h += `<h2>Versões</h2><p>Código ${esc(C.versao_codigo)} · dados ${esc(C.versao_dados)} · gerado em ${esc(C.gerado)}</p><pre class="mono">${esc(JSON.stringify(C.versoes, null, 1))}</pre>`;
  A.innerHTML = h;
}

document.addEventListener('DOMContentLoaded', iniciar);
