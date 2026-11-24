// Uma sincronização completa: baixa o que mudou, junta e envia só os pedaços diferentes.
import { mesclar, textoDe } from './mesclar.js';
import { dividirEmPedacos, selar, abrir } from './github.js';

export async function sincronizar({ repo, chave, sal, registros, cache = {} }) {
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const lista = await repo.listar();
    const novo = {};
    const remoto = new Map(); let recebidos = 0;
    for (const [nome, sha] of lista) {
      if (cache[nome]?.sha === sha) novo[nome] = cache[nome];
      else { novo[nome] = { sha, registros: await abrir(chave, sal, nome, await repo.baixar(nome)) }; recebidos++; }
      for (const r of novo[nome].registros) remoto.set(r.id, r);
    }
    const junto = mesclar(registros, remoto);
    let conflito = false; let enviados = 0;
    for (const [nome, regs] of dividirEmPedacos(junto)) {
      if (novo[nome] && textoDe(novo[nome].registros) === textoDe(regs)) continue;
      const g = await repo.gravar(nome, await selar(chave, sal, nome, regs), lista.get(nome) || null);
      if (g.conflito) { conflito = true; break; } // o outro aparelho gravou agora: começa de novo
      novo[nome] = { sha: g.sha, registros: regs }; enviados++;
    }
    cache = novo;
    if (!conflito) return { registros: junto, cache: novo, enviados, recebidos };
  }
  throw new Error('Muitas alterações ao mesmo tempo. O app tenta de novo em instantes.');
}
