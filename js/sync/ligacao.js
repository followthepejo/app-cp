// Código para ligar outro aparelho: leva a chave dos dados e a do GitHub, protegidas por uma senha temporária.
import { cifrar, decifrar, derivarChave, novoSal } from './cripto.js';

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
export function novaSenha() {
  let s = '';
  while (s.length < 10) for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) if (b < 256 - (256 % LETRAS.length) && s.length < 10) s += LETRAS[b % LETRAS.length];
  return s;
}
export async function gerarCodigo({ dono, repo, token, venceEm, chave, sal, pessoaId }) {
  const senha = novaSenha(); const s = novoSal();
  const env = await cifrar(await derivarChave(senha, s), s, { dono, repo, token, venceEm, chave, sal, pessoaId });
  return { codigo: `ACP1.${btoa(JSON.stringify(env)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`, senha };
}
export async function abrirCodigo(codigo, senha) {
  const txt = String(codigo || '').replace(/\s+/g, '');
  if (!/^ACP1\.[A-Za-z0-9_-]+$/.test(txt)) throw new Error('Esse não parece o código do app (começa com ACP1.).');
  let env;
  try { env = JSON.parse(atob(txt.slice(5).replace(/-/g, '+').replace(/_/g, '/'))); } catch { throw new Error('Código incompleto. Copie o código inteiro de novo.'); }
  try { return await decifrar(await derivarChave(String(senha).trim(), env.kdf.sal, env.kdf.iteracoes), env); } catch { throw new Error('A senha temporária não confere com esse código.'); }
}

// Dias até a chave do GitHub vencer, se faltarem 30 ou menos.
export function avisoChave(venceEm, hoje) {
  if (!venceEm) return null;
  const dias = Math.round((Date.parse(venceEm) - Date.parse(hoje)) / 86400000);
  return dias <= 30 ? dias : null;
}
