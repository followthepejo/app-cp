import { html, montar, fmt, nomeMes } from '../util.js';
import { cor, legenda, linha, ponto, segmentos, porcento } from '../ui.js';
import { porPessoa, totalGeral, cobertura, cobertoPor } from '../regras/resumo.js';
import { emDia, cota } from '../regras/planos.js';
import { mesCheio } from '../regras/divisao.js';
import { emMaos } from '../regras/fornecedores.js';
import { saldoAtual, liquido } from '../regras/caixinha.js';

export const titulo = 'Início';
let aberta = null;

// o contrato que a caixinha quita; sem caixinha, o maior
export function principal(d) {
  const cs = d.destinos.filter((x) => x.forma === 'contrato' && !x.arquivado);
  const cx = d.destinos.find((x) => x.forma === 'caixinha' && !x.arquivado && cs.some((c) => c.id === x.quitaId));
  return cx ? cs.find((c) => c.id === cx.quitaId) : cs.sort((a, b) => b.total - a.total)[0];
}

export function pintar(el, ctx) {
  const d = ctx.dados; const mes = ctx.mes; const c = principal(d);
  const ativos = d.destinos.filter((x) => !x.arquivado);
  const cob = c && cobertura(d, c.id); const cxc = c && d.destinos.find((x) => x.quitaId === c.id);
  const pessoas = d.pessoas.filter((p) => !p.arquivada); const ok = pessoas.filter((p) => emDia(d, p.id, mes)).length;
  const lista = porPessoa(d); const maior = lista[0]?.total || 0;
  const cheio = pessoas.length ? mesCheio({ ...d, lancamentos: [] }, pessoas[0].id, mes) : 0;
  montar(el, html`
    ${c && html`<section class="destaque"><p class="sub">${c.nome} já coberta</p><p class="g">${fmt(cob.parcelas + cob.caixinha)}</p><p class="sub">de ${fmt(cob.total)} (${Math.floor(porcento(cob.parcelas + cob.caixinha, cob.total))}%)</p>
      ${segmentos([[cor(c), cob.parcelas], [cor(cxc), cob.caixinha]], cob.total, `Parcelas ${fmt(cob.parcelas)}, caixinha ${fmt(cob.caixinha)}, falta ${fmt(cob.falta)}`)}
      <div class="legenda"><span class="pt ${cor(c)}">Parcelas ${fmt(cob.parcelas)}</span>${cxc && html`<span class="pt ${cor(cxc)}">${cxc.nome} ${fmt(cob.caixinha)}</span>`}<span class="pt vazio">Falta ${fmt(cob.falta)}</span></div></section>`}
    <button type="button" class="bl cartao-botao" data-meses><div class="lin"><h2>${nomeMes(mes)}</h2><span class="${ok === pessoas.length ? 'ok' : 'fa'}">${ok} de ${pessoas.length} em dia</span></div>${!!cheio && html`<p class="sub">Mês cheio por pessoa: ${fmt(cheio)}</p>`}</button>
    <section class="bl"><div class="lin"><h2>Quanto cada um colocou</h2><b class="num">${fmt(totalGeral(d))}</b></div>${legenda(ativos)}
      ${lista.map((p) => html`<button type="button" class="pess" data-pessoa="${p.pessoaId}" aria-expanded="${String(aberta === p.pessoaId)}"><div class="lin"><span>${ctx.nome(p.pessoaId)}</span><b class="num">${fmt(p.total)}</b></div>
        <div class="barra" data-larg="${porcento(p.total, maior).toFixed(2)}">${d.destinos.map((x) => p.porDestino[x.id] && html`<i class="${cor(x)}" data-peso="${p.porDestino[x.id]}" title="${x.nome}: ${fmt(p.porDestino[x.id])}"></i>`)}</div></button>
        ${aberta === p.pessoaId && html`<div class="abre">${d.destinos.map((x) => (p.porDestino[x.id] || !x.arquivado) && linha(ponto(x), p.porDestino[x.id] || 0))}${c && linha(`Já cobriu de ${c.nome} (parte de ${fmt(cota(c, p.pessoaId))})`, cobertoPor(d, p.pessoaId, c.id))}<button type="button" class="sec" data-ver="${p.pessoaId}">Ver tudo de ${ctx.nome(p.pessoaId)}</button></div>`}`)}</section>
    <section class="bl"><h2>Com quem está o dinheiro</h2>${linha(`Com ${d.config.responsavelFornecedorId ? ctx.nome(d.config.responsavelFornecedorId) : 'quem paga'}, para pagar fornecedores`, emMaos(d))}
      ${ativos.filter((x) => x.forma === 'caixinha').map((x) => linha(`Com ${d.config.responsavelCaixinhaId ? ctx.nome(d.config.responsavelCaixinhaId) : 'quem cuida'}, em ${x.nome}`, saldoAtual(d, x.id) ?? liquido(d, x.id)))}</section>`);
  el.onclick = (e) => {
    const v = e.target.closest('[data-ver]'); const p = e.target.closest('[data-pessoa]');
    if (e.target.closest('[data-meses]')) ctx.ir('meses');
    else if (v) ctx.ir('pessoa', { id: v.dataset.ver });
    else if (p) { aberta = aberta === p.dataset.pessoa ? null : p.dataset.pessoa; ctx.redesenhar(); }
  };
}
