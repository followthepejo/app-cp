// Versões anteriores de qualquer registro (inclusive a edição que perdeu para outra mais recente).
import { html, fmt, dataBR, nomeMes, mesCurto } from '../util.js';
import { aviso, janela } from '../ui.js';

export const quando = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const temVersoes = (r) => !!r && r.historico.length > 0;
export const botaoVersoes = (r) => temVersoes(r) && html`<button type="button" class="sec" data-versoes="${r.id}">Versões</button>`;

function resumo(ctx, a) {
  const valor = a.total || a.valor;
  const partes = (a.partes || []).map((p) => `${ctx.destino(p.destinoId)?.nome || 'destino apagado'} ${fmt(p.valor)}`).join(', ');
  const plano = (a.plano || []).map((p) => `${mesCurto(p.de)} a ${mesCurto(p.ate)}: ${fmt(p.valor)}`).join('; ');
  return [a.apagadoEm && 'apagado', a.nome, a.pessoaId && ctx.nome(a.pessoaId), valor !== undefined && valor !== 0 && fmt(valor), a.data && dataBR(a.data), a.mesRef && `ref. ${nomeMes(a.mesRef)}`, partes, a.participantes && `${a.participantes.length} participantes`, plano, a.texto, a.motivo, a.obs].filter(Boolean).join(', ');
}
export function versoes(ctx, id) {
  const r = ctx.loja.reg(id);
  janela('Versões anteriores', html`${r.historico.map((h) => html`<div class="lan-fixo"><p>${resumo(ctx, h.antes)}</p><p class="sub">${ctx.nome(h.por)}, ${quando(h.em)}</p><button type="button" class="sec" data-em="${h.em}">Voltar para esta</button></div>`)}`, (d, fechar) => {
    d.onclick = (e) => { const b = e.target.closest('[data-em]'); if (b) { fechar(); ctx.loja.reverter(id, Number(b.dataset.em)); aviso('Voltou para a versão escolhida'); } };
  });
}
