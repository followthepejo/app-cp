// Guarda os dados criptografados num repositório PRIVADO do GitHub, divididos em pedaços,
// para cada alteração enviar só o pedaço que mudou.
import { cifrar, decifrar, b64, deb64 } from './cripto.js';
import { textoDe } from './mesclar.js';

const API = 'https://api.github.com';
const PASTA = 'dados';
const ARQUIVOS = 'arquivos'; // contratos e comprovantes, fora da lista que é conferida a cada sincronização
const PRAZO_ARQUIVO = 180000;

// Os lançamentos ficam separados pelo mês em que foram criados (que nunca muda); o resto num pedaço só.
export const pedacoDe = (r) => (r.tipo === 'lancamento' ? `l-${new Date(r.criadoEm).toISOString().slice(0, 7)}` : 'base');
export function dividirEmPedacos(registros) {
  const p = new Map();
  for (const r of registros.values()) { const n = pedacoDe(r); if (!p.has(n)) p.set(n, []); p.get(n).push(r); }
  for (const lista of p.values()) lista.sort((a, b) => (a.id < b.id ? -1 : 1));
  return p;
}

async function gz(texto) {
  return new Uint8Array(await new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
const ungz = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
// o nome vai junto, cifrado: um arquivo não pode ser trocado pelo outro
export async function selar(chave, sal, nome, lista) {
  return JSON.stringify(await cifrar(chave, sal, { gz: b64(await gz(textoDe({ nome, registros: lista }))) }));
}
export async function abrir(chave, sal, nome, texto) {
  const env = JSON.parse(texto);
  if (env.kdf?.sal !== sal) throw new Error('Os dados na nuvem foram gravados com outra chave. Ligue este aparelho de novo com um código novo.');
  const o = JSON.parse(await ungz(deb64((await decifrar(chave, env)).gz)));
  if (o.nome !== nome) throw new Error('Um arquivo da nuvem foi trocado de lugar.');
  return o.registros;
}

export class ErroAcesso extends Error { constructor(motivo, mensagem) { super(mensagem); this.motivo = motivo; } }

export class RepoGitHub {
  constructor({ dono, repo, token, fetch: f, prazoMs = 30000 }) {
    this.dono = dono; this.repo = repo; this.token = token;
    const buscar = f || ((url, op) => globalThis.fetch(url, op));
    // um pedido que não responde não pode travar as próximas sincronizações
    this.f = (url, op = {}) => buscar(url, { cache: 'no-store', signal: AbortSignal.timeout(prazoMs), ...op });
  }
  get raiz() { return `${API}/repos/${encodeURIComponent(this.dono)}/${encodeURIComponent(this.repo)}`; }
  cab(extra = {}) { return { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...extra }; }
  url(nome = '') { return `${this.raiz}/contents/${PASTA}${nome ? `/${encodeURIComponent(nome)}.acp` : ''}`; }

  erro(r, acao) {
    if (r.status === 401) return new ErroAcesso('chave', 'A chave do GitHub venceu ou foi cancelada. Seus dados continuam neste aparelho. Troque a chave em Ajustes.');
    if ((r.status === 403 || r.status === 429) && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after'))) return new Error('O GitHub atingiu o limite de uso. O app tenta de novo em alguns minutos.');
    if (r.status === 403) return new ErroAcesso('permissao', 'A chave do GitHub não pode gravar neste repositório. Confira as permissões e troque a chave em Ajustes.');
    if (r.status === 404) return new ErroAcesso('repositorio', 'O repositório de dados não foi encontrado, ou a chave não tem acesso a ele.');
    return new Error(`O GitHub respondeu ${r.status} ao ${acao}.`);
  }
  async testar() {
    const r = await this.f(this.raiz, { headers: this.cab() });
    if (!r.ok) throw this.erro(r, 'conferir o repositório');
    if (!(await r.json()).private) throw new ErroAcesso('publico', 'Esse repositório é público. Por segurança, use um repositório privado.');
  }
  async listar() {
    const r = await this.f(this.url(), { headers: this.cab() });
    if (r.status === 404) { await this.testar(); return new Map(); } // pasta ainda vazia ou sem acesso?
    if (!r.ok) throw this.erro(r, 'listar os dados');
    return new Map((await r.json()).filter((x) => x.type === 'file' && x.name.endsWith('.acp')).map((x) => [x.name.slice(0, -4), x.sha]));
  }
  async baixar(nome) {
    const r = await this.f(this.url(nome), { headers: this.cab({ Accept: 'application/vnd.github.raw+json' }) });
    if (!r.ok) throw this.erro(r, 'baixar os dados');
    return r.text();
  }
  // sha = versão conhecida (null = arquivo novo). Devolve { sha } ou { conflito: true }.
  async gravar(nome, texto, sha) {
    const corpo = { message: 'sincronização', content: btoa(texto), ...(sha ? { sha } : {}) };
    const r = await this.f(this.url(nome), { method: 'PUT', headers: this.cab({ 'Content-Type': 'application/json' }), body: JSON.stringify(corpo) });
    if (r.status === 409 || r.status === 422) return { conflito: true };
    if (!r.ok) throw this.erro(r, 'gravar os dados');
    return { sha: (await r.json()).content.sha };
  }

  urlArquivo(id) { return `${this.raiz}/contents/${ARQUIVOS}/${encodeURIComponent(id)}.acp`; }
  // O nome é sorteado e nunca se repete: se já existe, é porque um envio anterior chegou e só a resposta se perdeu.
  async gravarArquivo(id, bytes) {
    const body = JSON.stringify({ message: 'arquivo', content: b64(bytes) });
    for (let t = 0; ; t++) {
      const r = await this.f(this.urlArquivo(id), { method: 'PUT', headers: this.cab({ 'Content-Type': 'application/json' }), body, signal: AbortSignal.timeout(PRAZO_ARQUIVO) });
      if (r.ok || r.status === 422) return;
      if (r.status !== 409 || t >= 4) throw r.status === 409 ? new Error('A nuvem está ocupada agora. Tente de novo em instantes.') : this.erro(r, 'guardar o arquivo');
      await new Promise((ok) => { setTimeout(ok, 400 * (t + 1)); }); // outro aparelho gravou no mesmo instante
    }
  }
  async baixarArquivo(id) {
    const r = await this.f(this.urlArquivo(id), { headers: this.cab({ Accept: 'application/vnd.github.raw+json' }), signal: AbortSignal.timeout(PRAZO_ARQUIVO) });
    if (r.status === 404) throw new Error('Esse arquivo não está na nuvem.');
    if (!r.ok) throw this.erro(r, 'baixar o arquivo');
    return new Uint8Array(await r.arrayBuffer());
  }
}
