// Divide um valor só entre os destinos: primeiro o que falta das parcelas do mês, o resto na caixinha.
import { contratos, devido, falta, pago, participa } from './planos.js';

const porOrdem = (a, b) => a.ordemDivisao - b.ordemDivisao;
const caixinhaDe = (dados, pessoaId) => dados.destinos.filter((d) => d.forma === 'caixinha' && !d.arquivado && participa(d, pessoaId)).sort(porOrdem)[0];

export function dividir(dados, pessoaId, mes, total, ignorarId = null) {
  const d = ignorarId ? { ...dados, lancamentos: dados.lancamentos.filter((l) => l.id !== ignorarId) } : dados;
  const partes = []; let resto = total;
  for (const c of contratos(d).sort(porOrdem)) {
    const valor = Math.min(resto, falta(d, pessoaId, c, mes));
    if (valor > 0) { partes.push({ destinoId: c.id, valor }); resto -= valor; }
  }
  const cx = caixinhaDe(d, pessoaId);
  if (resto > 0 && cx) partes.push({ destinoId: cx.id, valor: resto });
  return partes;
}

export function mesCheio(dados, pessoaId, mes) {
  const parcelas = contratos(dados).reduce((a, c) => a + falta(dados, pessoaId, c, mes), 0);
  const cx = caixinhaDe(dados, pessoaId);
  return parcelas + (cx ? Math.max(0, devido(cx, pessoaId, mes) - pago(dados, pessoaId, cx.id, mes)) : 0);
}
