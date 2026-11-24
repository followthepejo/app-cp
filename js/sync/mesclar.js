// Junta os registros de dois aparelhos. Vale a edição mais recente de cada registro (pela hora em que a pessoa editou);
// a versão que perdeu fica no histórico do registro. O resultado é o mesmo em qualquer ordem.
const MAX_HISTORICO = 10;
export const DIAS_LIXEIRA = 180;

const ordenar = (v) => {
  if (Array.isArray(v)) return v.map(ordenar);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])]));
  return v;
};
export const textoDe = (v) => JSON.stringify(ordenar(v));
const semHistorico = ({ historico, ...r }) => r;
export const igual = (a, b) => textoDe(a) === textoDe(b);

// O que entra no histórico: os campos próprios do registro, sem os de controle.
export function conteudo(r) {
  const { id, tipo, criadoEm, criadoPor, alteradoEm, alteradoPor, historico, ...campos } = r;
  return campos;
}
export const versao = (r) => ({ em: r.alteradoEm, por: r.alteradoPor, antes: conteudo(r) });

export function juntarHistorico(...listas) {
  const vistos = new Map();
  for (const h of listas.flat()) { const k = textoDe(h); if (!vistos.has(k)) vistos.set(k, h); }
  return [...vistos.entries()].sort((a, b) => b[1].em - a[1].em || (a[0] < b[0] ? 1 : -1)).slice(0, MAX_HISTORICO).map(([, h]) => h);
}

function vence(a, b) {
  if (a.alteradoEm !== b.alteradoEm) return a.alteradoEm > b.alteradoEm;
  if (!!a.apagadoEm !== !!b.apagadoEm) return !!a.apagadoEm;
  return textoDe(semHistorico(a)) >= textoDe(semHistorico(b));
}
export function mesclarRegistro(a, b) {
  const [v, p] = vence(a, b) ? [a, b] : [b, a];
  const perdeu = igual(semHistorico(v), semHistorico(p)) ? [] : [versao(p)];
  return { ...v, historico: juntarHistorico(v.historico, p.historico, perdeu) };
}

// O que foi apagado continua marcado para sempre: um aparelho parado por meses não traz de volta.
export function mesclar(mapaA, mapaB) {
  const r = new Map();
  for (const id of new Set([...mapaA.keys(), ...mapaB.keys()])) {
    const a = mapaA.get(id); const b = mapaB.get(id);
    const x = a && b ? mesclarRegistro(a, b) : a || b;
    r.set(id, x);
  }
  return r;
}
