import { html, montar, $, fmt, dataCurta, dataBR, nomeMes, norm } from '../util.js';
import { aviso, linha, ponto } from '../ui.js';
import { editar, duplicar } from './lancar.js';
import { pagamento } from './meses.js';
import { quando, versoes } from './versoes.js';

export const titulo = 'Lista';
const f = { busca: '', pessoa: '', destino: '', mes: '', conferir: false };
let aberto = null; let limite = 60;
export const filtrar = (x) => { Object.assign(f, { busca: '', pessoa: '', destino: '', mes: '', conferir: false }, x); limite = 60; };


export function pintar(el, ctx) {
  const d = ctx.dados; const meses = [...new Set(d.lancamentos.map((l) => l.mesRef))].sort().reverse();
  const op = (v, n, atual) => html`<option value="${v}"${v === atual && html` selected`}>${n}</option>`;
  montar(el, html`<div class="form filtros" data-livre><label>Buscar<input id="busca" type="search" autocomplete="off" value="${f.busca}"></label>
    <div class="duas"><label>Pessoa<select id="f-pessoa">${op('', 'Todas', f.pessoa)}${d.pessoas.map((p) => op(p.id, p.nome, f.pessoa))}</select></label><label>Destino<select id="f-destino">${op('', 'Todos', f.destino)}${d.destinos.map((x) => op(x.id, x.nome, f.destino))}</select></label></div>
    <div class="duas"><label>Mês<select id="f-mes">${op('', 'Todos', f.mes)}${meses.map((m) => op(m, nomeMes(m), f.mes))}</select></label><label class="marca"><input id="f-conferir" type="checkbox"${f.conferir && html` checked`}> Só a conferir</label></div></div><div id="itens"></div>`);
  const itens = () => {
    if (f.conferir) return conferir($('#itens', el), ctx);
    const b = norm(f.busca); const num = f.busca.trim();
    const ls = d.lancamentos.filter((l) => (!f.pessoa || l.pessoaId === f.pessoa) && (!f.mes || l.mesRef === f.mes) && (!f.destino || l.partes.some((p) => p.destinoId === f.destino))
      && (!b || norm([ctx.nome(l.pessoaId), l.obs, dataBR(l.data), ...l.partes.map((p) => ctx.destino(p.destinoId)?.nome)].join(' ')).includes(b) || fmt(l.total).includes(num)))
      .sort((x, y) => y.data.localeCompare(x.data) || y.criadoEm - x.criadoEm || (x.id < y.id ? 1 : -1));
    const valor = (l) => (f.destino ? l.partes.reduce((a, p) => a + (p.destinoId === f.destino ? p.valor : 0), 0) : l.total);
    montar($('#itens', el), html`<section class="bl"><div class="lin"><h2>${ls.length} ${ls.length === 1 ? 'lançamento' : 'lançamentos'}</h2><b class="num">${fmt(ls.reduce((a, l) => a + valor(l), 0))}</b></div>
      ${ls.length === 0 && html`<p class="sub">Nada por aqui. ${d.lancamentos.length ? 'Mude os filtros.' : 'Use Lançar para registrar o primeiro.'}</p>`}
      ${ls.slice(0, limite).map((l) => html`<button type="button" class="lan" data-lanc="${l.id}" aria-expanded="${String(aberto === l.id)}"><span class="sub">${dataCurta(l.data)}</span><span>${ctx.nome(l.pessoaId)}<small>${l.partes.map((p) => ponto(ctx.destino(p.destinoId)))}</small>${l.obs && html`<small>${l.obs}</small>`}</span><b class="num">${fmt(valor(l))}</b></button>
        ${aberto === l.id && html`<div class="abre">${l.partes.map((p) => linha(ponto(ctx.destino(p.destinoId)), p.valor))}<p class="sub">Mês de referência: ${nomeMes(l.mesRef)}. ${l.origem === 'planilha' ? 'Veio da planilha.' : `Lançado por ${ctx.nome(l.criadoPor)} em ${quando(l.criadoEm)}.`}${l.alteradoEm !== l.criadoEm && ` Alterado por ${ctx.nome(l.alteradoPor)} em ${quando(l.alteradoEm)}.`}</p>
          <div class="botoes"><button type="button" class="sec" data-fazer="editar">Editar</button><button type="button" class="sec" data-fazer="duplicar">Duplicar</button>${l.historico.length > 0 && html`<button type="button" class="sec" data-fazer="versoes">Versões</button>`}<button type="button" class="sec perigo" data-fazer="apagar">Apagar</button></div></div>`}`)}
      ${ls.length > limite && html`<button type="button" class="sec" data-mais>Mostrar mais</button>`}</section>`);
  };
  el.oninput = (e) => { if (e.target.id === 'busca') { f.busca = e.target.value; limite = 60; itens(); } };
  el.onchange = (e) => { const c = { 'f-pessoa': 'pessoa', 'f-destino': 'destino', 'f-mes': 'mes' }[e.target.id]; if (c) f[c] = e.target.value; if (e.target.id === 'f-conferir') f.conferir = e.target.checked; limite = 60; itens(); };
  el.onclick = (e) => {
    const l = e.target.closest('[data-lanc]'); const b = e.target.closest('[data-fazer]');
    if (l) { aberto = aberto === l.dataset.lanc ? null : l.dataset.lanc; itens(); }
    if (e.target.closest('[data-mais]')) { limite += 60; itens(); }
    const fn = e.target.closest('[data-forn]');
    if (fn && e.target.closest('[data-ok]')) { ctx.loja.editar(fn.dataset.forn, { aConferir: false }); aviso('Conferido', () => ctx.loja.editar(fn.dataset.forn, { aConferir: true })); }
    if (fn && e.target.closest('[data-editar]')) pagamento(ctx, { id: fn.dataset.forn });
    if (!b) return;
    const id = aberto;
    if (b.dataset.fazer === 'editar') { aberto = null; itens(); editar(ctx, id); }
    if (b.dataset.fazer === 'duplicar') duplicar(ctx, id);
    if (b.dataset.fazer === 'versoes') versoes(ctx, id);
    if (b.dataset.fazer === 'apagar') { aberto = null; ctx.loja.apagar(id); aviso('Apagado. Fica 180 dias na Lixeira.', () => ctx.loja.restaurar(id)); }
  };
  itens();
}
function conferir(el, ctx) {
  const fs = ctx.dados.fornecedores.filter((x) => x.aConferir);
  montar(el, html`<section class="bl"><h2>${fs.length} a conferir</h2>${fs.length === 0 && html`<p class="sub">Tudo conferido.</p>`}${fs.map((x) => html`<div class="lan-fixo" data-forn="${x.id}"><div class="lin">${ponto(ctx.destino(x.destinoId))}<b class="num">${fmt(x.valor)}</b></div><p class="sub">Pago ao fornecedor até ${nomeMes(x.mesRef)}. Veja se o valor é esse mesmo.</p><div class="botoes"><button type="button" class="sec" data-ok>Está certo</button><button type="button" class="sec" data-editar>Corrigir</button></div></div>`)}</section>`);
}
