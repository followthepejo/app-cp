// Arquivo de importação (gerado uma vez, a partir da planilha).
export function lerImportacao(texto) {
  let o;
  try { o = JSON.parse(texto); } catch { throw new Error('Esse arquivo não é de importação do app.'); }
  if (o?.formato !== 'ACP-IMPORT' || o.versao !== 1 || !Array.isArray(o.registros)) throw new Error('Esse arquivo não é de importação do app.');
  for (const r of o.registros) if (!r.id || !r.tipo || !Number.isFinite(r.alteradoEm) || !Array.isArray(r.historico)) throw new Error('O arquivo de importação está incompleto.');
  return new Map(o.registros.map((r) => [r.id, r]));
}
// Só entra o que ainda não existe: importar de novo não duplica nem desfaz edições (nem traz de volta o que foi apagado).
export function aplicarImportacao(loja, mapa) {
  let novos = 0; let jaExistiam = 0;
  for (const r of mapa.values()) if (loja.adotar(r)) novos++; else jaExistiam++;
  return { novos, jaExistiam };
}
