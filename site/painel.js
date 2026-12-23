'use strict';
const $ = id => document.getElementById(id);
const fmt = (v, casas = 1) => v.toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
const int = v => Math.round(v).toLocaleString('pt-BR');
const pct = (v, casas = 1) => fmt(v * 100, casas) + '%';
const mi = v => fmt(v / 1e6) + ' mi';
// Ícones oficiais das cartas, servidos pela Supercell. O painel só aponta para eles, sem copiar nem alterar.
const IMAGENS = 'https://api-assets.clashroyale.com/cards/300/';
const NOME_FAIXA = {'Até 10k': 'Até 10 mil', '10-12k': '10 a 12 mil', '12-13k': '12 a 13 mil', '13-14k': '13 a 14 mil', '14k+': '14 mil ou mais', 'Ranqueada': 'Modo ranqueado'};
const MESES = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomePeriodo = p => (p.endsWith('/05') ? 'Abril e maio' : MESES[+p.slice(5, 7)]) + ' de ' + p.slice(0, 4);
const RARIDADE = {common: 'Comum', rare: 'Rara', epic: 'Épica', legendary: 'Lendária', champion: 'Campeã'};
const TIERS = [['S', .525], ['A', .51], ['B', .495], ['C', .475], ['D', 0]];

let D, C, N, LINHAS = [];
const tela = {faixa: -1, periodo: -1, eq: false, piso: false, ordem: 'vit', carta: 0, tab: {k: 'vit', d: -1}};
// os nomes vêm do JSON e entram em HTML e em atributos: sem escape, uma aspa ou um sinal de menor quebraria a marcação
const esc = t => String(t).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

// intervalo de Wilson a 95%: margem de erro de uma proporção, estável com amostra pequena
function wilson(v, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = v / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
const iniciais = n => n.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
// arte da carta; se a imagem não existir ou não carregar, fica a ficha com as iniciais.
// Com o nome escrito ao lado ela é enfeite (some do leitor de tela, que leria as iniciais); sozinha, vale como imagem com nome.
function arte(i, elixir, sozinha) {
  const c = C[i], comElixir = elixir && c.e != null;
  return `<span class="arte" data-n="${esc(iniciais(c.n))}" title="${esc(c.n)}" ${sozinha ? `role="img" aria-label="${esc(c.n)}${comElixir ? `, ${esc(c.e)} de elixir` : ''}"` : 'aria-hidden="true"'}>${c.i ? `<img src="${IMAGENS}${esc(c.i)}.png" alt="" loading="lazy" width="302" height="363" onload="this.parentNode.classList.add('ok')" onerror="this.remove()">` : ''}${comElixir ? `<i>${esc(c.e)}</i>` : ''}</span>`;
}
const chip = i => `<span class="chip">${arte(i)}<b>${esc(C[i].n)}</b></span>`;

/* ---------- agregação por filtro ---------- */
function agrega(f, p) {
  const usos = new Float64Array(N), vit = new Float64Array(N), usosEq = new Float64Array(N), vitEq = new Float64Array(N);
  // as batalhas com conta parada no piso de troféus (terceiro campo = 1) só entram se a pessoa pedir
  for (const [lf, lp, ps, c, u, v, ue, ve] of D.uso) if ((tela.piso || !ps) && (f < 0 || lf === f) && (p < 0 || lp === p)) { usos[c] += u; vit[c] += v; usosEq[c] += ue; vitEq[c] += ve; }
  let batalhas = 0;
  for (const [lf, lp, ps, b] of D.volume) if ((tela.piso || !ps) && (f < 0 || lf === f) && (p < 0 || lp === p)) batalhas += b;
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

/* ---------- dispersão, lista e tier list ---------- */
function meta() {
  const {l, batalhas} = linhasMeta(), svg = $('dispersao');
  const W = Math.max(320, svg.parentElement.clientWidth), H = Math.round(Math.max(400, Math.min(640, W * .74))), m = {e: 46, d: 22, t: 30, b: 46};
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  if (!l.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Poucas batalhas neste recorte. Tente outro filtro.</text>`; $('lista').innerHTML = ''; $('tiers').innerHTML = ''; $('nota-meta').textContent = ''; LINHAS = []; tabela(); return; }
  const maxUso = Math.max(...l.map(d => d.uso)) * 1.06, lo = Math.min(.44, ...l.map(d => d.vit)) - .015, hi = Math.max(.56, ...l.map(d => d.vit)) + .015;
  const x = v => m.e + Math.sqrt(v / maxUso) * (W - m.e - m.d), y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  const t = W < 520 ? 22 : 28, th = t * 1.2;
  let s = '';
  for (let k = Math.ceil(lo * 20) / 20; k < hi; k += .05) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(k)}" y2="${y(k)}"/><text class="eixo" x="${m.e - 8}" y="${y(k) + 4}" text-anchor="end">${Math.round(k * 100)}%</text>`;
  for (const k of [.01, .05, .1, .2, .3, .4, .5, .6].filter(k => k < maxUso)) s += `<line class="grade" x1="${x(k)}" x2="${x(k)}" y1="${m.t}" y2="${H - m.b}"/><text class="eixo" x="${x(k)}" y="${H - m.b + 18}" text-anchor="middle">${Math.round(k * 100)}%</text>`;
  s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(.5)}" y2="${y(.5)}"/>`;
  s += `<text class="titulo-eixo" x="${W - m.d}" y="${H - 8}" text-anchor="end">Taxa de uso (parcela dos decks com a carta)</text><text class="titulo-eixo" x="${m.e}" y="${m.t - 12}">Taxa de vitória</text>`;
  // 124 imagens empilhadas não se leem: o ponto é o padrão e a arte fica para as 15 mais usadas e a carta escolhida
  const comArte = new Set([...l].sort((a, b) => b.uso - a.uso).slice(0, 15).map(d => d.i)); comArte.add(tela.carta);
  const pontos = l.map(d => ({...d, px: x(d.uso), py: y(d.vit)})).sort((a, b) => (a.i === tela.carta) - (b.i === tela.carta) || comArte.has(a.i) - comArte.has(b.i) || a.uso - b.uso);
  s += pontos.map(d => { const sel = d.i === tela.carta, k = sel ? 1.5 : 1, c = C[d.i], arteAqui = comArte.has(d.i) && c.i;
    return `<g class="pt${sel ? ' sel' : ''}" data-i="${d.i}">${sel ? `<circle class="aro" cx="${d.px.toFixed(1)}" cy="${d.py.toFixed(1)}" r="${(t * .95).toFixed(1)}"/>` : ''}<circle class="base" cx="${d.px.toFixed(1)}" cy="${d.py.toFixed(1)}" r="5.5"/>${arteAqui ? `<image href="${IMAGENS}${esc(c.i)}.png" x="${(d.px - t * k / 2).toFixed(1)}" y="${(d.py - th * k / 2).toFixed(1)}" width="${t * k}" height="${th * k}"/>` : ''}</g>`; }).join('');
  const sel = pontos.find(d => d.i === tela.carta);
  if (sel) { const acima = sel.py > m.t + t * 1.6, lado = sel.px < 90 ? 'start' : sel.px > W - 90 ? 'end' : 'middle'; s += `<text class="rot" x="${sel.px.toFixed(1)}" y="${(acima ? sel.py - t * 1.12 : sel.py + t * 1.45).toFixed(1)}" text-anchor="${lado}">${esc(C[sel.i].n)}</text>`; }
  svg.innerHTML = s;
  svg._pontos = pontos;
  LINHAS = l; tabela();

  const ordem = {vit: (a, b) => b.lo - a.lo, uso: (a, b) => b.uso - a.uso, pior: (a, b) => a.hi - b.hi}[tela.ordem];
  const top = [...l].sort(ordem).slice(0, 10), escala = Math.max(.03, ...top.map(d => Math.abs(d.vit - .5)));
  $('lista').innerHTML = top.map((d, k) => `<li><button type="button" data-i="${d.i}" aria-pressed="${d.i === tela.carta}"><span class="pos">${k + 1}</span>${arte(d.i)}<span class="quem"><b>${esc(C[d.i].n)}</b><small>${pct(d.uso)} de uso</small></span><span class="barra${d.vit < .5 ? ' neg' : ''}" style="--v:${(Math.abs(d.vit - .5) / escala * 50).toFixed(1)}%"><i></i></span><b class="num">${pct(d.vit)}</b></button></li>`).join('');
  $('nota-meta').textContent = `${int(batalhas)} batalhas neste recorte, ${l.length} cartas com amostra suficiente. A ordem usa o limite inferior do intervalo de confiança, para não premiar carta com poucas partidas.`;

  $('tiers').innerHTML = TIERS.map(([nome, piso], k) => {
    const teto = k ? TIERS[k - 1][1] : 2, cartas = l.filter(d => d.lo >= piso && d.lo < teto).sort((a, b) => b.lo - a.lo);
    return `<div class="tier t-${nome}"><div class="rotulo"><b>${nome}</b><small>${k === TIERS.length - 1 ? 'abaixo de ' + fmt(teto * 100) + '%' : fmt(piso * 100) + '% ou mais'}</small></div><div class="cartas">${cartas.map(d => `<button type="button" data-i="${d.i}" aria-label="${esc(C[d.i].n)}, ${pct(d.vit)} de vitória">${arte(d.i)}</button>`).join('') || '<span class="vazio">Nenhuma carta</span>'}</div></div>`; }).join('');
}

/* ---------- tabela com todas as cartas: a alternativa em texto à dispersão ---------- */
const COLUNAS = {nome: 'carta', uso: 'taxa de uso', vit: 'taxa de vitória', lo: 'limite inferior do intervalo', n: 'número de usos'};
function tabela() {
  const {k, d} = tela.tab, nome = (a, b) => C[a.i].n.localeCompare(C[b.i].n, 'pt-BR');
  const ordem = k === 'nome' ? (a, b) => d * nome(a, b) : (a, b) => d * (a[k] - b[k]) || nome(a, b);
  // só a coluna ordenada leva aria-sort; nas outras o atributo sai, como no padrão de tabela ordenável da WAI-ARIA
  $('tabela-cartas').querySelectorAll('thead th').forEach(th => { if (th.firstElementChild.dataset.k === k) th.setAttribute('aria-sort', d > 0 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort'); });
  $('corpo-cartas').innerHTML = [...LINHAS].sort(ordem).map(c => `<tr${c.i === tela.carta ? ' class="sel"' : ''}><th scope="row"><button type="button" data-i="${c.i}"${c.i === tela.carta ? ' aria-current="true"' : ''}>${chip(c.i)}</button></th><td>${pct(c.uso)}</td><td>${pct(c.vit)}</td><td>${pct(c.lo)} a ${pct(c.hi)}</td><td>${int(c.n)}</td></tr>`).join('')
    || '<tr><td class="vazio" colspan="5">Poucas batalhas neste recorte. Tente outro filtro.</td></tr>';
}
function escolhe(i, rolar) {
  // a lista e a tier list são refeitas; o foco do teclado volta para o mesmo botão
  const foco = document.activeElement, dono = foco?.closest?.('#lista,#tiers,#matriz,#corpo-cartas,#d-bom,#d-ruim,#d-par')?.id, qual = foco?.dataset?.i;
  tela.carta = i; $('f-carta').value = i; meta(); ficha();
  if (dono && !rolar) $(dono).querySelector(`button[data-i="${qual}"]`)?.focus({preventScroll: true});
  if (rolar) { $('carta').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'}); $('t-carta').setAttribute('tabindex', '-1'); $('t-carta').focus({preventScroll: true}); }
}

/* ---------- ficha da carta ---------- */
function linha(svg, valores, opcoes) {
  const W = Math.max(280, svg.parentElement.clientWidth), H = 200, m = {e: 46, d: 14, t: 16, b: 28}, datas = D.semanas.datas;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const ok = valores.filter(v => v != null);
  if (!ok.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Sem partidas nessa faixa.</text>`; svg.setAttribute('aria-label', `${opcoes.nome} de ${C[tela.carta].n} por semana: sem partidas nessa faixa.`); return; }
  let lo = Math.min(...ok, opcoes.ref ?? Infinity), hi = Math.max(...ok, opcoes.ref ?? -Infinity); const folga = Math.max((hi - lo) * .2, .004); lo = Math.max(0, lo - folga); hi += folga;
  const t0 = Date.parse(datas[0]), t1 = Date.parse(datas[datas.length - 1]), x = i => m.e + (Date.parse(datas[i]) - t0) / (t1 - t0) * (W - m.e - m.d), y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  let s = '';
  for (const k of [lo + (hi - lo) * .1, (lo + hi) / 2, hi - (hi - lo) * .1]) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(k)}" y2="${y(k)}"/><text class="eixo" x="${m.e - 7}" y="${y(k) + 4}" text-anchor="end">${fmt(k * 100, hi - lo < .05 ? 1 : 0)}%</text>`;
  if (opcoes.ref != null) s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(opcoes.ref)}" y2="${y(opcoes.ref)}"/>`;
  let mesAnt = '';
  datas.forEach((d, i) => { const mes = d.slice(5, 7); if (mes !== mesAnt) { mesAnt = mes; s += `<text class="eixo" x="${x(i)}" y="${H - 8}" text-anchor="${i ? 'middle' : 'start'}">${MESES[+mes].slice(0, 3).toLowerCase()}</text>`; } });
  const pts = valores.map((v, i) => v == null ? null : {x: x(i), y: y(v), i, v}).filter(Boolean);
  s += `<polygon class="area" points="${pts[0].x.toFixed(1)},${H - m.b} ${pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ')} ${pts[pts.length - 1].x.toFixed(1)},${H - m.b}"/>`;
  s += `<polyline class="serie" points="${pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ')}"/>` + pts.map((p, k) => `<circle class="${k === pts.length - 1 ? 'fim' : 'no'}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${k === pts.length - 1 ? 5 : 2.4}"><title>Semana de ${datas[p.i].split('-').reverse().join('/')}: ${pct(p.v, 2)}</title></circle>`).join('');
  const ult = pts[pts.length - 1];
  s += `<text class="valor" x="${ult.x.toFixed(1)}" y="${(ult.y > m.t + 24 ? ult.y - 12 : ult.y + 22).toFixed(1)}" text-anchor="end">${pct(ult.v)}</text>`;
  svg.innerHTML = s;
  svg.setAttribute('aria-label', `${opcoes.nome} de ${C[tela.carta].n}: de ${pct(ok[0])} na primeira semana a ${pct(ok[ok.length - 1])} na última.`);
}
function duelos(el, itens) {
  const escala = Math.max(.08, ...itens.map(d => Math.abs(d.t - .5)));
  el.innerHTML = itens.map(d => `<li><button type="button" data-i="${d.i}">${chip(d.i)}<span class="barra${d.t < .5 ? ' neg' : ''}" style="--v:${(Math.abs(d.t - .5) / escala * 50).toFixed(1)}%"><i></i></span><b class="num">${pct(d.t)}</b></button></li>`).join('') || '<li class="vazio">Sem amostra suficiente.</li>';
}
function ficha() {
  const a = tela.carta, c = C[a], g = agrega(-1, -1), todas = [];
  for (let i = 0; i < N; i++) if (g.usos[i] >= 500) todas.push({i, lo: wilson(g.vit[i], g.usos[i])[0], uso: g.usos[i]});
  const posV = [...todas].sort((x, y) => y.lo - x.lo).findIndex(d => d.i === a) + 1, posU = [...todas].sort((x, y) => y.uso - x.uso).findIndex(d => d.i === a) + 1;
  const [lo, hi] = wilson(g.vit[a], g.usos[a]);
  $('ficha').innerHTML = !posV ? `<div class="retrato r-${esc(c.r || 'nova')}">${arte(a)}<div><h3>${esc(c.n)}</h3><p>Poucas partidas neste recorte para calcular as taxas.</p></div></div>` : `<div class="retrato r-${esc(c.r || 'nova')}">${arte(a)}<div><h3>${esc(c.n)}</h3><p>${[c.r && RARIDADE[c.r], c.e != null && c.e + ' de elixir'].filter(Boolean).join(', ') || 'Carta nova'}</p><p>${int(g.usos[a])} usos na base</p></div></div>
    <dl class="fatos">
      <div><dt>de vitória, ${posV}ª entre ${todas.length} cartas<small>intervalo de ${pct(lo)} a ${pct(hi)}</small></dt><dd>${pct(g.vit[a] / g.usos[a])}</dd></div>
      <div><dt>dos decks levam a carta, ${posU}ª mais usada</dt><dd>${pct(g.usos[a] / (2 * g.batalhas))}</dd></div>
      <div><dt>de vitória com níveis equilibrados</dt><dd>${g.usosEq[a] ? pct(g.vitEq[a] / g.usosEq[a]) : 'sem dado'}</dd></div>
    </dl>`;
  const S = D.semanas;
  linha($('g-uso'), S.usos[a].map((u, i) => S.batalhas[i] ? u / (2 * S.batalhas[i]) : null), {nome: 'Taxa de uso'});
  linha($('g-vit'), S.usos[a].map((u, i) => u >= 200 ? S.vitorias[a][i] / u : null), {nome: 'Taxa de vitória', ref: .5});
  const conf = [];
  for (let b = 0; b < N; b++) { if (b === a) continue; const w = D.confrontos[a * N + b], l = D.confrontos[b * N + a]; if (w + l >= 2000) conf.push({i: b, t: w / (w + l)}); }
  conf.sort((x, y) => y.t - x.t);
  duelos($('d-bom'), conf.slice(0, 5)); duelos($('d-ruim'), conf.slice(-5).reverse());
  duelos($('d-par'), D.parceiras[a].slice(0, 5).map(([i, n, v]) => ({i, t: v / n})));
}

/* ---------- matriz de confrontos ---------- */
let CORES;
function corDivergente(t) {
  if (!CORES) { const css = getComputedStyle(document.documentElement), cor = n => css.getPropertyValue(n).split(',').map(Number); CORES = {neutro: cor('--mz-neutro'), pos: cor('--mz-pos'), neg: cor('--mz-neg')}; }
  const k = Math.max(-1, Math.min(1, (t - .5) / .12)), a = CORES.neutro, b = k >= 0 ? CORES.pos : CORES.neg, f = Math.abs(k);
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * f)).join(',')})`;
}
function matriz() {
  const g = agrega(-1, -1), top = [...Array(N).keys()].sort((a, b) => g.usos[b] - g.usos[a]).slice(0, 16);
  // tabela de verdade: o leitor de tela anuncia a carta da linha e a da coluna a cada célula. A imagem do cabeçalho
  // é enfeite, o nome vai em texto oculto; a célula mostra o número redondo e guarda a frase completa.
  let s = `<caption><span class="oculto">Taxa de vitória da carta da linha contra a carta da coluna, entre as 16 cartas mais usadas.</span></caption><thead><tr><th scope="col"><span class="oculto">Carta</span></th>${top.map(b => `<th scope="col">${arte(b)}<span class="oculto">${esc(C[b].n)}</span></th>`).join('')}</tr></thead><tbody>`;
  for (const a of top) s += `<tr><th scope="row"><button type="button" data-i="${a}">${chip(a)}</button></th>${top.map(b => { if (a === b) return '<td class="cel eu"><span class="oculto">mesma carta</span></td>';
    const w = D.confrontos[a * N + b], l = D.confrontos[b * N + a], t = w / (w + l);
    if (!(w + l)) return '<td class="cel"><span class="oculto">sem batalhas</span></td>';
    return `<td class="cel" style="background:${corDivergente(t)}" title="${esc(C[a].n)} contra ${esc(C[b].n)}: ${pct(t)} em ${int(w + l)} batalhas"><span aria-hidden="true">${Math.round(t * 100)}</span><span class="oculto">${pct(t)} em ${int(w + l)} batalhas</span></td>`; }).join('')}</tr>`;
  $('matriz').innerHTML = s + '</tbody>';
}

/* ---------- barras ---------- */
function barras(svg, itens, o) {
  const W = Math.max(300, svg.parentElement.clientWidth), H = Math.round(Math.max(300, Math.min(420, W * .62))), m = {e: 46, d: 10, t: 28, b: 50};
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  if (!itens.length) { svg.innerHTML = `<text class="vazio" x="${W / 2}" y="${H / 2}">Poucas batalhas neste recorte.</text>`; return; }
  const lo = Math.min(o.base, ...itens.map(d => d.v)) - (o.folga || 0), hi = Math.max(o.base, ...itens.map(d => d.v)) + .02, y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  const passo = (W - m.e - m.d) / itens.length, larg = Math.min(48, passo - Math.max(2, passo * .18));
  let s = '';
  for (let k = Math.ceil(lo * 20) / 20; k <= hi; k += .05) s += `<line class="grade" x1="${m.e}" x2="${W - m.d}" y1="${y(k)}" y2="${y(k)}"/><text class="eixo" x="${m.e - 7}" y="${y(k) + 4}" text-anchor="end">${Math.round(k * 100)}%</text>`;
  itens.forEach((d, k) => {
    const cx = m.e + passo * (k + .5), y0 = y(o.base), y1 = y(d.v), topo = Math.min(y0, y1), alt = Math.max(2, Math.abs(y1 - y0));
    s += `<rect class="${d.v >= o.base ? 'b-cima' : 'b-baixo'}" x="${(cx - larg / 2).toFixed(1)}" y="${topo.toFixed(1)}" width="${larg.toFixed(1)}" height="${alt.toFixed(1)}" rx="4"><title>${d.r}: ${pct(d.v)} em ${int(d.n)} ${o.unidade}</title></rect>`;
    if (passo > 30 || k % 2 === 0) s += `<text class="valor pq" x="${cx.toFixed(1)}" y="${(d.v >= o.base ? y1 - 7 : y1 + 16).toFixed(1)}" text-anchor="middle">${fmt(d.v * 100, passo > 44 ? 1 : 0)}</text>`;
    if (passo > 34 || k % 2 === 0) s += `<text class="eixo" x="${cx.toFixed(1)}" y="${H - m.b + 18}" text-anchor="middle">${d.r}</text>`;
  });
  s += `<line class="meio" x1="${m.e}" x2="${W - m.d}" y1="${y(o.base)}" y2="${y(o.base)}"/><text class="titulo-eixo" x="${W - m.d}" y="${H - 8}" text-anchor="end">${W < 440 && o.eixoCurto || o.eixo}</text>`;
  svg.innerHTML = s;
}
function porDegrau(f) {
  const m = new Map();
  for (const [lf, g, n, w] of D.niveis) if (f < 0 || lf === f) { const t = m.get(g) || [0, 0]; t[0] += n; t[1] += w; m.set(g, t); }
  return [...m].sort((a, b) => a[0] - b[0]).map(([g, [n, w]]) => ({g, n, v: w / n}));
}
function nivel() {
  barras($('g-nivel'), porDegrau(+$('n-faixa').value).filter(d => d.n >= 500).map(d => ({...d, r: fmt(d.g, d.g % 1 ? (d.g * 4 % 2 ? 2 : 1) : 0)})).filter(d => d.g <= 3), {base: .5, unidade: 'batalhas', eixo: 'Vantagem de nível médio do deck, em níveis (a partir de)', eixoCurto: 'Vantagem de nível (a partir de)'});
}
function elixir() {
  const m = new Map();
  for (const [, e, n, w] of D.elixir) { const t = m.get(e) || [0, 0]; t[0] += n; t[1] += w; m.set(e, t); }
  const itens = [...m].sort((a, b) => a[0] - b[0]).map(([e, [n, w]]) => ({e, n, v: w / n, r: fmt(e, 2).replace(/0$/, '')})).filter(d => d.n >= 20000);
  barras($('g-elixir'), itens, {base: .5, folga: .02, unidade: 'usos', eixo: 'Custo médio de elixir do deck'});
  const melhor = [...itens].sort((a, b) => b.v - a.v)[0], pesado = itens[itens.length - 1], R = D.resumo;
  const virada = itens.find((d, k) => d.v < .5 && itens.slice(k).every(x => x.v < .5));
  $('sub-elixir').textContent = `Decks de ${melhor.r} de elixir são os que mais vencem (${pct(melhor.v)}). ${virada ? `A partir de ${virada.r} a taxa cai abaixo de 50%, e decks` : 'Decks'} de ${pesado.r} ganham só ${pct(pesado.v)} das partidas.`;
  $('fatos-elixir').innerHTML = `<div><dt>das batalhas foram vencidas pelo deck mais barato</dt><dd>${pct(R.deck_mais_barato_venceu)}</dd></div><div><dt>pelo deck mais caro. No restante, o custo era igual</dt><dd>${pct(R.deck_mais_caro_venceu)}</dd></div>`;
}

/* ---------- decks ---------- */
function decks() {
  const l = (D.decks[$('d-faixa').value] || []).slice(0, 10);
  $('lista-decks').innerHTML = l.map((d, k) => { const [lo, hi] = wilson(d.v, d.n);
    return `<li><span class="pos">${k + 1}</span><div class="deck">${d.c.map(i => arte(i, true, true)).join('')}</div><dl><div><dt>de vitória<small>${pct(lo)} a ${pct(hi)}</small></dt><dd>${pct(d.v / d.n)}</dd></div><div><dt>partidas</dt><dd>${int(d.n)}</dd></div><div><dt>de elixir</dt><dd>${fmt(d.e, 2)}</dd></div></dl></li>`; }).join('');
}

/* ---------- efeito ajustado (modelo) ---------- */
// O arquivo do modelo é opcional: se faltar, o bloco simplesmente não aparece.
function ajuste() {
  fetch('modelo.json?v=6').then(r => r.ok ? r.json() : null).then(M => {
    if (!M) return;
    const indice = new Map(C.map((c, i) => [c.n, i])), l = M.cartas.filter(c => indice.has(c.n) && c.usos >= 20000).map(c => ({...c, i: indice.get(c.n)}));
    const porPp = [...l].sort((a, b) => b.pp - a.pp), porTaxa = [...l].sort((a, b) => b.taxa - a.taxa);
    l.forEach(c => { c.sobe = porTaxa.indexOf(c) - porPp.indexOf(c); });
    const escala = Math.max(...l.map(c => Math.abs(c.pp)));
    const linha = (c, extra) => `<li><button type="button" data-i="${c.i}">${chip(c.i)}<span class="barra${c.pp < 0 ? ' neg' : ''}" style="--v:${(Math.abs(c.pp) / escala * 50).toFixed(1)}%"><i></i></span><b class="num">${extra ?? (c.pp >= 0 ? '+' : '−') + fmt(Math.abs(c.pp))}</b></button></li>`;
    $('aj-bom').innerHTML = porPp.slice(0, 5).map(c => linha(c)).join('');
    $('aj-ruim').innerHTML = porPp.slice(-5).reverse().map(c => linha(c)).join('');
    $('aj-sobe').innerHTML = [...l].sort((a, b) => b.sobe - a.sobe).slice(0, 5).map(c => linha(c, `${porTaxa.indexOf(c) + 1}ª → ${porPp.indexOf(c) + 1}ª`)).join('');
    const A = M.meta.avaliacao;
    $('nota-ajuste').textContent = `Valores em pontos percentuais de vitória, trocando uma carta média por esta contra um deck médio. Regressão logística sobre ${int(M.meta.batalhas)} batalhas, sem as contas paradas no piso; cada nível de vantagem multiplica a chance de vitória por ${fmt(M.nivel.razao_de_chances, 2)}. Treinado até ${new Date(M.meta.treino.ate + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long'})} e testado no que veio depois: acerta mais que só o nível (AUC de ${fmt(A.nivel_e_cartas.auc, 2)} contra ${fmt(A.so_nivel.auc, 2)}), mas o resultado de uma partida continua difícil de prever. O modelo soma os efeitos das cartas e não vê habilidade nem combinações.`;
    for (const id of ['aj-bom', 'aj-ruim', 'aj-sobe']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) escolhe(+b.dataset.i, true); });
    $('ajuste').hidden = false;
  }).catch(() => {});
}

fetch('dados.json?v=6').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(dados => {
  D = dados; C = D.cartas; N = C.length; const R = D.resumo;
  const data = (d, ano) => new Date(d + 'T12:00').toLocaleDateString('pt-BR', {day: 'numeric', month: 'long', ...(ano ? {year: 'numeric'} : {})});
  $('h-total').textContent = fmt(R.batalhas / 1e6) + ' milhões';
  $('numeros').innerHTML = [[mi(R.batalhas), 'de batalhas, de ' + data(R.inicio) + ' a ' + data(R.fim, true)], [mi(R.jogadores), 'de jogadores diferentes'],
    [mi(R.decks_distintos), 'de decks distintos, ' + pct(R.usados_uma_vez / R.decks_distintos, 0) + ' vistos uma única vez'], [int(R.cartas), 'cartas em jogo']].map(([n, t]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('');
  const melhor = D.decks['Todas'][0];
  $('mao').innerHTML = melhor.c.map(i => arte(i, true, true)).join('');
  $('mao-taxa').textContent = pct(melhor.v / melhor.n) + ' de vitória';
  $('mao-leg').textContent = `${melhor.c.map(i => C[i].n).join(', ')}. ${int(melhor.n)} partidas, ${fmt(melhor.e, 2)} de elixir em média.`;

  const opF = '<option value="-1">Todas as faixas</option>' + D.faixas.map((f, i) => `<option value="${i}">${NOME_FAIXA[f]}</option>`).join('');
  $('f-faixa').innerHTML = opF; $('n-faixa').innerHTML = opF;
  $('f-periodo').innerHTML = '<option value="-1">Todo o período</option>' + D.periodos.map((p, i) => `<option value="${i}">${nomePeriodo(p)}</option>`).join('');
  $('d-faixa').innerHTML = '<option value="Todas">Todas as faixas</option>' + D.faixas.map(f => `<option value="${f}">${NOME_FAIXA[f]}</option>`).join('');
  $('f-carta').innerHTML = C.map((c, i) => `<option value="${i}">${esc(c.n)}</option>`).join('');
  const g = agrega(-1, -1); tela.carta = [...Array(N).keys()].filter(i => g.usos[i] > 500000 && C[i].i).sort((a, b) => g.vit[b] / g.usos[b] - g.vit[a] / g.usos[a])[0];

  $('f-faixa').addEventListener('change', e => { tela.faixa = +e.target.value; meta(); });
  $('f-periodo').addEventListener('change', e => { tela.periodo = +e.target.value; meta(); });
  $('f-eq').addEventListener('change', e => { tela.eq = e.target.checked; meta(); });
  $('f-piso').addEventListener('change', e => { tela.piso = e.target.checked; meta(); ficha(); matriz(); });
  const P = R.piso;
  $('nota-piso').textContent = `${int(P.contas)} contas ficam paradas no piso de troféus: jogam muito, quase não saem do lugar e vencem só ${pct(P.taxa_de_vitoria, 0)} das partidas. Elas estão em ${pct(P.parcela_em_14k, 0)} das batalhas de 14 mil troféus ou mais e distorcem a taxa das cartas, por isso ficam de fora das contas, a menos que você as inclua.`;
  $('ordem').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tela.ordem = b.dataset.o; $('ordem').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); meta(); });
  for (const id of ['lista', 'tiers', 'matriz', 'corpo-cartas']) $(id).addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) escolhe(+b.dataset.i, true); });
  $('tabela-cartas').tHead.addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return;
    // de novo na mesma coluna inverte; coluna nova começa pelo que mais interessa: nome de A a Z, números do maior para o menor
    const k = b.dataset.k, d = tela.tab.k === k ? -tela.tab.d : k === 'nome' ? 1 : -1; tela.tab = {k, d}; tabela();
    $('aviso-ordem').textContent = `Tabela ordenada por ${COLUNAS[k]}, em ordem ${d > 0 ? 'crescente' : 'decrescente'}.`; });
  $('f-carta').addEventListener('change', e => escolhe(+e.target.value));
  for (const id of ['d-bom', 'd-ruim', 'd-par']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) escolhe(+b.dataset.i); });
  const svg = $('dispersao'), dica = $('dica');
  const perto = e => { const r = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k; let m = null, md = 24 * 24;
    for (const p of svg._pontos || []) { const d = (p.px - px) ** 2 + (p.py - py) ** 2; if (d < md) { md = d; m = p; } } return m; };
  const some = () => { dica.hidden = true; svg.querySelectorAll('.pt.hover').forEach(c => c.classList.remove('hover')); };
  const mostra = (p, cx, cy) => { svg.querySelectorAll('.pt.hover').forEach(c => c.classList.remove('hover')); svg.querySelector(`.pt[data-i="${p.i}"]`)?.classList.add('hover');
    dica.innerHTML = `${arte(p.i)}<div><b>${esc(C[p.i].n)}</b><span>${pct(p.uso)} de uso</span><span>${pct(p.vit)} de vitória</span><span>entre ${pct(p.lo)} e ${pct(p.hi)}</span></div>`; dica.hidden = false;
    const a = svg.parentElement.getBoundingClientRect(), x = Math.min(Math.max(cx - a.left + 16, 4), a.width - dica.offsetWidth - 4), y = cy - a.top;
    dica.style.left = x + 'px'; dica.style.top = (y > dica.offsetHeight + 24 ? y - dica.offsetHeight - 14 : y + 20) + 'px'; };
  svg.addEventListener('pointermove', e => { const p = perto(e); if (!p) { some(); svg.style.cursor = ''; return; } svg.style.cursor = 'pointer'; mostra(p, e.clientX, e.clientY); });
  svg.addEventListener('pointerleave', some);
  // no toque não existe pointermove antes do clique: a dica abre aqui, depois que a carta foi escolhida e o gráfico refeito
  svg.addEventListener('click', e => { const p = perto(e); if (!p) { some(); return; } escolhe(p.i); mostra(p, e.clientX, e.clientY); });
  // a dica precisa fechar sem tirar o ponteiro do lugar: Escape no teclado, toque fora do gráfico no celular
  addEventListener('keydown', e => { if (e.key === 'Escape') some(); });
  addEventListener('pointerdown', e => { if (!dica.hidden && !svg.contains(e.target)) some(); });

  $('n-faixa').addEventListener('change', nivel);
  $('d-faixa').addEventListener('change', decks);
  const dg = porDegrau(-1), de = g0 => dg.find(d => d.g === g0);
  $('sub-nivel').textContent = `Meio nível médio de vantagem já leva o deck mais forte a vencer ${pct(de(.5).v, 0)} das vezes. Com um nível são ${pct(de(1).v, 0)}, e com dois, ${pct(de(2).v, 0)}.`;
  $('fatos-nivel').innerHTML = `<div><dt>das batalhas têm menos de meio nível de diferença entre os decks</dt><dd>${pct(R.menos_de_meio_nivel, 0)}</dd></div><div><dt>têm os dois decks exatamente no mesmo nível</dt><dd>${pct(R.niveis_iguais, 0)}</dd></div>`;
  $('sub-decks').textContent = `São ${mi(R.decks_distintos)} de decks diferentes, e ${pct(R.usados_uma_vez / R.decks_distintos, 0)} deles apareceram uma única vez. Os 100 mais usados somam ${pct(R.parcela_top100, 0)} das partidas. Estes são os que mais vencem entre os que têm volume.`;
  $('m-jog').textContent = mi(R.jogadores).replace(' mi', ' milhões'); $('m-ini').textContent = data(R.inicio); $('m-fim').textContent = data(R.fim, true);

  $('f-carta').value = tela.carta;
  meta(); ficha(); matriz(); nivel(); elixir(); decks();

  const el = new Map(); for (const [, e, n, w] of D.elixir) { const t = el.get(e) || [0, 0]; t[0] += n; t[1] += w; el.set(e, t); }
  const pesado = [...el].sort((a, b) => a[0] - b[0]).filter(([, [n]]) => n >= 20000).pop(), g2 = agrega(-1, -1), popular = [...Array(N).keys()].sort((a, b) => g2.usos[b] - g2.usos[a])[0];
  $('achados').innerHTML = [
    ['#nivel', pct(de(2).v, 0), 'das vezes vence o deck que tem dois níveis de vantagem. Nível pesa mais do que qualquer carta.', 'Ver a curva de nível'],
    ['#elixir', pct(pesado[1][1] / pesado[1][0], 0), `é o quanto vencem os decks mais caros, de ${fmt(pesado[0], 2).replace(/0$/, '')} de elixir. Os leves passam de 51%.`, 'Ver o custo de elixir'],
    ['#meta', pct(g2.vit[popular] / g2.usos[popular]), `é o quanto vence ${esc(C[popular].n)}, a carta mais usada. Popular não é o mesmo que forte.`, 'Ver todas as cartas'],
  ].map(([h, n, t, v]) => `<li><a href="${h}"><b>${n}</b><span>${t}</span><small>${v}</small></a></li>`).join('');
  let espera, larg = innerWidth; addEventListener('resize', () => { if (innerWidth === larg) return; larg = innerWidth; clearTimeout(espera); espera = setTimeout(() => { meta(); ficha(); nivel(); elixir(); }, 160); });
  if (R.qualidade) { const Q = R.qualidade, rep = Object.values(Q.descartadas).reduce((a, b) => a + b, 0);
    $('m-fresco').textContent = `A batalha mais recente é de ${new Date(Q.batalha_mais_recente + 'Z').toLocaleString('pt-BR', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC'})} (UTC); a última carga leu ${int(Q.arquivos)} arquivos e descartou ${int(rep)} linhas repetidas ou incompletas.`; }
  ajuste();
}).catch(erro => {
  console.error(erro);
  $('erro').textContent = 'O painel não conseguiu carregar os dados. Verifique a conexão e recarregue a página.';
  $('erro').hidden = false;
});
