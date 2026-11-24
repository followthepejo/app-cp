// Cópia de segurança num arquivo criptografado com a senha escolhida.
import { cifrar, decifrar, derivarChave, novoSal } from './sync/cripto.js';

export async function criarBackup(registros, senha) {
  const sal = novoSal();
  return JSON.stringify({ app: 'ACP-COPIA', copia: await cifrar(await derivarChave(senha, sal), sal, { registros: [...registros.values()] }) });
}
export async function abrirBackup(texto, senha) {
  let o;
  try { o = JSON.parse(texto); } catch { o = null; }
  if (o?.app !== 'ACP-COPIA' || !o.copia?.kdf) throw new Error('Esse arquivo não é uma cópia de segurança do app.');
  let d;
  try { d = await decifrar(await derivarChave(senha, o.copia.kdf.sal, o.copia.kdf.iteracoes), o.copia); } catch { throw new Error('A senha não confere com essa cópia, ou o arquivo foi alterado.'); }
  return new Map(d.registros.map((r) => [r.id, r]));
}
