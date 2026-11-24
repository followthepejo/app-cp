import { html, montar, fmt, mesCurto } from '../util.js';
import { ponto } from '../ui.js';
import { cota, pago, pagoTotal, participa, atrasos } from '../regras/planos.js';
import { cobertoPor } from '../regras/resumo.js';
import { principal } from './inicio.js';
import { filtrar } from './lista.js';

export const titulo = 'Pessoa';
export function pintar(el, ctx) {
  const d = ctx.dados; const id = ctx.params.id; const p = ctx.loja.reg(id);
  if (!p || p.apagadoEm) { ctx.ir('inicio'); return; }
  const ds = d.destinos.filter((x) => (!x.arquivado && participa(x, id)) || pagoTotal(d, id, x.id));
  const meses = [...new Set(d.lancamentos.filter((l) => l.pessoaId === id).map((l) => l.mesRef))].sort().reverse();
  const c = principal(d); const at = atrasos(d, id, ctx.mes);
  montar(el, html`<section class="destaque"><p class="sub">${p.nome} já colocou</p><p class="g">${fmt(ds.reduce((a, x) => a + pagoTotal(d, id, x.id), 0))}</p>${c && html`<p class="sub">Já cobriu ${fmt(cobertoPor(d, id, c.id))} da parte de ${fmt(cota(c, id))} em ${c.nome}</p>`}</section>
    ${at.length > 0 && html`<p class="avs">Meses anteriores em aberto: ${fmt(at.reduce((a, x) => a + x.valor, 0))}</p>`}
    <section class="bl"><h2>Por destino</h2><div class="roda"><table><thead><tr><th>Destino</th><th>Colocou</th><th>Falta</th></tr></thead><tbody>${ds.map((x) => html`<tr><td>${ponto(x)}</td><td>${fmt(pagoTotal(d, id, x.id))}</td><td>${x.forma === 'contrato' ? fmt(Math.max(0, cota(x, id) - pagoTotal(d, id, x.id))) : '-'}</td></tr>`)}</tbody></table></div>
      ${c && d.destinos.some((x) => x.quitaId === c.id) && html`<p class="sub">Parte do que falta em ${c.nome} sai da caixinha.</p>`}</section>
    <section class="bl"><h2>Mês a mês</h2>${meses.length === 0 ? html`<p class="sub">Ainda sem lançamentos.</p>` : html`<div class="roda"><table><thead><tr><th>Mês</th>${ds.map((x) => html`<th>${x.nome}</th>`)}<th>Total</th></tr></thead><tbody>${meses.map((m) => html`<tr><td>${mesCurto(m)}</td>${ds.map((x) => { const v = pago(d, id, x.id, m); return html`<td>${v ? fmt(v) : '-'}</td>`; })}<td><b>${fmt(ds.reduce((a, x) => a + pago(d, id, x.id, m), 0))}</b></td></tr>`)}</tbody></table></div>`}</section>
    <div class="botoes"><button type="button" class="prim" data-lancar>Lançar para ${p.nome}</button><button type="button" class="sec" data-lista>Ver lançamentos</button></div>`);
  el.onclick = (e) => {
    if (e.target.closest('[data-lancar]')) ctx.ir('lancar', { quem: id });
    if (e.target.closest('[data-lista]')) { filtrar({ pessoa: id }); ctx.ir('lista'); }
  };
}
