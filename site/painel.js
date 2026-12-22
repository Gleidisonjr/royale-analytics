'use strict';
const $ = id => document.getElementById(id);
const fmt = (v, casas = 1) => v.toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
const int = v => Math.round(v).toLocaleString('pt-BR');
const pct = (v, casas = 1) => fmt(v * 100, casas) + '%';
const mi = v => fmt(v / 1e6) + ' mi';
const NOME_FAIXA = {'Até 10k': 'Até 10 mil', '10-12k': '10 a 12 mil', '12-13k': '12 a 13 mil', '13-14k': '13 a 14 mil', '14k+': '14 mil ou mais', 'Ranqueada': 'Modo ranqueado'};
const MESES = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomePeriodo = p => p.endsWith('/05') ? 'Abril e maio' : MESES[+p.slice(5, 7)];
const RARIDADE = {common: 'Comum', rare: 'Rara', epic: 'Épica', legendary: 'Lendária', champion: 'Campeã'};

let D, C, N;
const tela = {faixa: -1, periodo: -1, eq: false, ordem: 'vit', carta: 0};

// intervalo de Wilson a 95%: margem de erro de uma proporção, estável com amostra pequena
function wilson(v, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = v / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const carta = (i, extra = '') => { const c = C[i]; return `<span class="ct r-${c.r || 'nova'} ${extra}"><i>${c.e ?? '?'}</i><b>${c.n}</b></span>`; };

/* ---------- agregação por filtro ---------- */
function agrega(f, p) {
  const usos = new Float64Array(N), vit = new Float64Array(N), usosEq = new Float64Array(N), vitEq = new Float64Array(N);
  for (const [lf, lp, c, u, v, ue, ve] of D.uso) if ((f < 0 || lf === f) && (p < 0 || lp === p)) { usos[c] += u; vit[c] += v; usosEq[c] += ue; vitEq[c] += ve; }
  let batalhas = 0;
  for (const [lf, lp, b] of D.volume) if ((f < 0 || lf === f) && (p < 0 || lp === p)) batalhas += b;
  return {usos, vit, usosEq, vitEq, batalhas};
}
function linhasMeta() {
  const a = agrega(tela.faixa, tela.periodo), l = [];
  for (let i = 0; i < N; i++) {
    const n = tela.eq ? a.usosEq[i] : a.usos[i], v = tela.eq ? a.vitEq[i] : a.vit[i];
    if (a.usos[i] < 500 || n < 300) continue;
    const [lo, hi] = wilson(v, n);
    l.push({i, uso: a.usos[i] / (2 * a.batalhas), vit: v / n, lo, hi, n});
  }
  return {l, batalhas: a.batalhas};
}

/* ---------- dispersão ---------- */
function dispersao() {
  const {l, batalhas} = linhasMeta(), svg = $('dispersao');
  const W = Math.max(320, svg.parentElement.clientWidth), H = Math.round(Math.max(380, Math.min(620, W * .72))), m = {e: 50, d: 16, t: 18, b: 46};
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  if (!l.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Poucas batalhas neste recorte. Tente outro filtro.</text>`; $('lista').innerHTML = ''; $('nota-meta').textContent = ''; return; }
  const maxUso = Math.max(...l.map(d => d.uso)) * 1.06, lo = Math.min(.44, ...l.map(d => d.vit)) - .012, hi = Math.max(.56, ...l.map(d => d.vit)) + .012;
  const x = v => m.e + Math.sqrt(v / maxUso) * (W - m.e - m.d), y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  let s = '';
  for (let t = Math.ceil(lo * 20) / 20; t < hi; t += .05) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(t)}" y2="${y(t)}"/><text class="eixo" x="${m.e - 8}" y="${y(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`;
  for (const t of [.01, .05, .1, .2, .3, .4, .5, .6].filter(t => t < maxUso)) s += `<line class="grade" x1="${x(t)}" x2="${x(t)}" y1="${m.t}" y2="${H - m.b}"/><text class="eixo" x="${x(t)}" y="${H - m.b + 18}" text-anchor="middle">${Math.round(t * 100)}%</text>`;
  s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(.5)}" y2="${y(.5)}"/>`;
  s += `<text class="titulo-eixo" x="${W - m.d}" y="${H - 8}" text-anchor="end">Taxa de uso (parcela dos decks com a carta)</text><text class="titulo-eixo" x="${m.e}" y="${m.t - 4}">Taxa de vitória</text>`;
  const ord = [...l].sort((a, b) => b.uso - a.uso), rot = new Set([...ord.slice(0, 7), ...[...l].sort((a, b) => b.vit - a.vit).slice(0, 4), ...[...l].sort((a, b) => a.vit - b.vit).slice(0, 3)].map(d => d.i));
  rot.add(tela.carta);
  const pontos = l.map(d => ({...d, px: x(d.uso), py: y(d.vit)}));
  s += pontos.map(d => `<circle class="pt${d.i === tela.carta ? ' sel' : ''}" data-i="${d.i}" cx="${d.px.toFixed(1)}" cy="${d.py.toFixed(1)}" r="${d.i === tela.carta ? 9 : 6.5}"/>`).join('');
  const postos = [];
  for (const d of pontos.filter(d => rot.has(d.i)).sort((a, b) => (b.i === tela.carta) - (a.i === tela.carta))) {
    const larg = C[d.i].n.length * 7.2 + 8, dir = d.px + 12 + larg < W - m.d, cx = dir ? d.px + 11 : d.px - 11 - larg;
    let cy = d.py + 4;
    if (postos.some(q => Math.abs(q.y - cy) < 14 && cx < q.x + q.w && q.x < cx + larg)) cy -= 15;
    if (postos.some(q => Math.abs(q.y - cy) < 14 && cx < q.x + q.w && q.x < cx + larg)) { if (d.i !== tela.carta) continue; }
    postos.push({x: cx, y: cy, w: larg});
    s += `<text class="rot${d.i === tela.carta ? ' sel' : ''}" x="${(dir ? d.px + 11 : d.px - 11).toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="${dir ? 'start' : 'end'}">${C[d.i].n}</text>`;
  }
  svg.innerHTML = s;
  svg._pontos = pontos;

  const ordem = {vit: (a, b) => b.lo - a.lo, uso: (a, b) => b.uso - a.uso, pior: (a, b) => a.hi - b.hi}[tela.ordem];
  const top = [...l].sort(ordem).slice(0, 12), esc = Math.max(.03, ...top.map(d => Math.abs(d.vit - .5)));
  $('lista').innerHTML = top.map(d => `<li><button type="button" data-i="${d.i}" aria-pressed="${d.i === tela.carta}">${carta(d.i)}<span class="uso">${pct(d.uso)} de uso</span><span class="barra${d.vit < .5 ? ' neg' : ''}" style="--v:${(Math.abs(d.vit - .5) / esc * 50).toFixed(1)}%"><i></i></span><b>${pct(d.vit)}</b></button></li>`).join('');
  $('nota-meta').textContent = `${int(batalhas)} batalhas neste recorte, ${l.length} cartas com amostra suficiente. A lista usa o limite do intervalo de confiança, para não premiar carta com poucas partidas.`;
}
function escolhe(i, rolar) {
  tela.carta = i; $('f-carta').value = i; dispersao(); ficha();
  if (rolar) $('carta').scrollIntoView({behavior: 'smooth', block: 'start'});
}

/* ---------- ficha da carta ---------- */
function linha(svg, valores, opcoes) {
  const W = Math.max(280, svg.parentElement.clientWidth), H = 190, m = {e: 44, d: 12, t: 12, b: 26}, datas = D.semanas.datas;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const ok = valores.filter(v => v != null);
  if (!ok.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Sem partidas nessa faixa.</text>`; return; }
  let lo = Math.min(...ok, opcoes.ref ?? Infinity), hi = Math.max(...ok, opcoes.ref ?? -Infinity); const folga = Math.max((hi - lo) * .18, .004); lo = Math.max(0, lo - folga); hi += folga;
  const t0 = Date.parse(datas[0]), t1 = Date.parse(datas[datas.length - 1]), x = i => m.e + (Date.parse(datas[i]) - t0) / (t1 - t0) * (W - m.e - m.d), y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  let s = '';
  for (const t of [lo + (hi - lo) * .1, (lo + hi) / 2, hi - (hi - lo) * .1]) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(t)}" y2="${y(t)}"/><text class="eixo" x="${m.e - 7}" y="${y(t) + 4}" text-anchor="end">${fmt(t * 100, hi - lo < .05 ? 1 : 0)}%</text>`;
  if (opcoes.ref != null) s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(opcoes.ref)}" y2="${y(opcoes.ref)}"/>`;
  let mesAnt = '';
  datas.forEach((d, i) => { const mes = d.slice(5, 7); if (mes !== mesAnt) { mesAnt = mes; s += `<text class="eixo" x="${x(i)}" y="${H - 7}" text-anchor="${i ? 'middle' : 'start'}">${MESES[+mes].slice(0, 3).toLowerCase()}</text>`; } });
  const pts = valores.map((v, i) => v == null ? null : {x: x(i), y: y(v), i, v}).filter(Boolean);
  s += `<polyline class="serie" points="${pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ')}"/>` + pts.map((p, k) => `<circle class="${k === pts.length - 1 ? 'fim' : 'no'}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${k === pts.length - 1 ? 4.5 : 2.6}"><title>Semana de ${datas[p.i].split('-').reverse().join('/')}: ${pct(p.v, 2)}</title></circle>`).join('');
  const ult = pts[pts.length - 1];
  s += `<text class="valor" x="${ult.x.toFixed(1)}" y="${(ult.y > m.t + 22 ? ult.y - 10 : ult.y + 20).toFixed(1)}" text-anchor="end">${pct(ult.v)}</text>`;
  svg.innerHTML = s;
  svg.setAttribute('aria-label', `${opcoes.nome} de ${C[tela.carta].n}: de ${pct(ok[0])} na primeira semana a ${pct(ok[ok.length - 1])} na última.`);
}
function duelos(el, itens) {
  const esc = Math.max(.08, ...itens.map(d => Math.abs(d.t - .5)));
  el.innerHTML = itens.map(d => `<li><button type="button" data-i="${d.i}">${carta(d.i)}<span class="barra${d.t < .5 ? ' neg' : ''}" style="--v:${(Math.abs(d.t - .5) / esc * 50).toFixed(1)}%"><i></i></span><b>${pct(d.t)}</b></button></li>`).join('') || '<li class="vazio">Sem amostra suficiente.</li>';
}
function ficha() {
  const a = tela.carta, c = C[a], g = agrega(-1, -1), todas = [];
  for (let i = 0; i < N; i++) if (g.usos[i] >= 500) todas.push({i, lo: wilson(g.vit[i], g.usos[i])[0], uso: g.usos[i]});
  const posV = [...todas].sort((x, y) => y.lo - x.lo).findIndex(d => d.i === a) + 1, posU = [...todas].sort((x, y) => y.uso - x.uso).findIndex(d => d.i === a) + 1;
  const [lo, hi] = wilson(g.vit[a], g.usos[a]);
  $('ficha').innerHTML = `${carta(a, 'grande')}
    <dl class="fatos">
      <div><dd>${pct(g.vit[a] / g.usos[a])}</dd><dt>de vitória na base toda, ${posV}ª entre ${todas.length} cartas<small>intervalo de ${pct(lo)} a ${pct(hi)}</small></dt></div>
      <div><dd>${pct(g.usos[a] / (2 * g.batalhas))}</dd><dt>dos decks levam a carta, ${posU}ª mais usada</dt></div>
      <div><dd>${g.usosEq[a] ? pct(g.vitEq[a] / g.usosEq[a]) : 'sem dado'}</dd><dt>de vitória em partidas com níveis equilibrados</dt></div>
    </dl>
    <p class="nota">${c.r ? RARIDADE[c.r] + ', ' + c.e + ' de elixir. ' : 'Carta nova, sem ficha na referência. '}${int(g.usos[a])} usos na base.</p>`;
  const S = D.semanas;
  linha($('g-uso'), S.usos[a].map((u, i) => S.batalhas[i] ? u / (2 * S.batalhas[i]) : null), {nome: 'Taxa de uso'});
  linha($('g-vit'), S.usos[a].map((u, i) => u >= 200 ? S.vitorias[a][i] / u : null), {nome: 'Taxa de vitória', ref: .5});
  const conf = [];
  for (let b = 0; b < N; b++) { if (b === a) continue; const w = D.confrontos[a * N + b], l = D.confrontos[b * N + a]; if (w + l >= 2000) conf.push({i: b, t: w / (w + l)}); }
  conf.sort((x, y) => y.t - x.t);
  duelos($('d-bom'), conf.slice(0, 5)); duelos($('d-ruim'), conf.slice(-5).reverse());
  const par = D.pares.filter(p => (p[0] === a || p[1] === a) && p[2] >= 2000).map(p => ({i: p[0] === a ? p[1] : p[0], t: p[3] / p[2]})).sort((x, y) => y.t - x.t);
  duelos($('d-par'), par.slice(0, 5));
}

/* ---------- barras ---------- */
function barras(svg, itens, o) {
  const W = Math.max(300, svg.parentElement.clientWidth), H = Math.round(Math.max(300, Math.min(420, W * .62))), m = {e: 46, d: 10, t: 26, b: 48};
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  if (!itens.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Poucas batalhas neste recorte.</text>`; return; }
  const lo = Math.min(o.base, ...itens.map(d => d.v)) - (o.folga || 0), hi = Math.max(o.base, ...itens.map(d => d.v)) + .02, y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  const passo = (W - m.e - m.d) / itens.length, larg = Math.min(46, passo - Math.max(2, passo * .16));
  let s = '';
  for (let t = Math.ceil(lo * 20) / 20; t <= hi; t += .05) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(t)}" y2="${y(t)}"/><text class="eixo" x="${m.e - 7}" y="${y(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`;
  itens.forEach((d, k) => {
    const cx = m.e + passo * (k + .5), y0 = y(o.base), y1 = y(d.v), topo = Math.min(y0, y1), alt = Math.max(2, Math.abs(y1 - y0));
    s += `<rect class="${d.v >= o.base ? 'b-cima' : 'b-baixo'}" x="${(cx - larg / 2).toFixed(1)}" y="${topo.toFixed(1)}" width="${larg.toFixed(1)}" height="${alt.toFixed(1)}" rx="3"><title>${d.r}: ${pct(d.v)} em ${int(d.n)} ${o.unidade}</title></rect>`;
    if (passo > 30 || k % 2 === 0) s += `<text class="valor pq" x="${cx.toFixed(1)}" y="${(d.v >= o.base ? y1 - 6 : y1 + 15).toFixed(1)}" text-anchor="middle">${fmt(d.v * 100, passo > 44 ? 1 : 0)}</text>`;
    if (passo > 34 || k % 2 === 0) s += `<text class="eixo" x="${cx.toFixed(1)}" y="${H - m.b + 18}" text-anchor="middle">${d.r}</text>`;
  });
  s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(o.base)}" y2="${y(o.base)}"/><text class="titulo-eixo" x="${W - m.d}" y="${H - 8}" text-anchor="end">${o.eixo}</text>`;
  svg.innerHTML = s;
}
function porDegrau(f) {
  const m = new Map();
  for (const [lf, g, n, w] of D.niveis) if (f < 0 || lf === f) { const t = m.get(g) || [0, 0]; t[0] += n; t[1] += w; m.set(g, t); }
  return [...m].sort((a, b) => a[0] - b[0]).map(([g, [n, w]]) => ({g, n, v: w / n}));
}
function nivel() {
  const f = +$('n-faixa').value;
  barras($('g-nivel'), porDegrau(f).filter(d => d.n >= 500).map(d => ({...d, r: fmt(d.g, d.g % 1 ? 1 : 0)})), {base: .5, unidade: 'batalhas', eixo: 'Vantagem de nível médio do deck, em níveis (a partir de)'});
}
function elixir() {
  const m = new Map();
  for (const [, e, n, w] of D.elixir) { const t = m.get(e) || [0, 0]; t[0] += n; t[1] += w; m.set(e, t); }
  const itens = [...m].sort((a, b) => a[0] - b[0]).map(([e, [n, w]]) => ({e, n, v: w / n, r: fmt(e, 2).replace(/0$/, '')})).filter(d => d.n >= 20000);
  barras($('g-elixir'), itens, {base: .5, folga: .02, unidade: 'usos', eixo: 'Custo médio de elixir do deck'});
  const melhor = [...itens].sort((a, b) => b.v - a.v)[0], pesado = itens[itens.length - 1], R = D.resumo;
  $('sub-elixir').textContent = `Decks de ${melhor.r} de elixir são os que mais vencem (${pct(melhor.v)}). A partir de 4,25 a taxa cai abaixo de 50%, e decks de ${pesado.r} ganham só ${pct(pesado.v)} das partidas.`;
  $('fatos-elixir').innerHTML = `<div><dd>${pct(R.deck_mais_barato_venceu)}</dd><dt>das batalhas foram vencidas pelo deck mais barato</dt></div><div><dd>${pct(R.deck_mais_caro_venceu)}</dd><dt>pelo deck mais caro. No restante, o custo era igual</dt></div>`;
}

/* ---------- decks ---------- */
function decks() {
  const f = $('d-faixa').value, l = (D.decks[f] || []).slice(0, 10);
  $('lista-decks').innerHTML = l.map((d, k) => { const [lo, hi] = wilson(d.v, d.n);
    return `<li><span class="pos">${k + 1}</span><div class="deck">${d.c.map(i => carta(i, 'mini')).join('')}</div><dl><div><dd>${pct(d.v / d.n)}</dd><dt>de vitória<small>${pct(lo)} a ${pct(hi)}</small></dt></div><div><dd>${int(d.n)}</dd><dt>partidas</dt></div><div><dd>${fmt(d.e, 2)}</dd><dt>de elixir</dt></div></dl></li>`; }).join('');
}

fetch('dados.json?v=1').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(dados => {
  D = dados; C = D.cartas; N = C.length; const R = D.resumo;
  $('h-total').textContent = fmt(R.batalhas / 1e6) + ' milhões';
  $('numeros').innerHTML = [[mi(R.batalhas), 'de batalhas, de ' + new Date(R.inicio + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long'}) + ' a ' + new Date(R.fim + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long', year: 'numeric'})],
    [mi(R.jogadores), 'de jogadores diferentes'], [mi(R.decks_distintos), 'de decks distintos, ' + pct(R.usados_uma_vez / R.decks_distintos, 0) + ' vistos uma única vez'], [int(R.cartas), 'cartas em jogo']]
    .map(([n, t]) => `<div><dd>${n}</dd><dt>${t}</dt></div>`).join('');
  const melhor = D.decks['Todas'][0];
  $('mao').innerHTML = melhor.c.map((i, k) => `<div style="--k:${k}">${carta(i, 'grande')}</div>`).join('');
  $('mao-leg').innerHTML = `O deck mais forte da base venceu <b>${pct(melhor.v / melhor.n)}</b> de ${int(melhor.n)} partidas.`;

  const opF = '<option value="-1">Todas as faixas</option>' + D.faixas.map((f, i) => `<option value="${i}">${NOME_FAIXA[f]}</option>`).join('');
  $('f-faixa').innerHTML = opF; $('n-faixa').innerHTML = opF;
  $('f-periodo').innerHTML = '<option value="-1">Todo o período</option>' + D.periodos.map((p, i) => `<option value="${i}">${nomePeriodo(p)}</option>`).join('');
  $('d-faixa').innerHTML = '<option value="Todas">Todas as faixas</option>' + D.faixas.map(f => `<option value="${f}">${NOME_FAIXA[f]}</option>`).join('');
  $('f-carta').innerHTML = C.map((c, i) => `<option value="${i}">${c.n}</option>`).join('');
  const g = agrega(-1, -1); tela.carta = [...Array(N).keys()].filter(i => g.usos[i] > 50000).sort((a, b) => g.vit[b] / g.usos[b] - g.vit[a] / g.usos[a])[0];

  $('f-faixa').addEventListener('change', e => { tela.faixa = +e.target.value; dispersao(); });
  $('f-periodo').addEventListener('change', e => { tela.periodo = +e.target.value; dispersao(); });
  $('f-eq').addEventListener('change', e => { tela.eq = e.target.checked; dispersao(); });
  $('ordem').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tela.ordem = b.dataset.o; $('ordem').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); dispersao(); });
  $('lista').addEventListener('click', e => { const b = e.target.closest('button'); if (b) escolhe(+b.dataset.i, true); });
  $('f-carta').addEventListener('change', e => escolhe(+e.target.value));
  for (const id of ['d-bom', 'd-ruim', 'd-par']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) escolhe(+b.dataset.i); });
  const svg = $('dispersao'), dica = $('dica');
  const perto = e => { const r = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k; let m = null, md = 26 * 26;
    for (const p of svg._pontos || []) { const d = (p.px - px) ** 2 + (p.py - py) ** 2; if (d < md) { md = d; m = p; } } return m; };
  svg.addEventListener('pointermove', e => { const p = perto(e); svg.querySelectorAll('.pt.hover').forEach(c => c.classList.remove('hover')); if (!p) { dica.hidden = true; svg.style.cursor = ''; return; }
    svg.querySelector(`.pt[data-i="${p.i}"]`).classList.add('hover'); svg.style.cursor = 'pointer';
    dica.innerHTML = `<b>${C[p.i].n}</b><span>${pct(p.uso)} de uso</span><span>${pct(p.vit)} de vitória (${pct(p.lo)} a ${pct(p.hi)})</span><span>${int(p.n)} usos</span>`; dica.hidden = false;
    const a = svg.parentElement.getBoundingClientRect(), x = Math.min(Math.max(e.clientX - a.left + 14, 4), a.width - dica.offsetWidth - 4), y = e.clientY - a.top;
    dica.style.left = x + 'px'; dica.style.top = (y > dica.offsetHeight + 20 ? y - dica.offsetHeight - 12 : y + 18) + 'px'; });
  svg.addEventListener('pointerleave', () => { dica.hidden = true; });
  svg.addEventListener('click', e => { const p = perto(e); if (p) { dica.hidden = true; escolhe(p.i, true); } });

  $('n-faixa').addEventListener('change', nivel);
  $('d-faixa').addEventListener('change', decks);
  const dg = porDegrau(-1), de = g0 => dg.find(d => d.g === g0), ate1 = dg.filter(d => d.g < 1).reduce((s, d) => s + d.n, 0) / dg.reduce((s, d) => s + d.n, 0);
  $('sub-nivel').textContent = `Com um nível médio de vantagem, o deck de nível maior vence ${pct(de(1).v)} das vezes. Com dois, ${pct(de(2).v)}. É preciso abrir cinco níveis para chegar a ${pct(de(5).v, 0)}.`;
  $('fatos-nivel').innerHTML = `<div><dd>${pct(ate1, 0)}</dd><dt>das batalhas têm menos de um nível de diferença entre os decks</dt></div><div><dd>${pct(R.niveis_iguais)}</dd><dt>têm os dois decks exatamente no mesmo nível</dt></div>`;
  $('sub-decks').textContent = `São ${mi(R.decks_distintos)} de decks diferentes, e ${pct(R.usados_uma_vez / R.decks_distintos, 0)} deles apareceram uma única vez. Os 100 mais usados somam ${pct(R.parcela_top100, 0)} das partidas. Estes são os que mais vencem entre os que têm volume.`;
  $('m-jog').textContent = mi(R.jogadores).replace(' mi', ' milhões'); $('m-ini').textContent = new Date(R.inicio + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long'}); $('m-fim').textContent = new Date(R.fim + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long', year: 'numeric'});

  $('f-carta').value = tela.carta;
  dispersao(); ficha(); nivel(); elixir(); decks();
  let espera; addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => { dispersao(); ficha(); nivel(); elixir(); }, 160); });
}).catch(erro => {
  console.error(erro);
  $('mao-leg').textContent = 'Os dados não carregaram. Verifique a conexão e recarregue a página.';
});
