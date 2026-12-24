import { html, montar, $, fmt, lerCentavos, nomeMes, somarMes, dataBR, dataValida, AVISO_DATA } from '../util.js';
import { aviso, erroEm, janela, ponto } from '../ui.js';
import { devido, falta, limitesMeses, pago, participa } from '../regras/planos.js';
import { arrecadado, sugestaoPagamento } from '../regras/fornecedores.js';
import { botaoVersoes, versoes } from './versoes.js';

export const titulo = 'Meses';
let mes = null;
export function pintar(el, ctx) {
  mes ??= ctx.mes;
  const { de, ate } = limitesMeses(ctx.dados, ctx.mes);
  if (mes < de) mes = de; if (mes > ate) mes = ate;
  const d = ctx.dados; const ds = d.destinos.filter((x) => !x.arquivado || arrecadado(d, x.id, mes));
  const ps = d.pessoas.filter((p) => !p.arquivada || ds.some((x) => pago(d, p.id, x.id, mes)));
  const celula = (p, x) => {
    const g = pago(d, p.id, x.id, mes); const f = x.arquivado ? 0 : falta(d, p.id, x, mes);
    if (x.forma !== 'contrato') return g ? fmt(g) : '-';
    if (f) return html`<span class="fa"><small>falta</small>${fmt(f)}</span>${g > 0 && html`<small>pagou ${fmt(g)}</small>`}`;
    if (!g && !(participa(x, p.id) && devido(x, p.id, mes))) return '-';
    return html`<span class="ok">✓ ${fmt(g)}</span>`;
  };
  const fornecedores = (x) => d.fornecedores.filter((y) => y.destinoId === x.id && y.mesRef === mes);
  montar(el, html`<div class="mes"><button type="button" class="sec" data-anda="-1"${mes <= de && html` disabled`}>Anterior</button><b>${nomeMes(mes)}</b><button type="button" class="sec" data-anda="1"${mes >= ate && html` disabled`}>Próximo</button></div>
    <section class="bl"><h2>Quem já pagou</h2><div class="roda"><table class="grade"><thead><tr><th>Pessoa</th>${ds.map((x) => html`<th>${x.nome}</th>`)}</tr></thead><tbody>
      ${ps.map((p) => html`<tr><td>${p.nome}</td>${ds.map((x) => html`<td>${celula(p, x)}</td>`)}</tr>`)}
      <tr class="soma"><td>Total</td>${ds.map((x) => html`<td>${fmt(arrecadado(d, x.id, mes))}</td>`)}</tr></tbody></table></div></section>
    <section class="bl"><h2>Pago ao fornecedor</h2>${ds.filter((x) => x.forma !== 'caixinha').map((x) => html`<div class="lan-fixo"><div class="lin"><span>${ponto(x)}<small class="sub">arrecadado ${fmt(arrecadado(d, x.id, mes))}</small></span><button type="button" class="sec" data-pagar="${x.id}">${fornecedores(x).length ? 'Outro pagamento' : 'Marcar pago'}</button></div>
      ${fornecedores(x).map((y) => html`<div class="lin"><span class="ok">✓ pago ${fmt(y.valor)} em ${dataBR(y.data)}${y.meio === 'caixinha' && ' pela caixinha'}${y.aConferir && html` <em class="fa">a conferir</em>`}</span><span class="botoes"><button type="button" class="sec" data-mudar="${y.id}">Editar</button>${botaoVersoes(y)}<button type="button" class="sec perigo" data-tirar="${y.id}">Apagar</button></span></div>`)}</div>`)}</section>`);
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.anda) { mes = somarMes(mes, Number(b.dataset.anda)); ctx.redesenhar(); }
    if (b.dataset.pagar) pagamento(ctx, { destinoId: b.dataset.pagar, mesRef: mes });
    if (b.dataset.versoes) versoes(ctx, b.dataset.versoes);
    if (b.dataset.mudar) pagamento(ctx, { id: b.dataset.mudar });
    if (b.dataset.tirar) { const id = b.dataset.tirar; ctx.loja.apagar(id); aviso('Pagamento apagado', () => ctx.loja.restaurar(id)); }
  };
}

// Registrar ou corrigir um pagamento feito ao fornecedor.
export function pagamento(ctx, { id = null, destinoId, mesRef }) {
  const r = id ? ctx.loja.reg(id) : { destinoId, mesRef, valor: sugestaoPagamento(ctx.dados, destinoId, mesRef), data: ctx.hoje };
  janela(`Pagamento: ${ctx.destino(r.destinoId)?.nome || ''}`, html`<div class="form"><p class="sub">${nomeMes(r.mesRef)}</p><label>Valor<input id="f-valor" inputmode="numeric" data-moeda autocomplete="off" value="${r.valor ? fmt(r.valor) : ''}"></label><label>Data<input id="f-data" type="date" value="${r.data}"></label><p id="erro" role="alert"></p><button type="button" class="prim" id="f-salvar">Salvar pagamento</button></div>`, (d, fechar) => {
    $('#f-salvar', d).onclick = () => {
      const valor = lerCentavos($('#f-valor', d).value); const data = $('#f-data', d).value;
      if (!valor || !data) { erroEm(d, 'Preencha o valor (ex.: 390,00) e a data.'); return; }
      if (!dataValida(data)) { erroEm(d, AVISO_DATA); return; }
      fechar();
      if (id) { ctx.loja.editar(id, { valor, data, aConferir: false }); aviso('Pagamento alterado'); return; }
      const n = ctx.loja.criar('fornecedor', { destinoId, mesRef, valor, data, aConferir: false, meio: 'arrecadado', retiradaId: null });
      aviso(`Pago: ${fmt(valor)}`, () => ctx.loja.apagar(n.id));
    };
  });
}
