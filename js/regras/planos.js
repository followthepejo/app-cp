// Quanto cada pessoa deve e pagou, por destino e mês. Tudo em centavos; o mês é o de referência do lançamento.
import { mesValido } from '../util.js';

export const TOLERANCIA = 5;

export const cota = (destino, pessoaId) => destino.participantes.find((p) => p.pessoaId === pessoaId)?.cota ?? 0;
export const participa = (destino, pessoaId) => destino.participantes.some((p) => p.pessoaId === pessoaId);

// O plano guarda a parcela padrão; quem tem cota maior ou menor que a média paga na mesma proporção.
export function devido(destino, pessoaId, mes) {
  if (destino.forma === 'avulso' || !participa(destino, pessoaId)) return 0;
  const valor = destino.plano.filter((p) => mes >= p.de && mes <= p.ate).reduce((a, p) => a + p.valor, 0);
  const soma = destino.participantes.reduce((a, p) => a + p.cota, 0);
  if (!soma) return valor;
  return Math.round((valor * cota(destino, pessoaId) * destino.participantes.length) / soma);
}

const partesDe = (l, destinoId) => l.partes.reduce((a, p) => a + (p.destinoId === destinoId ? p.valor : 0), 0);
export const pago = (dados, pessoaId, destinoId, mes) => dados.lancamentos.reduce((a, l) => a + (l.pessoaId === pessoaId && l.mesRef === mes ? partesDe(l, destinoId) : 0), 0);
export const pagoTotal = (dados, pessoaId, destinoId) => dados.lancamentos.reduce((a, l) => a + (l.pessoaId === pessoaId ? partesDe(l, destinoId) : 0), 0);

export function falta(dados, pessoaId, destino, mes) {
  const doMes = devido(destino, pessoaId, mes) - pago(dados, pessoaId, destino.id, mes);
  if (doMes <= TOLERANCIA) return 0;
  if (destino.forma !== 'contrato') return doMes;
  return Math.max(0, Math.min(doMes, cota(destino, pessoaId) - pagoTotal(dados, pessoaId, destino.id)));
}

// Só contratos ativos geram obrigação: a caixinha é sugestão.
export const contratos = (dados) => dados.destinos.filter((d) => d.forma === 'contrato' && !d.arquivado);
export const emDia = (dados, pessoaId, mes) => contratos(dados).every((d) => falta(dados, pessoaId, d, mes) === 0);

export function atrasos(dados, pessoaId, antesDe) {
  const lista = [];
  for (const d of contratos(dados)) {
    const meses = new Set();
    for (const p of d.plano) for (let m = p.de; m <= p.ate && m < antesDe; m = proximo(m)) meses.add(m);
    let resto = cota(d, pessoaId) - pagoTotal(dados, pessoaId, d.id); // a soma não passa do que falta no contrato
    for (const mes of [...meses].sort()) {
      const valor = Math.min(resto, falta(dados, pessoaId, d, mes));
      if (valor > 0) { lista.push({ mes, destinoId: d.id, valor }); resto -= valor; }
    }
  }
  const ordem = new Map(dados.destinos.map((d) => [d.id, d.ordemDivisao]));
  return lista.sort((a, b) => a.mes.localeCompare(b.mes) || ordem.get(a.destinoId) - ordem.get(b.destinoId));
}
function proximo(m) {
  const a = Number(m.slice(0, 4)); const n = Number(m.slice(5, 7));
  return n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, '0')}`;
}

// Do primeiro ao último mês que existe nos planos e lançamentos (o mês de hoje sempre entra).
export function limitesMeses(dados, hoje) {
  const ms = [hoje, ...dados.destinos.flatMap((d) => [...d.plano.flatMap((p) => [p.de, p.ate]), d.quitaMes]), ...[...dados.lancamentos, ...dados.fornecedores].map((l) => l.mesRef)].filter((m) => mesValido(m)).sort();
  return { de: ms[0], ate: ms[ms.length - 1] };
}

// A mensalidade do lugar: a soma do que todos pagam no mês e a parte de cada um (null se as partes forem diferentes).
export function mensalidade(destino, mes) {
  const partes = destino.participantes.map((p) => devido(destino, p.pessoaId, mes));
  return { total: partes.reduce((a, v) => a + v, 0), cada: partes.length && partes.every((v) => v === partes[0]) ? partes[0] : null };
}
// A de agora e as que ainda vão mudar, cada uma com o período em que vale.
export function mensalidades(destino, hoje) {
  const inicios = new Set(destino.plano.flatMap((p) => [p.de, proximo(p.ate)]));
  const meses = [hoje, ...[...inicios].filter((m) => m > hoje).sort()];
  return meses.map((de, i) => {
    const seguinte = meses[i + 1]; const fins = destino.plano.filter((p) => de >= p.de && de <= p.ate).map((p) => p.ate).sort();
    return { de, ate: seguinte ? anterior(seguinte) : fins[0], ...mensalidade(destino, de) };
  }).filter((m) => m.total > 0);
}
function anterior(m) {
  const a = Number(m.slice(0, 4)); const n = Number(m.slice(5, 7));
  return n === 1 ? `${a - 1}-12` : `${a}-${String(n - 1).padStart(2, '0')}`;
}
