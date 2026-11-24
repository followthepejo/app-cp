// Criptografia (Web Crypto, igual em todos os aparelhos): AES-256-GCM; senhas e PIN passam por PBKDF2-SHA256.
const FORMATO = 'ACP';
const VERSAO = 1;
export const ITERACOES = 600000;
const sub = () => globalThis.crypto.subtle;
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
export const deb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const aad = (env) => new TextEncoder().encode(JSON.stringify({ formato: env.formato, versao: env.versao, kdf: env.kdf }));
const aleatorio = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export async function derivarChave(senha, salB64, iteracoes = ITERACOES) {
  const base = await sub().importKey('raw', new TextEncoder().encode(String(senha).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return sub().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: deb64(salB64), iterations: iteracoes }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// Chave dos dados: 256 bits aleatórios. O sal identifica essa chave nos arquivos da nuvem.
export const novaChave = () => b64(aleatorio(32));
export const novoSal = () => b64(aleatorio(16));
export async function importarChave(b64Chave) {
  const bruta = deb64(b64Chave);
  if (bruta.length !== 32) throw new Error('Chave dos dados inválida.');
  return sub().importKey('raw', bruta, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function cifrar(chave, sal, objeto, iteracoes = ITERACOES) {
  const env = { formato: FORMATO, versao: VERSAO, kdf: { algo: 'pbkdf2-sha256', iteracoes, sal } };
  const iv = aleatorio(12);
  const dados = new Uint8Array(await sub().encrypt({ name: 'AES-GCM', iv, additionalData: aad(env) }, chave, new TextEncoder().encode(JSON.stringify(objeto))));
  return { ...env, iv: b64(iv), dados: b64(dados) };
}
export async function decifrar(chave, env) {
  if (!env || env.formato !== FORMATO || env.versao !== VERSAO) throw new Error('Arquivo inválido.');
  let claro;
  try { claro = await sub().decrypt({ name: 'AES-GCM', iv: deb64(env.iv), additionalData: aad(env) }, chave, deb64(env.dados)); } catch { throw new Error('Senha errada ou arquivo alterado.'); }
  return JSON.parse(new TextDecoder().decode(claro));
}
