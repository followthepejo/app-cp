// O que fica guardado NESTE aparelho, sempre criptografado:
//  - "ligacao": acesso ao GitHub e chave dos dados, protegidos pelo PIN;
//  - "dados": os registros, criptografados com a chave dos dados.
// Fora do cofre só fica a contagem de alterações não enviadas, para o aviso na tela do PIN.
import { derivarChave, cifrar, decifrar, importarChave, novoSal, ITERACOES } from './sync/cripto.js';

const MAX_FALHAS = 10;

export function pinFraco(pin) {
  if (!/^\d{6}$/.test(pin)) return true;
  if (/^(\d)\1{5}$/.test(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin) || /^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true;
  const passos = [1, 2, 3, 4, 5].map((i) => (Number(pin[i]) - Number(pin[i - 1]) + 10) % 10);
  return passos.every((p) => p === 1) || passos.every((p) => p === 9);
}

export function armazemIndexedDB(banco = 'app-cp') {
  const abrirBanco = () => new Promise((ok, erro) => {
    const r = indexedDB.open(banco, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
  async function op(modo, fn) {
    const db = await abrirBanco();
    try {
      return await new Promise((ok, erro) => {
        const t = db.transaction('kv', modo); const req = fn(t.objectStore('kv'));
        t.oncomplete = () => ok(req?.result);
        t.onerror = t.onabort = () => erro(t.error || new Error('Não foi possível gravar neste aparelho.'));
      });
    } finally { db.close(); }
  }
  return {
    ler: (k) => op('readonly', (s) => s.get(k)),
    gravar: (k, v) => op('readwrite', (s) => s.put(v, k)),
    apagarTudo: () => op('readwrite', (s) => s.clear()),
  };
}

export function criarCofre(armazem, { iteracoes = ITERACOES, agora = () => Date.now() } = {}) {
  async function gravarLigacao(lig, pin) {
    if (pinFraco(pin)) throw new Error('Esse PIN é muito fácil. Use 6 números sem sequência nem repetição.');
    const sal = novoSal();
    await armazem.gravar('ligacao', await cifrar(await derivarChave(pin, sal, iteracoes), sal, lig, iteracoes));
    await armazem.gravar('falhas', { n: 0, ate: 0 });
  }
  async function abrirComPin(pin) {
    const env = await armazem.ler('ligacao');
    if (!env) throw new Error('Este aparelho ainda não está ligado.');
    const f = (await armazem.ler('falhas')) || { n: 0, ate: 0 };
    if (agora() < f.ate) throw new Error(`Muitas tentativas. Aguarde ${Math.ceil((f.ate - agora()) / 1000)} s.`);
    let lig;
    try { lig = await decifrar(await derivarChave(pin, env.kdf.sal, env.kdf.iteracoes), env); } catch {
      f.n += 1;
      if (f.n >= MAX_FALHAS) {
        await armazem.apagarTudo();
        throw new Error('PIN errado 10 vezes: os dados deste aparelho foram apagados. Na nuvem eles continuam; ligue o aparelho de novo com um código.');
      }
      f.ate = f.n >= 3 ? agora() + Math.min(2 ** (f.n - 2), 300) * 1000 : 0;
      await armazem.gravar('falhas', f);
      const pend = f.n >= 5 ? (await armazem.ler('pendentes')) || 0 : 0;
      throw new Error(`PIN incorreto. Restam ${MAX_FALHAS - f.n} tentativas antes de apagar os dados deste aparelho.${pend ? ` Atenção: ${pend === 1 ? '1 alteração daqui ainda não foi enviada' : `${pend} alterações daqui ainda não foram enviadas`}.` : ''}`);
    }
    await armazem.gravar('falhas', { n: 0, ate: 0 });
    return { lig, chave: await importarChave(lig.chave) };
  }
  return {
    temLigacao: async () => !!(await armazem.ler('ligacao')),
    gravarLigacao,
    abrirComPin,
    async trocarPin(atual, novo) {
      if (pinFraco(novo)) throw new Error('Esse PIN é muito fácil. Use 6 números sem sequência nem repetição.');
      const { lig } = await abrirComPin(atual);
      await gravarLigacao(lig, novo);
    },
    async trocarToken(pin, token, venceEm) {
      const { lig } = await abrirComPin(pin);
      const nova = { ...lig, token, venceEm };
      await gravarLigacao(nova, pin);
      return nova;
    },
    async lerPacote(chave) { const env = await armazem.ler('dados'); return env ? decifrar(chave, env) : null; },
    async gravarPacote(chave, sal, pacote) { await armazem.gravar('dados', await cifrar(chave, sal, pacote)); },
    gravarPendentes: (n) => armazem.gravar('pendentes', n),
    apagarTudo: () => armazem.apagarTudo(),
  };
}
