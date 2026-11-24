// Caixinha: aportes (partes dos lançamentos), retiradas, saldos informados e rendimento.
import { devido, pago } from './planos.js';
import { somarMes } from '../util.js';

const achar = (dados, id) => dados.destinos.find((d) => d.id === id);
const doDestino = (lista, caixaId) => lista.filter((r) => r.destinoId === caixaId);
function aportes(dados, caixaId) {
  const r = [];
  for (const l of dados.lancamentos) {
    const valor = l.partes.reduce((a, p) => a + (p.destinoId === caixaId ? p.valor : 0), 0);
    if (valor) r.push({ id: l.id, data: l.data, criadoEm: l.criadoEm, pessoaId: l.pessoaId, valor });
  }
  return r;
}
// Um saldo já inclui tudo de data anterior e, no mesmo dia, só o que foi registrado antes dele.
const dentro = (m, s) => !s || m.data < s.data || (m.data === s.data && m.criadoEm <= s.criadoEm);
const soma = (lista) => lista.reduce((a, m) => a + m.valor, 0);

export const colocado = (dados, caixaId) => soma(aportes(dados, caixaId));
export const retirado = (dados, caixaId) => soma(doDestino(dados.retiradas, caixaId));
export function liquido(dados, caixaId, s = null) {
  return soma(aportes(dados, caixaId).filter((m) => dentro(m, s))) - soma(doDestino(dados.retiradas, caixaId).filter((m) => dentro(m, s)));
}
export function ultimoSaldo(dados, caixaId, ateMes = '9999-99') {
  return doDestino(dados.saldos, caixaId).filter((s) => s.data.slice(0, 7) <= ateMes)
    .sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm - b.criadoEm).pop() || null;
}
export function saldoAtual(dados, caixaId) {
  const u = ultimoSaldo(dados, caixaId);
  return u ? u.valor + liquido(dados, caixaId) - liquido(dados, caixaId, u) : null;
}
export function rendimento(dados, caixaId, s = ultimoSaldo(dados, caixaId)) {
  return s ? s.valor - liquido(dados, caixaId, s) : null;
}

// O que as parcelas do contrato não cobrem, e que sairá da caixinha.
export function meta(dados, caixaId) {
  const contrato = achar(dados, achar(dados, caixaId)?.quitaId);
  if (!contrato) return 0;
  const parcelas = contrato.participantes.reduce((a, p) => a + mesesDo(contrato).reduce((b, m) => b + devido(contrato, p.pessoaId, m), 0), 0);
  return Math.max(0, contrato.total - parcelas);
}
export const pagoPelaCaixinha = (dados, contratoId) => soma(dados.fornecedores.filter((f) => f.destinoId === contratoId && f.meio === 'caixinha'));
function mesesDo(destino) {
  const s = new Set();
  for (const p of destino.plano) for (let m = p.de; m <= p.ate; m = somarMes(m, 1)) s.add(m);
  return [...s].sort();
}
export function planejado(dados, caixaId, desdeMes) {
  const cx = achar(dados, caixaId);
  return mesesDo(cx).filter((m) => m >= desdeMes).reduce((a, m) => a + cx.participantes.reduce((b, p) => b + Math.max(0, devido(cx, p.pessoaId, m) - pago(dados, p.pessoaId, caixaId, m)), 0), 0);
}
export function sobra(dados, caixaId, mesAtual) {
  const cx = achar(dados, caixaId);
  if (!achar(dados, cx?.quitaId)) return null;
  const aQuitar = Math.max(0, meta(dados, caixaId) - pagoPelaCaixinha(dados, cx.quitaId));
  return (saldoAtual(dados, caixaId) ?? liquido(dados, caixaId)) + planejado(dados, caixaId, mesAtual) - aQuitar;
}

export function mesAMes(dados, caixaId) {
  const ap = aportes(dados, caixaId); const re = doDestino(dados.retiradas, caixaId); const sa = doDestino(dados.saldos, caixaId);
  const meses = [...ap, ...re, ...sa].map((m) => m.data.slice(0, 7)).sort();
  if (!meses.length) return [];
  const lista = []; let acumulado = 0;
  for (let mes = meses[0]; mes <= meses[meses.length - 1]; mes = somarMes(mes, 1)) {
    const no = (m) => m.data.slice(0, 7) === mes;
    const porPessoa = {};
    for (const m of ap.filter(no)) porPessoa[m.pessoaId] = (porPessoa[m.pessoaId] || 0) + m.valor;
    const c = soma(ap.filter(no)); const r = soma(re.filter(no));
    acumulado += c - r;
    const u = ultimoSaldo(dados, caixaId, mes); const s = u && no(u) ? u : null;
    lista.unshift({ mes, porPessoa, colocado: c, retirado: r, acumulado, saldo: s ? s.valor : null, rendimento: s ? rendimento(dados, caixaId, s) : null });
  }
  return lista;
}
export function movimentos(dados, caixaId) {
  return [
    ...aportes(dados, caixaId).map((m) => ({ ...m, tipo: 'aporte' })),
    ...doDestino(dados.retiradas, caixaId).map((m) => ({ id: m.id, data: m.data, criadoEm: m.criadoEm, valor: m.valor, motivo: m.motivo, tipo: 'retirada' })),
    ...doDestino(dados.saldos, caixaId).map((m) => ({ id: m.id, data: m.data, criadoEm: m.criadoEm, valor: m.valor, tipo: 'saldo' })),
  ].sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm - a.criadoEm);
}
