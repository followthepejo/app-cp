// Aba da caixinha: saldo informado, aportes, retiradas, rendimento e sobra prevista.
import { html, montar, $, fmt, lerCentavos, mesDe, mesCurto, dataBR, dataCurta, dataValida, AVISO_DATA } from '../util.js';
import { aviso, chips, cor, erroEm, janela, linha, porcento, segmentos } from '../ui.js';
import { colocado, retirado, ultimoSaldo, saldoAtual, liquido, rendimento, meta, sobra, mesAMes, movimentos, pagoPelaCaixinha } from '../regras/caixinha.js';
import { pagoTotal, participa } from '../regras/planos.js';
import { quitarComCaixinha } from '../regras/fornecedores.js';
import { editar as editarLancamento } from './lancar.js';
import { botaoVersoes, versoes } from './versoes.js';

export const titulo = 'Caixinha';
let qual = null; let acao = 'saldo'; let quem = null; let todos = false;
const TIPOS = { aporte: 'Aporte', retirada: 'Retirada', saldo: 'Saldo informado' };

export function pintar(el, ctx) {
  const d = ctx.dados; const cxs = d.destinos.filter((x) => x.forma === 'caixinha' && !x.arquivado);
  const cx = cxs.find((x) => x.id === qual) || cxs[0];
  if (!cx) { montar(el, html`<section class="bl"><h2>Nenhuma caixinha</h2><p class="sub">Crie uma em Destinos, com a forma Caixinha.</p><button type="button" class="prim" data-criar>Ir para Destinos</button></section>`); el.onclick = (e) => { if (e.target.closest('[data-criar]')) ctx.ir('destinos'); }; return; }
  const id = cx.id; quem ??= ctx.lig.pessoaId;
  const contrato = d.destinos.find((x) => x.id === cx.quitaId);
  const u = ultimoSaldo(d, id); const base = saldoAtual(d, id) ?? liquido(d, id); const rend = rendimento(d, id); const ret = retirado(d, id);
  const alvo = contrato ? Math.max(0, meta(d, id) - pagoPelaCaixinha(d, contrato.id)) : 0; const sb = sobra(d, id, ctx.mes);
  const pessoas = d.pessoas.filter((p) => !p.arquivada && participa(cx, p.id));
  const porP = d.pessoas.map((p) => [p, pagoTotal(d, p.id, id)]).filter(([p, v]) => v || (!p.arquivada && participa(cx, p.id))).sort((a, b) => b[1] - a[1]); const maior = porP[0]?.[1] || 0;
  const ms = mesAMes(d, id); const mov = movimentos(d, id);
  const acoes = [['saldo', 'Saldo'], ['aporte', 'Aporte'], ['retirada', 'Retirada'], ...(contrato ? [['quitar', 'Quitar contrato']] : [])];
  if (!acoes.some(([a]) => a === acao)) acao = 'saldo';
  montar(el, html`${cxs.length > 1 && chips(cxs.map((x) => [x.id, x.nome]), id, 'qual')}
    <section class="destaque"><p class="sub">${u ? `Saldo em ${cx.nome}` : `Colocado em ${cx.nome}`}</p><p class="g">${fmt(base)}</p><p class="sub">${u ? `O banco mostrou ${fmt(u.valor)} em ${dataBR(u.data)}` : 'Falta informar o saldo do banco'}</p>
      ${alvo > 0 && html`${segmentos([[cor(cx), base]], alvo, `${fmt(base)} de ${fmt(alvo)}`)}<p class="sub">${Math.floor(porcento(base, alvo))}% dos ${fmt(alvo)} que quitam ${contrato.nome}${cx.quitaMes && ` em ${mesCurto(cx.quitaMes)}`}</p>`}</section>
    <section class="bl">${linha('Colocado do bolso', colocado(d, id))}${ret > 0 && linha('Retirado', -ret)}${linha(`Rendimento${u ? ` até ${dataBR(u.data)}` : ''}`, rend === null ? 'sem saldo ainda' : rend < 0 ? 'confira' : rend)}${sb !== null && linha('Sobra prevista', sb)}
      ${rend !== null && rend < 0 && html`<p class="avs">O saldo está ${fmt(-rend)} menor que o colocado. Confira os lançamentos.</p>`}</section>
    <section class="bl form">${chips(acoes, acao, 'acao')}${acao === 'aporte' && chips(pessoas.map((p) => [p.id, p.nome]), quem, 'quem')}
      <div class="duas"><label>${acao === 'saldo' ? 'Saldo no banco' : 'Valor'}<input id="cx-valor" inputmode="numeric" data-moeda autocomplete="off" placeholder="0,00" value="${acao === 'quitar' && alvo > 0 ? fmt(alvo) : ''}"></label><label>Data<input id="cx-data" type="date" value="${ctx.hoje}"></label></div>
      ${acao === 'retirada' && html`<label>Motivo<input id="cx-motivo" autocomplete="off" maxlength="120"></label>`}${acao === 'quitar' && html`<p class="sub">Registra o pagamento de ${contrato.nome} e a retirada da caixinha juntos.</p>`}
      <p id="erro" role="alert"></p><button type="button" class="prim" id="cx-salvar">${{ saldo: 'Salvar saldo', aporte: 'Salvar aporte', retirada: 'Salvar retirada', quitar: 'Registrar pagamento' }[acao]}</button></section>
    <section class="bl"><div class="lin"><h2>Quanto cada um colocou</h2><b class="num">${fmt(porP.reduce((a, x) => a + x[1], 0))}</b></div>${porP.map(([p, v]) => html`<div class="pess-fixa">${linha(p.nome, v)}<div class="barra" data-larg="${porcento(v, maior).toFixed(2)}"><i class="${cor(cx)}" data-peso="1" title="${p.nome}: ${fmt(v)}"></i></div></div>`)}</section>
    ${ms.length > 0 && html`<section class="bl"><h2>Mês a mês</h2><div class="roda"><table><thead><tr><th>Mês</th><th>Colocado</th><th>Retirado</th><th>Acumulado</th><th>Saldo</th><th>Rendeu até aqui</th></tr></thead><tbody>${ms.map((m) => html`<tr><td>${mesCurto(m.mes)}</td><td>${m.colocado ? fmt(m.colocado) : '-'}</td><td>${m.retirado ? fmt(m.retirado) : '-'}</td><td>${fmt(m.acumulado)}</td><td>${m.saldo === null ? '-' : fmt(m.saldo)}</td><td>${m.rendimento === null ? '-' : m.rendimento < 0 ? 'confira' : fmt(m.rendimento)}</td></tr>`)}</tbody></table></div></section>
    <section class="bl"><h2>Por pessoa em cada mês</h2><div class="roda"><table><thead><tr><th>Mês</th>${porP.map(([p]) => html`<th>${p.nome}</th>`)}</tr></thead><tbody>${ms.map((m) => html`<tr><td>${mesCurto(m.mes)}</td>${porP.map(([p]) => html`<td>${m.porPessoa[p.id] ? fmt(m.porPessoa[p.id]) : '-'}</td>`)}</tr>`)}</tbody></table></div></section>`}
    <section class="bl"><div class="lin"><h2>Movimentos</h2><span class="sub">${mov.length}</span></div>${mov.slice(0, todos ? mov.length : 10).map((m) => html`<div class="lan-fixo" data-mov="${m.id}" data-mov-tipo="${m.tipo}"><div class="lin"><span><span class="sub">${dataCurta(m.data)}</span> ${m.pessoaId ? ctx.nome(m.pessoaId) : m.motivo || TIPOS[m.tipo]}<small class="sub">${TIPOS[m.tipo]}</small></span><b class="num">${fmt(m.tipo === 'retirada' ? -m.valor : m.valor)}</b></div><div class="botoes"><button type="button" class="sec" data-editar>Editar</button>${botaoVersoes(ctx.loja.reg(m.id))}<button type="button" class="sec perigo" data-apagar>Apagar</button></div></div>`)}
      ${mov.length > 10 && html`<button type="button" class="sec" data-todos>${todos ? 'Ver menos' : 'Ver todos'}</button>`}</section>`);

  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.qual) { qual = b.dataset.qual; ctx.redesenhar(); }
    if (b.dataset.acao) { acao = b.dataset.acao; ctx.redesenhar(); }
    if (b.dataset.quem) { quem = b.dataset.quem; for (const x of el.querySelectorAll('[data-quem]')) x.setAttribute('aria-pressed', String(x === b)); }
    if (b.dataset.todos !== undefined) { todos = !todos; ctx.redesenhar(); }
    if (b.id === 'cx-salvar') salvar();
    if (b.dataset.versoes) versoes(ctx, b.dataset.versoes);
    const m = b.closest('[data-mov]');
    if (m && b.dataset.editar !== undefined) editarMovimento(ctx, m.dataset.mov, m.dataset.movTipo);
    if (m && b.dataset.apagar !== undefined) apagarMovimento(ctx, m.dataset.mov, id);
  };
  function salvar() {
    const valor = lerCentavos($('#cx-valor', el).value); const data = $('#cx-data', el).value;
    if (valor === null || (!valor && acao !== 'saldo') || !data) { erroEm(el, 'Preencha o valor (ex.: 390,00) e a data.'); return; }
    if (!dataValida(data)) { erroEm(el, AVISO_DATA); return; }
    if (acao === 'aporte' && !pessoas.some((p) => p.id === quem)) { erroEm(el, 'Escolha quem fez o aporte.'); return; }
    if (acao === 'saldo') { const r = ctx.loja.criar('saldo', { destinoId: id, data, valor }); aviso('Saldo salvo', () => ctx.loja.apagar(r.id)); }
    if (acao === 'aporte') { const r = ctx.loja.criar('lancamento', { pessoaId: quem, data, mesRef: mesDe(data), total: valor, partes: [{ destinoId: id, valor }], obs: '', origem: '' }); aviso(`Aporte salvo: ${ctx.nome(quem)}, ${fmt(valor)}`, () => ctx.loja.apagar(r.id)); }
    if (acao === 'retirada') { const r = ctx.loja.criar('retirada', { destinoId: id, data, valor, motivo: $('#cx-motivo', el).value.trim() || 'Retirada' }); aviso('Retirada salva', () => ctx.loja.apagar(r.id)); }
    if (acao === 'quitar') {
      const { fornecedor, retirada } = quitarComCaixinha({ caixaId: id, contratoId: contrato.id, valor, data, mesRef: mesDe(data), motivo: `Pagamento de ${contrato.nome}` });
      ctx.loja.criar('fornecedor', fornecedor); ctx.loja.criar('retirada', retirada);
      aviso('Pagamento registrado', () => ctx.loja.apagar(fornecedor.id));
    }
  }
}
function editarMovimento(ctx, id, tipo) {
  if (tipo === 'aporte') { editarLancamento(ctx, id); return; }
  const r = ctx.loja.reg(id);
  janela(`Editar: ${TIPOS[tipo]}`, html`<div class="form"><label>Valor<input id="m-valor" inputmode="numeric" data-moeda autocomplete="off" value="${fmt(r.valor)}"></label><label>Data<input id="m-data" type="date" value="${r.data}"></label>${tipo === 'retirada' && html`<label>Motivo<input id="m-motivo" autocomplete="off" maxlength="120" value="${r.motivo}"></label>`}<p id="erro" role="alert"></p><button type="button" class="prim" id="m-salvar">Salvar</button></div>`, (d, fechar) => {
    $('#m-salvar', d).onclick = () => {
      const valor = lerCentavos($('#m-valor', d).value); const data = $('#m-data', d).value;
      if (valor === null || (!valor && tipo !== 'saldo') || !data) { erroEm(d, 'Preencha o valor (ex.: 390,00) e a data.'); return; }
      if (!dataValida(data)) { erroEm(d, AVISO_DATA); return; }
      fechar(); ctx.loja.editar(id, { valor, data, ...(tipo === 'retirada' ? { motivo: $('#m-motivo', d).value.trim() || 'Retirada' } : {}) }); aviso('Alterado');
    };
  });
}
// Apagar um aporte que veio de um Pix dividido tira só a parte da caixinha.
function apagarMovimento(ctx, id, caixaId) {
  const r = ctx.loja.reg(id);
  if (r.tipo === 'lancamento' && r.partes.some((p) => p.destinoId !== caixaId)) {
    const partes = r.partes.filter((p) => p.destinoId !== caixaId); const antes = { partes: r.partes, total: r.total };
    ctx.loja.editar(id, { partes, total: partes.reduce((a, p) => a + p.valor, 0) });
    aviso('Tirado da caixinha. O resto do lançamento continua.', () => ctx.loja.editar(id, antes));
    return;
  }
  ctx.loja.apagar(id); aviso('Apagado. Fica 180 dias na Lixeira.', () => ctx.loja.restaurar(id));
}
