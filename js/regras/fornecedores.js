// O que foi arrecadado, o que já foi pago ao fornecedor e o que ainda está na mão de quem paga.
import { novoId } from '../util.js';

export function arrecadado(dados, destinoId, mes = null) {
  return dados.lancamentos.reduce((a, l) => a + (mes && l.mesRef !== mes ? 0 : l.partes.reduce((b, p) => b + (p.destinoId === destinoId ? p.valor : 0), 0)), 0);
}
export function pagoFornecedor(dados, destinoId, mes = null) {
  return dados.fornecedores.reduce((a, f) => a + (f.destinoId === destinoId && f.meio !== 'caixinha' && (!mes || f.mesRef === mes) ? f.valor : 0), 0);
}
export const sugestaoPagamento = (dados, destinoId, mes) => Math.max(0, arrecadado(dados, destinoId, mes) - pagoFornecedor(dados, destinoId, mes));
export function emMaos(dados, destinoId = null) {
  return dados.destinos.filter((d) => d.forma !== 'caixinha' && (!destinoId || d.id === destinoId))
    .reduce((a, d) => a + arrecadado(dados, d.id) - pagoFornecedor(dados, d.id), 0);
}
// A última parcela paga com a caixinha: o pagamento e a retirada andam juntos.
export function quitarComCaixinha({ caixaId, contratoId, valor, data, mesRef, motivo = 'Última parcela' }) {
  const fornecedor = { id: novoId(), destinoId: contratoId, mesRef, valor, data, aConferir: false, meio: 'caixinha' };
  const retirada = { id: novoId(), destinoId: caixaId, data, valor, motivo, fornecedorId: fornecedor.id };
  fornecedor.retiradaId = retirada.id;
  return { fornecedor, retirada };
}
