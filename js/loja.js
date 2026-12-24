// Todos os registros em memória. Cada alteração guarda quem fez, quando e a versão anterior.
import { novoId } from './util.js';
import { mesclar, versao, juntarHistorico, igual, conteudo, DIAS_LIXEIRA } from './sync/mesclar.js';

const LISTAS = { pessoa: 'pessoas', destino: 'destinos', lancamento: 'lancamentos', fornecedor: 'fornecedores', saldo: 'saldos', retirada: 'retiradas', anotacao: 'anotacoes', anexo: 'anexos' };

export function montarDados(mapa) {
  const d = { config: {} };
  for (const l of Object.values(LISTAS)) d[l] = [];
  for (const r of mapa.values()) {
    if (r.apagadoEm) continue;
    if (r.tipo === 'config') d.config = r;
    else if (LISTAS[r.tipo]) d[LISTAS[r.tipo]].push(r);
  }
  d.pessoas.sort((a, b) => a.ordem - b.ordem);
  d.destinos.sort((a, b) => a.ordem - b.ordem);
  return d;
}

export class Loja {
  #mapa = new Map(); #sujos = new Map(); #ouvintes = []; #dados = null;
  constructor({ pessoaId = null, relogio = () => Date.now() } = {}) { this.pessoaId = pessoaId; this.relogio = relogio; }

  reg(id) { return this.#mapa.get(id); }
  copia() { return structuredClone(this.#mapa); }
  dados() { return (this.#dados ??= montarDados(this.#mapa)); }
  lixeira() { const limite = this.relogio() - DIAS_LIXEIRA * 86400000; return [...this.#mapa.values()].filter((r) => r.apagadoEm && r.apagadoEm >= limite).sort((a, b) => b.apagadoEm - a.apagadoEm); }
  // quantos registros têm alteração que a nuvem ainda não recebeu
  get pendentes() { return this.#sujos.size; }
  aoMudar(fn) { this.#ouvintes.push(fn); }

  pacote() { return { registros: [...this.#mapa.values()], sujos: [...this.#sujos] }; }
  carregar(p) {
    this.#mapa = new Map(p.registros.map((r) => [r.id, r])); this.#sujos = new Map(p.sujos); this.#dados = null;
  }

  criar(tipo, campos) {
    const id = campos.id || novoId();
    if (this.#mapa.has(id)) throw new Error('Já existe um registro com esse identificador.');
    const t = this.relogio();
    return this.#gravar({ ...campos, id, tipo, criadoEm: t, criadoPor: this.pessoaId, alteradoEm: t, alteradoPor: this.pessoaId, apagadoEm: null, historico: [] });
  }
  // registros prontos (importação): entram como estão e só se ainda não existirem
  adotar(reg) { if (this.#mapa.has(reg.id)) return false; this.#gravar(reg); return true; }
  editar(id, campos) { this.#mudar(id, campos); this.#ligado(id, (l) => { const c = {}; for (const k of ['valor', 'data']) if (k in campos) c[k] = campos[k]; this.#mudar(l, c); }); }
  apagar(id) { const t = this.relogio(); this.#mudar(id, { apagadoEm: t }); this.#ligado(id, (l) => this.#mudar(l, { apagadoEm: t })); }
  restaurar(id) { this.#mudar(id, { apagadoEm: null }); this.#ligado(id, (l) => this.#mudar(l, { apagadoEm: null })); }
  reverter(id, em) {
    const h = this.#mapa.get(id)?.historico.find((x) => x.em === em);
    if (!h) throw new Error('Essa versão não está mais guardada.');
    this.#mudar(id, h.antes);
    this.#ligado(id, (l) => { const c = {}; for (const k of ['valor', 'data', 'apagadoEm']) if (k in h.antes) c[k] = h.antes[k]; this.#mudar(l, c); });
  }

  // junta registros vindos de fora da nuvem (cópia de segurança): o que mudar fica para enviar
  juntar(mapa) {
    const antes = this.#mapa; this.#mapa = mesclar(antes, mapa); this.#dados = null;
    for (const [id, r] of this.#mapa) if (!igual(r, antes.get(id) ?? null)) this.#sujos.set(id, r.alteradoEm);
    this.#avisar({ remoto: false });
  }

  aplicarRemoto(mapaRemoto) {
    const antes = this.#mapa;
    const junto = mesclar(this.#mapa, mapaRemoto);
    let mudou = junto.size !== antes.size;
    for (const [id, r] of junto) if (!mudou && !igual(r, antes.get(id) ?? null)) mudou = true;
    this.#mapa = junto; this.#dados = null;
    // o que a nuvem já tem igual deixa de ser pendente; o que mudou durante o envio continua
    for (const id of [...this.#sujos.keys()]) {
      const r = junto.get(id); const n = mapaRemoto.get(id);
      if (!r || (n && n.alteradoEm === r.alteradoEm && igual(conteudo(n), conteudo(r)))) this.#sujos.delete(id);
    }
    if (mudou) this.#avisar({ remoto: true });
  }

  #ligado(id, fn) { const r = this.#mapa.get(id); const l = r && (r.retiradaId || r.fornecedorId); if (l && this.#mapa.has(l)) fn(l); }
  #mudar(id, campos) {
    const a = this.#mapa.get(id);
    if (!a) throw new Error('Registro não encontrado.');
    const novo = { ...a, ...campos };
    if (igual(novo, a)) return;
    this.#gravar({ ...novo, alteradoEm: Math.max(this.relogio(), a.alteradoEm + 1), alteradoPor: this.pessoaId, historico: juntarHistorico(a.historico, [versao(a)]) });
  }
  #gravar(r) { this.#mapa.set(r.id, r); this.#sujos.set(r.id, r.alteradoEm); this.#dados = null; this.#avisar({ remoto: false }); return r; }
  #avisar(x) { for (const fn of this.#ouvintes) fn(x); }
}
