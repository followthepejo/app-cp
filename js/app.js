// Entrada do app: ligação do aparelho, PIN, navegação e sincronização.
import { $, $$, html, montar, hojeISO, mesDe } from './util.js';
import { aviso, confirmar, erroEm, ligarMoeda, ocupado, tecladoPin } from './ui.js';
import { Loja } from './loja.js';
import { criarCofre, armazemIndexedDB, pinFraco } from './cofre-local.js';
import { novaChave, novoSal } from './sync/cripto.js';
import { RepoGitHub, ErroAcesso } from './sync/github.js';
import { sincronizar } from './sync/orquestrar.js';
import { abrirCodigo, avisoChave } from './sync/ligacao.js';
import { mensagemErro as mensagem, semInternet } from './erros.js';
import { lerImportacao, aplicarImportacao } from './importar.js';
import { abrirArquivo, selarArquivo } from './arquivos.js';
import * as inicio from './telas/inicio.js';
import * as meses from './telas/meses.js';
import * as lancar from './telas/lancar.js';
import * as caixinha from './telas/caixinha.js';
import * as destinos from './telas/destinos.js';
import * as lista from './telas/lista.js';
import * as pessoa from './telas/pessoa.js';
import * as ajustes from './telas/ajustes.js';

const TELAS = { inicio, meses, lancar, caixinha, destinos, lista, pessoa, ajustes };
const MENU = ['inicio', 'meses', 'lancar', 'caixinha', 'destinos', 'lista'];
const FORA_MS = 5 * 60000; const ENVIO_MS = 3000; const CICLO_MS = 60000;
const cofre = criarCofre(armazemIndexedDB());
const raiz = $('#raiz');
const largo = matchMedia('(min-width: 900px)');
ligarMoeda();
let s = null; // sessão aberta: { loja, lig, chave, repo, cache }

// ---------- tema (fica só neste aparelho) ----------
function tema(t) {
  if (t) localStorage.setItem('app-cp:tema', t);
  document.documentElement.dataset.tema = t || localStorage.getItem('app-cp:tema') || 'escuro';
}

// ---------- entrada ----------
const campoPin = html`<label>PIN (6 números)<input id="pin1" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label><label>Repita o PIN<input id="pin2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label>`;
function lerPins() {
  const a = $('#pin1').value; const b = $('#pin2').value;
  if (pinFraco(a)) throw new Error('Esse PIN é muito fácil. Use 6 números sem sequência nem repetição.');
  if (a !== b) throw new Error('Os dois PINs precisam ser iguais.');
  return a;
}
function telaBoasVindas() {
  travar(false);
  montar(raiz, html`<main class="entrada"><h1>Controle CP</h1><p class="sub">Ligue este aparelho para ver e editar os pagamentos.</p>
    <button class="prim" id="tenho-codigo">Tenho um código</button><button class="sec" id="comecar">Começar do zero</button></main>`);
  $('#tenho-codigo').onclick = telaCodigo;
  $('#comecar').onclick = telaComecar;
}
function telaCodigo() {
  travar(false);
  montar(raiz, html`<main class="entrada form"><h1>Ligar este aparelho</h1>
    <label>Código<textarea id="codigo" rows="4" autocomplete="off" spellcheck="false"></textarea></label>
    <label>Senha temporária<input id="senha" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${campoPin}
    <p id="erro" role="alert"></p><button class="prim" id="ligar">Ligar</button><button class="sec" id="voltar">Voltar</button></main>`);
  $('#voltar').onclick = telaBoasVindas;
  $('#ligar').onclick = (e) => ocupado(e.currentTarget, async () => {
    erroEm(raiz, '');
    try {
      const pin = lerPins();
      const lig = await abrirCodigo($('#codigo').value, $('#senha').value);
      await new RepoGitHub(lig).testar();
      await cofre.gravarLigacao(lig, pin);
      await entrar(pin);
    } catch (x) { erroEm(raiz, mensagem(x)); }
  });
}
function telaComecar() {
  travar(false);
  let importacao = null;
  montar(raiz, html`<main class="entrada form"><h1>Começar do zero</h1><p class="sub">Só no primeiro aparelho. Nos outros, use "Tenho um código".</p>
    <label>Usuário do GitHub<input id="dono" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label>Repositório de dados (privado)<input id="repo" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label>Chave de acesso<input id="token" type="text" class="segredo" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label>
    <label>A chave vence em (em branco se não vence)<input id="vence" type="date"></label>
    <label>Arquivo de importação (se tiver)<input id="arquivo" type="file" accept=".json"></label>
    <div id="eu"><label>Seu nome<input id="nome" autocomplete="off"></label></div>${campoPin}
    <p id="erro" role="alert"></p><button class="prim" id="criar">Criar</button><button class="sec" id="voltar">Voltar</button></main>`);
  $('#voltar').onclick = telaBoasVindas;
  const semArquivo = () => { importacao = null; montar($('#eu'), html`<label>Seu nome<input id="nome" autocomplete="off"></label>`); };
  $('#arquivo').onchange = async (e) => {
    erroEm(raiz, '');
    if (!e.target.files.length) { semArquivo(); return; }
    try {
      importacao = lerImportacao(await e.target.files[0].text());
      const ps = [...importacao.values()].filter((r) => r.tipo === 'pessoa');
      montar($('#eu'), html`<label>Quem é você?<select id="quem"><option value="">Escolha</option>${ps.map((p) => html`<option value="${p.id}">${p.nome}</option>`)}</select></label>`);
    } catch (x) { semArquivo(); erroEm(raiz, mensagem(x)); }
  };
  $('#criar').onclick = (e) => ocupado(e.currentTarget, async () => {
    erroEm(raiz, '');
    try {
      const pin = lerPins();
      const lig = { dono: $('#dono').value.trim(), repo: $('#repo').value.trim(), token: $('#token').value.trim(), venceEm: $('#vence').value, chave: novaChave(), sal: novoSal() };
      if (!lig.dono || !lig.repo || !lig.token) throw new Error('Preencha usuário, repositório e chave de acesso.');
      const quem = $('#quem')?.value; const nome = $('#nome')?.value.trim();
      if (importacao ? !quem : !nome) throw new Error(importacao ? 'Escolha quem é você.' : 'Escreva seu nome.');
      const repo = new RepoGitHub(lig);
      await repo.testar();
      if ((await repo.listar()).size) throw new Error('Esse repositório já tem dados. Use "Tenho um código" para ligar este aparelho.');
      const loja = new Loja();
      if (importacao) { lig.pessoaId = quem; loja.pessoaId = quem; aplicarImportacao(loja, importacao); }
      else {
        const p = loja.criar('pessoa', { nome, ordem: 0, arquivada: false });
        lig.pessoaId = p.id; loja.criar('config', { id: 'config', responsavelFornecedorId: p.id, responsavelCaixinhaId: p.id });
      }
      await cofre.gravarLigacao(lig, pin);
      const { chave } = await cofre.abrirComPin(pin);
      await cofre.gravarPacote(chave, lig.sal, { ...loja.pacote(), cache: {} });
      await entrar(pin);
    } catch (x) { erroEm(raiz, mensagem(x)); }
  });
}
// Tela do PIN fixa, sem rolar (como a tela de bloqueio do celular), com o teclado do Controle Financeiro.
const travar = (sim) => document.body.classList.toggle('travada', sim);
function telaPin(msg = '') {
  travar(true);
  montar(raiz, html`<main class="entrada tela-pin"><img src="icones/icone-192.png" alt="" width="76" height="76" class="entrada-logo"><h1>Controle CP</h1>
    <p class="sub" id="pin-msg">Digite seu PIN</p><div id="pin"></div>
    <p id="erro" role="alert">${msg}</p><button class="link" id="esqueci">Esqueci o PIN</button></main>`);
  tecladoPin($('#pin'), async (pin) => {
    erroEm(raiz, ''); $('#pin-msg').textContent = 'Abrindo...';
    try { await entrar(pin); return true; } catch (x) {
      if (!(await cofre.temLigacao())) { telaBoasVindas(); aviso(mensagem(x)); return true; }
      if ($('#pin-msg')) $('#pin-msg').textContent = 'Digite seu PIN';
      erroEm(raiz, mensagem(x)); return false;
    }
  });
  $('#esqueci').onclick = async () => {
    if (await confirmar('Esqueci o PIN', 'Não dá para recuperar o PIN. Você pode apagar os dados deste aparelho e ligá-lo de novo com um código. O que já foi enviado continua na nuvem; o que ainda não foi enviado daqui se perde.', 'Apagar deste aparelho')) { await cofre.apagarTudo(); telaBoasVindas(); }
  };
}

async function entrar(pin) {
  const { lig, chave } = await cofre.abrirComPin(pin);
  const pacote = await cofre.lerPacote(chave);
  const loja = new Loja({ pessoaId: lig.pessoaId });
  if (pacote) loja.carregar(pacote);
  s = { loja, lig, chave, repo: new RepoGitHub(lig), cache: pacote?.cache || {}, conferido: false };
  loja.aoMudar(({ remoto }) => { gravar(); if (!remoto) { agendarEnvio(); } redesenhar(remoto); });
  atual = { tela: 'inicio', params: {} };
  montarCasca();
  if (!pacote) await gravar();
  enviar();
}

// ---------- gravação neste aparelho: uma de cada vez, sempre com o estado mais novo ----------
let gravando = null; let deNovo = false; let erroLocal = null;
function gravar() {
  if (gravando) { deNovo = true; return gravando; }
  if (!s) return null;
  const x = s;
  gravando = (async () => {
    do {
      deNovo = false;
      await cofre.gravarPacote(x.chave, x.lig.sal, { ...x.loja.pacote(), cache: x.cache });
      await cofre.gravarPendentes(x.loja.pendentes);
    } while (deNovo);
    erroLocal = null;
  })().catch((e) => { erroLocal = e; setTimeout(gravar, 10000); }).finally(() => { gravando = null; mostrarSinc(); });
  return gravando;
}

// ---------- sincronização ----------
let timer = null; let enviando = null; let erroSinc = null; let repetir = false;
function agendarEnvio() { clearTimeout(timer); timer = setTimeout(enviar, ENVIO_MS); mostrarSinc(); }
function enviar() {
  if (!s) return null;
  if (enviando) { repetir = true; return enviando; }
  const x = s; const antes = erroSinc?.message || ''; clearTimeout(timer);
  enviando = (async () => {
    try {
      if (!x.conferido) { await x.repo.testar(); x.conferido = true; }
      const r = await sincronizar({ repo: x.repo, chave: x.chave, sal: x.lig.sal, registros: x.loja.copia(), cache: x.cache });
      x.cache = r.cache;
      x.loja.aplicarRemoto(r.registros);
      erroSinc = null;
      await gravar();
    } catch (e) { erroSinc = e; }
    if ((erroSinc?.message || '') !== antes && atual.tela === 'ajustes' && !$('#tela')?.dataset.sujo) pintar(); // a tela de Ajustes mostra o erro
  })().finally(() => { enviando = null; mostrarSinc(); if (repetir) { repetir = false; enviar(); } });
  mostrarSinc();
  return enviando;
}
function mostrarSinc() {
  const el = $('#sinc');
  if (!el || !s) return;
  const n = s.loja.pendentes;
  const [estado, texto] = erroLocal ? ['disco', 'Não gravou aqui: não feche'] : enviando ? ['indo', 'Sincronizando...']
    : erroSinc instanceof ErroAcesso ? ['chave', 'Chave do GitHub: resolver']
      : erroSinc ? ['erro', n ? `${n} para enviar` : semInternet(erroSinc) ? 'Sem conexão' : 'Erro ao sincronizar']
        : n ? ['espera', `${n} para enviar`] : ['ok', 'Sincronizado'];
  el.dataset.estado = estado; el.textContent = texto; el.title = erroLocal ? mensagem(erroLocal) : erroSinc ? mensagem(erroSinc) : '';
}

// ---------- casca e navegação ----------
let atual = { tela: 'inicio', params: {} };
const ctx = {
  get loja() { return s.loja; }, get dados() { return s.loja.dados(); }, get lig() { return s.lig; }, get erroSinc() { return erroSinc && mensagem(erroSinc); },
  get hoje() { return hojeISO(); }, get mes() { return mesDe(hojeISO()); }, get params() { return atual.params; }, get largo() { return largo.matches; },
  nome: (id) => s.loja.reg(id)?.nome || 'Pessoa apagada',
  destino: (id) => s.loja.reg(id),
  ir, aviso, tema, cofre, bloquear,
  arquivos: {
    async guardar(id, bytes) { const x = s; if (!x.conferido) { await x.repo.testar(); x.conferido = true; } await x.repo.gravarArquivo(id, await selarArquivo(x.chave, id, bytes)); },
    async abrir(id) { const x = s; return abrirArquivo(x.chave, id, await x.repo.baixarArquivo(id)); },
  },
  redesenhar: () => pintar(),
  sincronizar: () => enviar(),
  usarLigacao(lig) { s.lig = lig; s.repo = new RepoGitHub(lig); s.conferido = false; erroSinc = null; return enviar(); },
};
function montarCasca() {
  travar(false);
  montar(raiz, html`<div id="app"><header class="topo"><h1 id="titulo"></h1><div class="topo-acoes"><button id="sinc" type="button"></button><button id="abrir-ajustes" type="button" class="sec">Ajustes</button><button id="bloquear" type="button" class="sec">Bloquear</button></div></header>
    <nav id="menu" aria-label="Telas">${MENU.map((t) => html`<button type="button" data-ir="${t}">${TELAS[t].titulo}</button>`)}</nav>
    <main id="tela"></main><aside id="lado" aria-label="Lançar"></aside></div>`);
  $('#menu').onclick = (e) => { const b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir); };
  $('#abrir-ajustes').onclick = () => ir('ajustes');
  $('#bloquear').onclick = bloquear;
  $('#sinc').onclick = () => { if (erroLocal) { aviso(`Não consegui gravar neste aparelho: ${mensagem(erroLocal)} Libere espaço e deixe o app aberto.`); gravar(); } else if (erroSinc instanceof ErroAcesso) ir('ajustes'); else { if (erroSinc) aviso(mensagem(erroSinc)); enviar(); } };
  // enquanto a pessoa digita, novidades do outro aparelho não mexem na tela
  $('#tela').addEventListener('input', (e) => { if (!e.target.closest('[data-livre]')) $('#tela').dataset.sujo = '1'; });
  pintar(); mostrarSinc();
  const d = avisoChave(s.lig.venceEm, hojeISO());
  if (d !== null) aviso(d < 0 ? 'A chave do GitHub deste aparelho venceu. Troque em Ajustes.' : `A chave do GitHub deste aparelho vence em ${d} dias. Troque em Ajustes.`);
}
function ir(tela, params = {}, { historico = true } = {}) {
  if (tela === 'lancar' && largo.matches) { pintarLado(params); $('#lado').scrollTop = 0; return; }
  atual = { tela, params };
  if (historico) history.pushState(atual, '');
  pintar();
  $('#tela').scrollTop = 0; scrollTo(0, 0);
}
const pintarLado = (params = {}) => lancar.pintar($('#lado'), Object.create(ctx, { params: { value: params }, lateral: { value: true } }));
function pintar() {
  const el = $('#tela');
  if (!el) return;
  if (largo.matches && atual.tela === 'lancar') atual = { tela: 'inicio', params: {} };
  delete el.dataset.sujo;
  const t = TELAS[atual.tela];
  $('#titulo').textContent = t.titulo;
  for (const b of $$('#menu button')) { if (b.dataset.ir === atual.tela) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  el.onclick = el.onchange = el.oninput = el.onsubmit = null;
  t.pintar(el, ctx);
  const lado = $('#lado');
  if (!largo.matches) lado.replaceChildren();
  else if (!lado.firstChild) pintarLado();
  else lancar.atualizar?.(lado);
  if (!$('#quem-sou')) document.querySelector('.topo').insertAdjacentHTML('beforeend', '<span id="quem-sou"></span>');
  $('#quem-sou').textContent = ctx.nome(s.lig.pessoaId);
}
function redesenhar(remoto) {
  mostrarSinc();
  if (remoto && $('#tela')?.dataset.sujo) return;
  pintar();
}
async function bloquear() { if (gravando) await gravando; location.reload(); }

// ---------- ciclo de vida ----------
let saiuEm = null;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { saiuEm = Date.now(); if (s?.loja.pendentes) enviar(); return; }
  if (s && saiuEm && Date.now() - saiuEm > FORA_MS) { bloquear(); return; }
  saiuEm = null; if (s) enviar();
});
addEventListener('online', () => s && enviar());
addEventListener('popstate', (e) => { if (s && e.state) { atual = e.state; pintar(); } });
largo.addEventListener('change', () => { if (s) { $('#lado').replaceChildren(); pintar(); } });
setInterval(() => { if (s && document.visibilityState === 'visible') enviar(); }, CICLO_MS);

async function iniciar() {
  tema();
  if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    const tinha = !!navigator.serviceWorker.controller;
    // versão nova pronta: troca já, se ainda estiver na tela do PIN e nada digitado
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !s && $('#pin') && $('#pin').dataset.digitado === '0') location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  navigator.storage?.persist?.();
  if (await cofre.temLigacao()) telaPin(); else telaBoasVindas();
}
// Uma janela por vez neste aparelho: duas abertas gravariam uma por cima da outra.
function comTrava(roubar, tentativas = 12) {
  navigator.locks.request('app-cp', roubar ? { steal: true } : { ifAvailable: true }, async (trava) => {
    if (!trava) {
      if (tentativas > 0) { setTimeout(() => comTrava(false, tentativas - 1), 150); return; } // ao recarregar, a janela antiga demora a soltar
      montar(raiz, html`<main class="entrada"><h1>Controle CP</h1><p>O app já está aberto em outra janela deste aparelho.</p><button class="prim" id="usar-aqui">Usar aqui</button></main>`);
      $('#usar-aqui').onclick = () => comTrava(true);
      return;
    }
    await iniciar();
    await new Promise(() => {}); // segura até fechar
  }).catch((e) => {
    s = null; clearTimeout(timer);
    if (e?.name !== 'AbortError') { montar(raiz, html`<main class="entrada"><h1>Controle CP</h1><p>O app não conseguiu abrir: ${mensagem(e)}</p><button class="prim" id="recarregar">Tentar de novo</button></main>`); $('#recarregar').onclick = () => location.reload(); return; }
    montar(raiz, html`<main class="entrada"><h1>Controle CP</h1><p>O app foi aberto em outra janela.</p><button class="prim" id="recarregar">Usar aqui</button></main>`); $('#recarregar').onclick = () => location.reload(); });
}
if (navigator.locks) comTrava(false); else iniciar();
