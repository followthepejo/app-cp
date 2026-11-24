// Mensagens de erro em português, iguais em qualquer navegador.
export function mensagemErro(x) {
  const m = x?.message || '';
  if (x?.name === 'TimeoutError' || x?.name === 'AbortError') return 'O GitHub demorou demais para responder. O app tenta de novo.';
  if (/failed to fetch|load failed|networkerror/i.test(m)) return 'Sem internet agora. Tente de novo.';
  return m || 'Algo deu errado.';
}
export const semInternet = (x) => x?.name === 'TimeoutError' || /failed to fetch|load failed|networkerror/i.test(x?.message || '');
