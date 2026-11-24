// Quanto cada um colocou e quanto de cada contrato já está coberto.
import { liquido, pagoPelaCaixinha } from './caixinha.js';
import { pagoTotal } from './planos.js';

export const totalGeral = (dados) => dados.lancamentos.reduce((a, l) => a + l.total, 0);

export function porPessoa(dados) {
  const mapa = new Map(dados.pessoas.map((p) => [p.id, { pessoaId: p.id, total: 0, porDestino: {} }]));
  for (const l of dados.lancamentos) {
    const r = mapa.get(l.pessoaId);
    if (!r) continue;
    for (const p of l.partes) { r.total += p.valor; r.porDestino[p.destinoId] = (r.porDestino[p.destinoId] || 0) + p.valor; }
  }
  return dados.pessoas.filter((p) => !p.arquivada || mapa.get(p.id).total).sort((a, b) => a.ordem - b.ordem)
    .map((p) => mapa.get(p.id)).sort((a, b) => b.total - a.total);
}

const caixinhasDe = (dados, contratoId) => dados.destinos.filter((d) => d.forma === 'caixinha' && d.quitaId === contratoId);
export function cobertura(dados, contratoId) {
  const contrato = dados.destinos.find((d) => d.id === contratoId);
  const parcelas = dados.lancamentos.reduce((a, l) => a + l.partes.reduce((b, p) => b + (p.destinoId === contratoId ? p.valor : 0), 0), 0);
  const cxs = caixinhasDe(dados, contratoId);
  // a retirada que pagou o próprio contrato continua contando como coberta
  const caixinha = cxs.length ? cxs.reduce((a, c) => a + liquido(dados, c.id), 0) + pagoPelaCaixinha(dados, contratoId) : 0;
  return { parcelas, caixinha, falta: Math.max(0, contrato.total - parcelas - caixinha), total: contrato.total };
}
export const cobertoPor = (dados, pessoaId, contratoId) => pagoTotal(dados, pessoaId, contratoId) + caixinhasDe(dados, contratoId).reduce((a, c) => a + pagoTotal(dados, pessoaId, c.id), 0);
